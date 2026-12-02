export type WeatherErrorKind = 'network' | 'timeout' | 'http' | 'api' | 'validation';

export class WeatherApiError extends Error {
  override readonly name = 'WeatherApiError';
  constructor(
    readonly kind: WeatherErrorKind,
    message: string,
    readonly status?: number,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }

  /** Transient failures are worth retrying; client errors and bad data are not. */
  get retryable(): boolean {
    if (this.kind === 'network' || this.kind === 'timeout') return true;
    if (this.kind === 'http' && this.status !== undefined) {
      return this.status === 429 || this.status >= 500;
    }
    return false;
  }
}
