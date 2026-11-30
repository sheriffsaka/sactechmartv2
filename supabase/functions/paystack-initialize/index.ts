import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const PAYSTACK_API_BASE = 'https://api.paystack.co';
const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const CLOUD_RUN_PREVIEW_PATTERN = /^https:\/\/[a-z0-9-]+\.run\.app$/i;
const VERCEL_APP_ORIGIN = 'https://sactechmartv2.vercel.app';

function resolveAllowedOrigin(req: Request): string {
  const requestOrigin = req.headers.get('origin')?.trim() ?? '';
  const configuredAppUrl = Deno.env.get('APP_URL')?.trim() ?? '';
  const extraAllowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((item) => item.trim().replace(/\/$/, ''))
    .filter(Boolean);

  if (requestOrigin) {
    const normalizedOrigin = requestOrigin.replace(/\/$/, '');
    if (
      normalizedOrigin === VERCEL_APP_ORIGIN ||
      extraAllowed.includes(normalizedOrigin) ||
      (configuredAppUrl && normalizedOrigin === configuredAppUrl.replace(/\/$/, '')) ||
      LOCAL_ORIGIN_PATTERN.test(normalizedOrigin) ||
      CLOUD_RUN_PREVIEW_PATTERN.test(normalizedOrigin)
    ) {
      return normalizedOrigin;
    }
  }

  return configuredAppUrl ? configuredAppUrl.replace(/\/$/, '') : VERCEL_APP_ORIGIN;
}

function buildCorsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveAllowedOrigin(req),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function jsonResponse(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

function getPaystackApiKey(): string {
  const key =
    Deno.env.get('PAYSTACK_RESTRICTED_KEY')?.trim() ||
    Deno.env.get('PAYSTACK_SECRET_KEY')?.trim();
  if (!key) {
    throw new Error(
      'Paystack API key is not configured. Set PAYSTACK_SECRET_KEY in Supabase Edge Function secrets.'
    );
  }
  return key;
}

function sanitizeCallbackUrl(rawUrl: string | undefined, fallbackOrigin: string): string {
  const baseOrigin = fallbackOrigin.replace(/\/$/, '');
  const fallback = `${baseOrigin}/payment/callback`;

  if (!rawUrl) return fallback;

  try {
    const parsed = new URL(rawUrl);
    const isHttpLocal =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isHttpLocal) {
      return fallback;
    }

    const baseParsed = new URL(baseOrigin);
    if (parsed.origin !== baseParsed.origin) {
      return fallback;
    }

    const clean = new URL('/payment/callback', parsed.origin);
    const orderNum = parsed.searchParams.get('orderNumber');
    if (orderNum) {
      clean.searchParams.set('orderNumber', orderNum);
    }
    return clean.toString();
  } catch {
    return fallback;
  }
}

interface InitializePayload {
  orderNumber?: string;
  customerEmail?: string;
  callbackUrl?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed.' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim();

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return jsonResponse(req, { error: 'Supabase Edge Function environment is incomplete.' }, 500);
    }

    const paystackSecretKey = getPaystackApiKey();
    const body = (await req.json()) as InitializePayload;
    const orderNumber = body.orderNumber?.trim();

    if (!orderNumber) {
      return jsonResponse(req, { error: 'Order reference number is required.' }, 400);
    }

    let actorUserId: string | null = null;
    let actorIsAdmin = false;
    const authHeader = req.headers.get('authorization');

    if (authHeader?.toLowerCase().startsWith('bearer ')) {
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: userData } = await userClient.auth.getUser();
      if (userData?.user) {
        actorUserId = userData.user.id;
      }
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    if (actorUserId) {
      const { data: roleData } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', actorUserId)
        .maybeSingle();

      if (roleData?.role === 'admin' || roleData?.role === 'super_admin') {
        actorIsAdmin = true;
      }
    }

    const { data: orderPrep, error: prepError } = await supabaseAdmin.rpc(
      'prepare_order_for_payment',
      {
        p_order_number: orderNumber,
        p_actor_user_id: actorUserId,
        p_actor_is_admin: actorIsAdmin,
        p_guest_email: body.customerEmail?.trim() || null,
      }
    );

    if (prepError || !orderPrep) {
      return jsonResponse(
        req,
        { error: prepError?.message || 'Unable to prepare order for Paystack payment.' },
        400
      );
    }

    const randomSuffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
    const paymentReference = `STM-PAY-${orderPrep.order_number}-${randomSuffix}`;
    const safeCallbackUrl = sanitizeCallbackUrl(body.callbackUrl, resolveAllowedOrigin(req));

    const paystackRes = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${paystackSecretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: orderPrep.customer_email,
        amount: Number(orderPrep.amount_kobo),
        currency: 'NGN',
        reference: paymentReference,
        callback_url: safeCallbackUrl,
        metadata: {
          order_id: orderPrep.order_id,
          order_number: orderPrep.order_number,
          customer_email: orderPrep.customer_email,
        },
      }),
    });

    const paystackJson = await paystackRes.json();
    if (!paystackRes.ok || !paystackJson?.status || !paystackJson?.data?.authorization_url) {
      return jsonResponse(
        req,
        {
          error:
            paystackJson?.message ||
            'Paystack could not initialize the payment transaction. Please try again.',
        },
        502
      );
    }

    const { error: recordError } = await supabaseAdmin.rpc('record_payment_initialization', {
      p_order_id: orderPrep.order_id,
      p_payment_reference: paymentReference,
      p_amount: Number(orderPrep.total_amount),
      p_authorization_url: paystackJson.data.authorization_url,
      p_access_code: paystackJson.data.access_code,
      p_metadata: {
        order_number: orderPrep.order_number,
        callback_url: safeCallbackUrl,
      },
    });

    if (recordError) {
      return jsonResponse(req, { error: 'Payment attempt could not be logged.' }, 500);
    }

    return jsonResponse(req, {
      authorization_url: paystackJson.data.authorization_url,
      access_code: paystackJson.data.access_code,
      reference: paymentReference,
      order_number: orderPrep.order_number,
      amount: Number(orderPrep.total_amount),
      currency: 'NGN',
      reservation_expires_at: orderPrep.reservation_expires_at ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected payment initialization error.';
    return jsonResponse(req, { error: message }, 500);
  }
});
