import type { ApiResult } from '@/src/types/common.types';
import { getUserFriendlyErrorMessage, toAppError } from '@/src/utils/error';

export async function executeRequest<T>(
  operation: () => Promise<T>,
  fallbackError = 'Unable to complete request.'
): Promise<ApiResult<T>> {
  try {
    const data = await operation();
    return {
      data,
      error: null,
      statusCode: 200,
    };
  } catch (err) {
    const appError = toAppError(err, fallbackError);
    return {
      data: null,
      error: getUserFriendlyErrorMessage(appError, fallbackError),
      statusCode: appError.statusCode,
    };
  }
}

export function ensureConfiguredGuard(isConfigured: boolean, serviceName: string): string | null {
  if (!isConfigured) {
    return `${serviceName} credentials are not configured yet. Configure your environment variables before running live operations.`;
  }
  return null;
}
