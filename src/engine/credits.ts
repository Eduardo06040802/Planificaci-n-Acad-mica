// ===== Cálculo de créditos electivos =====
import type { Ctx, SubjectEval } from './core';
import { minElectivesFor } from './electives';

export interface CreditsSummary {
  required: number;
  approved: number;
  regular: number;
  cursando: number;
  /** De electivas elegidas como intención y todavía no regulares/en curso/aprobadas. */
  selected: number;
  /** Aprobados + regulares + cursando + elegidos (créditos PROYECTADOS, no obtenidos). */
  projected: number;
  /** required - approved (>= 0). */
  pending: number;
  /** required - projected (>= 0). */
  pendingAfterProjected: number;
  approvedCount: number;
  regularCount: number;
  cursandoCount: number;
  /** Mínimo de electivas (a partir de las no aprobadas) para completar los créditos pendientes. */
  minElectivesTotal: number | null;
  /** Mínimo de electivas ADICIONALES a las ya regulares/en curso/elegidas. */
  minElectivesAdditional: number | null;
  habilitadas: number;
  bloqueadas: number;
  level3Approved: number;
  analistaLevel3Ok: boolean;
  completed: boolean;
}

export function creditsSummary(ctx: Ctx, evals: Record<string, SubjectEval>, selection: string[]): CreditsSummary {
  const req = ctx.plan.creditsRequired;
  let approved = 0, regular = 0, cursando = 0, selected = 0;
  let approvedCount = 0, regularCount = 0, cursandoCount = 0, habilitadas = 0, bloqueadas = 0, l3 = 0;
  const sel = new Set(selection);
  const counted = new Set<string>(); // evita contar dos veces la misma materia
  for (const s of ctx.plan.subjects) {
    if (s.kind !== 'electiva') continue;
    const c = s.credits ?? 0, st = ctx.st[s.id];
    if (counted.has(s.id)) continue;
    counted.add(s.id);
    if (st === 'aprobada') { approved += c; approvedCount++; if (s.level === 3) l3 += c; }
    else if (st === 'regular') { regular += c; regularCount++; }
    else if (st === 'cursando') { cursando += c; cursandoCount++; }
    else if (sel.has(s.id)) selected += c;
    if (evals[s.id].habilitadaCursar) habilitadas++;
    else if ((st === 'no_cursada' || st === 'libre') && !evals[s.id].cursar.met) bloqueadas++;
  }
  const projected = approved + regular + cursando + selected;
  const pending = Math.max(0, req - approved);
  const pendingAfterProjected = Math.max(0, req - projected);
  const inProgress = new Set(ctx.plan.subjects.filter((s) => s.kind === 'electiva' && (['regular', 'cursando'].includes(ctx.st[s.id]) || sel.has(s.id))).map((s) => s.id));
  return {
    required: req, approved, regular, cursando, selected, projected, pending, pendingAfterProjected,
    approvedCount, regularCount, cursandoCount,
    minElectivesTotal: minElectivesFor(ctx, pending, new Set()),
    minElectivesAdditional: minElectivesFor(ctx, pendingAfterProjected, inProgress),
    habilitadas, bloqueadas, level3Approved: l3,
    analistaLevel3Ok: l3 >= ctx.plan.creditsLevel3ForAnalista,
    completed: approved >= req,
  };
}
