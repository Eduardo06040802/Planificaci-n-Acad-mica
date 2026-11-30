import { BellRing } from 'lucide-react';
import { bottlenecks } from '../../engine/bottlenecks';
import { insights } from '../../engine/assistant';
import { recommendFinals } from '../../engine/finals';
import { getSubject } from '../../engine/core';
import { useStore } from '../../store/AppStore';
import { Bar, Callout, Donut, Legend, PageHead, Stat, fmt } from '../components/common';
import { useUI } from '../ui-context';
import { useMemo } from 'react';

export function Dashboard() {
  const { plan, analysis: a, data } = useStore();
  const { go, openSubject } = useUI();
  const p = a.progress, c = a.credits, h = a.hours, ex = a.exception;
  const unit = ex.unit === 'semanal' ? 'hs semanales' : 'hs totales est.';
  const ins = useMemo(() => insights(plan, data, a), [plan, data, a]);
  const top = useMemo(() => recommendFinals({ plan, states: data.states, settings: data.settings, selection: data.electiveSelection }, a, 'general').habilitados.slice(0, 3), [plan, data, a]);
  const bn = useMemo(() => bottlenecks(a).slice(0, 4), [a]);
  const pctOf = (n: number) => (p.total ? (n / p.total) * 100 : 0);

  return (
    <>
      <PageHead title="Tu carrera de un vistazo" sub="Ingeniería en Sistemas de Información · Plan 2023 · UTN-FRC" />
      {ex.level !== 'lejos' && (
        <div className="mb"><Callout tone={ex.level === 'alcanzado' ? 'alert' : 'warn'}>
          <div className="row between"><div><strong><BellRing size={14} style={{ verticalAlign: -2 }} /> {ex.level === 'alcanzado' ? `Alcanzaste el límite horario de referencia (${data.settings.umbralExcepcion} hs): verificá los demás requisitos.` : `Estás próximo al límite de referencia de la excepción (${data.settings.umbralExcepcion} hs).`}</strong>
            <div className="small">Carga pendiente: {fmt(ex.value, 1)} {unit}. Esto es un seguimiento, no una confirmación de elegibilidad.</div></div>
            <button className="btn sm" onClick={() => go('excepcion')}>Ver detalle</button></div>
        </Callout></div>
      )}

      <div className="grid g2 mb">
        <div className="card">
          <h2>Avance de la carrera</h2>
          <div className="col">
            <div><div className="row between small"><span><strong>Avance de aprobación</strong> (materias aprobadas + créditos electivos aprobados)</span><strong>{fmt(p.pctAprobacion, 1)}%</strong></div><Bar lg parts={[{ pct: p.pctAprobacion, cls: 'seg-apr', title: 'Aprobación' }]} /></div>
            <div><div className="row between small"><span><strong>Avance de cursado</strong> (aprobadas + regulares; regular cuenta como cursada)</span><strong>{fmt(p.pctCursado, 1)}%</strong></div><Bar lg parts={[{ pct: p.pctCursado, cls: 'seg-reg', title: 'Cursado' }]} /></div>
            <details><summary>¿Cómo se calcula?</summary><p className="small muted">Se suman las {p.total} obligatorias más el requisito electivo ({c.required} créditos ≈ {fmt(p.unidadesElectivas, 1)} materias de {p.creditosTipicos} créditos, el valor más frecuente del plan). No se asume que debas aprobar todas las electivas: los créditos se cuentan hasta {c.required}. Aprobación: {p.aprobadas} obligatorias + {Math.min(c.approved, c.required)} créditos. Cursado: además las regulares.</p></details>
          </div>
        </div>
        <div className="card">
          <h2>Obligatorias por estado</h2>
          <div className="row gap-lg">
            <Donut size={150} slices={[
              { value: p.aprobadas, color: 'var(--apr)', label: 'Aprobadas' }, { value: p.regulares, color: 'var(--reg)', label: 'Regulares' },
              { value: p.cursando, color: 'var(--cur)', label: 'Cursando' }, { value: p.pendientesCursar - plan.subjects.filter((s) => s.kind === 'obligatoria' && a.ctx.st[s.id] === 'libre').length, color: '#9aa3b5', label: 'Pendientes' },
              { value: plan.subjects.filter((s) => s.kind === 'obligatoria' && a.ctx.st[s.id] === 'libre').length, color: 'var(--lib)', label: 'Libres / vencidas' },
            ]} center={<div><div className="strong" style={{ fontSize: '1.4rem' }}>{p.aprobadas}/{p.total}</div><div className="xs muted">aprobadas</div></div>} />
            <Legend items={[
              { color: 'var(--apr)', label: 'Aprobadas', value: p.aprobadas }, { color: 'var(--reg)', label: 'Regulares', value: p.regulares },
              { color: 'var(--cur)', label: 'Cursando', value: p.cursando }, { color: '#9aa3b5', label: 'Pendientes de cursar', value: p.pendientesCursar - plan.subjects.filter((s) => s.kind === 'obligatoria' && a.ctx.st[s.id] === 'libre').length },
              { color: 'var(--lib)', label: 'Libres / vencidas', value: plan.subjects.filter((s) => s.kind === 'obligatoria' && a.ctx.st[s.id] === 'libre').length },
            ]} />
          </div>
          <div className="mt"><Bar parts={[{ pct: pctOf(p.aprobadas), cls: 'seg-apr', title: 'Aprobadas' }, { pct: pctOf(p.regulares), cls: 'seg-reg', title: 'Regulares' }, { pct: pctOf(p.cursando), cls: 'seg-cur', title: 'Cursando' }]} /></div>
        </div>
      </div>

      <h2>Materias obligatorias</h2>
      <div className="kpis mb">
        <Stat value={p.total} label="Obligatorias del plan" />
        <Stat value={p.aprobadas} label="Aprobadas" tone="var(--apr)" />
        <Stat value={p.regulares} label="Regulares" tone="var(--reg)" sub="cuentan como cursadas" />
        <Stat value={p.cursando} label="Cursando" tone="var(--cur)" />
        <Stat value={p.pendientesCursar} label="Pendientes de cursar" tone="#9aa3b5" />
        <Stat value={p.pendientesFinal} label="Pendientes de rendir final" sub="regulares sin aprobar" onClick={() => go('finales')} />
        <Stat value={p.pendientesAprobar} label="Pendientes de aprobar" sub="total sin aprobar" />
        <Stat value={p.habilitadasCursar} label="Habilitadas para cursar" sub={`+${p.electivasHabilitadas} electivas`} tone="var(--hab)" onClick={() => go('plan')} />
        <Stat value={p.finalesHabilitados} label="Finales habilitados" tone="var(--hab)" onClick={() => go('finales')} />
      </div>

      <div className="grid g2 mb">
        <div className="card">
          <h2>Electivas y créditos</h2>
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}>
            <Stat value={`${c.approved}/${c.required}`} label="Créditos obtenidos" tone="var(--apr)" />
            <Stat value={c.pending} label="Créditos pendientes" />
            <Stat value={p.electivasAprobadas} label="Electivas aprobadas" sub={`${p.electivasRegulares} regulares · ${p.electivasCursando} cursando`} />
          </div>
          <div className="mt"><Bar lg parts={[{ pct: (Math.min(c.approved, c.required) / c.required) * 100, cls: 'seg-apr', title: 'Obtenidos' }, { pct: (Math.min(c.projected - c.approved, c.required - Math.min(c.approved, c.required)) / c.required) * 100, cls: 'seg-proj', title: 'Proyectados' }]} /></div>
          <p className="small muted">Obtenidos (verde) vs. proyectados (rayado: regulares, cursando y elegidos). Proyectado total: {c.projected} créditos.</p>
        </div>
        <div className="card">
          <h2>Carga horaria pendiente</h2>
          <div className="row gap-lg">
            <div><div className="big">{fmt(h.pendingWeekly, 1)}</div><div className="small muted">hs semanales pendientes</div></div>
            <div><div className="strong" style={{ fontSize: '1.4rem' }}>≈ {fmt(h.pendingTotal)}</div><div className="small muted">hs totales estimadas</div></div>
          </div>
          <p className="small muted">Obligatorias pendientes{data.settings.contarCursandoComoPendiente ? ' (incluye las que estás cursando)' : ''} + electivas necesarias. {h.incomplete && <strong>Cálculo incompleto: faltan horas de electivas (ver Configuración).</strong>}</p>
          <button className="btn sm" onClick={() => go('excepcion')}>Seguimiento de excepción</button>
        </div>
      </div>

      <div className="grid g2 mb">
        <div className="card">
          <h2>Asistente académico</h2>
          <div className="col">
            {ins.slice(0, 8).map((i) => (
              <Callout key={i.id} tone={i.tone}>
                <div><strong>{i.title}</strong>{i.detail && <div className="small">{i.detail}</div>}</div>
                <details><summary>¿Cómo se obtuvo?</summary><p className="small muted">{i.basis}</p></details>
                {i.go && <button className="btn sm mt" onClick={() => go(i.go as never)}>Ir a la sección</button>}
              </Callout>
            ))}
          </div>
        </div>
        <div className="col">
          <div className="card">
            <h2>Finales que más convienen</h2>
            {top.length === 0 ? <p className="muted small">No tenés finales habilitados todavía.</p> : top.map((f) => (
              <div key={f.id} className="row between" style={{ padding: '.3rem 0' }}>
                <a href="#" onClick={(e) => { e.preventDefault(); openSubject(f.id); }}>{getSubject(plan, f.id).name}</a>
                <span className={`chip pri-${f.priority}`}>Prioridad {f.priority}</span>
              </div>
            ))}
            <button className="btn sm" onClick={() => go('finales')}>Ver ranking completo</button>
          </div>
          <div className="card">
            <h2>Principales cuellos de botella</h2>
            {bn.length === 0 ? <p className="muted small">Sin bloqueos relevantes.</p> : bn.map((b) => (
              <div key={b.id} className="row between small" style={{ padding: '.2rem 0' }}>
                <a href="#" onClick={(e) => { e.preventDefault(); openSubject(b.id); }}>{getSubject(plan, b.id).name}</a><span className="chip n">{b.blocked} dependientes</span>
              </div>
            ))}
            <button className="btn sm" onClick={() => go('correlatividades')}>Ver mapa</button>
          </div>
        </div>
      </div>
    </>
  );
}
