export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly cause?: unknown;

  constructor(message: string, code = 'APP_ERROR', statusCode = 500, cause?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.cause = cause;
  }
}

export function getUserFriendlyErrorMessage(error: unknown, fallback = 'An unexpected error occurred. Please try again.'): string {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('failed to fetch') || msg.includes('network')) {
      return 'Unable to reach the server. Please check your internet connection and try again.';
    }
    if (msg.includes('invalid login credentials')) {
      return 'Invalid email address or password.';
    }
    if (msg.includes('jwt') || msg.includes('session')) {
      return 'Your session has expired. Please sign in again.';
    }
    return error.message || fallback;
  }
  if (typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return fallback;
}

export function toAppError(error: unknown, fallbackMessage = 'Request failed'): AppError {
  if (error instanceof AppError) return error;
  const message = getUserFriendlyErrorMessage(error, fallbackMessage);
  const statusCode =
    typeof error === 'object' && error !== null && 'status' in error && typeof (error as { status?: unknown }).status === 'number'
      ? (error as { status: number }).status
      : 500;
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : 'UNKNOWN_ERROR';

  return new AppError(message, code, statusCode, error);
}
