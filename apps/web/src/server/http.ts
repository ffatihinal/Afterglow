import 'server-only';
import { NextResponse } from 'next/server';

/** Responses carrying tokens or personal settings must never be cached anywhere. */
const NO_STORE = { 'Cache-Control': 'no-store' };

export function jsonNoStore(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export function fail(status: number, error: string, extraHeaders: Record<string, string> = {}) {
  return jsonNoStore({ error }, status, extraHeaders);
}

export function noContent() {
  return new NextResponse(null, { status: 204, headers: NO_STORE });
}

export type BodyResult = { ok: true; value: unknown } | { ok: false; response: NextResponse };

/**
 * Reads a JSON body with a hard size limit (threat model T8). The declared Content-Length is
 * checked first, then the actual size, because the header can lie or be missing.
 */
export async function readJsonBody(request: Request, maxBytes = 4096): Promise<BodyResult> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > maxBytes) return { ok: false, response: fail(413, 'too_large') };
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes)
    return { ok: false, response: fail(413, 'too_large') };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: fail(400, 'invalid_json') };
  }
}
