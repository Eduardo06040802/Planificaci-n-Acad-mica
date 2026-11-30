import { useMemo, useState } from 'react';
import { OBJECTIVE_LABEL, recommendFinals, type FinalImpact, type Objective } from '../../engine/finals';
import { getSubject } from '../../engine/core';
import { useStore } from '../../store/AppStore';
import { Callout, PageHead } from '../components/common';
import { useUI } from '../ui-context';

export function FinalesPage() {
  const { plan, analysis: a, data, setStatus } = useStore();
  const { openSubject, toast } = useUI();
  const [obj, setObj] = useState<Objective>('general');
  const rep = useMemo(() => recommendFinals({ plan, states: data.states, settings: data.settings, selection: data.electiveSelection }, a, obj), [plan, data, a, obj]);
  const nm = (id: string) => getSubject(plan, id).name;

  const Card = ({ f, i }: { f: FinalImpact; i: number }) => {
    const s = getSubject(plan, f.id);
    return (
      <div className="card" data-testid={`final-${f.id}`}>
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div><span className="muted small">#{i + 1}</span> <a href="#" className="strong" onClick={(e) => { e.preventDefault(); openSubject(f.id); }}>{s.name}</a> {s.kind === 'electiva' && <span className="chip n">Electiva · {s.credits} créd.</span>}</div>
          <span className={`chip pri-${f.priority}`}>Prioridad {f.priority}</span>
        </div>
        {!f.habilitado && <Callout tone="warn"><span className="small">{f.faltante} Su impacto se aplicaría una vez que puedas rendirla.</span></Callout>}
        <p className="small" style={{ margin: '.4rem 0' }}>Si aprobás esta materia {f.bullets[0]}</p>
        <div className="row small">
          {f.critical && <span className="chip pri-alta">Materia crítica</span>}
          {f.vencimientoProximo && <span className="chip pri-alta">Regularidad por vencer</span>}
        </div>
        {f.closer.length > 0 && (
          <details><summary>Podrían habilitarse en el futuro ({f.closer.length}) — todavía requieren otras correlativas</summary>
            <ul className="tight small">{f.closer.map((c) => <li key={c.id}><strong>{nm(c.id)}</strong>: falta {c.remaining}</li>)}</ul></details>
        )}
        {f.habilitado && <div className="row mt"><button className="btn sm primary" onClick={() => { setStatus(f.id, 'aprobada'); toast(`«${s.name}» marcada como aprobada.`); }}>Ya la aprobé</button></div>}
      </div>
    );
  };

  return (
    <>
      <PageHead title="¿Qué final me conviene rendir?" sub="Se evalúan todas tus materias regulares y se simula qué pasaría al aprobar cada una. Pesa más destrabar obligatorias; las electivas cuentan sólo si te hacen falta para completar los créditos. Se recalcula cada vez que cambiás tu situación." />
      <div className="row mb"><label className="row small"><strong>Ordenar según:</strong>
        <select value={obj} onChange={(e) => setObj(e.target.value as Objective)} aria-label="Objetivo del ranking">{(['general', 'obligatorias', 'electivas', 'horas'] as Objective[]).map((o) => <option key={o} value={o}>{OBJECTIVE_LABEL[o]}</option>)}</select></label></div>
      <h2>Finales habilitados para rendir ahora ({rep.habilitados.length})</h2>
      {rep.habilitados.length === 0 && <p className="muted">No tenés finales habilitados. Regularizá materias o aprobá las correlativas pendientes de tus regulares.</p>}
      <div className="grid g2">{rep.habilitados.map((f, i) => <Card key={f.id} f={f} i={i} />)}</div>
      <h2 className="mt">Regulares con final aún no habilitado ({rep.noHabilitados.length})</h2>
      <p className="small muted">No se recomienda rendirlos todavía: primero cumplí los requisitos indicados.</p>
      <div className="grid g2">{rep.noHabilitados.map((f, i) => <Card key={f.id} f={f} i={i} />)}</div>
    </>
  );
}
