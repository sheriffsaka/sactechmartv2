import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { verifyPaystackWebhookRequest } from '../_shared/paystack.ts';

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

    // Record incoming verified webhook event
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
