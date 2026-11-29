export const PAYSTACK_API_BASE = 'https://api.paystack.co';
const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300;

export function getPaystackApiKey(): string {
  const key =
    Deno.env.get('PAYSTACK_RESTRICTED_KEY')?.trim() ||
    Deno.env.get('PAYSTACK_SECRET_KEY')?.trim();
  if (!key) {
    throw new Error(
      'Paystack API key is not configured. Set PAYSTACK_SECRET_KEY (supports sk_ or rk_ restricted keys) in Supabase Edge Function secrets.'
    );
  }
  return key;
}

export function sanitizeCallbackUrl(rawUrl: string | undefined, fallbackOrigin: string): string {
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

/**
 * Verifies both Paystack webhook formats:
 * 1) Modern Restricted-Key Webhook Signing Secret (`whsec_...`) via `Paystack-Signature: t=...,v1=whk_...:hash`
 * 2) Legacy Secret Key (`sk_...`) via `x-paystack-signature`
 */
export async function verifyPaystackWebhookRequest(
  req: Request,
  rawBody: string
): Promise<boolean> {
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
