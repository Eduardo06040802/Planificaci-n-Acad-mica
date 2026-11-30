import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Scenario, SimOutcome } from '../../domain/types';
import { getSubject } from '../../engine/core';
import { levelItems, simulate } from '../../engine/simulator';
import { newId } from '../../engine/planner';
import { useStore } from '../../store/AppStore';
import { Callout, PageHead, fmt } from '../components/common';
import { useUI } from '../ui-context';

type Item = { id: string; outcome: SimOutcome };
const OUT_LABEL: Record<SimOutcome, string> = { cursando: 'Cursar', regular: 'Regularizar', aprobada: 'Aprobar' };

export function SimuladorPage() {
  const { plan, data, analysis: a, setScenarios, applyStatuses } = useStore();
  const { confirm, toast } = useUI();
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState('');
  const [add, setAdd] = useState('');
  const [lvl, setLvl] = useState('1');
  const [cmp, setCmp] = useState<string[]>([]);
  const nm = (id: string) => getSubject(plan, id).name;
  const sim = useMemo(() => simulate(plan, data, { items }), [plan, data, items]);
  const B = sim.before, A = sim.after;
  const setOutcome = (id: string, o: SimOutcome) => setItems(items.map((i) => (i.id === id ? { ...i, outcome: o } : i)));
  const addItem = (id: string, outcome: SimOutcome = 'aprobada') => { if (id && !items.some((i) => i.id === id)) setItems([...items, { id, outcome }]); };
  const merge = (news: Item[]) => { const have = new Set(items.map((i) => i.id)); setItems([...items, ...news.filter((n) => !have.has(n.id))]); };
  const options = plan.subjects.filter((s) => !items.some((i) => i.id === s.id) && a.ctx.st[s.id] !== 'aprobada');

  const metrics = (x: typeof A) => [
    ['Avance de aprobación', `${fmt(x.progress.pctAprobacion, 1)}%`],
    ['Avance de cursado', `${fmt(x.progress.pctCursado, 1)}%`],
    ['Obligatorias aprobadas', `${x.progress.aprobadas}/${x.progress.total}`],
    ['Materias habilitadas para cursar', String(x.enabledCursar.length)],
    ['Finales habilitados', String(x.enabledFinals.length)],
    ['Créditos electivos obtenidos', `${x.credits.approved}/${x.credits.required}`],
    ['Créditos proyectados', String(x.credits.projected)],
    ['Horas semanales pendientes', fmt(x.hours.pendingWeekly, 1)],
    ['Horas totales pendientes (est.)', fmt(x.hours.pendingTotal)],
    ['Umbral de excepción', x.exception.level === 'alcanzado' ? '≤ límite (verificar requisitos)' : x.exception.level === 'proximo' ? 'Próximo al límite' : 'Lejos'],
  ];
  const mb = metrics(B), ma = metrics(A);

  const save = () => {
    if (!name.trim() || !items.length) return;
    const sc: Scenario = { id: newId('sc'), name: name.trim(), createdAt: new Date().toISOString(), items };
    setScenarios([...data.scenarios, sc]); setName(''); toast('Escenario guardado.');
  };
  const confirmApply = async () => {
    const ok = await confirm({ title: 'Confirmar cambios en tus datos reales', body: `Se aplicarán ${items.length} cambios de estado a tu situación académica real (se guarda una copia automática previa). ¿Continuar?`, confirmLabel: 'Aplicar a mis datos', danger: true });
    if (!ok) return;
    const changes: Record<string, any> = {};
    for (const i of items) if (sim.statusOverride[i.id] !== a.ctx.st[i.id]) changes[i.id] = sim.statusOverride[i.id];
    applyStatuses(changes); setItems([]); toast('Cambios aplicados a tu situación real.');
  };
  const scResults = useMemo(() => cmp.map((id) => { const sc = data.scenarios.find((s) => s.id === id); return sc ? { sc, r: simulate(plan, data, sc) } : null; }).filter(Boolean) as { sc: Scenario; r: ReturnType<typeof simulate> }[], [cmp, data, plan]);

  return (
    <>
      <PageHead title="Simulador académico" sub="Probá escenarios sin tocar tus datos reales. Nada se modifica hasta que lo confirmes expresamente." />
      <div className="grid g2 mb">
        <div className="card">
          <h2>Armá el escenario</h2>
          <div className="row"><select value={add} onChange={(e) => setAdd(e.target.value)} aria-label="Materia a simular" style={{ maxWidth: 280 }}><option value="">Agregar materia…</option>{options.map((s) => <option key={s.id} value={s.id}>{s.kind !== 'electiva' ? `${s.id} · ${s.name}` : `${s.name} (Elec.)`}</option>)}</select>
            <button className="btn sm primary" disabled={!add} onClick={() => { addItem(add, a.ctx.st[add] === 'regular' ? 'aprobada' : 'regular'); setAdd(''); }}>Agregar</button></div>
          <div className="row mt small"><strong>Atajos:</strong>
            <button className="btn sm" onClick={() => merge(plan.subjects.filter((s) => a.ctx.st[s.id] === 'cursando').map((s) => ({ id: s.id, outcome: 'regular' as const })))}>Regularizar lo que curso</button>
            <button className="btn sm" onClick={() => merge(a.enabledFinals.map((id) => ({ id, outcome: 'aprobada' as const })))}>Aprobar todos los finales habilitados</button>
            <select value={lvl} onChange={(e) => setLvl(e.target.value)} aria-label="Nivel"><option value="1">Nivel 1</option><option value="2">Nivel 2</option><option value="3">Nivel 3</option><option value="4">Nivel 4</option><option value="5">Nivel 5</option></select>
            <button className="btn sm" onClick={() => merge(levelItems(plan, Number(lvl), 'aprobada').filter((i) => a.ctx.st[i.id] !== 'aprobada'))}>Aprobar todo el nivel</button></div>
          <div className="mt col" style={{ gap: '.3rem' }}>
            {items.length === 0 && <p className="muted small">Todavía no agregaste materias al escenario.</p>}
            {items.map((i) => (
              <div key={i.id} className="row between" style={{ borderBottom: '1px solid var(--border)', padding: '.25rem 0' }}>
                <span className="small">{nm(i.id)} <span className="muted xs">(hoy: {a.ctx.st[i.id].replace('_', ' ')})</span></span>
                <span className="row"><select value={i.outcome} onChange={(e) => setOutcome(i.id, e.target.value as SimOutcome)} aria-label={`Resultado simulado de ${nm(i.id)}`}>{(Object.keys(OUT_LABEL) as SimOutcome[]).map((o) => <option key={o} value={o}>{OUT_LABEL[o]}</option>)}</select>
                  <button className="btn sm icon-btn" aria-label="Quitar" onClick={() => setItems(items.filter((x) => x.id !== i.id))}><Trash2 size={14} /></button></span>
              </div>
            ))}
          </div>
          {sim.warnings.map((w, i) => <div key={i} className="mt"><Callout tone="warn"><span className="small">{w}</span></Callout></div>)}
          <div className="row mt"><button className="btn" disabled={!items.length} onClick={() => setItems([])}>Vaciar</button>
            <button className="btn danger" disabled={!items.length} onClick={confirmApply}>Confirmar en mis datos reales…</button></div>
        </div>
        <div className="card">
          <h2>Guardar escenario</h2>
          <div className="row"><input type="text" placeholder="Nombre del escenario" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nombre del escenario" /><button className="btn primary" disabled={!name.trim() || !items.length} onClick={save}>Guardar</button></div>
          <h3 className="mt">Escenarios guardados ({data.scenarios.length})</h3>
          {data.scenarios.length === 0 && <p className="muted small">Guardá escenarios para compararlos entre sí.</p>}
          {data.scenarios.map((sc) => (
            <div key={sc.id} className="row between" style={{ borderBottom: '1px solid var(--border)', padding: '.3rem 0' }}>
              <label className="row small"><input type="checkbox" checked={cmp.includes(sc.id)} onChange={() => setCmp(cmp.includes(sc.id) ? cmp.filter((x) => x !== sc.id) : [...cmp, sc.id])} aria-label={`Comparar ${sc.name}`} /> <strong>{sc.name}</strong> <span className="muted xs">{sc.items.length} materias</span></label>
              <span className="row"><button className="btn sm" onClick={() => setItems(sc.items)}>Cargar</button><button className="btn sm icon-btn" aria-label="Eliminar" onClick={() => setScenarios(data.scenarios.filter((x) => x.id !== sc.id))}><Trash2 size={14} /></button></span>
            </div>
          ))}
        </div>
      </div>

      <h2>Situación actual vs. proyectada</h2>
      <div className="tbl-wrap mb" data-testid="sim-compare"><table>
        <thead><tr><th>Indicador</th><th>Actual</th><th>Proyectada</th></tr></thead>
        <tbody>{mb.map((m, i) => <tr key={m[0]}><td>{m[0]}</td><td>{m[1]}</td><td className={m[1] !== ma[i][1] ? 'strong' : ''}>{ma[i][1]}{m[1] !== ma[i][1] && ' ●'}</td></tr>)}</tbody>
      </table></div>
      <div className="grid g3 mb">
        <div className="card"><h3>Materias que se habilitan ({sim.newCursable.length})</h3><p className="small">{sim.newCursable.map(nm).join(', ') || 'Ninguna'}</p></div>
        <div className="card"><h3>Finales que se habilitan ({sim.newFinals.length})</h3><p className="small">{sim.newFinals.map(nm).join(', ') || 'Ninguno'}</p></div>
        <div className="card"><h3>Impacto en la excepción</h3><p className="small">Horas pendientes: {fmt(B.exception.value, 1)} → <strong>{fmt(A.exception.value, 1)}</strong> ({A.exception.unit === 'semanal' ? 'semanales' : 'totales est.'}). {A.exception.level === 'alcanzado' ? 'Alcanzarías el límite horario de referencia; los demás requisitos de la normativa deben verificarse aparte.' : A.exception.level === 'proximo' ? 'Quedarías próximo al límite de referencia.' : `Aún faltarían reducir ${fmt(A.exception.toLimit, 1)} hs.`}</p></div>
      </div>

      {scResults.length > 0 && (
        <>
          <h2>Comparación de escenarios guardados</h2>
          <div className="tbl-wrap"><table>
            <thead><tr><th>Indicador</th><th>Actual</th>{scResults.map((x) => <th key={x.sc.id}>{x.sc.name}</th>)}</tr></thead>
            <tbody>{metrics(B).map((m, i) => <tr key={m[0]}><td>{m[0]}</td><td>{m[1]}</td>{scResults.map((x) => <td key={x.sc.id}>{metrics(x.r.after)[i][1]}</td>)}</tr>)}
              <tr><td>Materias que habilita</td><td>—</td>{scResults.map((x) => <td key={x.sc.id} className="small">{x.r.newCursable.length}</td>)}</tr></tbody>
          </table></div>
        </>
      )}
    </>
  );
}
