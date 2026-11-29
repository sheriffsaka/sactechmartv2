import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { ApiResult } from '@/src/types/common.types';
import type {
  Address,
  CheckoutQuote,
  CreateCheckoutOrderPayload,
  OrderConfirmationDetails,
  Profile,
} from '@/src/types/database.types';
import { executeRequest } from './api.service';

export interface SaveAddressPayload {
  full_name: string;
  phone: string;
  address_line: string;
  city: string;
  state: string;
  postal_code?: string | null;
  is_default?: boolean;
}

export const checkoutService = {
  async getCustomerProfile(userId: string): Promise<ApiResult<Profile | null>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;
      return (data as Profile | null) ?? null;
    }, 'Unable to load customer profile.');
  },

  async getSavedAddresses(userId: string): Promise<ApiResult<Address[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', userId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data ?? []) as Address[];
    }, 'Unable to load saved delivery addresses.');
  },

  async saveAddress(userId: string, payload: SaveAddressPayload): Promise<ApiResult<Address>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      if (payload.is_default) {
        await supabase
          .from('addresses')
          .update({ is_default: false })
          .eq('user_id', userId);
      }

      const { data, error } = await supabase
        .from('addresses')
        .insert([
          {
            user_id: userId,
            full_name: payload.full_name.trim(),
            phone: payload.phone.trim(),
            address_line: payload.address_line.trim(),
            city: payload.city.trim(),
            state: payload.state.trim(),
            postal_code: payload.postal_code?.trim() || null,
            is_default: Boolean(payload.is_default),
          },
        ])
        .select('*')
        .single();

      if (error) throw error;
      return data as Address;
    }, 'Unable to save delivery address.');
  },

  async getCheckoutQuote(
    state: string,
    couponCode: string | null,
    guestTokenHash: string | null
  ): Promise<ApiResult<CheckoutQuote>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('get_checkout_quote', {
        p_state: state.trim(),
        p_coupon_code: couponCode?.trim() || null,
        p_guest_token_hash: guestTokenHash,
      });

      if (error) throw error;
      const raw = data as CheckoutQuote;
      return {
        ...raw,
        subtotal: Number(raw.subtotal) || 0,
        delivery_fee: Number(raw.delivery_fee) || 0,
        discount_amount: Number(raw.discount_amount) || 0,
        tax_amount: Number(raw.tax_amount) || 0,
        total_amount: Number(raw.total_amount) || 0,
      };
    }, 'Unable to calculate order totals.');
  },

  async createCheckoutOrder(
    payload: CreateCheckoutOrderPayload,
    guestTokenHash: string | null
  ): Promise<ApiResult<OrderConfirmationDetails>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('create_checkout_order', {
        p_customer_name: payload.customerName.trim(),
        p_customer_email: payload.customerEmail.trim(),
        p_customer_phone: payload.customerPhone.trim(),
        p_address_line: payload.addressLine.trim(),
        p_city: payload.city.trim(),
        p_state: payload.state.trim(),
        p_delivery_instructions: payload.deliveryInstructions?.trim() || null,
        p_payment_method: payload.paymentMethod,
        p_coupon_code: payload.couponCode?.trim() || null,
        p_idempotency_key: payload.idempotencyKey,
        p_guest_token_hash: guestTokenHash,
      });

      if (error) throw error;
      if (!data) throw new Error('Order could not be confirmed.');
      return normalizeOrderConfirmation(data as OrderConfirmationDetails);
    }, 'Unable to place your order. Please verify stock and try again.');
  },

  async getOrderConfirmation(
    orderNumber: string,
    email?: string | null
  ): Promise<ApiResult<OrderConfirmationDetails | null>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('get_order_confirmation', {
        p_order_number: orderNumber.trim(),
        p_email: email?.trim() || null,
      });

      if (error) throw error;
      if (!data) return null;
      return normalizeOrderConfirmation(data as OrderConfirmationDetails);
    }, 'Unable to retrieve order confirmation.');
  },
};

function normalizeOrderConfirmation(raw: OrderConfirmationDetails): OrderConfirmationDetails {
  return {
    order: {
      ...raw.order,
      subtotal: Number(raw.order.subtotal) || 0,
      delivery_fee: Number(raw.order.delivery_fee) || 0,
      discount_amount: Number(raw.order.discount_amount) || 0,
      tax_amount: Number(raw.order.tax_amount) || 0,
      total_amount: Number(raw.order.total_amount) || 0,
    },
    items: (raw.items ?? []).map((item) => ({
      ...item,
      unit_price: Number(item.unit_price) || 0,
      quantity: Number(item.quantity) || 0,
      subtotal: Number(item.subtotal) || 0,
    })),
    reservation_expires_at: raw.reservation_expires_at ?? null,
    latest_payment: raw.latest_payment
      ? {
          ...raw.latest_payment,
          amount: Number(raw.latest_payment.amount) || 0,
        }
      : null,
  };
}
