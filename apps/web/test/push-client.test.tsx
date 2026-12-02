import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotifyPanel } from '@/components/NotifyPanel';
import { RatingPrompt } from '@/components/RatingPrompt';
import { messages } from '@/lib/i18n';
import {
  loadStoredSub,
  pushSupport,
  rateSunset,
  SUB_KEY,
  subscribeDevice,
  unsubscribeDevice,
  urlBase64ToUint8Array,
  webcalUrl,
} from '@/lib/push-client';

const TOKEN = 'M'.repeat(43);
const ICS = 'https://afterglow.test/api/cal/' + 'I'.repeat(43) + '.ics';
const place = {
  name: 'Moda',
  detail: 'İstanbul',
  lat: 40.98,
  lon: 29.03,
  timezone: 'Europe/Istanbul',
};
const input = { ...place, placeName: 'Moda', notifyHour: 12, threshold: 60, lang: 'tr' as const };

const pushSub = {
  toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } }),
  unsubscribe: vi.fn(() => Promise.resolve(true)),
};
const register = vi.fn(() =>
  Promise.resolve({
    pushManager: {
      subscribe: vi.fn(() => Promise.resolve(pushSub)),
      getSubscription: () => Promise.resolve(pushSub),
    },
  }),
);

function installBrowserPush(permission: NotificationPermission = 'granted') {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register,
      ready: Promise.resolve({}),
      getRegistration: () => register(),
    },
  });
  vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('Notification', { requestPermission: vi.fn(() => Promise.resolve(permission)) });
}

type Reply = { status: number; body?: unknown };
function mockApi(replies: Record<string, Reply | Reply[]>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const key = `${init?.method ?? 'GET'} ${url}`;
      const r = replies[key];
      const reply = Array.isArray(r) ? (r.shift() ?? { status: 500 }) : (r ?? { status: 500 });
      return Promise.resolve(
        new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
          status: reply.status,
        }),
      );
    }),
  );
  return calls;
}

/** Parses a recorded request body; fails the test clearly if it is not a JSON string. */
function jsonBody(call: { init: RequestInit | undefined } | undefined): Record<string, unknown> {
  const b = call?.init?.body;
  if (typeof b !== 'string') throw new Error('expected a JSON string body');
  return JSON.parse(b) as Record<string, unknown>;
}

const okSubscribe = {
  'GET /api/push/public-key': { status: 200, body: { publicKey: 'B'.repeat(87) } },
  'POST /api/subscriptions': {
    status: 201,
    body: { manageToken: TOKEN, icsToken: 'I'.repeat(43), icsUrl: ICS },
  },
};

beforeEach(() => {
  window.localStorage.clear();
  pushSub.unsubscribe.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('push-client', () => {
  it('detects support, and asks iPhone users to install to the Home Screen first', () => {
    expect(pushSupport()).toBe('unsupported');
    installBrowserPush();
    expect(pushSupport()).toBe('supported');
    expect(
      pushSupport(
        { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' } as Navigator,
        {} as Window,
      ),
    ).toBe('needs-install');
  });

  it('decodes base64url VAPID keys', () => {
    expect(Array.from(urlBase64ToUint8Array('AQID_-8'))).toEqual([1, 2, 3, 255, 239]);
  });

  it('subscribes: permission → service worker → push subscription → API, and stores the manage token', async () => {
    installBrowserPush();
    const calls = mockApi(okSubscribe);
    const stored = await subscribeDevice(input);
    expect(stored).toEqual({ manageToken: TOKEN, icsUrl: ICS, placeName: 'Moda' });
    expect(loadStoredSub()).toEqual(stored);
    const body = jsonBody(calls[1]);
    expect(body).toMatchObject({ consent: true, notifyHour: 12, threshold: 60, lang: 'tr' });
    expect(body).not.toHaveProperty('placeName'); // the place name never leaves the browser
  });

  it('denied permission stops before anything is sent to the server', async () => {
    installBrowserPush('denied');
    const calls = mockApi(okSubscribe);
    await expect(subscribeDevice(input)).rejects.toMatchObject({ code: 'denied' });
    expect(calls.map((c) => c.url)).toEqual(['/api/push/public-key']);
  });

  it.each([
    [429, undefined, 'rate_limited'],
    [503, { error: 'capacity' }, 'capacity'],
    [503, { error: 'not_configured' }, 'not_configured'],
    [500, undefined, 'failed'],
  ])(
    'server %i → %s, and the browser push subscription is rolled back',
    async (status, body, code) => {
      installBrowserPush();
      mockApi({ ...okSubscribe, 'POST /api/subscriptions': { status, body } });
      await expect(subscribeDevice(input)).rejects.toMatchObject({ code });
      expect(pushSub.unsubscribe).toHaveBeenCalled();
      expect(loadStoredSub()).toBeUndefined();
    },
  );

  it('unsubscribe deletes server data, the local token and the browser subscription', async () => {
    installBrowserPush();
    const calls = mockApi({ 'DELETE /api/subscriptions': { status: 204 } });
    window.localStorage.setItem(
      SUB_KEY,
      JSON.stringify({ manageToken: TOKEN, icsUrl: ICS, placeName: 'Moda' }),
    );
    await unsubscribeDevice({ manageToken: TOKEN, icsUrl: ICS, placeName: 'Moda' });
    expect((calls[0]?.init?.headers as Record<string, string>).authorization).toBe(
      `Bearer ${TOKEN}`,
    );
    expect(loadStoredSub()).toBeUndefined();
    expect(pushSub.unsubscribe).toHaveBeenCalled();
  });

  it.each([
    [201, 'ok'],
    [409, 'already'],
    [422, 'outside_window'],
    [500, 'failed'],
  ])('rating response %i → %s', async (status, expected) => {
    mockApi({ 'POST /api/ratings': { status } });
    expect(
      await rateSunset({ manageToken: TOKEN, icsUrl: ICS, placeName: 'x' }, '2026-12-02', 4),
    ).toBe(expected);
  });

  it('webcal links make phones offer "subscribe" instead of a download', () => {
    expect(webcalUrl('https://a.test/api/cal/x.ics')).toBe('webcal://a.test/api/cal/x.ics');
  });
});

describe('NotifyPanel', () => {
  it('requires explicit consent before alerts can be turned on', async () => {
    installBrowserPush();
    render(<NotifyPanel t={messages.tr} lang="tr" place={place} />);
    const button = await screen.findByRole('button', { name: 'Bildirimleri aç' });
    expect(button).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(button).toHaveProperty('disabled', false);
    expect(screen.getByRole('link', { name: 'Gizlilik' }).getAttribute('href')).toBe('/privacy');
  });

  it('turns alerts on and then shows the calendar link and the off switch', async () => {
    installBrowserPush();
    mockApi(okSubscribe);
    render(<NotifyPanel t={messages.en} lang="en" place={place} />);
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Turn on alerts' }));
    await waitFor(() => {
      expect(screen.getByText(/Alerts are on for Moda/)).toBeTruthy();
    });
    expect(screen.getByRole('link', { name: /calendar/ }).getAttribute('href')).toMatch(/^webcal:/);
    expect(screen.getByRole('button', { name: 'Turn off alerts' })).toBeTruthy();
  });

  it('shows a clear message when the browser blocks notifications', async () => {
    installBrowserPush('denied');
    mockApi(okSubscribe);
    render(<NotifyPanel t={messages.en} lang="en" place={place} />);
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Turn on alerts' }));
    expect((await screen.findByRole('alert')).textContent).toBe(messages.en.notifyErrors.denied);
  });

  it('explains the Home Screen requirement on iPhone instead of offering a broken button', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
    });
    render(<NotifyPanel t={messages.en} lang="en" place={place} />);
    expect(await screen.findByText(messages.en.needsInstall)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    Reflect.deleteProperty(navigator, 'userAgent');
  });

  it('forgets a subscription the server no longer knows (e.g. deleted after a dead endpoint)', async () => {
    installBrowserPush();
    mockApi({ 'GET /api/subscriptions': { status: 404 } });
    window.localStorage.setItem(
      SUB_KEY,
      JSON.stringify({ manageToken: TOKEN, icsUrl: ICS, placeName: 'Moda' }),
    );
    render(<NotifyPanel t={messages.en} lang="en" place={place} />);
    expect(await screen.findByRole('button', { name: 'Turn on alerts' })).toBeTruthy();
    expect(loadStoredSub()).toBeUndefined();
  });
});

describe('RatingPrompt', () => {
  const sub = { manageToken: TOKEN, icsUrl: ICS, placeName: 'Moda' };
  const sunsetIso = '2026-12-02T14:38:00Z';
  const at = (iso: string) => new Date(iso);

  it.each([
    ['2 h before sunset', '2026-12-02T12:30:00Z', false],
    ['30 min before sunset', '2026-12-02T14:08:00Z', true],
    ['the next morning', '2026-12-03T08:00:00Z', true],
    ['25 h after sunset', '2026-12-03T15:40:00Z', false],
  ])('is shown only in the rating window: %s', (_n, now, shown) => {
    render(
      <RatingPrompt
        t={messages.en}
        sub={sub}
        date="2026-12-02"
        sunsetIso={sunsetIso}
        now={at(now)}
      />,
    );
    expect(screen.queryByText(messages.en.rateQuestion) !== null).toBe(shown);
  });

  it('sends the rating and thanks the user', async () => {
    const calls = mockApi({ 'POST /api/ratings': { status: 201 } });
    render(
      <RatingPrompt
        t={messages.en}
        sub={sub}
        date="2026-12-02"
        sunsetIso={sunsetIso}
        now={at('2026-12-02T15:00:00Z')}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '4 out of 5' }));
    expect(await screen.findByText(/Thank you/)).toBeTruthy();
    expect(jsonBody(calls[0])).toEqual({ date: '2026-12-02', rating: 4 });
  });
});
