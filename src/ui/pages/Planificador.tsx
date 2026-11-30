import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import type { Period, PeriodTerm } from '../../domain/types';
import { getSubject } from '../../engine/core';
import { STRATEGY_LABEL, TERM_LABEL, evaluatePeriods, newId, suggestPlan, type Strategy, type StrategyResult } from '../../engine/planner';
import { useStore } from '../../store/AppStore';
import { Callout, PageHead, fmt } from '../components/common';
import { useUI } from '../ui-context';

export function PlanificadorPage() {
  const { plan, data, analysis: a, setPeriods } = useStore();
  const { confirm, toast } = useUI();
  const nowY = new Date().getFullYear();
  const [year, setYear] = useState(nowY + 1);
  const [term, setTerm] = useState<PeriodTerm>('1C');
  const [strategy, setStrategy] = useState<Strategy>('rapido');
  const [maxW, setMaxW] = useState(24);
  const [optimista, setOptimista] = useState(true);
  const [prop, setProp] = useState<StrategyResult | null>(null);
  const res = useMemo(() => evaluatePeriods(plan, data), [plan, data]);
  const nm = (id: string) => getSubject(plan, id).name;

  const upd = (id: string, fn: (p: Period) => Period) => setPeriods(data.periods.map((p) => (p.id === id ? fn(p) : p)));
  const addPeriod = () => { if (data.periods.some((p) => p.year === year && p.term === term)) { toast('Ya existe ese período.'); return; } setPeriods([...data.periods, { id: newId('p'), year, term, items: [] }]); };
  const adoptProposal = async (replace: boolean) => {
    if (!prop) return;
    if (replace && data.periods.length && !(await confirm({ title: 'Reemplazar planificación', body: 'Se reemplazarán tus períodos actuales por la propuesta estimada.', confirmLabel: 'Reemplazar', danger: true }))) return;
    setPeriods(replace ? prop.periods : [...data.periods, ...prop.periods]); setProp(null); toast('Propuesta incorporada a tu planificador (marcada como estimada).');
  };

  return (
    <>
      <PageHead title="Planificador de cursado" sub="Armá períodos y mirá qué correlatividades cumplís y qué habilitás. La oferta futura NO está en el documento: todo es estimado." />
      <div className="mb"><Callout tone="info"><span className="small">El plan no informa disponibilidad, horarios ni cupos. Las propuestas automáticas son <strong>escenarios estimados</strong> con los supuestos que se detallan. En cada período se asume que las materias que se cursan terminan regulares (o aprobadas, según elijas) antes del siguiente.</span></Callout></div>

      <div className="card mb">
        <h2>Sugerir una estrategia</h2>
        <div className="row">
          <select value={strategy} onChange={(e) => setStrategy(e.target.value as Strategy)} aria-label="Estrategia">{(Object.keys(STRATEGY_LABEL) as Strategy[]).map((s) => <option key={s} value={s}>{STRATEGY_LABEL[s]}</option>)}</select>
          <label className="row small">Tope hs/sem por período <input type="number" min={2} max={60} value={maxW} onChange={(e) => setMaxW(Number(e.target.value))} style={{ width: 70 }} /></label>
          <label className="row small">Desde <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ width: 80 }} aria-label="Año de inicio" /></label>
          <label className="row small"><input type="checkbox" checked={optimista} onChange={(e) => setOptimista(e.target.checked)} /> Asumir finales aprobados antes del siguiente período</label>
          <button className="btn primary" onClick={() => setProp(suggestPlan(plan, data, strategy, { maxWeekly: maxW, startYear: year, optimista }))}>Generar propuesta</button>
        </div>
        {prop && (
          <div className="mt" data-testid="proposal">
            <h3>Propuesta estimada: {prop.periods.filter((p) => p.term !== 'F').length} períodos{prop.finishesAt ? ` · finalizaría en ${prop.finishesAt}` : ''}{prop.hitThresholdAt ? ` · alcanzarías el umbral horario en ${prop.hitThresholdAt}` : ''}</h3>
            {prop.periods.length === 0 && <p className="muted small">No se encontraron materias habilitables con los datos actuales.</p>}
            {prop.periods.map((p) => <div key={p.id} className="small" style={{ padding: '.15rem 0' }}><strong>{p.year} · {TERM_LABEL[p.term]}:</strong> {p.items.map((i) => nm(i.id)).join(', ')}</div>)}
            <ul className="tight small muted">{prop.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            <div className="row"><button className="btn primary" onClick={() => adoptProposal(true)} disabled={!prop.periods.length}>Usar como mi plan (reemplaza)</button><button className="btn" onClick={() => adoptProposal(false)} disabled={!prop.periods.length}>Agregar a mi plan</button><button className="btn" onClick={() => setProp(null)}>Descartar</button></div>
          </div>
        )}
      </div>

      <div className="row mb"><h2 style={{ margin: 0 }}>Mis períodos</h2>
        <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ width: 80 }} aria-label="Año" />
        <select value={term} onChange={(e) => setTerm(e.target.value as PeriodTerm)} aria-label="Período">{(['1C', '2C', 'A', 'V', 'F'] as PeriodTerm[]).map((t) => <option key={t} value={t}>{TERM_LABEL[t]}</option>)}</select>
        <button className="btn primary" onClick={addPeriod}>Agregar período</button></div>
      {res.length === 0 && <p className="muted">Todavía no armaste ningún período.</p>}
      <div className="grid g2">
        {res.map((r) => {
          const pe = r.period;
          const avail = plan.subjects.filter((s) => a.ctx.st[s.id] !== 'aprobada' && !pe.items.some((i) => i.id === s.id));
          return (
            <div key={pe.id} className="card" data-testid={`period-${pe.year}-${pe.term}`}>
              <div className="row between"><h2 style={{ margin: 0 }}>{pe.year} · {TERM_LABEL[pe.term]} {pe.estimated && <span className="chip n">estimado</span>}</h2>
                <button className="btn sm icon-btn" aria-label="Eliminar período" onClick={() => setPeriods(data.periods.filter((p) => p.id !== pe.id))}><Trash2 size={14} /></button></div>
              <div className="row small muted" style={{ margin: '.4rem 0' }}>
                <span><strong>{r.count}</strong> materias</span><span><strong>{r.weekly}</strong> hs/sem</span><span>≈<strong>{fmt(r.total)}</strong> hs totales</span><span>+<strong>{r.creditsProjected}</strong> créditos electivos proyectados</span>
              </div>
              {r.warnings.map((w, i) => <p key={i} className="xs muted">{w}</p>)}
              {r.items.map((it) => (
                <div key={it.id} style={{ borderTop: '1px solid var(--border)', padding: '.4rem 0' }}>
                  <div className="row between"><span className="small strong">{it.habilitada || it.outcome === 'aprobada' && !it.warnings.length ? <CheckCircle2 size={14} style={{ color: 'var(--apr)', verticalAlign: -2 }} /> : <AlertTriangle size={14} style={{ color: 'var(--cur)', verticalAlign: -2 }} />} {nm(it.id)}</span>
                    <span className="row"><select value={it.outcome} aria-label={`Resultado de ${nm(it.id)}`} onChange={(e) => upd(pe.id, (p) => ({ ...p, items: p.items.map((x) => (x.id === it.id ? { ...x, outcome: e.target.value as 'regular' | 'aprobada' } : x)) }))}><option value="regular">Regularizar</option><option value="aprobada">Aprobar (con final)</option></select>
                      <button className="btn sm icon-btn" aria-label="Quitar" onClick={() => upd(pe.id, (p) => ({ ...p, items: p.items.filter((x) => x.id !== it.id) }))}><Trash2 size={14} /></button></span></div>
                  {it.warnings.map((w, i) => <div key={i} className="xs" style={{ color: 'var(--cur)' }}>⚠ {w}</div>)}
                  {!it.habilitada && <div className="xs muted">{it.reason}</div>}
                  <div className="xs muted">Cumplidas: {it.met.length ? it.met.map(nm).join(', ') : '—'} · Pendientes: {it.pending.length ? it.pending.map(nm).join(', ') : '—'}{it.finalesPrevios.length ? ` · Finales a aprobar antes: ${it.finalesPrevios.map(nm).join(', ')}` : ''}</div>
                </div>
              ))}
              <div className="row mt"><select value="" onChange={(e) => e.target.value && upd(pe.id, (p) => ({ ...p, items: [...p.items, { id: e.target.value, outcome: 'regular' }] }))} aria-label="Agregar materia al período" style={{ maxWidth: 260 }}><option value="">Agregar materia…</option>{avail.map((s) => <option key={s.id} value={s.id}>{s.kind !== 'electiva' ? `${s.id} · ${s.name}` : `${s.name} (Elec.)`}</option>)}</select></div>
              <p className="small mt"><strong>Al finalizar este período podrías habilitar:</strong> {r.willEnable.length ? r.willEnable.map(nm).join(', ') : 'ninguna materia nueva'}</p>
            </div>
          );
        })}
      </div>
    </>
  );
}
