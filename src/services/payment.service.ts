import { ROUTES } from '@/src/lib/config';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { ApiResult } from '@/src/types/common.types';
import type { PaystackInitializeResult, PaystackVerifyResult } from '@/src/types/database.types';

const PENDING_PAYMENT_CONTEXT_KEY = 'sactechmart_pending_payment_v1';

export interface PendingPaymentContext {
  orderNumber: string;
  customerEmail: string;
  reference?: string;
}

export interface InitializePaystackPayload {
  orderNumber: string;
  customerEmail?: string;
}

async function extractFunctionError(error: unknown, fallback: string): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error) {
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const body = (await context.clone().json()) as { error?: string; message?: string };
        if (body?.error) return body.error;
        if (body?.message) return body.message;
      } catch {
        // Ignore JSON parse failure and fall back to error message
      }
    }
  }

  if (error instanceof Error && error.message) {
    if (error.message.includes('Failed to send a request to the Edge Function')) {
      return 'Payment gateway service is unavailable. Ensure Supabase Edge Functions (paystack-initialize / paystack-verify) are deployed.';
    }
    return error.message;
  }

  return fallback;
}

export function isTrustedPaystackCheckoutUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'checkout.paystack.com' ||
        parsed.hostname.endsWith('.paystack.com') ||
        parsed.hostname.endsWith('.paystack.co'))
    );
  } catch {
    return false;
  }
}

export const paymentService = {
  savePendingPaymentContext(context: PendingPaymentContext): void {
    try {
      sessionStorage.setItem(PENDING_PAYMENT_CONTEXT_KEY, JSON.stringify(context));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  },

  readPendingPaymentContext(): PendingPaymentContext | null {
    try {
      const raw = sessionStorage.getItem(PENDING_PAYMENT_CONTEXT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PendingPaymentContext>;
      if (!parsed.orderNumber || !parsed.customerEmail) return null;
      return {
        orderNumber: parsed.orderNumber,
        customerEmail: parsed.customerEmail,
        reference: parsed.reference,
      };
    } catch {
      return null;
    }
  },

  clearPendingPaymentContext(): void {
    try {
      sessionStorage.removeItem(PENDING_PAYMENT_CONTEXT_KEY);
    } catch {
      // Ignore storage errors
    }
  },

  buildCallbackUrl(orderNumber: string): string {
    const url = new URL(ROUTES.PAYMENT_CALLBACK, window.location.origin);
    url.searchParams.set('orderNumber', orderNumber);
    return url.toString();
  },

  async initializePaystackPayment(
    payload: InitializePaystackPayload
  ): Promise<ApiResult<PaystackInitializeResult>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet.',
        statusCode: 503,
      };
    }

    try {
      const callbackUrl = this.buildCallbackUrl(payload.orderNumber);
      const { data, error } = await supabase.functions.invoke<PaystackInitializeResult>(
        'paystack-initialize',
        {
          body: {
            orderNumber: payload.orderNumber.trim(),
            customerEmail: payload.customerEmail?.trim() || undefined,
            callbackUrl,
          },
        }
      );

      if (error) {
        const message = await extractFunctionError(
          error,
          'Unable to initialize Paystack checkout.'
        );
        return { data: null, error: message, statusCode: 400 };
      }

      if (!data?.authorization_url || !isTrustedPaystackCheckoutUrl(data.authorization_url)) {
        return {
          data: null,
          error: 'Received an invalid Paystack authorization URL.',
          statusCode: 502,
        };
      }

      return { data, error: null, statusCode: 200 };
    } catch (err) {
      const message = await extractFunctionError(err, 'Unable to initialize Paystack checkout.');
      return { data: null, error: message, statusCode: 500 };
    }
  },

  async verifyPaystackPayment(
    reference: string,
    orderNumber?: string | null
  ): Promise<ApiResult<PaystackVerifyResult>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet.',
        statusCode: 503,
      };
    }

    try {
      const { data, error } = await supabase.functions.invoke<PaystackVerifyResult>(
        'paystack-verify',
        {
          body: {
            reference: reference.trim(),
            orderNumber: orderNumber?.trim() || undefined,
          },
        }
      );

      if (error) {
        const message = await extractFunctionError(
          error,
          'Unable to verify Paystack transaction.'
        );
        return { data: null, error: message, statusCode: 400 };
      }

      if (!data) {
        return {
          data: null,
          error: 'Empty verification response from payment server.',
          statusCode: 502,
        };
      }

      return { data, error: null, statusCode: 200 };
    } catch (err) {
      const message = await extractFunctionError(err, 'Unable to verify Paystack transaction.');
      return { data: null, error: message, statusCode: 500 };
    }
  },
};
