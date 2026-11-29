import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { buildCorsHeaders, jsonResponse, resolveAllowedOrigin } from '../_shared/cors.ts';
import {
  getPaystackApiKey,
  PAYSTACK_API_BASE,
  sanitizeCallbackUrl,
} from '../_shared/paystack.ts';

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

    // Identify caller (if authenticated) without trusting client claims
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

    // Validate order ownership, reservation status, and authoritative NGN total on PostgreSQL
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
