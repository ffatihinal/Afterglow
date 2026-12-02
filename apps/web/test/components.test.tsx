import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocationSearch } from '@/components/LocationSearch';
import { ScoreCard } from '@/components/ScoreCard';
import type { ForecastDto } from '@/lib/api';
import { messages } from '@/lib/i18n';

afterEach(cleanup);

const forecast: ForecastDto = {
  date: '2026-12-02',
  sunsetIso: '2026-12-02T14:38:00.000Z',
  azimuthDeg: 241,
  goldenHourIso: '2026-12-02T13:55:00.000Z',
  civilDuskIso: '2026-12-02T15:08:00.000Z',
  score: 82,
  label: 'spectacular',
  confidence: 0.9,
  reasons: [
    { code: 'light_path_clear', effect: 'positive' },
    { code: 'raining', effect: 'negative' },
  ],
  factors: {
    lightPath: 0.9,
    blockage: 0.05,
    canvas: 1,
    coverage: 0.5,
    overhead: 0.1,
    clarity: 0.8,
    precip: 0.75,
    precipState: 'dry',
    highCloud: 0.3,
  },
  points: [],
  warnings: [],
};

describe('ScoreCard', () => {
  const renderCard = (lang: 'en' | 'tr') =>
    render(
      <ScoreCard
        forecast={forecast}
        t={messages[lang]}
        lang={lang}
        timezone="Europe/Istanbul"
        placeName="İstanbul"
        dayLabel="Today"
      />,
    );

  it('shows score, label, local sunset time and translated reasons (EN)', () => {
    renderCard('en');
    expect(screen.getByText('82')).toBeTruthy();
    expect(screen.getByText('Spectacular')).toBeTruthy();
    expect(screen.getByText('Sunset 17:38')).toBeTruthy();
    expect(screen.getByText(messages.en.reasons.light_path_clear)).toBeTruthy();
    expect(screen.getByText(messages.en.reasons.raining)).toBeTruthy();
  });

  it('renders in Turkish', () => {
    renderCard('tr');
    expect(screen.getByText('Muhteşem')).toBeTruthy();
    expect(screen.getByText(messages.tr.reasons.raining)).toBeTruthy();
  });

  it('exposes every factor as an accessible meter with a value', () => {
    renderCard('en');
    const meters = screen.getAllByRole('meter');
    expect(meters).toHaveLength(5);
    const wb = screen.getByRole('meter', { name: 'Western horizon' });
    expect(wb.getAttribute('aria-valuenow')).toBe('90');
    // "Clear overhead" is the inverse of the overhead penalty (1 − 0.1)
    expect(
      screen.getByRole('meter', { name: 'Clear overhead' }).getAttribute('aria-valuenow'),
    ).toBe('90');
  });

  it('never conveys good/bad by colour alone (icons are present, hidden from AT)', () => {
    const { container } = renderCard('en');
    const icons = Array.from(container.querySelectorAll('.reason span')).map((s) => s.textContent);
    expect(icons).toEqual(['✓', '✗']);
  });
});

describe('LocationSearch', () => {
  const places = [
    { name: 'Kadıköy', detail: 'İstanbul', lat: 40.99, lon: 29.03, timezone: 'Europe/Istanbul' },
    { name: 'Kadirli', detail: 'Osmaniye', lat: 37.37, lon: 36.1, timezone: 'Europe/Istanbul' },
  ];

  it('searches (debounced), lists options and selects one with the keyboard', async () => {
    const search = vi
      .spyOn(await import('@/lib/geocode'), 'searchPlaces')
      .mockResolvedValue(places);
    const onSelect = vi.fn();
    render(<LocationSearch t={messages.en} lang="en" onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: 'Search location' });

    fireEvent.change(input, { target: { value: 'Kad' } });
    await waitFor(() => {
      expect(screen.getAllByRole('option')).toHaveLength(2);
    });
    expect(search).toHaveBeenCalledTimes(1); // one call for the settled value

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(places[1]);
  });

  it('shows "no results" and stays quiet for short queries', async () => {
    const search = vi.spyOn(await import('@/lib/geocode'), 'searchPlaces').mockResolvedValue([]);
    render(<LocationSearch t={messages.en} lang="en" onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'k' } });
    await new Promise((r) => setTimeout(r, 400));
    expect(search).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'zzzz' } });
    await waitFor(() => {
      expect(screen.getByText(messages.en.noResults)).toBeTruthy();
    });
  });

  it('never uses typed text as a location: Enter without picking does nothing', async () => {
    vi.spyOn(await import('@/lib/geocode'), 'searchPlaces').mockResolvedValue(places);
    const onSelect = vi.fn();
    render(<LocationSearch t={messages.en} lang="en" onSelect={onSelect} />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Kadikoyy' } }); // typo
    fireEvent.keyDown(input, { key: 'Enter' }); // before results arrive
    await waitFor(() => {
      expect(screen.getAllByRole('option')).toHaveLength(2);
    });
    fireEvent.keyDown(input, { key: 'Enter' }); // results shown, nothing highlighted
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('offers no GPS / "use my location" control and explains how to choose', () => {
    render(<LocationSearch t={messages.en} lang="en" onSelect={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
    const input = screen.getByRole('combobox');
    const hint = document.getElementById(input.getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toBe(messages.en.searchHint);
  });

  it('closes the list on Escape', async () => {
    vi.spyOn(await import('@/lib/geocode'), 'searchPlaces').mockResolvedValue(places);
    render(<LocationSearch t={messages.en} lang="en" onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Kad' } });
    await waitFor(() => {
      expect(screen.getByRole('listbox')).toBeTruthy();
    });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
