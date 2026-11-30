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

interface VerifyPayload {
  reference?: string;
  orderNumber?: string;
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

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(req, { error: 'Supabase Edge Function environment is incomplete.' }, 500);
    }

    const paystackSecretKey = getPaystackApiKey();
    const body = (await req.json()) as VerifyPayload;
    const reference = body.reference?.trim();

    if (!reference) {
      return jsonResponse(req, { error: 'Payment reference is required for verification.' }, 400);
    }

    const verifyRes = await fetch(
      `${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${paystackSecretKey}`,
        },
      }
    );

    const verifyJson = await verifyRes.json();
    if (!verifyRes.ok || !verifyJson?.status || !verifyJson?.data) {
      return jsonResponse(
        req,
        {
          verified: false,
          status: 'failed',
          error: verifyJson?.message || 'Paystack could not verify this transaction reference.',
        },
        400
      );
    }

    const tx = verifyJson.data;
    const txStatus = String(tx.status ?? '').toLowerCase();
    const orderNumberHint =
      (tx.metadata?.order_number ? String(tx.metadata.order_number) : null) ||
      body.orderNumber?.trim() ||
      null;

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    if (txStatus !== 'success') {
      if (txStatus === 'failed' || txStatus === 'abandoned' || txStatus === 'reversed') {
        await supabaseAdmin.rpc('record_payment_failure', {
          p_payment_reference: reference,
          p_gateway_response: tx.gateway_response || txStatus,
          p_channel: tx.channel || null,
        });
      }

      return jsonResponse(req, {
        verified: false,
        status: txStatus || 'pending',
        payment_reference: reference,
        order_number: orderNumberHint,
        gateway_response: tx.gateway_response || 'Transaction was not completed.',
      });
    }

    const { data: settlement, error: settleError } = await supabaseAdmin.rpc(
      'settle_verified_payment',
      {
        p_payment_reference: String(tx.reference || reference),
        p_amount_kobo: Math.round(Number(tx.amount)),
        p_currency: String(tx.currency || ''),
        p_channel: tx.channel ? String(tx.channel) : null,
        p_gateway_response: tx.gateway_response ? String(tx.gateway_response) : 'Approved',
        p_verified_at: tx.paid_at ? String(tx.paid_at) : new Date().toISOString(),
        p_order_number_hint: orderNumberHint,
      }
    );

    if (settleError || !settlement) {
      return jsonResponse(
        req,
        {
          verified: false,
          status: 'failed',
          error: settleError?.message || 'Payment verification failed order validation checks.',
        },
        400
      );
    }

    return jsonResponse(req, {
      verified: true,
      status: 'paid',
      already_processed: Boolean(settlement.already_processed),
      order_id: settlement.order_id,
      order_number: settlement.order_number,
      customer_email: settlement.customer_email,
      order_status: settlement.order_status,
      payment_status: settlement.payment_status,
      payment_reference: settlement.payment_reference,
      amount: Math.round(Number(tx.amount)) / 100,
      currency: String(tx.currency || 'NGN'),
      channel: tx.channel ? String(tx.channel) : null,
      stock_attention_required: Boolean(settlement.stock_attention_required),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected payment verification error.';
    return jsonResponse(req, { error: message }, 500);
  }
});
