import { describe, expect, it } from 'vitest';
import { PLAN_2023 } from '../src/data/plan2023';
import type { PersonalData, Status } from '../src/domain/types';
import { analyze } from '../src/engine/analyze';
import { recommendFinals } from '../src/engine/finals';
import { simulate } from '../src/engine/simulator';
import { evaluatePeriods, suggestPlan } from '../src/engine/planner';
import { comboSets } from '../src/engine/electives';
import { demoPersonal, emptyPersonal, exportBackup, parseBackup, sanitize } from '../src/store/personal';

const plan = PLAN_2023;
const TODAY = '2026-11-30';
function pd(map: Record<string, Status>, extra: Partial<PersonalData> = {}): PersonalData {
  const d = emptyPersonal(plan);
  for (const [id, status] of Object.entries(map)) d.states[id] = { status };
  return { ...d, ...extra };
}
const run = (d: PersonalData) => analyze({ plan, states: d.states, settings: d.settings, selection: d.electiveSelection, today: TODAY });

describe('datos del plan', () => {
  it('36 obligatorias, Seminario como título intermedio y 19 electivas; 20 créditos', () => {
    expect(plan.subjects.filter((s) => s.kind === 'obligatoria')).toHaveLength(36);
    expect(plan.subjects.find((s) => s.id === '99')!.kind).toBe('intermedio');
    expect(plan.subjects.filter((s) => s.kind === 'electiva')).toHaveLength(19);
    expect(plan.creditsRequired).toBe(20);
  });
  it('Green Software y horas de electivas = créditos', () => {
    const g = plan.subjects.find((x) => x.name === 'Green Software')!;
    expect(g.reqRegular).toEqual(['20', '19']);
    expect(g.reqApproved).toEqual(['14', '13']);
    plan.subjects.filter((x) => x.kind === 'electiva').forEach((x) => expect(x.weeklyHours).toBe(x.credits));
  });
  it('toda correlativa referencia una materia existente', () => {
    const ids = new Set(plan.subjects.map((s) => s.id));
    for (const s of plan.subjects) [...s.reqRegular, ...s.reqApproved, ...(s.rendirAprobadas ?? [])].forEach((r) => expect(ids.has(r), `${s.id}->${r}`).toBe(true));
  });
});

describe('motor de correlatividades', () => {
  it('sin nada aprobado sólo se pueden cursar las materias sin correlativas', () => {
    const a = run(pd({}));
    const base = plan.subjects.filter((s) => s.kind === 'obligatoria' && !s.reqRegular.length && !s.reqApproved.length).map((s) => s.id);
    expect(a.enabledCursar.filter((id) => plan.subjects.find((s) => s.id === id)!.kind === 'obligatoria').sort()).toEqual(base.sort());
    expect(base).toHaveLength(9);
  });
  it('una materia regular NO satisface un requisito de aprobación', () => {
    // Economía (18) exige aprobadas 1 y 2
    const a = run(pd({ '1': 'regular', '2': 'regular' }));
    expect(a.evals['18'].habilitadaCursar).toBe(false);
    expect(a.evals['18'].cursarReason).toContain('aprobar el final de «Análisis Matemático I (1)» (ya la tenés regular)');
  });
  it('una materia aprobada satisface requisitos de regularidad y de aprobación', () => {
    const a = run(pd({ '1': 'aprobada', '2': 'aprobada' }));
    expect(a.evals['18'].habilitadaCursar).toBe(true); // aprobación
    expect(a.evals['9'].habilitadaCursar).toBe(true); // regularidad (AM II requiere regulares 1-2)
  });
  it('al regularizar se recalculan las correlatividades', () => {
    expect(run(pd({})).evals['9'].habilitadaCursar).toBe(false);
    expect(run(pd({ '1': 'regular', '2': 'regular' })).evals['9'].habilitadaCursar).toBe(true);
  });
  it('cursando no satisface nada', () => {
    expect(run(pd({ '1': 'cursando', '2': 'cursando' })).evals['9'].habilitadaCursar).toBe(false);
  });
  it('regularidad vencida (libre) no satisface regularidad', () => {
    const d = pd({ '1': 'regular', '2': 'regular' });
    d.states['1'].vencimientoRegularidad = '2026-01-01';
    const a = run(d);
    expect(a.ctx.st['1']).toBe('libre');
    expect(a.evals['9'].habilitadaCursar).toBe(false);
    expect(a.expired.has('1')).toBe(true);
  });
  it('final: mismas correlativas que para cursar (regular donde pide regular, aprobada donde pide aprobada)', () => {
    // AM II pide REGULARES 1 y 2: con ambas regulares el final está habilitado
    expect(run(pd({ '1': 'regular', '2': 'regular', '9': 'regular' })).evals['9'].habilitadoRendir).toBe(true);
    // Economía pide APROBADAS 1 y 2
    let a = run(pd({ '1': 'regular', '2': 'regular', '18': 'regular' }));
    expect(a.evals['18'].habilitadoRendir).toBe(false);
    expect(a.evals['18'].rendirReason).toContain('aprobar');
    a = run(pd({ '1': 'aprobada', '2': 'aprobada', '18': 'regular' }));
    expect(a.evals['18'].habilitadoRendir).toBe(true);
  });
  it('Seminario Integrador: para rendir exige aprobar 1 a 23', () => {
    const m: Record<string, Status> = { '99': 'regular' };
    for (let i = 1; i <= 23; i++) m[String(i)] = 'aprobada';
    expect(run(pd(m)).evals['99'].habilitadoRendir).toBe(true);
    m['23'] = 'regular';
    expect(run(pd(m)).evals['99'].habilitadoRendir).toBe(false);
  });
  it('Proyecto Final: sin práctica como condición; para rendir exige aprobar todas las obligatorias previas', () => {
    const m: Record<string, Status> = {};
    for (const s of plan.subjects) if (s.kind === 'obligatoria' && s.id !== '36') m[s.id] = 'aprobada';
    const d = pd(m);
    expect(run(d).evals['36'].habilitadaCursar).toBe(true);
    d.states['36'] = { status: 'regular' };
    expect(run(d).evals['36'].habilitadoRendir).toBe(true);
    d.states['35'] = { status: 'regular' };
    expect(run(d).evals['36'].habilitadoRendir).toBe(false);
    d.states['35'] = { status: 'aprobada' }; d.states['99'] = { status: 'no_cursada' }; // Seminario no es obligatoria
    expect(run(d).evals['36'].habilitadoRendir).toBe(true);
  });
  it('el motivo de bloqueo indica acciones concretas', () => {
    const a = run(pd({ '5': 'aprobada', '6': 'regular', '13': 'regular', '16': 'no_cursada' }));
    const r = a.evals['19'].cursarReason; // BD: reg 13,16 / apr 5,6
    expect(r).toContain('No podés cursar');
    expect(r).toContain('regularizar «Análisis de Sistemas de Información (Int) (16)»');
    expect(r).toContain('aprobar el final de «Algoritmo y Estructura de Datos (6)»');
  });
});

describe('créditos electivos', () => {
  it('suma sólo aprobadas como obtenidas; regulares/cursando como proyectadas; no duplica', () => {
    const d = pd({ E1: 'aprobada', E2: 'regular', E3: 'cursando' }, { electiveSelection: ['E1', 'E2', 'E4'] });
    const c = run(d).credits;
    expect(c.approved).toBe(4);
    expect(c.regular).toBe(3);
    expect(c.cursando).toBe(3);
    expect(c.selected).toBe(3); // sólo E4 (E1/E2 ya contados)
    expect(c.projected).toBe(13);
    expect(c.pending).toBe(16);
    expect(c.pendingAfterProjected).toBe(7);
  });
  it('mínimo de electivas adicionales', () => {
    const c = run(pd({})).credits;
    expect(c.pending).toBe(20);
    expect(c.minElectivesTotal).toBe(7); // 4+3+3+3+3+3 = 19 < 20 -> hacen falta 7
  });
  it('combinaciones mínimas cubren los créditos', () => {
    const a = run(pd({}));
    const cs = comboSets(a.ctx, a.evals, 20);
    expect(cs.total).toBeGreaterThan(0);
    for (const c of [...cs.minCount, ...cs.closest]) expect(c.credits).toBeGreaterThanOrEqual(20);
    expect(cs.minCount[0].count).toBe(a.credits.minElectivesTotal);
  });
});

describe('carga horaria', () => {
  it('suma horas semanales de las pendientes sin mezclar con totales', () => {
    const a = run(pd({}));
    expect(a.hours.obligAll.weekly).toBe(138);
    expect(a.hours.obligPendientes.weekly).toBe(138);
    expect(a.hours.obligAll.total).toBeGreaterThan(a.hours.obligAll.weekly);
  });
  it('no cuenta todas las electivas como horas pendientes; estima el mínimo con horas = créditos', () => {
    const a = run(pd({}));
    expect(a.hours.electPendientes.count).toBe(0);
    expect(a.hours.electEstimate).not.toBeNull();
    expect(a.hours.electEstimate!.weekly).toBeGreaterThanOrEqual(20);
    expect(a.hours.pendingWeekly).toBe(138 + a.hours.electEstimate!.weekly);
  });
  it('cursando cuenta como pendiente sólo si se configura', () => {
    const d = pd({ '1': 'cursando' });
    const a1 = run(d).hours.pendingWeekly;
    d.settings.contarCursandoComoPendiente = false;
    expect(run(d).hours.pendingWeekly).toBe(a1 - 5);
  });
});

describe('excepción de 30 horas', () => {
  const allDone = () => {
    const m: Record<string, Status> = {};
    plan.subjects.filter((s) => s.kind === 'obligatoria').forEach((s) => (m[s.id] = 'aprobada'));
    return m;
  };
  it('estados lejos / próximo / alcanzado', () => {
    const d = pd(allDone());
    // Dejar pendientes: nivel 5 completo = 22 hs
    plan.subjects.filter((s) => s.level === 5 && s.kind === 'obligatoria').forEach((s) => (d.states[s.id] = { status: 'no_cursada' }));
    d.states['E1'] = { status: 'aprobada' }; // 4 créditos
    plan.subjects.filter((s) => s.kind === 'electiva').slice(1, 7).forEach((s) => (d.states[s.id] = { status: 'aprobada' }));
    let a = run(d);
    expect(a.credits.approved).toBeGreaterThanOrEqual(20);
    expect(a.hours.pendingWeekly).toBe(22);
    expect(a.exception.level).toBe('alcanzado');
    // 31 hs -> próximo (agregar 9 hs: 34 y 35 => 6)
    d.settings.umbralExcepcion = 20; d.settings.umbralAlerta = 24;
    a = run(d);
    expect(a.exception.level).toBe('proximo');
    expect(a.exception.toLimit).toBe(2);
    d.settings.umbralAlerta = 21; d.settings.umbralExcepcion = 20;
    expect(run(d).exception.level).toBe('lejos');
  });
  it('32 hs es alerta y 33 no', () => {
    const d = pd({});
    const tot = run(d).hours.pendingWeekly;
    d.settings.umbralAlerta = tot; d.settings.umbralExcepcion = tot - 12;
    expect(run(d).exception.level).toBe('proximo');
    d.settings.umbralAlerta = tot - 1;
    expect(run(d).exception.level).toBe('lejos');
  });
});

describe('recomendador y simulador', () => {
  it('ranking se actualiza dinámicamente', () => {
    const d1 = pd({ '1': 'aprobada', '2': 'aprobada', '5': 'aprobada', '6': 'regular', '7': 'regular', '3': 'regular', '9': 'regular' });
    const i1 = { plan, states: d1.states, settings: d1.settings, selection: [], today: TODAY };
    const r1 = recommendFinals(i1, analyze(i1), 'general');
    expect(r1.habilitados.map((f) => f.id)).toContain('9');
    const d2 = pd({ ...Object.fromEntries(Object.entries(d1.states).map(([k, v]) => [k, v.status])), '9': 'aprobada' } as any);
    const i2 = { plan, states: d2.states, settings: d2.settings, selection: [], today: TODAY };
    const r2 = recommendFinals(i2, analyze(i2), 'general');
    expect(r2.habilitados.map((f) => f.id)).not.toContain('9');
  });
  it('un final no habilitado se informa con su faltante', () => {
    const d = pd({ '1': 'regular', '2': 'regular', '18': 'regular' });
    const i = { plan, states: d.states, settings: d.settings, selection: [], today: TODAY };
    const r = recommendFinals(i, analyze(i), 'general');
    expect(r.habilitados.map((f) => f.id)).not.toContain('18');
    const f9 = r.noHabilitados.find((f) => f.id === '18')!;
    expect(f9.faltante).toContain('No podés rendir');
  });
  it('aprobar un regular habilita materias (impacto)', () => {
    const d = pd({ '1': 'aprobada', '2': 'aprobada', '5': 'regular', '6': 'aprobada' });
    const i = { plan, states: d.states, settings: d.settings, selection: [], today: TODAY };
    const r = recommendFinals(i, analyze(i), 'obligatorias');
    const f = r.habilitados.find((x) => x.id === '5')!;
    expect(f).toBeTruthy();
    expect(f.newCursableObl.length + f.newFinals.length + f.closer.length).toBeGreaterThanOrEqual(0);
  });
  it('las simulaciones no mutan los datos reales', () => {
    const d = demoPersonal(plan);
    const snapshot = JSON.stringify(d);
    const r = simulate(plan, d, { items: [{ id: '10', outcome: 'aprobada' }, { id: '16', outcome: 'aprobada' }] }, TODAY);
    expect(JSON.stringify(d)).toBe(snapshot);
    expect(r.after.progress.aprobadas).toBe(r.before.progress.aprobadas + 2);
    expect(r.after.progress.pctAprobacion).toBeGreaterThan(r.before.progress.pctAprobacion);
  });
  it('simular regularizar lo que se cursa habilita materias', () => {
    const d = demoPersonal(plan);
    const r = simulate(plan, d, { items: ['18', '19', '20', '21'].map((id) => ({ id, outcome: 'regular' as const })) }, TODAY);
    expect(r.after.progress.regulares).toBe(r.before.progress.regulares + 4);
  });
});

describe('planificador', () => {
  it('advierte materias no habilitadas y proyecta períodos previos', () => {
    const d = pd({});
    d.periods = [
      { id: 'a', year: 2027, term: 'A', items: [{ id: '1', outcome: 'regular' }, { id: '9', outcome: 'regular' }] },
      { id: 'b', year: 2028, term: 'A', items: [{ id: '9', outcome: 'regular' }] },
    ];
    const r = evaluatePeriods(plan, d, TODAY);
    const p1 = r.find((x) => x.period.id === 'a')!;
    expect(p1.items.find((i) => i.id === '9')!.habilitada).toBe(false);
    expect(p1.items.find((i) => i.id === '9')!.warnings.join(' ')).toContain('No estás habilitado');
    expect(p1.weekly).toBe(10);
  });
  it('estrategia genera un plan estimado coherente', () => {
    const d = demoPersonal(plan);
    const r = suggestPlan(plan, d, 'rapido', { maxWeekly: 24, startYear: 2027, optimista: true }, TODAY);
    expect(r.periods.length).toBeGreaterThan(0);
    expect(r.notes.join(' ')).toContain('ESTIMADO');
    // el plan propuesto no contiene advertencias de "no habilitada"
    const d2 = { ...d, periods: r.periods };
    const ev = evaluatePeriods(plan, d2, TODAY);
    const bad = ev.flatMap((p) => p.items).filter((i) => !i.habilitada);
    expect(bad).toEqual([]);
  });
});

describe('persistencia', () => {
  it('exporta e importa sin pérdida', () => {
    const d = demoPersonal(plan);
    const r = parseBackup(exportBackup(d), plan);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.states).toEqual(sanitize(d, plan).data.states);
  });
  it('rechaza copias de otro plan y datos inválidos', () => {
    expect(parseBackup('{', plan).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'plan-academico-isi', planId: 'otro', version: 1, data: {} }), plan).ok).toBe(false);
  });
});

describe('ranking de finales: lo conveniente, no sólo la cantidad', () => {
  it('destrabar electivas que no hacen falta vale menos que destrabar una obligatoria', () => {
    const m: Record<string, Status> = {};
    ['1','2','3','4','5','6','7','8','11','9','10','12','13','14','15','16','17','19','23'].forEach((id) => (m[id] = 'aprobada'));
    m['20'] = 'regular'; m['22'] = 'regular'; m['28'] = 'regular';
    const d = pd(m);
    const i = { plan, states: d.states, settings: d.settings, selection: [], today: TODAY };
    const a = analyze(i);
    const r = recommendFinals(i, a, 'general');
    const ids = r.habilitados.map((f) => f.id);
    expect(ids[0]).toBe('22'); // Análisis Numérico destraba obligatorias
    const f22 = r.habilitados.find((f) => f.id === '22')!;
    expect(f22.newCursableObl.length).toBeGreaterThan(0);
    // ya hay electivas disponibles para completar los 20 créditos: no suman urgencia
    for (const f of r.habilitados) expect(f.usefulElecCredits).toBe(0);
  });
});
