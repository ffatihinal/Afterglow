/**
 * Maps a sunset score to a sky gradient so the page itself previews the forecast.
 * Pure functions: easy to unit test and independent from React.
 */

interface Stop {
  at: number; // score 0–100
  colors: readonly [string, string, string]; // top → horizon
}

const STOPS: readonly Stop[] = [
  { at: 0, colors: ['#1c2331', '#2f3a4d', '#56647a'] },
  { at: 30, colors: ['#1f2a44', '#4a5b82', '#c0a48a'] },
  { at: 55, colors: ['#26305e', '#8a4f7d', '#f0a56b'] },
  { at: 80, colors: ['#2b1a5c', '#c2456b', '#ffb347'] },
  { at: 100, colors: ['#3a1366', '#e0436a', '#ffc65c'] },
];

const hex = (c: string): [number, number, number] => [
  parseInt(c.slice(1, 3), 16),
  parseInt(c.slice(3, 5), 16),
  parseInt(c.slice(5, 7), 16),
];

const mix = (a: string, b: string, t: number): string => {
  const [ar, ag, ab] = hex(a);
  const [br, bg, bb] = hex(b);
  const ch = (x: number, y: number) =>
    Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(ar, br)}${ch(ag, bg)}${ch(ab, bb)}`;
};

/** Three gradient colours (top → horizon) for a score; the input is clamped to 0–100. */
export function skyColors(score: number): [string, string, string] {
  const s = Math.min(100, Math.max(0, Number.isFinite(score) ? score : 0));
  const hi = STOPS.findIndex((st) => st.at >= s);
  const upper = STOPS[hi === -1 ? STOPS.length - 1 : hi] as Stop;
  const lower = STOPS[Math.max(0, hi - 1)] ?? upper;
  const t = upper.at === lower.at ? 0 : (s - lower.at) / (upper.at - lower.at);
  return [
    mix(lower.colors[0], upper.colors[0], t),
    mix(lower.colors[1], upper.colors[1], t),
    mix(lower.colors[2], upper.colors[2], t),
  ];
}

export function skyGradient(score: number): string {
  const [a, b, c] = skyColors(score);
  return `linear-gradient(180deg, ${a} 0%, ${b} 55%, ${c} 100%)`;
}
