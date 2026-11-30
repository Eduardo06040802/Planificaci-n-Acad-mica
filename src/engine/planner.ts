// ===== Planificador de cursado =====
// Importante: el documento no informa oferta/horarios futuros. Todo lo proyectado son ESCENARIOS ESTIMADOS.
import type { PersonalData, Period, PeriodTerm, Plan, Status, Subject, Term } from '../domain/types';
import { Analysis, analyze } from './analyze';
import { chainDepth, descendantsOf, describeMissing, effectiveStatuses, getSubject, todayISO } from './core';
import { weeklyOf, weeksOf } from './hours';

export const TERM_LABEL: Record<PeriodTerm, string> = { F: 'Turnos de finales', V: 'Verano intensivo', '1C': '1er cuatrimestre', '2C': '2do cuatrimestre', A: 'Anual' };

const startOrd = (p: Period) => p.year * 10 + (p.term === 'F' || p.term === 'V' ? 0 : 1 + (p.term === '2C' ? 1 : 0));
/** Ordinal desde el cual el resultado del período está disponible como requisito. */
const effOrd = (p: Period) => p.year * 10 + (p.term === 'F' || p.term === 'V' ? 1 : p.term === '1C' ? 2 : 3);

export const sortPeriods = (ps: Period[]) => [...ps].sort((a, b) => startOrd(a) - startOrd(b) || (a.term === 'A' ? -1 : 0));

export function termsOf(s: Subject): Term[] {
  if (s.modality === 'A') return [];
  return s.modality.split('-') as Term[];
}

export interface PeriodItemResult {
  id: string;
  outcome: 'regular' | 'aprobada';
  habilitada: boolean;
  /** Correlatividades cumplidas / pendientes al comenzar el período. */
  met: string[];
  pending: string[];
  /** Finales que deberías aprobar antes de comenzar (requisito de aprobación pendiente). */
  finalesPrevios: string[];
  warnings: string[];
  reason: string;
}
export interface PeriodResult {
  period: Period;
  items: PeriodItemResult[];
  count: number;
  weekly: number;
  total: number;
  creditsProjected: number;
  unknownHours: number;
  warnings: string[];
  willEnable: string[];
}

function applyOutcome(st: Record<string, Status>, id: string, outcome: 'regular' | 'aprobada') {
  const order: Status[] = ['libre', 'no_cursada', 'cursando', 'regular', 'aprobada'];
  if (order.indexOf(outcome) > order.indexOf(st[id])) st[id] = outcome;
}

export function evaluatePeriods(plan: Plan, p: PersonalData, today = todayISO()): PeriodResult[] {
  const base = effectiveStatuses(plan, p.states, today).st;
  const periods = sortPeriods(p.periods);
  const seenIn = new Map<string, number>();
  periods.forEach((pe) => pe.items.forEach((it) => seenIn.set(it.id, (seenIn.get(it.id) ?? 0) + 1)));
  const results: PeriodResult[] = [];

  for (const pe of periods) {
    const st: Record<string, Status> = { ...base };
    for (const q of periods) if (q.id !== pe.id && effOrd(q) <= startOrd(pe)) q.items.forEach((it) => applyOutcome(st, it.id, it.outcome));
    const a = analyze({ plan, states: p.states, settings: p.settings, selection: p.electiveSelection, today, statusOverride: st });
    const items: PeriodItemResult[] = pe.items.map((it) => {
      const s = getSubject(plan, it.id);
      const e = a.evals[it.id];
      const warnings: string[] = [];
      if (!e.cursar.met && st[it.id] !== 'regular') warnings.push('No estás habilitado para cursarla en ese período (según tus datos y el plan).');
      const finalOnly = st[it.id] === 'regular' && it.outcome === 'aprobada';
      if (st[it.id] === 'aprobada' || (st[it.id] === 'regular' && !finalOnly)) warnings.push('Ya la tenés regular/aprobada antes de ese período.');
      if (finalOnly && !e.rendir.met) warnings.push('No estás habilitado para rendir su final en ese momento.');
      if ((seenIn.get(it.id) ?? 0) > 1) warnings.push('Está incluida en más de un período.');
      const terms = termsOf(s);
      if (pe.term === 'F') { /* turno de finales: sin restricción de modalidad */ }
      else if (pe.term === 'A' && s.modality !== 'A') warnings.push('Es cuatrimestral: no corresponde a un período anual.');
      else if ((pe.term === '1C' || pe.term === '2C') && s.modality === 'A') warnings.push('Es una materia anual: no corresponde a un cuatrimestre.');
      else if ((pe.term === '1C' || pe.term === '2C') && !terms.includes(pe.term)) warnings.push(`El plan no la prevé en ${TERM_LABEL[pe.term]}.`);
      if (pe.term === 'V') warnings.push('Cursos de verano: el plan no informa oferta; tomalo como estimado.');
      return {
        id: it.id, outcome: it.outcome, habilitada: e.cursar.met,
        met: e.cursar.requirements.filter((r) => r.met).map((r) => r.id),
        pending: e.cursar.requirements.filter((r) => !r.met).map((r) => r.id),
        finalesPrevios: e.cursar.missing.filter((r) => r.type === 'aprobada' && (r.have === 'regular')).map((r) => r.id),
        warnings, reason: e.cursarReason,
      };
    });
    // Resultado: qué se habilita al finalizar
    const after = { ...st };
    pe.items.forEach((it) => applyOutcome(after, it.id, it.outcome));
    const a2 = analyze({ plan, states: p.states, settings: p.settings, selection: p.electiveSelection, today, statusOverride: after });
    const inPeriod = new Set(pe.items.map((i) => i.id));
    const willEnable = a2.enabledCursar.filter((id) => !a.enabledCursar.includes(id) && !inPeriod.has(id));
    let weekly = 0, total = 0, unknown = 0, credits = 0;
    for (const it of pe.items) {
      const s = getSubject(plan, it.id);
      const w = weeklyOf(s, p.settings);
      if (w == null) unknown++;
      else { weekly += w; total += w * (pe.term === 'A' ? p.settings.semanasAnual : weeksOf(s, p.settings)); }
      if (s.kind === 'electiva' && it.outcome === 'aprobada') credits += s.credits ?? 0;
    }
    const ws: string[] = [];
    results.push({ period: pe, items, count: pe.items.length, weekly, total, creditsProjected: credits, unknownHours: unknown, warnings: ws, willEnable });
  }
  return results;
}

// ===================== Estrategias (escenarios estimados) =====================
export type Strategy = 'rapido' | 'equilibrado' | 'obligatorias' | 'electivas' | 'destrabar' | 'excepcion' | 'minPeriodos';
export const STRATEGY_LABEL: Record<Strategy, string> = {
  rapido: 'Avanzar lo más rápido posible',
  equilibrado: 'Mantener una carga horaria equilibrada',
  obligatorias: 'Priorizar materias obligatorias',
  electivas: 'Completar los créditos electivos',
  destrabar: 'Destrabar correlatividades',
  excepcion: 'Alcanzar el umbral de la excepción de 30 horas',
  minPeriodos: 'Finalizar con la menor cantidad de períodos',
};

export interface StrategyParams {
  maxWeekly: number;
  startYear: number;
  /** true: se asume que el final se aprueba antes del siguiente período. */
  optimista: boolean;
  maxYears?: number;
}
export interface StrategyResult {
  periods: Period[];
  notes: string[];
  finishesAt: string | null;
  periodsCount: number;
  hitThresholdAt: string | null;
}

let uid = 0;
export const newId = (p = 'id') => `${p}-${Date.now().toString(36)}-${(uid++).toString(36)}`;

export function suggestPlan(plan: Plan, p: PersonalData, strategy: Strategy, params: StrategyParams, today = todayISO()): StrategyResult {
  const settings = p.settings;
  const st: Record<string, Status> = { ...effectiveStatuses(plan, p.states, today).st };
  const notes: string[] = ['Escenario ESTIMADO: el documento no informa oferta, horarios ni cupos futuros.'];
  const cap = Math.max(1, params.maxWeekly);
  const periods: Period[] = [];
  const pending: { eff: number; id: string; outcome: 'regular' | 'aprobada' }[] = [];
  const planned = new Set<string>();
  const selection = new Set(p.electiveSelection);
  const obl = plan.subjects.filter((s) => s.kind === 'obligatoria');
  const elec = plan.subjects.filter((s) => s.kind === 'electiva');
  const outcome: 'regular' | 'aprobada' = params.optimista ? 'aprobada' : 'regular';
  let ongoingAnnual: { id: string; until: number }[] = [];
  let hit: string | null = null;
  let finishes: string | null = null;
  const maxYears = params.maxYears ?? 12;

  if (params.optimista) {
    // Una pasada: finales hoy habilitados se asumen aprobados al comenzar el plan.
    const a0 = analyze({ plan, states: p.states, settings, selection: p.electiveSelection, today, statusOverride: st });
    a0.enabledFinals.forEach((id) => { st[id] = 'aprobada'; });
    if (a0.enabledFinals.length) {
      periods.push({ id: newId('p'), year: params.startYear, term: 'F', items: a0.enabledFinals.map((id) => ({ id, outcome: 'aprobada' as const })), estimated: true });
      notes.push(`Se asumió aprobar antes de empezar los ${a0.enabledFinals.length} finales hoy habilitados (turnos de finales).`);
    }
  }

  const completed = (a: Analysis) => obl.every((s) => st[s.id] === 'aprobada') && a.credits.approved >= plan.creditsRequired;
  const creditsOf = (a: Analysis) => a.credits.approved + a.credits.regular;

  outer: for (let y = params.startYear; y < params.startYear + maxYears; y++) {
    for (const term of ['1C', '2C'] as Term[]) {
      const ord = y * 10 + (term === '1C' ? 1 : 2);
      // aplicar resultados vigentes
      for (const q of pending) if (q.eff <= ord) { applyOutcome(st, q.id, q.outcome); }
      for (let i = pending.length - 1; i >= 0; i--) if (pending[i].eff <= ord) pending.splice(i, 1);
      ongoingAnnual = ongoingAnnual.filter((x) => x.until > ord);
      const a = analyze({ plan, states: p.states, settings, selection: p.electiveSelection, today, statusOverride: st });
      if (completed(a) && !pending.length) { const l = periods[periods.length - 1]; finishes = l ? `${l.year} ${l.term}` : 'ya completaste la carrera'; break outer; }
      const thr = settings.unidadExcepcion === 'semanal' ? a.hours.pendingWeekly : a.hours.pendingTotal;
      if (strategy === 'excepcion' && thr <= settings.umbralExcepcion) { hit = `${y} ${term}`; break outer; }

      let used = ongoingAnnual.reduce((acc, x) => acc + (weeklyOf(getSubject(plan, x.id), settings) ?? 0), 0);
      const inProg = new Set([...ongoingAnnual.map((x) => x.id)]);
      let creditsAcc = creditsOf(a) + pending.filter((q) => getSubject(plan, q.id).kind === 'electiva').reduce((s, q) => s + (getSubject(plan, q.id).credits ?? 0), 0);

      const pend = new Set(plan.subjects.filter((s) => st[s.id] !== 'aprobada' && st[s.id] !== 'regular').map((s) => s.id));
      const cands = plan.subjects.filter((s) => {
        if (s.kind === 'intermedio' || !a.evals[s.id].habilitadaCursar || planned.has(s.id) || inProg.has(s.id)) return false;
        if (s.modality === 'A') return term === '1C';
        return termsOf(s).includes(term);
      });
      const score = (s: Subject) => {
        const d = descendantsOf(plan, s.id);
        const dp = [...d].filter((x) => pend.has(x)).length;
        const depth = chainDepth(plan, s.id, new Set([...d].filter((x) => pend.has(x))));
        const w = weeklyOf(s, settings) ?? 0;
        const isE = s.kind === 'electiva';
        switch (strategy) {
          case 'electivas': return (isE ? 10000 : 0) + dp * 10 + (s.credits ?? 0) * 100;
          case 'obligatorias': return (isE ? -10000 : 0) + dp * 10 + depth * 20;
          case 'destrabar': return dp * 100 + depth * 30 + (isE ? -50 : 0);
          case 'excepcion': return w * 100 + dp + (isE ? -500 : 0);
          case 'minPeriodos': return depth * 1000 + dp * 20 + w + (isE ? -300 : 0);
          case 'equilibrado': return dp * 10 + depth * 5 + (isE ? -20 : 0);
          default: return dp * 10 + w + (isE ? -20 : 0) + (selection.has(s.id) ? 15 : 0);
        }
      };
      const sorted = [...cands].sort((x, y2) => score(y2) - score(x) || Number(x.id) - Number(y2.id) || 0);
      const chosen: Subject[] = [];
      const effCap = strategy === 'equilibrado' ? Math.min(cap, 18) : cap;
      for (const s of sorted) {
        const w = weeklyOf(s, settings) ?? 0;
        if (s.kind === 'electiva') {
          if (strategy === 'obligatorias' && obl.some((x) => pend.has(x.id) && !planned.has(x.id))) continue;
          if (creditsAcc >= plan.creditsRequired) continue;
        }
        if (used + w > effCap && chosen.length > 0) continue;
        chosen.push(s);
        used += w;
        if (s.kind === 'electiva') creditsAcc += s.credits ?? 0;
        planned.add(s.id);
      }
      if (chosen.length) {
        const periodTerm: PeriodTerm = term;
        const cuat = chosen.filter((s) => s.modality !== 'A');
        const ann = chosen.filter((s) => s.modality === 'A');
        if (cuat.length) {
          periods.push({ id: newId('p'), year: y, term: periodTerm, items: cuat.map((s) => ({ id: s.id, outcome })), estimated: true });
          cuat.forEach((s) => pending.push({ eff: ord + 1, id: s.id, outcome }));
        }
        if (ann.length) {
          periods.push({ id: newId('p'), year: y, term: 'A', items: ann.map((s) => ({ id: s.id, outcome })), estimated: true });
          ann.forEach((s) => { pending.push({ eff: y * 10 + 3, id: s.id, outcome }); ongoingAnnual.push({ id: s.id, until: y * 10 + 3 }); });
        }
      } else if (!pending.length && !ongoingAnnual.length) {
        notes.push(`Sin materias habilitables en ${y} ${term}: el plan queda detenido (revisá requisitos pendientes).`);
        break outer;
      }
    }
  }
  if (!finishes && !hit && periods.length) {
    const last = periods[periods.length - 1];
    finishes = strategy === 'excepcion' ? null : `${last.year} ${last.term}`;
  }
  if (!params.optimista) notes.push('Supuesto conservador: sólo se regulariza; los finales que no aprobaste no habilitan nuevas materias.');
  else notes.push('Supuesto optimista: cada materia cursada se aprueba (final incluido) antes del siguiente período.');
  return { periods, notes, finishesAt: finishes, periodsCount: periods.length, hitThresholdAt: hit };
}

