import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

/** A deterministic forecast so the tests never depend on live weather. */
const forecast = (date: string, score = 82) => ({
  date,
  sunsetIso: `${date}T14:38:00.000Z`,
  azimuthDeg: 241,
  goldenHourIso: `${date}T13:55:00.000Z`,
  civilDuskIso: `${date}T15:08:00.000Z`,
  score,
  label: score >= 75 ? 'spectacular' : 'dull',
  confidence: 0.9,
  reasons: [
    { code: 'light_path_clear', effect: 'positive' },
    { code: 'canvas_ideal', effect: 'positive' },
    { code: 'afterglow_likely', effect: 'positive' },
  ],
  factors: {
    lightPath: 0.9,
    blockage: 0.05,
    canvas: 1,
    coverage: 0.5,
    overhead: 0.05,
    clarity: 0.85,
    precip: 0.75,
    precipState: 'dry',
    highCloud: 0.3,
  },
  points: [0, 25, 50, 100, 200, 300].map((km, i) => ({
    lat: 41 - i * 0.3,
    lon: 29 - i * 0.6,
    distanceKm: km,
    cloudLow: 10,
    cloudMid: 30,
    cloudHigh: 40,
  })),
  warnings: [],
});

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** `state.failing = true` makes every forecast request return a 502 until it is set back. */
async function mockNetwork(page: Page, state: { failing: boolean } = { failing: false }) {
  const requests: string[] = [];
  await page.route('**/api/forecast**', (route) => {
    const url = new URL(route.request().url());
    requests.push(url.search);
    if (state.failing) {
      return json(route, { error: 'upstream', message: 'down' }, 502);
    }
    return json(route, forecast(url.searchParams.get('date') ?? '2026-12-02'));
  });
  await page.route('**/api/geocode**', (route) =>
    json(route, {
      places: [
        {
          name: 'Kadıköy',
          detail: 'İstanbul, Türkiye',
          lat: 40.99,
          lon: 29.03,
          timezone: 'Europe/Istanbul',
        },
        {
          name: 'Kadirli',
          detail: 'Osmaniye, Türkiye',
          lat: 37.37,
          lon: 36.1,
          timezone: 'Europe/Istanbul',
        },
      ],
    }),
  );
  // Keep the suite hermetic: no live map tiles. MapLibre still creates its canvas.
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort());
  return requests;
}

test('shows the score, reasons, factors, map and a 7-day strip', async ({ page }) => {
  await mockNetwork(page);
  await page.goto('/');
  await expect(page.locator('.score-number')).toHaveText('82');
  await expect(page.locator('.score-label')).toHaveText('Spectacular');
  await expect(page.getByText('The western horizon is clear', { exact: false })).toBeVisible();
  await expect(page.getByRole('meter')).toHaveCount(5);
  await expect(page.locator('.maplibregl-canvas')).toHaveCount(1);
  await expect(page.locator('.week button')).toHaveCount(7);
});

test('language switch translates the page and is remembered after reload', async ({ page }) => {
  await mockNetwork(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'TR' }).click();
  await expect(page.locator('.score-label')).toHaveText('Muhteşem');
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
  await page.reload();
  await expect(page.locator('.score-label')).toHaveText('Muhteşem');
});

test('searching a place and choosing it reloads the forecast for those coordinates', async ({
  page,
}) => {
  const requests = await mockNetwork(page);
  await page.goto('/');
  await expect(page.locator('.score-number')).toBeVisible();
  await page.getByRole('combobox', { name: 'Search location' }).fill('Kadıköy');
  await page.getByRole('option', { name: /Kadıköy/ }).click();
  await expect
    .poll(() => requests.some((r) => r.includes('lat=40.99') && r.includes('lon=29.03')))
    .toBe(true);
  await expect(page.getByText('Kadıköy · Today')).toBeVisible();
});

test('picking another day in the strip updates the date', async ({ page }) => {
  const requests = await mockNetwork(page);
  await page.goto('/');
  await expect(page.locator('.score-number')).toBeVisible();
  const third = page.locator('.week button').nth(2);
  await third.click();
  await expect(third).toHaveAttribute('aria-pressed', 'true');
  const dates = new Set(requests.map((r) => new URLSearchParams(r).get('date')));
  expect(dates.size).toBeGreaterThanOrEqual(3);
});

test('an upstream failure shows an alert and Retry recovers', async ({ page }) => {
  const state = { failing: true };
  await mockNetwork(page, state);
  await page.goto('/');
  // Next.js also renders a hidden role=alert route announcer, so target ours by its text.
  const alert = page.getByRole('alert').filter({ hasText: 'weather provider is not responding' });
  await expect(alert).toBeVisible();
  state.failing = false;
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.score-number')).toHaveText('82');
});

test('is fully usable by keyboard: search, arrows, enter', async ({ page }) => {
  await mockNetwork(page);
  await page.goto('/');
  await expect(page.locator('.score-number')).toBeVisible();
  await page.getByRole('combobox', { name: 'Search location' }).focus();
  await page.keyboard.type('Kadı');
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Kadıköy · Today')).toBeVisible();
});

test('has no serious or critical accessibility violations (axe, WCAG 2.1 AA)', async ({ page }) => {
  await mockNetwork(page);
  await page.goto('/');
  await expect(page.locator('.score-number')).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`)).toEqual([]);
});

test('sets security headers including CSP', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toContain("object-src 'none'");
  // Place search goes through our proxy; the browser may not call the geocoder directly.
  expect(h['content-security-policy']).not.toContain('geocoding-api.open-meteo.com');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-frame-options']).toBe('DENY');
  // GPS is not used at all (privacy): the browser must refuse geolocation even if code asked.
  expect(h['permissions-policy']).toContain('geolocation=()');
});

test('alerts panel: consent is required and the privacy notice is one click away', async ({
  page,
}) => {
  await mockNetwork(page);
  await page.goto('/');
  const panel = page.getByRole('region', { name: /Notify me/ });
  await expect(panel).toBeVisible();
  const turnOn = panel.getByRole('button', { name: 'Turn on alerts' });
  await expect(turnOn).toBeDisabled();
  await panel.getByRole('checkbox').check();
  await expect(turnOn).toBeEnabled();
  await panel.getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { name: 'Gizlilik', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
});

test('privacy page has no serious or critical accessibility violations', async ({ page }) => {
  await page.goto('/privacy');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(bad.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`)).toEqual([]);
});

test('PWA files are served: manifest, icons and the service worker', async ({ request }) => {
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  const m = (await manifest.json()) as { icons: { src: string }[]; display: string };
  expect(m.display).toBe('standalone');
  for (const icon of m.icons) {
    const res = await request.get(icon.src);
    expect(res.headers()['content-type']).toBe('image/png');
  }
  const sw = await request.get('/sw.js');
  expect(sw.headers()['content-type']).toContain('javascript');
  expect(await sw.text()).toContain("addEventListener('push'");
});

test('Phase 3 API routes answer 503 (not 500) when the server is not configured', async ({
  request,
}) => {
  // The E2E server runs without Supabase/VAPID secrets: features must degrade, not crash.
  expect((await request.get('/api/push/public-key')).status()).toBe(503);
  expect((await request.post('/api/cron')).status()).toBe(503);
  expect((await request.get('/api/subscriptions')).status()).toBe(503);
});
