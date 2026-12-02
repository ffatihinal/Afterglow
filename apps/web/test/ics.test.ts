import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildCalendar, escapeText, foldLine, icsDate } from '@/server/ics';

const octets = (s: string) => new TextEncoder().encode(s).length;
const unfold = (s: string) => s.replace(/\r\n /g, '');

// Written with character codes on purpose: an earlier version wrote the expected value with
// the same (broken) backslash literal as the code, so code and test were wrong together (S-36).
const BS = 92;
const codes = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

/** Reference decoder for RFC 5545 TEXT, written independently of the encoder. */
function unescapeText(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) !== BS) {
      out += s.charAt(i);
      continue;
    }
    const next = s[++i];
    out += next === 'n' || next === 'N' ? '\n' : (next ?? '');
  }
  return out;
}

describe('escapeText', () => {
  it.each([
    [';', [BS, 59]],
    [',', [BS, 44]],
    [String.fromCharCode(BS), [BS, BS]],
    ['\n', [BS, 110]],
    ['\r\n', [BS, 110]],
    ['plain', codes('plain')],
  ])('escapes %j as char codes %j', (input, expected) => {
    expect(codes(escapeText(input))).toEqual(expected);
  });

  it('property: decoding the escaped text gives back the original (newlines normalised)', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', maxLength: 200 }), (s) => {
        expect(unescapeText(escapeText(s))).toBe(s.replace(/\r\n/g, '\n'));
      }),
    );
  });

  it('property: no unescaped ; or , survives (they would split the value in calendar apps)', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (s) => {
        const e = escapeText(s);
        for (let i = 0; i < e.length; i++) {
          if (e[i] === ';' || e[i] === ',') {
            let slashes = 0;
            for (let j = i - 1; j >= 0 && e.charCodeAt(j) === BS; j--) slashes++;
            expect(slashes % 2).toBe(1);
          }
        }
      }),
    );
  });
});

describe('foldLine', () => {
  it('leaves short lines alone', () => {
    expect(foldLine('SUMMARY:hi')).toBe('SUMMARY:hi');
  });
  it('property: every physical line is ≤ 75 octets and unfolding restores the input', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', maxLength: 400 }), (s) => {
        const line = `DESCRIPTION:${s}`;
        const folded = foldLine(line);
        for (const physical of folded.split('\r\n'))
          expect(octets(physical)).toBeLessThanOrEqual(75);
        expect(unfold(folded)).toBe(line);
      }),
    );
  });
  it('never splits a multi-byte character (emoji, Turkish letters)', () => {
    const folded = foldLine(`SUMMARY:${'🌅ğüşİ'.repeat(30)}`);
    for (const physical of folded.split('\r\n')) {
      expect(physical).not.toMatch(/\uFFFD/);
      expect(
        new TextDecoder('utf-8', { fatal: true }).decode(new TextEncoder().encode(physical)),
      ).toBe(physical);
    }
  });
});

describe('buildCalendar', () => {
  const now = new Date('2026-12-02T09:00:00Z');
  const cal = buildCalendar({
    name: 'Afterglow',
    now,
    events: [
      {
        uid: '2026-12-02-abc@afterglow',
        start: new Date('2026-12-02T13:55:00Z'),
        end: new Date('2026-12-02T15:08:00Z'),
        summary: '🌅 Gün batımı 78/100 — Muhteşem',
        description: 'Batı ufku açık, tepede ince bulut; batımdan sonra 20 dk bekle',
      },
    ],
  });

  it('is a well-formed VCALENDAR with CRLF line endings', () => {
    expect(cal.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(cal.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(cal.replace(/\r\n/g, '')).not.toMatch(/\n/);
  });
  it('writes UTC timestamps and escaped text', () => {
    const u = unfold(cal);
    expect(u).toContain('DTSTART:20261202T135500Z');
    expect(u).toContain('DTEND:20261202T150800Z');
    expect(u).toContain('DTSTAMP:20261202T090000Z');
    const description = u.split('\r\n').find((l) => l.startsWith('DESCRIPTION:')) ?? '';
    expect(unescapeText(description.slice('DESCRIPTION:'.length))).toBe(
      'Batı ufku açık, tepede ince bulut; batımdan sonra 20 dk bekle',
    );
    expect(codes(description)).toContain(BS); // the comma and semicolon really are escaped
  });
  it('T4: carries no location of any kind', () => {
    expect(cal).not.toMatch(/LOCATION|GEO:/);
  });
  it('an empty feed is still a valid calendar', () => {
    const empty = buildCalendar({ name: 'Afterglow', now, events: [] });
    expect(empty).not.toContain('BEGIN:VEVENT');
    expect(empty).toContain('END:VCALENDAR');
  });
  it('formats dates in basic UTC form', () => {
    expect(icsDate(new Date('2026-01-05T07:08:09.123Z'))).toBe('20260105T070809Z');
  });
});
