// ===== Asistente académico: recomendaciones calculadas con los datos reales =====
import type { PersonalData, Plan } from '../domain/types';
import { Analysis, AnalyzeInput } from './analyze';
import { bottlenecks } from './bottlenecks';
import { comboSets, comboLabel } from './electives';
import { finalImpact, recommendFinals } from './finals';
import { getSubject } from './core';
import { simulate } from './simulator';

export interface Insight {
  id: string;
  tone: 'info' | 'good' | 'warn' | 'alert';
  title: string;
  detail?: string;
  /** Cómo se obtuvo y qué datos se usaron. */
  basis: string;
  go?: string; // sección destino
}

const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

export function insights(plan: Plan, pd: PersonalData, a: Analysis, today?: string): Insight[] {
  const out: Insight[] = [];
  const input: AnalyzeInput = { plan, states: pd.states, settings: pd.settings, selection: pd.electiveSelection, today };
  const { progress: p, credits: c, hours: h, exception: ex } = a;
  const nm = (id: string) => getSubject(plan, id).name;

  if (p.aprobadas === 0 && p.regulares === 0 && p.cursando === 0 && c.approved === 0) {
    out.push({ id: 'empty', tone: 'info', title: 'Cargá tu situación académica para recibir recomendaciones.', basis: 'No hay materias con estado distinto de "No cursada".', go: 'plan' });
  }

  out.push({
    id: 'oblig', tone: 'info',
    title: `Te quedan ${plural(p.pendientesCursar, 'materia obligatoria', 'materias obligatorias')} por cursar${p.cursando ? ` (más ${p.cursando} en curso)` : ''}.`,
    detail: `${p.aprobadas} aprobadas, ${p.regulares} regulares y ${p.pendientesAprobar} sin aprobar de ${p.total}.`,
    basis: `Obligatorias con estado "No cursada" o "Libre" (${p.pendientesCursar}) sobre un total de ${p.total} del plan.`, go: 'obligatorias',
  });

  if (p.pendientesFinal > 0) {
    out.push({
      id: 'finales', tone: p.finalesHabilitados ? 'good' : 'warn',
      title: `Tenés ${plural(p.pendientesFinal, 'final pendiente', 'finales pendientes')}, de los cuales ${p.finalesHabilitados} ${p.finalesHabilitados === 1 ? 'está habilitado' : 'están habilitados'}.`,
      detail: p.finalesHabilitados < p.pendientesFinal ? 'Los no habilitados esperan que apruebes correlativas.' : undefined,
      basis: 'Materias obligatorias en estado "Regular" (final pendiente) y su cumplimiento de correlatividades de aprobación.', go: 'finales',
    });
  }

  if (!c.completed) {
    out.push({
      id: 'creditos', tone: 'info',
      title: `Te faltan ${c.pending} créditos electivos para completar el requisito de ${c.required}.`,
      detail: c.minElectivesTotal != null ? `Como mínimo necesitás aprobar ${plural(c.minElectivesTotal, 'electiva', 'electivas')} más.` : undefined,
      basis: `${c.approved} créditos aprobados de ${c.required}. Mínimo de electivas = tomando primero las de más créditos entre las no aprobadas.`, go: 'electivas',
    });
    const cs = comboSets(a.ctx, a.evals, c.pending);
    const now = cs.cursableNow[0];
    if (now) {
      out.push({
        id: 'combo', tone: 'good',
        title: `Podés alcanzar los créditos electivos cursando: ${comboLabel(a.ctx, now)}.`,
        detail: `${now.credits} créditos con ${plural(now.count, 'electiva', 'electivas')}${now.overshoot ? ` (te pasás ${now.overshoot})` : ''}. Todas cursables con tu situación actual.`,
        basis: `Se evaluaron ${cs.total.toLocaleString('es-AR')} combinaciones mínimas de electivas; se muestra la de menos materias entre las cursables hoy.`, go: 'electivas',
      });
    } else if (cs.minCount[0]) {
      const m = cs.minCount[0];
      out.push({
        id: 'combo', tone: 'warn',
        title: `Aún no hay una combinación de electivas cursable hoy que complete los ${c.required} créditos.`,
        detail: `La de menos materias sería ${comboLabel(a.ctx, m)}, pero incluye electivas bloqueadas por correlatividades.`,
        basis: `Se evaluaron ${cs.total.toLocaleString('es-AR')} combinaciones mínimas.`, go: 'electivas',
      });
    }
  }

  // Finales: mejor final / mejor par
  const rep = recommendFinals(input, a, 'general');
  const top = rep.habilitados[0];
  if (top && (top.newCursableObl.length + top.newCursableElec.length + top.newFinals.length) > 0) {
    const second = rep.habilitados[1];
    let txt = `Si aprobás «${nm(top.id)}», habilitás ${top.newCursableObl.length + top.newCursableElec.length} materia(s) para cursar y ${top.newFinals.length} final(es).`;
    let basis = `Se simuló aprobar cada final habilitado y se compararon materias cursables/finales antes y después (${rep.habilitados.length} finales evaluados).`;
    if (second) {
      const sim = simulate(plan, pd, { items: [{ id: top.id, outcome: 'aprobada' }, { id: second.id, outcome: 'aprobada' }] }, today);
      txt = `Si aprobás «${nm(top.id)}» y «${nm(second.id)}», habilitás el cursado de ${sim.newCursable.length} materia(s) y ${sim.newFinals.length} final(es) más.`;
      basis += ' El par corresponde a los dos primeros del ranking, simulados juntos.';
    }
    out.push({ id: 'topfinal', tone: 'good', title: txt, basis, go: 'finales' });
  }

  const cursandoIds = plan.subjects.filter((s) => a.ctx.st[s.id] === 'cursando').map((s) => s.id);
  if (cursandoIds.length) {
    const sim = simulate(plan, pd, { items: cursandoIds.map((id) => ({ id, outcome: 'regular' as const })) }, today);
    out.push({
      id: 'cursando', tone: 'info',
      title: `Si regularizás las ${cursandoIds.length} materias que estás cursando, podrías cursar ${sim.newCursable.length} más.`,
      detail: sim.newCursable.length ? sim.newCursable.map(nm).join(', ') : undefined,
      basis: 'Simulación: todas las materias "Cursando" pasan a "Regular" sin tocar tus datos reales.', go: 'simulador',
    });
  }

  // Excepción
  const unit = ex.unit === 'semanal' ? 'hs semanales' : 'hs totales estimadas';
  if (ex.level === 'alcanzado') {
    out.push({ id: 'exc', tone: 'alert', title: `Tu carga pendiente (${ex.value} ${unit}) está en o por debajo del límite de referencia de ${pd.settings.umbralExcepcion} hs.`, detail: 'Verificá los demás requisitos de la normativa antes de solicitar la excepción.', basis: 'Carga pendiente calculada según Configuración. La elegibilidad no depende sólo de las horas.', go: 'excepcion' });
  } else if (ex.level === 'proximo') {
    out.push({ id: 'exc', tone: 'alert', title: `Estás próximo al límite de referencia: te faltan reducir ${ex.toLimit} ${unit} para llegar a ${pd.settings.umbralExcepcion}.`, basis: `Carga pendiente ${ex.value} ${unit}; umbral de alerta ${pd.settings.umbralAlerta}.`, go: 'excepcion' });
  } else if (ex.value - pd.settings.umbralAlerta <= 20) {
    out.push({ id: 'exc', tone: 'warn', title: `Estás a ${ex.toAlert} ${unit} de alcanzar el umbral de alerta de la excepción (${pd.settings.umbralAlerta}).`, basis: `Carga pendiente ${ex.value} ${unit} menos umbral ${pd.settings.umbralAlerta}.`, go: 'excepcion' });
  }

  // Cuello de botella
  const bn = bottlenecks(a)[0];
  if (bn) {
    out.push({ id: 'bn', tone: 'warn', title: `«${nm(bn.id)}» representa actualmente tu principal bloqueo académico: condiciona ${plural(bn.blocked, 'materia pendiente', 'materias pendientes')}.`, basis: 'Materias no aprobadas ordenadas por cantidad de dependientes (directos e indirectos) todavía no cursados.', go: 'correlatividades' });
  }

  // Vencimientos
  for (const s of plan.subjects) {
    if (a.expired.has(s.id)) {
      out.push({ id: `venc-${s.id}`, tone: 'alert', title: `La regularidad de «${s.name}» figura vencida.`, basis: `Fecha de vencimiento ${pd.states[s.id]?.vencimientoRegularidad}.`, go: 'plan' });
    } else if (a.ctx.st[s.id] === 'regular') {
      const f = finalImpact(input, a, s.id);
      if (f.vencimientoProximo && f.diasVencimiento != null) out.push({ id: `venc-${s.id}`, tone: 'alert', title: `La regularidad de «${s.name}» vence en ${f.diasVencimiento} días.`, basis: `Vencimiento cargado: ${pd.states[s.id]?.vencimientoRegularidad}.`, go: 'finales' });
    }
  }

  if (a.enabledCursar.length) {
    out.push({ id: 'cursables', tone: 'good', title: `Hoy podés cursar ${plural(a.enabledCursar.length, 'materia', 'materias')}.`, detail: a.enabledCursar.slice(0, 8).map(nm).join(', ') + (a.enabledCursar.length > 8 ? '…' : ''), basis: 'Materias sin cursar con todas las correlatividades de cursada cumplidas.', go: 'plan' });
  }
  return out;
}
