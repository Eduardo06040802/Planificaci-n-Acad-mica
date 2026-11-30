// ===== Cuellos de botella académicos =====
import type { Analysis } from './analyze';
import { descendantsOf } from './core';

export interface Bottleneck { id: string; blocked: number; status: string }

/** Materias no aprobadas ordenadas por cantidad de materias pendientes que dependen de ellas. */
export function bottlenecks(a: Analysis): Bottleneck[] {
  const { plan, st } = a.ctx;
  return plan.subjects
    .filter((s) => st[s.id] !== 'aprobada')
    .map((s) => {
      const d = [...descendantsOf(plan, s.id)].filter((x) => st[x] !== 'aprobada' && st[x] !== 'regular');
      return { id: s.id, blocked: d.length, status: st[s.id] };
    })
    .filter((x) => x.blocked > 0)
    .sort((x, y) => y.blocked - x.blocked);
}

/** Umbral de "cuello de botella": las materias con al menos 6 dependientes pendientes (o el top 3). */
export function bottleneckIds(a: Analysis): Set<string> {
  const b = bottlenecks(a);
  const set = new Set(b.filter((x) => x.blocked >= 6).map((x) => x.id));
  b.slice(0, 3).forEach((x) => set.add(x.id));
  return set;
}
