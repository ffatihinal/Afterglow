/**
 * Minimal iCalendar (RFC 5545) writer for the private "good sunset evenings" feed.
 * Two details that calendar apps are strict about:
 *  - TEXT values must escape backslash, semicolon, comma and newlines (§3.3.11);
 *  - lines longer than 75 octets must be folded with CRLF + a single space (§3.1),
 *    without splitting a multi-byte UTF-8 character (we use emoji and Turkish letters).
 */

export interface IcsEvent {
  uid: string;
  start: Date;
  end: Date;
  summary: string;
  description: string;
}

export function escapeText(s: string): string {
  const BACKSLASH = String.fromCharCode(92);
  return s
    .replace(/\\/g, BACKSLASH + BACKSLASH)
    .replace(/;/g, BACKSLASH + ';')
    .replace(/,/g, BACKSLASH + ',')
    .replace(/\r?\n/g, BACKSLASH + 'n');
}

/** Folds one content line to ≤ 75 octets per physical line, never splitting a code point. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + n > limit) {
      out.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += n;
  }
  out.push(current);
  return out.join('\r\n ');
}

/** 20261202T143800Z */
export function icsDate(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

export function buildCalendar(opts: {
  name: string;
  events: readonly IcsEvent[];
  now: Date;
}): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Afterglow//Sunset forecast//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(opts.name)}`,
    // Hints for how often subscribed calendars should refresh (Google may still be slower).
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];
  for (const e of opts.events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(e.uid)}`,
      `DTSTAMP:${icsDate(opts.now)}`,
      `DTSTART:${icsDate(e.start)}`,
      `DTEND:${icsDate(e.end)}`,
      `SUMMARY:${escapeText(e.summary)}`,
      `DESCRIPTION:${escapeText(e.description)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
