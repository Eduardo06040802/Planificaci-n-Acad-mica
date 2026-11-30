// ===== Análisis integral: una única función pura usada por toda la plataforma (real y simulada) =====
import type { Plan, Settings, Status, SubjectState } from '../domain/types';
import { Ctx, SubjectEval, effectiveStatuses, evaluateAll, todayISO } from './core';
import { CreditsSummary, creditsSummary } from './credits';
import { minHoursCover } from './electives';
import { HourBucket, addToBucket, emptyBucket } from './hours';

export interface LevelProgress { level: number; total: number; aprobadas: number; regulares: number; cursando: number }

export interface Progress {
  total: number;
  aprobadas: number;
  regulares: number;
  cursando: number;
  /** No cursadas + libres. */
  pendientesCursar: number;
  /** Regulares sin final aprobado. */
  pendientesFinal: number;
  pendientesAprobar: number;
  habilitadasCursar: number;
  finalesHabilitados: number;
  electivasAprobadas: number;
  electivasRegulares: number;
  electivasCursando: number;
  electivasHabilitadas: number;
  /** Unidades: obligatorias + equivalente de electivas (créditos requeridos / créditos típicos). */
  unidadesTotal: number;
  unidadesElectivas: number;
  creditosTipicos: number;
  pctAprobacion: number;
  pctCursado: number;
  byLevel: LevelProgress[];
}

export interface HoursSummary {
  obligAll: HourBucket;
  obligAprobadas: HourBucket;
  obligRegulares: HourBucket;
  obligCursando: HourBucket;
  obligPendientes: HourBucket;
  electSeleccionadas: HourBucket;
  electPendientes: HourBucket;
  /** Estimación mínima para completar créditos cuando no hay electivas elegidas suficientes. */
  electEstimate: { weekly: number; total: number; ids: string[] } | null;
  electEstimateUnavailable: boolean;
  pendingWeekly: number;
  pendingTotal: number;
  /** true si alguna electiva contada no tiene carga horaria (cálculo incompleto). */
  incomplete: boolean;
  careerWeekly: number;
  careerTotal: number;
}

export type ExceptionLevel = 'lejos' | 'proximo' | 'alcanzado';
export interface ExceptionStatus {
  value: number;
  unit: 'semanal' | 'total';
  level: ExceptionLevel;
  toAlert: number;
  toLimit: number;
  incomplete: boolean;
}

export interface Analysis {
  ctx: Ctx;
  evals: Record<string, SubjectEval>;
  expired: Set<string>;
  progress: Progress;
  credits: CreditsSummary;
  hours: HoursSummary;
  exception: ExceptionStatus;
  enabledCursar: string[];
  enabledFinals: string[];
}

export interface AnalyzeInput {
  plan: Plan;
  states: Record<string, SubjectState>;
  settings: Settings;
  selection: string[];
  today?: string;
  /** Sobrescribe los estados efectivos (simulaciones/planificador). */
  statusOverride?: Record<string, Status>;
}

const pct = (a: number, b: number) => (b === 0 ? 0 : Math.round((a / b) * 1000) / 10);

export function analyze(input: AnalyzeInput): Analysis {
  const { plan, states, settings, selection } = input;
  const eff = effectiveStatuses(plan, states, input.today ?? todayISO());
  const st = input.statusOverride ?? eff.st;
  const ctx: Ctx = { plan, st, settings };
  const evals = evaluateAll(ctx);
  const credits = creditsSummary(ctx, evals, selection);

  // ---- progreso ----
  const obl = plan.subjects.filter((s) => s.kind === 'obligatoria');
  const cnt = (f: (s: Status) => boolean) => obl.filter((s) => f(st[s.id])).length;
  const aprobadas = cnt((x) => x === 'aprobada');
  const regulares = cnt((x) => x === 'regular');
  const cursando = cnt((x) => x === 'cursando');
  const pendientesCursar = cnt((x) => x === 'no_cursada' || x === 'libre');
  const electivas = plan.subjects.filter((s) => s.kind === 'electiva');
  const credVals = electivas.map((s) => s.credits ?? 0);
  const freq = new Map<number, number>();
  credVals.forEach((c) => freq.set(c, (freq.get(c) ?? 0) + 1));
  const creditosTipicos = [...freq.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 3;
  const unidadesElectivas = plan.creditsRequired / creditosTipicos;
  const unidadesTotal = obl.length + unidadesElectivas;
  const cursadoCredits = Math.min(plan.creditsRequired, credits.approved + credits.regular);
  const pctAprobacion = pct(aprobadas + Math.min(credits.approved, plan.creditsRequired) / creditosTipicos, unidadesTotal);
  const pctCursado = pct(aprobadas + regulares + cursadoCredits / creditosTipicos, unidadesTotal);
  const enabledCursar = plan.subjects.filter((s) => evals[s.id].habilitadaCursar).map((s) => s.id);
  const enabledFinals = plan.subjects.filter((s) => evals[s.id].habilitadoRendir).map((s) => s.id);
  const byLevel: LevelProgress[] = plan.levels.map((level) => {
    const l = obl.filter((s) => s.level === level);
    return {
      level, total: l.length,
      aprobadas: l.filter((s) => st[s.id] === 'aprobada').length,
      regulares: l.filter((s) => st[s.id] === 'regular').length,
      cursando: l.filter((s) => st[s.id] === 'cursando').length,
    };
  });
  const progress: Progress = {
    total: obl.length, aprobadas, regulares, cursando, pendientesCursar,
    pendientesFinal: regulares, pendientesAprobar: obl.length - aprobadas,
    habilitadasCursar: enabledCursar.filter((id) => ctx.plan.subjects.find((s) => s.id === id)!.kind === 'obligatoria').length,
    finalesHabilitados: enabledFinals.length,
    electivasAprobadas: credits.approvedCount, electivasRegulares: credits.regularCount, electivasCursando: credits.cursandoCount,
    electivasHabilitadas: credits.habilitadas,
    unidadesTotal, unidadesElectivas, creditosTipicos, pctAprobacion, pctCursado, byLevel,
  };

  // ---- horas ----
  const buckets = { all: emptyBucket(), apr: emptyBucket(), reg: emptyBucket(), cur: emptyBucket(), pen: emptyBucket() };
  for (const s of obl) {
    addToBucket(buckets.all, s, settings);
    const x = st[s.id];
    if (x === 'aprobada') addToBucket(buckets.apr, s, settings);
    else if (x === 'regular') addToBucket(buckets.reg, s, settings);
    else if (x === 'cursando') addToBucket(buckets.cur, s, settings);
    else addToBucket(buckets.pen, s, settings);
  }
  const sel = new Set(selection);
  const electSel = emptyBucket();
  const electPen = emptyBucket();
  for (const s of electivas) {
    if (sel.has(s.id)) addToBucket(electSel, s, settings);
    const x = st[s.id];
    if (x === 'cursando' && settings.contarCursandoComoPendiente) addToBucket(electPen, s, settings);
    else if (sel.has(s.id) && (x === 'no_cursada' || x === 'libre')) addToBucket(electPen, s, settings);
  }
  let electEstimate: HoursSummary['electEstimate'] = null;
  let electEstimateUnavailable = false;
  if (credits.pendingAfterProjected > 0) {
    const excl = new Set(electivas.filter((s) => sel.has(s.id) || ['regular', 'cursando', 'aprobada'].includes(st[s.id])).map((s) => s.id));
    const best = minHoursCover(ctx, credits.pendingAfterProjected, excl);
    if (best) electEstimate = best;
    else electEstimateUnavailable = true;
  }
  const oblPendW = buckets.pen.weekly + (settings.contarCursandoComoPendiente ? buckets.cur.weekly : 0);
  const oblPendT = buckets.pen.total + (settings.contarCursandoComoPendiente ? buckets.cur.total : 0);
  const pendingWeekly = oblPendW + electPen.weekly + (electEstimate?.weekly ?? 0);
  const pendingTotal = oblPendT + electPen.total + (electEstimate?.total ?? 0);
  const incomplete = electPen.unknown > 0 || electEstimateUnavailable;
  const hours: HoursSummary = {
    obligAll: buckets.all, obligAprobadas: buckets.apr, obligRegulares: buckets.reg, obligCursando: buckets.cur, obligPendientes: buckets.pen,
    electSeleccionadas: electSel, electPendientes: electPen, electEstimate, electEstimateUnavailable,
    pendingWeekly, pendingTotal, incomplete,
    careerWeekly: buckets.all.weekly + electSel.weekly, careerTotal: buckets.all.total + electSel.total,
  };

  // ---- excepción (umbral horario; la elegibilidad real depende de la normativa) ----
  const value = settings.unidadExcepcion === 'semanal' ? pendingWeekly : pendingTotal;
  const level: ExceptionLevel = value <= settings.umbralExcepcion ? 'alcanzado' : value <= settings.umbralAlerta ? 'proximo' : 'lejos';
  const exception: ExceptionStatus = {
    value, unit: settings.unidadExcepcion, level,
    toAlert: Math.max(0, value - settings.umbralAlerta),
    toLimit: Math.max(0, value - settings.umbralExcepcion),
    incomplete,
  };

  return { ctx, evals, expired: eff.expired, progress, credits, hours, exception, enabledCursar, enabledFinals };
}
