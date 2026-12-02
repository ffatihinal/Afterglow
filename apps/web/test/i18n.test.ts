import { describe, expect, it } from 'vitest';
import { confidenceBucket, detectLang, LANGS, messages } from '@/lib/i18n';

describe('messages', () => {
  it('every language has non-empty text for every key (no missing translations)', () => {
    const walk = (o: unknown, path: string, out: string[]) => {
      if (typeof o === 'string') {
        if (o.trim() === '') out.push(`${path} is empty`);
      } else if (typeof o === 'function') {
        const v = (o as (...a: unknown[]) => unknown)(1, '12:00');
        if (typeof v !== 'string' || v === '') out.push(`${path}() returned nothing`);
      } else if (o && typeof o === 'object') {
        for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`, out);
      }
    };
    for (const l of LANGS) {
      const problems: string[] = [];
      walk(messages[l], l, problems);
      expect(problems).toEqual([]);
    }
  });

  it('both languages define exactly the same keys', () => {
    const keys = (o: unknown, p = ''): string[] =>
      o && typeof o === 'object'
        ? Object.entries(o).flatMap(([k, v]) => keys(v, `${p}.${k}`))
        : [p];
    expect(keys(messages.tr)).toEqual(keys(messages.en));
  });

  it('time and score formatters interpolate their argument', () => {
    expect(messages.en.sunsetAt('17:38')).toContain('17:38');
    expect(messages.tr.scoreOutOf(70)).toContain('70');
  });
});

describe('confidenceBucket / detectLang', () => {
  it.each([
    [1, 'high'],
    [0.75, 'high'],
    [0.74, 'medium'],
    [0.45, 'medium'],
    [0.44, 'low'],
    [0, 'low'],
  ] as const)('%s → %s', (c, b) => {
    expect(confidenceBucket(c)).toBe(b);
  });
  it('detects Turkish browsers and defaults to English', () => {
    expect(detectLang('tr-TR')).toBe('tr');
    expect(detectLang('TR')).toBe('tr');
    expect(detectLang('en-US')).toBe('en');
    expect(detectLang(undefined)).toBe('en');
  });
});
