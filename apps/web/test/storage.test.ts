import { afterEach, describe, expect, it, vi } from 'vitest';
import { langSchema, placeSchema, readJson, writeJson } from '@/lib/storage';

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('localStorage helpers', () => {
  it('round-trips valid data', () => {
    const place = { name: 'X', detail: '', lat: 1, lon: 2, timezone: 'UTC' };
    writeJson('p', place);
    expect(readJson('p', placeSchema)).toEqual(place);
  });
  it('returns undefined for missing keys', () => {
    expect(readJson('nope', langSchema)).toBeUndefined();
  });
  it.each([['not json {'], ['"fr"'], ['{"lat": 999}'], ['null']])(
    'ignores corrupt value %s',
    (raw) => {
      window.localStorage.setItem('k', raw);
      expect(readJson('k', langSchema)).toBeUndefined();
      expect(readJson('k', placeSchema)).toBeUndefined();
    },
  );
  it('survives storage that throws (private mode / blocked)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(readJson('k', langSchema)).toBeUndefined();
    expect(() => {
      writeJson('k', 'tr');
    }).not.toThrow();
  });
});
