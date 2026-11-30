// ===== Motor de correlatividades (núcleo) =====
import type { Plan, Settings, Status, Subject, SubjectState } from '../domain/types';

export interface Ctx {
  plan: Plan;
  /** Estado EFECTIVO de cada materia (ya considera regularidad vencida). */
  st: Record<string, Status>;
  settings: Settings;
}

export interface Req {
  id: string;
  type: 'regular' | 'aprobada';
  met: boolean;
  have: Status;
}

export interface SubjectEval {
  id: string;
  status: Status;
  cursar: { requirements: Req[]; missing: Req[]; met: boolean };
  rendir: { requirements: Req[]; missing: Req[]; met: boolean };
  /** No cursada / libre y con todos los requisitos para cursar. */
  habilitadaCursar: boolean;
  /** Regular y con todos los requisitos para rendir. */
  habilitadoRendir: boolean;
  /** Aprobada: no queda nada por cumplir. */
  completa: boolean;
  cursarReason: string;
  rendirReason: string;
}

const indexCache = new WeakMap<Plan, Map<string, Subject>>();
export function subjectMap(plan: Plan): Map<string, Subject> {
  let m = indexCache.get(plan);
  if (!m) {
    m = new Map(plan.subjects.map((s) => [s.id, s]));
    indexCache.set(plan, m);
  }
  return m;
}
export const getSubject = (plan: Plan, id: string) => subjectMap(plan).get(id)!;

export const satisfiesRegular = (s: Status) => s === 'regular' || s === 'aprobada';
export const satisfiesApproved = (s: Status) => s === 'aprobada';

export function todayISO(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

/** Estado efectivo: una regularidad con vencimiento ya vencido pasa a "libre". */
export function effectiveStatuses(plan: Plan, states: Record<string, SubjectState>, today = todayISO()) {
  const st: Record<string, Status> = {};
  const expired = new Set<string>();
  for (const s of plan.subjects) {
    const x = states[s.id];
    let status: Status = x?.status ?? 'no_cursada';
    if (status === 'regular' && x?.vencimientoRegularidad && x.vencimientoRegularidad < today) {
      status = 'libre';
      expired.add(s.id);
    }
    st[s.id] = status;
  }
  return { st, expired };
}

function mkReq(ctx: Ctx, id: string, type: Req['type']): Req {
  const have = ctx.st[id] ?? 'no_cursada';
  return { id, type, have, met: type === 'regular' ? satisfiesRegular(have) : satisfiesApproved(have) };
}


function nameOf(ctx: Ctx, id: string) {
  const s = getSubject(ctx.plan, id);
  return s.kind !== 'electiva' ? `${s.name} (${s.id})` : s.name;
}

function actionFor(ctx: Ctx, r: Req): string {
  const n = `«${nameOf(ctx, r.id)}»`;
  if (r.type === 'aprobada') {
    if (r.have === 'regular') return `aprobar el final de ${n} (ya la tenés regular)`;
    if (r.have === 'cursando') return `cursar, regularizar y aprobar ${n} (la estás cursando)`;
    if (r.have === 'libre') return `recursar y aprobar ${n} (regularidad vencida)`;
    return `aprobar ${n}`;
  }
  if (r.have === 'cursando') return `terminar de cursar y regularizar ${n} (la estás cursando)`;
  if (r.have === 'libre') return `recursar ${n} (regularidad vencida)`;
  return `regularizar ${n}`;
}

export function joinEs(items: string[]) {
  if (items.length <= 1) return items.join('');
  return items.slice(0, -1).join(', ') + ' y ' + items[items.length - 1];
}

export function describeMissing(ctx: Ctx, missing: Req[], extra: string[] = []): string {
  return joinEs([...missing.map((r) => actionFor(ctx, r)), ...extra]);
}

export function evaluateSubject(ctx: Ctx, s: Subject): SubjectEval {
  const status = ctx.st[s.id] ?? 'no_cursada';
  const cReqs = [...s.reqRegular.map((id) => mkReq(ctx, id, 'regular')), ...s.reqApproved.map((id) => mkReq(ctx, id, 'aprobada'))];
  const cMissing = cReqs.filter((r) => !r.met);
  const cMet = cMissing.length === 0;

  // Para rendir rigen las mismas correlativas que para cursar (+ la condición explícita de las notas al pie).
  const extra = new Set(s.rendirAprobadas ?? []);
  const rReqs = [
    ...s.reqRegular.filter((id) => !extra.has(id)).map((id) => mkReq(ctx, id, 'regular')),
    ...s.reqApproved.filter((id) => !extra.has(id)).map((id) => mkReq(ctx, id, 'aprobada')),
    ...[...extra].map((id) => mkReq(ctx, id, 'aprobada')),
  ];
  const rMissing = rReqs.filter((r) => !r.met);
  const rMet = rMissing.length === 0;

  const habilitadaCursar = (status === 'no_cursada' || status === 'libre') && cMet;
  const habilitadoRendir = status === 'regular' && rMet;
  const label = s.kind !== 'electiva' ? `«${s.name}»` : `«${s.name}» (electiva)`;

  let cursarReason: string;
  if (status === 'aprobada') cursarReason = `${label} ya está aprobada.`;
  else if (status === 'regular') cursarReason = `${label} ya está regular: no necesitás volver a cursarla.`;
  else if (status === 'cursando') cursarReason = `Estás cursando ${label}.`;
  else if (cMet) cursarReason = `Podés cursar ${label}: cumplís todas las correlatividades.`;
  else cursarReason = `No podés cursar ${label} porque necesitás ${describeMissing(ctx, cMissing)}.`;

  let rendirReason: string;
  if (status === 'aprobada') rendirReason = `${label} ya está aprobada.`;
  else if (status !== 'regular') {
    rendirReason = status === 'libre'
      ? `No podés rendir ${label}: tu regularidad está vencida. Hay que recursarla (o consultar condición libre en tu facultad).`
      : `No podés rendir ${label} todavía: primero tenés que regularizarla.`;
  } else if (rMet) rendirReason = `Podés rendir el final de ${label}: la tenés regular y cumplís las mismas correlativas que para cursar.`;
  else rendirReason = `No podés rendir el final de ${label} porque necesitás ${describeMissing(ctx, rMissing)}.`;

  return {
    id: s.id, status,
    cursar: { requirements: cReqs, missing: cMissing, met: cMet },
    rendir: { requirements: rReqs, missing: rMissing, met: rMet },
    habilitadaCursar, habilitadoRendir, completa: status === 'aprobada',
    cursarReason, rendirReason,
  };
}

export function evaluateAll(ctx: Ctx): Record<string, SubjectEval> {
  const out: Record<string, SubjectEval> = {};
  for (const s of ctx.plan.subjects) out[s.id] = evaluateSubject(ctx, s);
  return out;
}

// ----- Grafo de dependencias (aristas de CURSADA: regular + aprobada) -----
export interface Edge { from: string; to: string; type: 'regular' | 'aprobada' }
const edgeCache = new WeakMap<Plan, { edges: Edge[]; out: Map<string, Edge[]>; inn: Map<string, Edge[]> }>();
export function graphOf(plan: Plan) {
  let g = edgeCache.get(plan);
  if (!g) {
    const edges: Edge[] = [];
    for (const s of plan.subjects) {
      s.reqRegular.forEach((p) => edges.push({ from: p, to: s.id, type: 'regular' }));
      s.reqApproved.forEach((p) => edges.push({ from: p, to: s.id, type: 'aprobada' }));
    }
    const out = new Map<string, Edge[]>();
    const inn = new Map<string, Edge[]>();
    for (const e of edges) {
      (out.get(e.from) ?? out.set(e.from, []).get(e.from)!).push(e);
      (inn.get(e.to) ?? inn.set(e.to, []).get(e.to)!).push(e);
    }
    g = { edges, out, inn };
    edgeCache.set(plan, g);
  }
  return g;
}

function walk(plan: Plan, start: string, dir: 'out' | 'in'): Set<string> {
  const g = graphOf(plan);
  const seen = new Set<string>();
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const e of (dir === 'out' ? g.out : g.inn).get(cur) ?? []) {
      const nxt = dir === 'out' ? e.to : e.from;
      if (!seen.has(nxt)) { seen.add(nxt); stack.push(nxt); }
    }
  }
  return seen;
}
/** Materias que dependen (directa o indirectamente) de `id`. */
export const descendantsOf = (plan: Plan, id: string) => walk(plan, id, 'out');
/** Correlativas anteriores (transitivas) de `id`. */
export const ancestorsOf = (plan: Plan, id: string) => walk(plan, id, 'in');
export const directDependents = (plan: Plan, id: string) => (graphOf(plan).out.get(id) ?? []);

/** Longitud de la cadena de dependencias más larga debajo de `id` restringida al conjunto dado. */
export function chainDepth(plan: Plan, id: string, within: Set<string>): number {
  const g = graphOf(plan);
  const memo = new Map<string, number>();
  const rec = (x: string): number => {
    if (memo.has(x)) return memo.get(x)!;
    let best = 0;
    for (const e of g.out.get(x) ?? []) if (within.has(e.to)) best = Math.max(best, 1 + rec(e.to));
    memo.set(x, best);
    return best;
  };
  return rec(id);
}

export const isDone = (s: Status) => s === 'aprobada';
export const isPendingCursar = (s: Status) => s === 'no_cursada' || s === 'libre';
