// ===== Datos académicos PERSONALES (separados del plan oficial) =====
import type { PersonalData, Plan, Settings, Status, SubjectState } from '../domain/types';
import { STATUS_ORDER } from '../domain/types';
import type { Analysis } from '../engine/analyze';

export const SCHEMA = 1;
export const BACKUP_APP = 'plan-academico-isi';

export const defaultSettings = (): Settings => ({
  theme: 'system',
  contarCursandoComoPendiente: true,
  umbralAlerta: 32,
  umbralExcepcion: 30,
  unidadExcepcion: 'semanal',
  semanasAnual: 32,
  semanasCuatrimestral: 16,
  diasAlertaVencimiento: 90,
});

export const emptyPersonal = (plan: Plan): PersonalData => ({
  schema: SCHEMA, planId: plan.id, updatedAt: new Date().toISOString(), isDemo: false,
  states: {}, settings: defaultSettings(), electiveSelection: [], scenarios: [], periods: [], snapshots: [], exceptionChecks: [],
});

const num = (v: unknown, d: number, min = 0, max = 1e6) => (typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const isDate = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/** Valida y normaliza datos personales (importación, migración, lectura de almacenamiento). */
export function sanitize(raw: any, plan: Plan): { data: PersonalData; warnings: string[] } {
  const warnings: string[] = [];
  const base = emptyPersonal(plan);
  if (!raw || typeof raw !== 'object') return { data: base, warnings: ['Datos vacíos o inválidos.'] };
  const ids = new Set(plan.subjects.map((s) => s.id));
  const states: Record<string, SubjectState> = {};
  let dropped = 0;
  for (const [id, x] of Object.entries<any>(raw.states ?? {})) {
    if (!ids.has(id) || !x || typeof x !== 'object') { dropped++; continue; }
    const status: Status = STATUS_ORDER.includes(x.status) ? x.status : 'no_cursada';
    if (!STATUS_ORDER.includes(x.status)) warnings.push(`Estado inválido en materia ${id}: se asumió "No cursada".`);
    const nota = typeof x.nota === 'number' && x.nota >= 0 && x.nota <= 10 ? x.nota : null;
    states[id] = {
      status, nota,
      fechaAprobacion: isDate(x.fechaAprobacion), fechaRegularizacion: isDate(x.fechaRegularizacion),
      vencimientoRegularidad: isDate(x.vencimientoRegularidad),
      anioCursada: typeof x.anioCursada === 'number' ? Math.round(x.anioCursada) : null,
      obs: str(x.obs)?.slice(0, 2000), statusChangedAt: str(x.statusChangedAt),
    };
  }
  if (dropped) warnings.push(`${dropped} materia(s) de la copia no existen en el Plan 2023 y se ignoraron.`);
  const ds = defaultSettings();
  const rs = raw.settings ?? {};
  const settings: Settings = {
    theme: ['light', 'dark', 'system'].includes(rs.theme) ? rs.theme : ds.theme,
    contarCursandoComoPendiente: bool(rs.contarCursandoComoPendiente, ds.contarCursandoComoPendiente),
    umbralAlerta: num(rs.umbralAlerta, ds.umbralAlerta, 0, 10000),
    umbralExcepcion: num(rs.umbralExcepcion, ds.umbralExcepcion, 0, 10000),
    unidadExcepcion: rs.unidadExcepcion === 'total' ? 'total' : 'semanal',
    semanasAnual: num(rs.semanasAnual, ds.semanasAnual, 1, 60),
    semanasCuatrimestral: num(rs.semanasCuatrimestral, ds.semanasCuatrimestral, 1, 40),
    diasAlertaVencimiento: num(rs.diasAlertaVencimiento, ds.diasAlertaVencimiento, 0, 3650),
  };
  const okId = (x: any) => typeof x === 'string' && ids.has(x);
  const outcomes = ['cursando', 'regular', 'aprobada'];
  const data: PersonalData = {
    schema: SCHEMA, planId: plan.id, updatedAt: str(raw.updatedAt) ?? base.updatedAt, isDemo: bool(raw.isDemo, false),
    states, settings,
    electiveSelection: Array.isArray(raw.electiveSelection) ? raw.electiveSelection.filter(okId) : [],
    scenarios: Array.isArray(raw.scenarios) ? raw.scenarios.filter((s: any) => s && typeof s.name === 'string' && Array.isArray(s.items)).map((s: any) => ({
      id: str(s.id) ?? `sc-${Math.random().toString(36).slice(2)}`, name: s.name.slice(0, 80), createdAt: str(s.createdAt) ?? base.updatedAt,
      items: s.items.filter((i: any) => okId(i?.id) && outcomes.includes(i?.outcome)).map((i: any) => ({ id: i.id, outcome: i.outcome })),
    })) : [],
    periods: Array.isArray(raw.periods) ? raw.periods.filter((p: any) => p && Number.isFinite(p.year) && ['F', 'V', '1C', '2C', 'A'].includes(p.term)).map((p: any) => ({
      id: str(p.id) ?? `p-${Math.random().toString(36).slice(2)}`, year: Math.round(p.year), term: p.term, estimated: !!p.estimated,
      items: Array.isArray(p.items) ? p.items.filter((i: any) => okId(i?.id)).map((i: any) => ({ id: i.id, outcome: i.outcome === 'aprobada' ? 'aprobada' : 'regular' })) : [],
    })) : [],
    snapshots: Array.isArray(raw.snapshots) ? raw.snapshots.filter((s: any) => s && typeof s.t === 'string').slice(-500).map((s: any) => ({ t: s.t, aprobadas: num(s.aprobadas, 0), regulares: num(s.regulares, 0), creditos: num(s.creditos, 0), pct: num(s.pct, 0, 0, 100) })) : [],
    exceptionChecks: Array.isArray(raw.exceptionChecks) ? raw.exceptionChecks.filter((c: any) => c && typeof c.text === 'string').slice(0, 50).map((c: any) => ({ id: str(c.id) ?? `x-${Math.random().toString(36).slice(2)}`, text: c.text.slice(0, 300), done: !!c.done })) : [],
  };
  return { data, warnings };
}

export function exportBackup(pd: PersonalData): string {
  return JSON.stringify({ app: BACKUP_APP, version: SCHEMA, planId: pd.planId, exportedAt: new Date().toISOString(), data: pd }, null, 2);
}

export function parseBackup(text: string, plan: Plan): { ok: true; data: PersonalData; warnings: string[] } | { ok: false; error: string } {
  let j: any;
  try { j = JSON.parse(text); } catch { return { ok: false, error: 'El archivo no es un JSON válido.' }; }
  if (!j || j.app !== BACKUP_APP || typeof j.data !== 'object') return { ok: false, error: 'El archivo no parece una copia de seguridad de esta plataforma.' };
  if (j.planId !== plan.id) return { ok: false, error: `La copia corresponde a otro plan de estudios (${String(j.planId)}), distinto de ${plan.id}.` };
  if (typeof j.version === 'number' && j.version > SCHEMA) return { ok: false, error: 'La copia fue creada con una versión más nueva de la plataforma.' };
  const { data, warnings } = sanitize(j.data, plan);
  return { ok: true, data, warnings };
}

export function makeSnapshot(a: Analysis): { t: string; aprobadas: number; regulares: number; creditos: number; pct: number } {
  return { t: new Date().toISOString(), aprobadas: a.progress.aprobadas, regulares: a.progress.regulares, creditos: a.credits.approved, pct: a.progress.pctAprobacion };
}

/** DATOS DE PRUEBA claramente identificados (isDemo = true). */
export function demoPersonal(plan: Plan): PersonalData {
  const pd = emptyPersonal(plan);
  const set = (ids: string[], status: Status, extra: Partial<SubjectState> = {}) => ids.forEach((id) => { pd.states[id] = { status, ...extra }; });
  set(['1', '2', '3', '4', '5', '6', '7', '8', '11'], 'aprobada', { fechaAprobacion: '2024-12-10', anioCursada: 2024, nota: 7 });
  set(['9', '12', '13', '14', '15'], 'aprobada', { fechaAprobacion: '2025-12-12', anioCursada: 2025, nota: 8 });
  set(['10', '17'], 'regular', { anioCursada: 2025, fechaRegularizacion: '2025-11-20' });
  set(['16'], 'regular', { anioCursada: 2025, fechaRegularizacion: '2025-11-20', vencimientoRegularidad: '2027-02-28' });
  set(['18', '19', '20', '21'], 'cursando', { anioCursada: 2026 });
  pd.isDemo = true;
  pd.electiveSelection = ['E1'];
  pd.snapshots = [];
  return pd;
}
