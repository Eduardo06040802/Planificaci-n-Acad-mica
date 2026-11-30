// ===== Cálculo de carga horaria (semanal vs. total, nunca mezcladas) =====
import type { Settings, Subject } from '../domain/types';

/** Horas SEMANALES: dato del plan (obligatorias) o ingresado por el usuario (electivas). null = sin dato. */
export function weeklyOf(s: Subject, _settings: Settings): number | null {
  return s.weeklyHours;
}
export function weeksOf(s: Subject, settings: Settings): number {
  return s.modality === 'A' ? settings.semanasAnual : settings.semanasCuatrimestral;
}
/** Horas TOTALES ESTIMADAS = semanales × semanas del período (configurable; el plan no informa horas totales). */
export function totalOf(s: Subject, settings: Settings): number | null {
  const w = weeklyOf(s, settings);
  return w == null ? null : w * weeksOf(s, settings);
}

export interface HourBucket { weekly: number; total: number; count: number; unknown: number }
export const emptyBucket = (): HourBucket => ({ weekly: 0, total: 0, count: 0, unknown: 0 });
export function addToBucket(b: HourBucket, s: Subject, settings: Settings) {
  b.count++;
  const w = weeklyOf(s, settings);
  if (w == null) { b.unknown++; return; }
  b.weekly += w;
  b.total += w * weeksOf(s, settings);
}
