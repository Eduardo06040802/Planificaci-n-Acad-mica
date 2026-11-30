import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { getSubject } from '../../engine/core';
import { weeklyOf, totalOf } from '../../engine/hours';
import { newId } from '../../engine/planner';
import { useStore } from '../../store/AppStore';
import { Bar, Callout, PageHead, Stat, fmt } from '../components/common';
import { useUI } from '../ui-context';

export function ExcepcionPage() {
  const { plan, analysis: a, data, setExceptionChecks, setSettings } = useStore();
  const { openSubject, go } = useUI();
  const ex = a.exception, s = data.settings;
  const [txt, setTxt] = useState('');
  const unit = ex.unit === 'semanal' ? 'hs semanales' : 'hs totales est.';
  const contrib = (id: string) => (ex.unit === 'semanal' ? weeklyOf(getSubject(plan, id), s) : totalOf(getSubject(plan, id), s));

  const pend = useMemo(() => plan.subjects.filter((x) => {
    if (x.kind !== 'obligatoria') return false;
    const st = a.ctx.st[x.id];
    return st === 'no_cursada' || st === 'libre' || (st === 'cursando' && s.contarCursandoComoPendiente);
  }).map((x) => ({ x, v: contrib(x.id) ?? 0, st: a.ctx.st[x.id], hab: a.evals[x.id].habilitadaCursar })), [plan, a, s]);

  // sugerencia: materias que se pueden reducir ahora (cursando o habilitadas), mayor carga primero, hasta cubrir lo que falta
  const suggestion = useMemo(() => {
    const now = pend.filter((p) => p.st === 'cursando' || p.hab).sort((p, q) => q.v - p.v);
    const out: typeof now = [];
    let rem = ex.toLimit;
    for (const p of now) { if (rem <= 0) break; out.push(p); rem -= p.v; }
    return { list: out, covers: rem <= 0, remaining: Math.max(0, rem) };
  }, [pend, ex.toLimit]);

  const state = ex.level;
  const tone = state === 'alcanzado' ? 'alert' : state === 'proximo' ? 'warn' : 'info';
  const title = state === 'alcanzado' ? 'Alcanzaste el límite horario de referencia; verificar los demás requisitos.' : state === 'proximo' ? 'Estás próximo a alcanzar el límite de referencia de la excepción.' : 'Todavía no alcanzaste el umbral de alerta.';
  const scale = Math.max(ex.value, s.umbralAlerta * 1.5);
  const addCheck = () => { if (txt.trim()) { setExceptionChecks([...data.exceptionChecks, { id: newId('x'), text: txt.trim(), done: false }]); setTxt(''); } };

  return (
    <>
      <PageHead title="Excepción de 30 horas" sub="Seguimiento horario: las 32 hs son una alerta anticipada tuya; no una condición reglamentaria." />
      <Callout tone={tone}>
        <div className="strong" data-testid="exc-title">{title}</div>
        <div className="small">Carga pendiente actual: <strong data-testid="exc-value">{fmt(ex.value, 1)} {unit}</strong>. Alerta a ≤ {s.umbralAlerta} · referencia ≤ {s.umbralExcepcion}.</div>
      </Callout>
      <div className="kpis mt mb">
        <Stat value={fmt(ex.value, 1)} label={`Horas pendientes (${unit})`} />
        <Stat value={fmt(ex.toAlert, 1)} label={`Por reducir para llegar a ${s.umbralAlerta} hs`} tone="var(--cur)" />
        <Stat value={fmt(ex.toLimit, 1)} label={`Por reducir para llegar a ${s.umbralExcepcion} hs`} tone="var(--lib)" />
        <Stat value={state === 'lejos' ? 'Lejos' : state === 'proximo' ? 'Próximo' : 'Alcanzado'} label="Estado del umbral" />
      </div>
      <div className="card mb">
        <div className="row between small"><strong>Posición respecto de los umbrales</strong><span className="muted">escala 0 – {fmt(scale)}</span></div>
        <div style={{ position: 'relative', paddingTop: 18 }}>
          <Bar lg parts={[{ pct: (Math.min(ex.value, scale) / scale) * 100, cls: state === 'lejos' ? 'seg-cur' : state === 'proximo' ? 'seg-cur' : 'seg-apr', title: 'Pendiente' }]} />
          {[s.umbralExcepcion, s.umbralAlerta].map((t, i) => <div key={t} style={{ position: 'absolute', left: `${(t / scale) * 100}%`, top: 0, bottom: 0, borderLeft: '2px dashed var(--text)', fontSize: 11, paddingLeft: 3 }}>{t} hs{i === 1 ? ' (alerta)' : ''}</div>)}
        </div>
        <div className="legend mt"><span>Más de {s.umbralAlerta}: todavía no alcanzaste el umbral de alerta</span><span>Entre {s.umbralExcepcion} (excl.) y {s.umbralAlerta}: próximo al límite de referencia</span><span>{s.umbralExcepcion} o menos: alcanzaste el límite horario; verificar los demás requisitos</span></div>
      </div>

      <div className="grid g2 mb">
        <div className="card">
          <h2>Cómo se calcula esta carga</h2>
          <ul className="tight small">
            <li>Unidad evaluada: <strong>{ex.unit === 'semanal' ? 'suma de horas semanales del plan' : 'horas totales estimadas (semanales × semanas configuradas)'}</strong>. El documento sólo informa horas semanales; cambialo en Configuración.</li>
            <li>Obligatorias pendientes de cursar{s.contarCursandoComoPendiente ? ' + las que estás cursando (hasta regularizarlas)' : ''}: <strong>{fmt(ex.unit === 'semanal' ? a.hours.obligPendientes.weekly + (s.contarCursandoComoPendiente ? a.hours.obligCursando.weekly : 0) : a.hours.obligPendientes.total + (s.contarCursandoComoPendiente ? a.hours.obligCursando.total : 0))}</strong>.</li>
            <li>Electivas: sólo las necesarias para completar créditos (elegidas, o la combinación mínima estimada): <strong>{fmt(ex.unit === 'semanal' ? a.hours.electPendientes.weekly + (a.hours.electEstimate?.weekly ?? 0) : a.hours.electPendientes.total + (a.hours.electEstimate?.total ?? 0))}</strong>{a.hours.electEstimate ? ' (estimación mínima)' : ''}.</li>
            <li>Los finales no suman carga de cursado. No se cuentan todas las electivas disponibles.</li>
          </ul>
        </div>
        <div className="card">
          <h2>Materias que podrían reducir la carga</h2>
          {ex.toLimit <= 0 ? <p className="small">Ya estás en o por debajo de {s.umbralExcepcion} hs.</p> : suggestion.list.length === 0 ? <p className="small muted">No hay materias cursables hoy que reduzcan la carga.</p> : (
            <>
              <p className="small">Para bajar {fmt(ex.toLimit, 1)} {unit} podrías regularizar{suggestion.covers ? '' : ' (no alcanza sólo con estas)'}:</p>
              <ul className="tight small">{suggestion.list.map((p) => <li key={p.x.id}><a href="#" onClick={(e) => { e.preventDefault(); openSubject(p.x.id); }}>{p.x.name}</a> — {fmt(p.v)} hs · {p.st === 'cursando' ? 'regularizando (en curso)' : 'habilitada para cursar'}</li>)}</ul>
            </>
          )}
          <details><summary>Todas las pendientes ({pend.length})</summary>
            <ul className="tight small">{pend.sort((p, q) => q.v - p.v).map((p) => <li key={p.x.id}>{p.x.name} — {fmt(p.v)} hs · {p.st === 'cursando' ? 'cursando' : p.hab ? 'habilitada' : 'bloqueada'}</li>)}</ul></details>
        </div>
      </div>

      <div className="card">
        <h2>Requisitos de la normativa</h2>
        <Callout tone="warn"><span className="small"><strong>Los documentos provistos (régimen de correlativas y electivas) no incluyen la normativa de la excepción.</strong> Por eso la plataforma no puede decidir si te corresponde: sólo controla el umbral horario. Cargá abajo los requisitos que figuren en la normativa oficial y marcá su cumplimiento; si alguno falta, no asumas el derecho a la excepción.</span></Callout>
        <div className="mt col" style={{ gap: '.3rem' }}>
          {data.exceptionChecks.length === 0 && <p className="muted small">Todavía no cargaste requisitos.</p>}
          {data.exceptionChecks.map((c) => (
            <div key={c.id} className="row between"><label className="row"><input type="checkbox" checked={c.done} onChange={() => setExceptionChecks(data.exceptionChecks.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))} /> <span style={{ textDecoration: c.done ? 'line-through' : undefined }}>{c.text}</span></label>
              <button className="btn sm icon-btn" aria-label="Eliminar requisito" onClick={() => setExceptionChecks(data.exceptionChecks.filter((x) => x.id !== c.id))}><Trash2 size={14} /></button></div>
          ))}
          <div className="row"><input type="text" placeholder="Agregar requisito de la normativa…" value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCheck()} style={{ flex: 1, minWidth: 200 }} aria-label="Nuevo requisito" /><button className="btn" onClick={addCheck}>Agregar</button></div>
        </div>
        <p className="small mt"><strong>Estado:</strong> {data.exceptionChecks.length === 0 ? 'sin requisitos cargados — no verificable.' : `${data.exceptionChecks.filter((c) => c.done).length}/${data.exceptionChecks.length} requisitos cumplidos${data.exceptionChecks.every((c) => c.done) && ex.level === 'alcanzado' ? '. Cumplís los que cargaste y el límite horario; confirmá con Alumnos antes de solicitar.' : '.'}`}</p>
        <div className="row small mt"><label className="row">Unidad: <select value={s.unidadExcepcion} onChange={(e) => setSettings({ unidadExcepcion: e.target.value as 'semanal' | 'total' })}><option value="semanal">Horas semanales</option><option value="total">Horas totales estimadas</option></select></label></div>
      </div>
    </>
  );
}
