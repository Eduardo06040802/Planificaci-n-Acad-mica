// ===== Simulador de escenarios (nunca modifica datos reales) =====
import type { PersonalData, Plan, Scenario, SimOutcome, Status } from '../domain/types';
import { Analysis, analyze } from './analyze';
import { getSubject } from './core';

const OUT_TO_STATUS: Record<SimOutcome, Status> = { cursando: 'cursando', regular: 'regular', aprobada: 'aprobada' };
const RANK: Record<Status, number> = { libre: 0, no_cursada: 0, cursando: 1, regular: 2, aprobada: 3 };

export interface SimResult {
  before: Analysis;
  after: Analysis;
  newCursable: string[];
  lostCursable: string[];
  newFinals: string[];
  warnings: string[];
  statusOverride: Record<string, Status>;
}

export function simulate(plan: Plan, p: PersonalData, scenario: Pick<Scenario, 'items'>, today?: string): SimResult {
  const input = { plan, states: p.states, settings: p.settings, selection: p.electiveSelection, today };
  const before = analyze(input);
  const over: Record<string, Status> = { ...before.ctx.st };
  const warnings: string[] = [];
  for (const it of scenario.items) {
    const target = OUT_TO_STATUS[it.outcome];
    if (RANK[target] > RANK[over[it.id]]) over[it.id] = target; // nunca "degrada" una materia ya avanzada
  }
  // Advertencias: ítems simulados que hoy no estarían habilitados
  for (const it of scenario.items) {
    const s = getSubject(plan, it.id);
    const e = before.evals[it.id];
    if (it.outcome === 'aprobada' && over[it.id] === 'aprobada' && before.ctx.st[it.id] !== 'regular' && !e.cursar.met && before.ctx.st[it.id] !== 'aprobada') {
      warnings.push(`«${s.name}» no está habilitada para cursarse hoy (${e.cursarReason.replace(/^No podés cursar «.*?» porque necesitás /, 'falta: ').replace(/\.$/, '')}); la simulación asume que antes cumplís esos requisitos.`);
    }
  }
  const after = analyze({ ...input, statusOverride: over });
  const set = (a: string[]) => new Set(a);
  const bc = set(before.enabledCursar), ac = set(after.enabledCursar), bf = set(before.enabledFinals), af = set(after.enabledFinals);
  return {
    before, after,
    newCursable: after.enabledCursar.filter((x) => !bc.has(x)),
    lostCursable: before.enabledCursar.filter((x) => !ac.has(x)),
    newFinals: after.enabledFinals.filter((x) => !bf.has(x)),
    warnings, statusOverride: over,
  };
}

/** Ítems para "aprobar todas las materias de un nivel". */
export function levelItems(plan: Plan, level: number, outcome: SimOutcome, kind: 'obligatoria' | 'electiva' = 'obligatoria') {
  return plan.subjects.filter((s) => s.kind === kind && s.level === level).map((s) => ({ id: s.id, outcome }));
}
