/** Shapes returned by /api/forecast. Kept separate from core types so the wire format is explicit. */
import type { ScoreLabel, Reason, FactorBreakdown } from '@afterglow/core';
import type { MapPoint } from './points';

export interface ForecastDto {
  date: string;
  sunsetIso: string;
  azimuthDeg: number;
  goldenHourIso: string;
  civilDuskIso: string;
  score: number;
  label: ScoreLabel;
  confidence: number;
  reasons: readonly Reason[];
  factors: FactorBreakdown;
  points: readonly MapPoint[];
  warnings: readonly string[];
}

export interface ApiError {
  error: string;
  message: string;
}
