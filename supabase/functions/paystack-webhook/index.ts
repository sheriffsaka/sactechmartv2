import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300;

async function computeHmacSha512Hex(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const signatureBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return Array.from(new Uint8Array(signatureBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  if (!left || left.length !== right.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyPaystackWebhookRequest(req: Request, rawBody: string): Promise<boolean> {
  const modernHeader = req.headers.get('paystack-signature');
  const webhookSecret =
    Deno.env.get('PAYSTACK_WEBHOOK_SECRET')?.trim() ||
    Deno.env.get('PAYSTACK_SECRET_KEY')?.trim();

  if (modernHeader) {
    if (!webhookSecret) return false;

    const parts = modernHeader.split(',').map((part) => part.trim());
    let timestamp = '';
    const v1Signatures: string[] = [];

    for (const part of parts) {
      const eqIndex = part.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = part.slice(0, eqIndex).trim();
      const val = part.slice(eqIndex + 1).trim();

      if (key === 't') {
        timestamp = val;
      } else if (key.startsWith('v1')) {
        const colonIdx = val.indexOf(':');
        const hexHash = colonIdx >= 0 ? val.slice(colonIdx + 1).trim() : val;
        if (hexHash) v1Signatures.push(hexHash);
      }
    }

    const parsedTimestamp = Number.parseInt(timestamp, 10);
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (
      !timestamp ||
      !Number.isFinite(parsedTimestamp) ||
      Math.abs(nowSeconds - parsedTimestamp) > WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS ||
      v1Signatures.length === 0
    ) {
      return false;
    }

    const signedPayload = `${timestamp}.${rawBody}`;
    const computedHex = await computeHmacSha512Hex(webhookSecret, signedPayload);
    return v1Signatures.some((sig) => timingSafeHexEqual(computedHex, sig));
  }

  const legacyHeader = req.headers.get('x-paystack-signature');
  const legacySecret =
    Deno.env.get('PAYSTACK_SECRET_KEY')?.trim() ||
    Deno.env.get('PAYSTACK_WEBHOOK_SECRET')?.trim();

  if (legacyHeader && legacySecret) {
    const computedHex = await computeHmacSha512Hex(legacySecret, rawBody);
    return timingSafeHexEqual(computedHex, legacyHeader);
  }

  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let webhookLogId: string | null = null;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Edge Function environment is incomplete.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const rawBody = await req.text();
    const signatureValid = await verifyPaystackWebhookRequest(req, rawBody);
    if (!signatureValid) {
      return new Response(JSON.stringify({ error: 'Invalid Paystack webhook signature.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const event = JSON.parse(rawBody) as {
      event?: string;
      data?: {
        reference?: string;
        amount?: number;
        currency?: string;
        channel?: string;
        gateway_response?: string;
        paid_at?: string;
        metadata?: {
          order_number?: string;
        };
      };
    };

    const eventType = String(event.event ?? 'unknown');
    const data = event.data ?? {};
    const reference = data.reference ? String(data.reference) : null;
    const orderNumberHint = data.metadata?.order_number ? String(data.metadata.order_number) : null;

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    const { data: logRow } = await supabaseAdmin
      .from('payment_webhook_events')
      .insert([
        {
          event_type: eventType,
          payment_reference: reference,
          signature_verified: true,
          processing_status: 'received',
          payload: event,
        },
      ])
      .select('id')
      .single();

    webhookLogId = logRow?.id ?? null;

    if (eventType === 'charge.success' && reference) {
      const { data: settlement, error: settleError } = await supabaseAdmin.rpc(
        'settle_verified_payment',
        {
          p_payment_reference: reference,
          p_amount_kobo: Math.round(Number(data.amount ?? 0)),
          p_currency: String(data.currency ?? ''),
          p_channel: data.channel ? String(data.channel) : null,
          p_gateway_response: data.gateway_response ? String(data.gateway_response) : 'Approved',
          p_verified_at: data.paid_at ? String(data.paid_at) : new Date().toISOString(),
          p_order_number_hint: orderNumberHint,
        }
      );

      if (settleError) {
        if (webhookLogId) {
          await supabaseAdmin
            .from('payment_webhook_events')
            .update({ processing_status: 'failed', error_message: settleError.message })
            .eq('id', webhookLogId);
        }
        return new Response(JSON.stringify({ error: settleError.message }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (webhookLogId) {
        await supabaseAdmin
          .from('payment_webhook_events')
          .update({
            order_id: settlement?.order_id ?? null,
            processing_status: 'processed',
          })
          .eq('id', webhookLogId);
      }

      return new Response(JSON.stringify({ received: true, status: 'processed' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (eventType === 'charge.failed' && reference) {
      await supabaseAdmin.rpc('record_payment_failure', {
        p_payment_reference: reference,
        p_gateway_response: data.gateway_response ? String(data.gateway_response) : 'Charge failed',
        p_channel: data.channel ? String(data.channel) : null,
      });

      if (webhookLogId) {
        await supabaseAdmin
          .from('payment_webhook_events')
          .update({ processing_status: 'processed' })
          .eq('id', webhookLogId);
      }

      return new Response(JSON.stringify({ received: true, status: 'processed' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (webhookLogId) {
      await supabaseAdmin
        .from('payment_webhook_events')
        .update({ processing_status: 'ignored' })
        .eq('id', webhookLogId);
    }

    return new Response(JSON.stringify({ received: true, status: 'ignored' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected webhook error.';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
