import { WeatherApiError } from './errors.js';

/**
 * The minimal slice of `fetch` we depend on. Depending on a narrow interface instead of
 * the full global makes the client trivial to fake in tests (dependency injection).
 */
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface HttpOptions {
  /** Injected for tests; defaults to global fetch. */
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
  /** Number of retries AFTER the first attempt. */
  readonly retries?: number;
  readonly baseDelayMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly random?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * GET a URL and parse JSON, with a per-attempt timeout and exponential backoff
 * with "full jitter" on transient failures (network errors, timeouts, 429, 5xx).
 *
 *   delay_n = random(0, base · 2^n)
 *
 * Jitter spreads retries out so many clients failing together don't retry in lockstep.
 */
export async function getJson(url: string, opts: HttpOptions = {}): Promise<unknown> {
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const retries = opts.retries ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 500;
  const sleep = opts.sleep ?? defaultSleep;
  const random = opts.random ?? Math.random;

  let lastError: WeatherApiError | undefined;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(random() * baseDelayMs * 2 ** (attempt - 1));
    try {
      return await attemptOnce(doFetch, url, timeoutMs);
    } catch (err) {
      /* c8 ignore next -- attemptOnce only throws WeatherApiError */
      if (!(err instanceof WeatherApiError)) throw err;
      lastError = err;
      if (!err.retryable) throw err;
    }
  }
  throw lastError ?? new WeatherApiError('network', 'request failed');
}

async function attemptOnce(doFetch: FetchLike, url: string, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  let res: Response;
  try {
    res = await doFetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
  } catch (cause) {
    const timedOut = controller.signal.aborted;
    throw new WeatherApiError(
      timedOut ? 'timeout' : 'network',
      timedOut ? `timed out after ${timeoutMs} ms` : 'network error',
      undefined,
      { cause },
    );
  } finally {
    clearTimeout(timer);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch (cause) {
    throw new WeatherApiError(
      res.ok ? 'validation' : 'http',
      `invalid JSON (HTTP ${res.status})`,
      res.status,
      { cause },
    );
  }
  if (!res.ok) {
    const reason =
      typeof body === 'object' && body !== null && 'reason' in body ? String(body.reason) : '';
    throw new WeatherApiError('http', `HTTP ${res.status} ${reason}`.trim(), res.status);
  }
  return body;
}
