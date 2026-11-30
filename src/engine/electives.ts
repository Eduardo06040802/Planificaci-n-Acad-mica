// ===== Combinaciones de electivas para alcanzar los créditos requeridos =====
import type { Ctx, SubjectEval } from './core';
import { getSubject } from './core';
import { weeklyOf, totalOf } from './hours';

export interface Combo {
  ids: string[];
  credits: number;
  overshoot: number;
  count: number;
  /** Horas semanales/totales; null si alguna electiva no tiene dato de horas. */
  weekly: number | null;
  total: number | null;
  /** Electivas que todavía hay que cursar (no regulares / en curso). */
  newCursadas: number;
  /** Finales a rendir (todas las no aprobadas). */
  finals: number;
  /** Todas cursables o ya en curso/regulares con la situación actual. */
  cursableNow: boolean;
}

export interface ComboSets {
  need: number;
  total: number; // cantidad de combinaciones mínimas encontradas
  minCount: Combo[];
  minHours: Combo[];
  cursableNow: Combo[];
  minWork: Combo[];
  closest: Combo[];
}

const TOP = 3;

/** Enumera todas las combinaciones MÍNIMAS (sin elementos sobrantes) de electivas no aprobadas que suman >= need créditos. */
export function comboSets(ctx: Ctx, evals: Record<string, SubjectEval>, need: number, exclude: Set<string> = new Set()): ComboSets {
  const empty: ComboSets = { need, total: 0, minCount: [], minHours: [], cursableNow: [], minWork: [], closest: [] };
  if (need <= 0) return empty;
  const cands = ctx.plan.subjects.filter((s) => s.kind === 'electiva' && ctx.st[s.id] !== 'aprobada' && !exclude.has(s.id));
  const n = cands.length;
  const cr = cands.map((s) => s.credits ?? 0);
  if (cr.reduce((a, b) => a + b, 0) < need) return empty;

  const sums = new Uint8Array(1 << n);
  const all: number[] = [];
  for (let m = 1; m < 1 << n; m++) {
    const low = 31 - Math.clz32(m & -m);
    sums[m] = sums[m & (m - 1)] + cr[low];
    if (sums[m] >= need) {
      let minimal = true;
      for (let b = 0; b < n && minimal; b++) if (m & (1 << b) && sums[m] - cr[b] >= need) minimal = false;
      if (minimal) all.push(m);
    }
  }
  const mk = (m: number): Combo => {
    const subs = cands.filter((_, i) => m & (1 << i));
    let weekly: number | null = 0, total: number | null = 0, credits = 0, newC = 0, now = true;
    for (const s of subs) {
      credits += s.credits ?? 0;
      const w = weeklyOf(s, ctx.settings), t = totalOf(s, ctx.settings);
      weekly = weekly == null || w == null ? null : weekly + w;
      total = total == null || t == null ? null : total + t;
      const st = ctx.st[s.id];
      if (st !== 'regular' && st !== 'cursando') newC++;
      if (!(st === 'regular' || st === 'cursando' || evals[s.id].habilitadaCursar)) now = false;
    }
    return { ids: subs.map((s) => s.id), credits, overshoot: credits - need, count: subs.length, weekly, total, newCursadas: newC, finals: subs.length, cursableNow: now };
  };
  const combos = all.map(mk);
  const top = (arr: Combo[], cmp: (a: Combo, b: Combo) => number) => [...arr].sort(cmp).slice(0, TOP);
  return {
    need, total: combos.length,
    minCount: top(combos, (a, b) => a.count - b.count || a.overshoot - b.overshoot),
    minHours: top(combos.filter((c) => c.total != null), (a, b) => a.total! - b.total! || a.count - b.count),
    cursableNow: top(combos.filter((c) => c.cursableNow), (a, b) => a.count - b.count || a.overshoot - b.overshoot),
    minWork: top(combos, (a, b) => a.newCursadas - b.newCursadas || a.finals - b.finals || a.overshoot - b.overshoot),
    closest: top(combos, (a, b) => a.overshoot - b.overshoot || a.count - b.count),
  };
}

/** Mínima cantidad de electivas (de las candidatas) cuyos créditos suman >= need. Óptimo: tomar las de más créditos. */
export function minElectivesFor(ctx: Ctx, need: number, exclude: Set<string>): number | null {
  if (need <= 0) return 0;
  const cr = ctx.plan.subjects
    .filter((s) => s.kind === 'electiva' && ctx.st[s.id] !== 'aprobada' && !exclude.has(s.id))
    .map((s) => s.credits ?? 0)
    .sort((a, b) => b - a);
  let sum = 0;
  for (let i = 0; i < cr.length; i++) { sum += cr[i]; if (sum >= need) return i + 1; }
  return null;
}

export const comboLabel = (ctx: Ctx, c: Combo) => c.ids.map((id) => getSubject(ctx.plan, id).name).join(' + ');

/** Mínimas horas (DP) para cubrir `need` créditos con electivas que tienen dato de horas. null si no hay forma con datos. */
export function minHoursCover(ctx: Ctx, need: number, exclude: Set<string>): { weekly: number; total: number; ids: string[] } | null {
  if (need <= 0) return { weekly: 0, total: 0, ids: [] };
  const items = ctx.plan.subjects
    .filter((s) => s.kind === 'electiva' && ctx.st[s.id] !== 'aprobada' && !exclude.has(s.id) && weeklyOf(s, ctx.settings) != null)
    .map((s) => ({ id: s.id, cr: s.credits ?? 0, w: weeklyOf(s, ctx.settings)!, t: totalOf(s, ctx.settings)! }));
  type Cell = { t: number; w: number; ids: string[] } | null;
  let dp: Cell[] = Array.from({ length: need + 1 }, () => null);
  dp[0] = { t: 0, w: 0, ids: [] };
  for (const it of items) {
    const nd = dp.slice();
    for (let c = 0; c <= need; c++) {
      const cur = dp[c];
      if (!cur) continue;
      const nc = Math.min(need, c + it.cr);
      const cand = { t: cur.t + it.t, w: cur.w + it.w, ids: [...cur.ids, it.id] };
      if (!nd[nc] || cand.t < nd[nc]!.t) nd[nc] = cand;
    }
    dp = nd;
  }
  const r = dp[need];
  return r ? { weekly: r.w, total: r.t, ids: r.ids } : null;
}
