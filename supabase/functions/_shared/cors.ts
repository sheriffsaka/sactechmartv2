const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const CLOUD_RUN_PREVIEW_PATTERN = /^https:\/\/[a-z0-9-]+\.run\.app$/i;

export function resolveAllowedOrigin(req: Request): string {
  const requestOrigin = req.headers.get('origin')?.trim() ?? '';
  const configuredAppUrl = Deno.env.get('APP_URL')?.trim() ?? '';
  const extraAllowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (requestOrigin) {
    if (
      extraAllowed.includes(requestOrigin) ||
      (configuredAppUrl && requestOrigin === configuredAppUrl.replace(/\/$/, '')) ||
      LOCAL_ORIGIN_PATTERN.test(requestOrigin) ||
      CLOUD_RUN_PREVIEW_PATTERN.test(requestOrigin)
    ) {
      return requestOrigin;
    }
  }

  return configuredAppUrl ? configuredAppUrl.replace(/\/$/, '') : 'http://localhost:3000';
}

export function buildCorsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveAllowedOrigin(req),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}
