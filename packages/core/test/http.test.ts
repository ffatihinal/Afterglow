import { describe, expect, it, vi } from 'vitest';
import { getJson, WeatherApiError } from '../src/index.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const noSleep = { sleep: () => Promise.resolve(), random: () => 0.5 };

describe('getJson', () => {
  it('returns parsed JSON on success', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ ok: 1 }));
    await expect(getJson('u', { fetch, ...noSleep })).resolves.toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retries transient failures (network, 503, 429) with exponential backoff', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('socket hang up'))
      .mockResolvedValueOnce(json({ reason: 'busy' }, 503))
      .mockResolvedValueOnce(json({}, 429))
      .mockResolvedValueOnce(json({ ok: 2 }));
    const sleep = vi.fn(() => Promise.resolve());
    await expect(
      getJson('u', { fetch, sleep, random: () => 1, baseDelayMs: 100 }),
    ).resolves.toEqual({
      ok: 2,
    });
    expect(sleep.mock.calls.map((c: unknown[]) => c[0])).toEqual([100, 200, 400]);
  });

  it('gives up after the retry budget and reports the last error', async () => {
    // A Response body is a one-shot stream, so each attempt needs a fresh object.
    const fetch = vi.fn(() => Promise.resolve(json({ reason: 'down' }, 502)));
    const err = await getJson('u', { fetch, retries: 2, ...noSleep }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WeatherApiError);
    expect(err).toMatchObject({ kind: 'http', status: 502, message: 'HTTP 502 down' });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('does not retry client errors', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ error: true, reason: 'bad latitude' }, 400));
    await expect(getJson('u', { fetch, ...noSleep })).rejects.toMatchObject({ status: 400 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('aborts slow requests with a timeout error', async () => {
    const fetch = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        }),
    );
    await expect(
      getJson('u', {
        fetch: fetch as unknown as typeof globalThis.fetch,
        timeoutMs: 5,
        retries: 0,
      }),
    ).rejects.toMatchObject({ kind: 'timeout' });
  });

  it('reports invalid JSON as a validation error (not retried)', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }));
    await expect(getJson('u', { fetch, ...noSleep })).rejects.toMatchObject({ kind: 'validation' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('treats non-JSON 5xx pages as retryable HTTP errors', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response('Bad gateway', { status: 502 })));
    await expect(getJson('u', { fetch, retries: 1, ...noSleep })).rejects.toMatchObject({
      kind: 'http',
      status: 502,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('WeatherApiError.retryable', () => {
  it.each([
    ['network', undefined, true],
    ['timeout', undefined, true],
    ['http', 500, true],
    ['http', 429, true],
    ['http', 404, false],
    ['http', undefined, false],
    ['validation', undefined, false],
    ['api', undefined, false],
  ] as const)('%s %s → %s', (kind, status, expected) => {
    expect(new WeatherApiError(kind, 'x', status).retryable).toBe(expected);
  });
});
