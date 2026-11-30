// ===== Recomendador de finales =====
import type { Status } from '../domain/types';
import { Analysis, analyze, AnalyzeInput } from './analyze';
import { chainDepth, descendantsOf, describeMissing, getSubject } from './core';
import { weeklyOf } from './hours';

export type Objective = 'general' | 'obligatorias' | 'electivas' | 'bloqueos' | 'horas' | 'vencimiento' | 'finalizar';
export const OBJECTIVE_LABEL: Record<Objective, string> = {
  general: 'Impacto general',
  obligatorias: 'Habilitar más materias obligatorias',
  electivas: 'Habilitar más electivas',
  bloqueos: 'Reducir bloqueos de correlatividades',
  horas: 'Habilitar más horas de cursado',
  vencimiento: 'Priorizar regularidades por vencer',
  finalizar: 'Avanzar hacia la finalización',
};

export interface FinalImpact {
  id: string;
  habilitado: boolean;
  /** Qué falta para poder rendirlo (si no está habilitado). */
  faltante: string;
  newCursableObl: string[];
  newCursableElec: string[];
  /** Finales de otras materias regulares que pasarían a estar habilitados. */
  newFinals: string[];
  /** Materias bloqueadas que quedarían con menos requisitos pendientes pero aún bloqueadas. */
  closer: { id: string; remaining: string }[];
  chainPending: string[];
  chainDepth: number;
  hoursEnabledWeekly: number;
  critical: boolean;
  diasVencimiento: number | null;
  vencimientoProximo: boolean;
  score: number;
  priority: 'alta' | 'media' | 'baja';
  bullets: string[];
  /** Créditos de las electivas que se destraban y que realmente hacen falta para completar los 20. */
  usefulElecCredits: number;
}

const DAY = 86400000;

function daysTo(date: string | undefined, today: string): number | null {
  if (!date) return null;
  return Math.round((Date.parse(date) - Date.parse(today)) / DAY);
}

export function finalImpact(input: AnalyzeInput, base: Analysis, id: string): FinalImpact {
  const { plan } = input;
  const s = getSubject(plan, id);
  const settings = input.settings;
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const hyp: Record<string, Status> = { ...base.ctx.st, [id]: 'aprobada' };
  const after = analyze({ ...input, statusOverride: hyp });

  const newCursable = plan.subjects.filter((x) => !base.evals[x.id].habilitadaCursar && after.evals[x.id].habilitadaCursar);
  const newCursableObl = newCursable.filter((x) => x.kind === 'obligatoria').map((x) => x.id);
  const newCursableElec = newCursable.filter((x) => x.kind === 'electiva').map((x) => x.id);
  const newFinals = plan.subjects.filter((x) => x.id !== id && !base.evals[x.id].habilitadoRendir && after.evals[x.id].habilitadoRendir).map((x) => x.id);
  const closer: FinalImpact['closer'] = [];
  for (const x of plan.subjects) {
    const st = base.ctx.st[x.id];
    if (st !== 'no_cursada' && st !== 'libre') continue;
    const b = base.evals[x.id], a = after.evals[x.id];
    if (!a.habilitadaCursar && a.cursar.missing.length < b.cursar.missing.length) {
      closer.push({ id: x.id, remaining: describeMissing(after.ctx, a.cursar.missing) });
    }
  }
  const desc = descendantsOf(plan, id);
  const pendingSet = new Set([...desc].filter((d) => getSubject(plan, d).kind === 'obligatoria' && base.ctx.st[d] !== 'aprobada' && base.ctx.st[d] !== 'regular'));
  const depth = chainDepth(plan, id, pendingSet);
  // Las electivas destrabadas valen sólo si hacen falta: si ya hay electivas disponibles (habilitadas, regulares o en curso)
  // que alcanzan para completar los créditos, destrabar más no aporta urgencia.
  const pool = plan.subjects.filter((x) => x.kind === 'electiva' && base.ctx.st[x.id] !== 'aprobada' && (base.evals[x.id].habilitadaCursar || base.ctx.st[x.id] === 'regular' || base.ctx.st[x.id] === 'cursando')).reduce((a, x) => a + (x.credits ?? 0), 0);
  const shortfall = Math.max(0, base.credits.pending - pool);
  const newElecCredits = newCursableElec.reduce((a, i) => a + (getSubject(plan, i).credits ?? 0), 0);
  const usefulElecCredits = Math.min(newElecCredits, shortfall);
  const newFinalsObl = newFinals.filter((i) => getSubject(plan, i).kind === 'obligatoria');
  const closerObl = closer.filter((c) => getSubject(plan, c.id).kind === 'obligatoria');
  const hours = newCursableObl.reduce((a, i) => a + (weeklyOf(getSubject(plan, i), settings) ?? 0), 0);
  const critical = [...pendingSet].some((d) => getSubject(plan, d).level === plan.levels[plan.levels.length - 1] && getSubject(plan, d).kind === 'obligatoria');
  const dias = daysTo(input.states[id]?.vencimientoRegularidad, today);
  const vencProx = dias != null && dias <= settings.diasAlertaVencimiento;

  const general = 10 * newCursableObl.length + (5 * usefulElecCredits) / 3 + 6 * newFinalsObl.length + 2 * closerObl.length + hours + pendingSet.size + (critical ? 5 : 0) + (vencProx ? 10 : 0);
  const hab = base.evals[id].habilitadoRendir;

  const hs = (ids: string[]) => ids.reduce((acc, i) => acc + (weeklyOf(getSubject(plan, i), settings) ?? 0), 0);
  const parts: string[] = [];
  if (newCursableObl.length) parts.push(`${newCursableObl.length} ${newCursableObl.length === 1 ? 'obligatoria' : 'obligatorias'} (${hs(newCursableObl)} hs/sem)`);
  if (newCursableElec.length) parts.push(`${newCursableElec.length} ${newCursableElec.length === 1 ? 'electiva' : 'electivas'} (${hs(newCursableElec)} hs/sem${usefulElecCredits === 0 ? ', sin urgencia: ya tenés electivas para completar los créditos' : ''})`);
  if (newFinals.length) parts.push(`${newFinals.length} ${newFinals.length === 1 ? 'final' : 'finales'}`);
  const summary = parts.length ? `habilitás ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' y ' + parts[parts.length - 1] : parts[0]}.` : closer.length ? `no habilitás materias de inmediato, pero acercás ${closer.length} que hoy siguen bloqueadas.` : 'no habilitás nuevas materias por ahora.';
  const bullets: string[] = [summary];
  if (vencProx && dias != null) bullets.push(dias < 0 ? 'Su regularidad figura vencida.' : `Su regularidad vence en ${dias} días.`);

  return {
    id, habilitado: hab,
    faltante: hab ? '' : base.evals[id].rendirReason,
    newCursableObl, newCursableElec, newFinals, closer,
    chainPending: [...pendingSet], chainDepth: depth, hoursEnabledWeekly: hours, critical,
    diasVencimiento: dias, vencimientoProximo: vencProx,
    score: general, priority: 'baja', bullets, usefulElecCredits,
  };
}

export function objectiveScore(f: FinalImpact, o: Objective, isElective: boolean, creditsPending: number, credits: number): number {
  switch (o) {
    case 'general': return f.score;
    case 'obligatorias': return f.newCursableObl.length * 100 + f.newFinals.length * 10 + f.chainPending.length;
    case 'electivas': return f.newCursableElec.length * 100 + f.newCursableObl.length * 5 + f.newFinals.length;
    case 'bloqueos': return (f.newCursableObl.length + f.newCursableElec.length + f.closer.length) * 100 + f.chainPending.length * 2;
    case 'horas': return f.hoursEnabledWeekly * 100 + f.newCursableObl.length;
    case 'vencimiento': return f.diasVencimiento == null ? -1 : 100000 - f.diasVencimiento + f.score / 1000;
    case 'finalizar': return (f.critical ? 100 : 0) + f.chainDepth * 20 + f.chainPending.length * 5 + f.newCursableObl.length * 3 + (isElective ? (creditsPending > 0 ? credits * 3 : -50) : 10);
  }
}

export interface FinalsReport {
  habilitados: FinalImpact[];
  noHabilitados: FinalImpact[];
}

/** Regulares (obligatorias y electivas): ranking de finales para el objetivo elegido. */
export function recommendFinals(input: AnalyzeInput, base: Analysis, objective: Objective): FinalsReport {
  const regs = input.plan.subjects.filter((s) => base.ctx.st[s.id] === 'regular');
  const impacts = regs.map((s) => finalImpact(input, base, s.id));
  const scored = impacts.map((f) => {
    const s = getSubject(input.plan, f.id);
    return { f, v: objectiveScore(f, objective, s.kind === 'electiva', base.credits.pending, s.credits ?? 0) };
  });
  const assign = (list: typeof scored) => {
    const max = Math.max(0, ...list.map((x) => x.v));
    return list.sort((a, b) => b.v - a.v).map(({ f, v }) => {
      const r = max <= 0 ? 0 : v / max;
      f.priority = max > 0 && r >= 0.66 ? 'alta' : max > 0 && r >= 0.33 ? 'media' : 'baja';
      return f;
    });
  };
  return {
    habilitados: assign(scored.filter((x) => x.f.habilitado)),
    noHabilitados: assign(scored.filter((x) => !x.f.habilitado)),
  };
}
