import { useMemo, useRef, useState, type PointerEvent as RPE, type WheelEvent as RWE } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { bottleneckIds, bottlenecks } from '../../engine/bottlenecks';
import { ancestorsOf, descendantsOf, directDependents, getSubject, graphOf } from '../../engine/core';
import type { Subject } from '../../domain/types';
import { useStore } from '../../store/AppStore';
import { PageHead } from '../components/common';
import { useUI } from '../ui-context';

const W = 196, H = 46, GX = 96, GY = 14, TOP = 40;
const STATUS_FILL: Record<string, string> = { aprobada: 'var(--apr-bg)', regular: 'var(--reg-bg)', cursando: 'var(--cur-bg)', no_cursada: 'var(--surface)', libre: 'var(--lib-bg)' };
const STATUS_STROKE: Record<string, string> = { aprobada: 'var(--apr)', regular: 'var(--reg)', cursando: 'var(--cur)', no_cursada: 'var(--border)', libre: 'var(--lib)' };

export function CorrelatividadesPage() {
  const { plan, analysis: a } = useStore();
  const { openSubject } = useUI();
  const [sel, setSel] = useState<string | null>(null);
  const [fLevel, setFLevel] = useState('');
  const [fKind, setFKind] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [q, setQ] = useState('');
  const [onlyBlocked, setOnlyBlocked] = useState(false);
  const [view, setView] = useState({ x: 10, y: 10, k: 0.8 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  const bn = useMemo(() => bottleneckIds(a), [a]);
  const bnList = useMemo(() => bottlenecks(a).slice(0, 5), [a]);

  const visible = useMemo(() => plan.subjects.filter((s) => {
    const e = a.evals[s.id];
    if (fLevel && String(s.level) !== fLevel) return false;
    if (fKind && s.kind !== fKind) return false;
    if (fStatus && e.status !== fStatus) return false;
    if (onlyBlocked && !((e.status === 'no_cursada' || e.status === 'libre') && !e.habilitadaCursar)) return false;
    if (q && !s.name.toLowerCase().includes(q.toLowerCase()) && s.id !== q.trim()) return false;
    return true;
  }), [plan, a, fLevel, fKind, fStatus, onlyBlocked, q]);

  const pos = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    const vis = new Set(visible.map((s) => s.id));
    const g = graphOf(plan);
    const place = (subs: Subject[], yBase: number) => {
      for (const l of plan.levels) {
        let col = subs.filter((s) => s.level === l);
        // 2 pasadas de baricentro respecto de predecesores ya ubicados
        for (let pass = 0; pass < 2; pass++) {
          const bc = (s: Subject) => { const ps = (g.inn.get(s.id) ?? []).map((e) => m.get(e.from)?.y).filter((v): v is number => v != null); return ps.length ? ps.reduce((p, c) => p + c, 0) / ps.length : 1e9; };
          col = [...col].sort((x, y) => bc(x) - bc(y) || plan.subjects.indexOf(x) - plan.subjects.indexOf(y));
          col.forEach((s, i) => m.set(s.id, { x: (l - 1) * (W + GX), y: yBase + i * (H + GY) }));
        }
      }
    };
    const obl = visible.filter((s) => s.kind !== 'electiva');
    place(obl, TOP);
    const rows = Math.max(0, ...plan.levels.map((l) => obl.filter((s) => s.level === l).length));
    place(visible.filter((s) => s.kind === 'electiva'), TOP + rows * (H + GY) + (rows ? 60 : 0));
    void vis;
    return m;
  }, [visible, plan]);

  const g = graphOf(plan);
  const anc = useMemo(() => (sel ? ancestorsOf(plan, sel) : new Set<string>()), [sel, plan]);
  const desc = useMemo(() => (sel ? descendantsOf(plan, sel) : new Set<string>()), [sel, plan]);
  const direct = useMemo(() => new Set(sel ? directDependents(plan, sel).map((d) => d.to) : []), [sel, plan]);
  const focus = sel ? new Set([sel, ...anc, ...desc]) : null;

  const width = Math.max(...[...pos.values()].map((p) => p.x + W), 1000);
  const height = Math.max(...[...pos.values()].map((p) => p.y + H), 600);

  const onWheel = (e: RWE<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const k = Math.min(2.5, Math.max(0.25, view.k * (e.deltaY < 0 ? 1.12 : 0.89)));
    setView({ k, x: px - ((px - view.x) / view.k) * k, y: py - ((py - view.y) / view.k) * k });
  };
  const down = (e: RPE<SVGSVGElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
    setDragging(true);
    const mv = (ev: PointerEvent) => { const d = drag.current; if (!d) return; const dx = ev.clientX - d.x, dy = ev.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true; if (d.moved) setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy })); };
    const end = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); setDragging(false); setTimeout(() => (drag.current = null), 0); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };
  const zoom = (f: number) => setView((v) => ({ ...v, k: Math.min(2.5, Math.max(0.25, v.k * f)) }));
  const fit = () => setView({ x: 10, y: 10, k: Math.min(1, 900 / width) });

  const path = (f: { x: number; y: number }, t: { x: number; y: number }) => {
    const x1 = f.x + W, y1 = f.y + H / 2, x2 = t.x, y2 = t.y + H / 2;
    const dx = Math.max(30, Math.abs(x2 - x1) / 2);
    return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
  };
  const selS = sel ? getSubject(plan, sel) : null;

  return (
    <>
      <PageHead title="Mapa de correlatividades" sub="Arrastrá para desplazarte, usá la rueda o los botones para hacer zoom y tocá una materia para resaltar sus cadenas." />
      <div className="filters">
        <input type="search" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en el mapa" />
        <select value={fLevel} onChange={(e) => setFLevel(e.target.value)} aria-label="Filtrar por nivel"><option value="">Todos los niveles</option>{plan.levels.map((l) => <option key={l} value={l}>Nivel {l}</option>)}</select>
        <select value={fKind} onChange={(e) => setFKind(e.target.value)} aria-label="Filtrar por tipo"><option value="">Obligatorias y electivas</option><option value="obligatoria">Sólo obligatorias</option><option value="electiva">Sólo electivas</option></select>
        <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Filtrar por estado"><option value="">Todos los estados</option><option value="aprobada">Aprobadas</option><option value="regular">Regulares</option><option value="cursando">Cursando</option><option value="no_cursada">Pendientes</option><option value="libre">Libres</option></select>
        <label className="row small"><input type="checkbox" checked={onlyBlocked} onChange={(e) => setOnlyBlocked(e.target.checked)} /> Sólo bloqueadas</label>
        {sel && <button className="btn sm" onClick={() => setSel(null)}>Quitar selección</button>}
      </div>
      <div className="legend mb">
        <span>Relleno = estado: <b style={{ color: 'var(--apr)' }}>aprobada</b> · <b style={{ color: 'var(--reg)' }}>regular</b> · <b style={{ color: 'var(--cur)' }}>cursando</b> · pendiente · <b style={{ color: 'var(--lib)' }}>libre</b></span>
        <span>Borde turquesa = habilitada · borde punteado gris = bloqueada</span>
        <span>── requiere aprobada · - - requiere regular · ⚠ cuello de botella</span>
      </div>
      <div className="graph-wrap" data-testid="graph">
        <svg className={dragging ? 'drag' : ''} onWheel={onWheel} onPointerDown={down}>
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {plan.levels.map((l) => pos.size && [...pos.entries()].some(([id]) => getSubject(plan, id).level === l) ? <text key={l} x={(l - 1) * (W + GX)} y={22} fontWeight={700} fontSize={15} fill="var(--muted)">Nivel {l}</text> : null)}
            {g.edges.map((e, i) => {
              const f = pos.get(e.from), t = pos.get(e.to);
              if (!f || !t) return null;
              const inFocus = !focus || (focus.has(e.from) && focus.has(e.to));
              const pendingEdge = a.ctx.st[e.from] !== 'aprobada' && !(e.type === 'regular' && a.ctx.st[e.from] === 'regular');
              const hi = !!focus && inFocus;
              return <path key={i} d={path(f, t)} fill="none" stroke={hi ? (pendingEdge ? 'var(--lib)' : 'var(--hab)') : 'var(--muted)'} strokeWidth={hi ? 2.2 : 1.2} strokeDasharray={e.type === 'regular' ? '6 4' : undefined} opacity={inFocus ? (focus ? 0.95 : 0.45) : 0.06} />;
            })}
            {visible.map((s) => {
              const p = pos.get(s.id)!;
              const e = a.evals[s.id];
              const blocked = (e.status === 'no_cursada' || e.status === 'libre') && !e.habilitadaCursar;
              const hab = e.habilitadaCursar || e.habilitadoRendir;
              const role = sel === s.id ? 'sel' : anc.has(s.id) ? 'anc' : direct.has(s.id) ? 'dir' : desc.has(s.id) ? 'ind' : null;
              const dim = focus && !focus.has(s.id);
              const stroke = role === 'sel' ? 'var(--text)' : role === 'anc' ? 'var(--reg)' : role === 'dir' ? 'var(--hab)' : role === 'ind' ? 'var(--cur)' : hab ? 'var(--hab)' : STATUS_STROKE[e.status];
              return (
                <g key={s.id} className="gnode" transform={`translate(${p.x},${p.y})`} opacity={dim ? 0.18 : 1} data-testid={`gnode-${s.id}`}
                  onClick={() => { if (!drag.current?.moved) setSel(sel === s.id ? null : s.id); }} onDoubleClick={() => openSubject(s.id)}>
                  <title>{`${s.name} — ${e.status}${blocked ? ' (bloqueada)' : ''}\n${e.status === 'regular' ? e.rendirReason : e.cursarReason}`}</title>
                  <rect width={W} height={H} rx={9} fill={STATUS_FILL[e.status]} stroke={stroke} strokeWidth={role ? 3 : 1.6} strokeDasharray={blocked && !role ? '5 3' : undefined} />
                  <text x={8} y={18} fontWeight={650}>{(s.kind !== 'electiva' ? `${s.id} · ` : '') + (s.name.length > 27 ? s.name.slice(0, 26) + '…' : s.name)}</text>
                  <text x={8} y={35} fontSize={10} style={{ fill: 'var(--muted)' }}>{`${e.status === 'no_cursada' ? 'pendiente' : e.status} · ${s.weeklyHours != null ? s.weeklyHours + ' hs' : s.credits + ' cr.'}${blocked ? ' · 🔒' : e.habilitadaCursar ? ' · 🔓' : e.habilitadoRendir ? ' · final ✔' : ''}`}</text>
                  {bn.has(s.id) && <text x={W - 20} y={18} fontSize={13}>⚠</text>}
                </g>
              );
            })}
          </g>
        </svg>
        <div className="gtools">
          <button className="btn icon-btn" aria-label="Acercar" onClick={() => zoom(1.2)}><Plus size={16} /></button>
          <button className="btn icon-btn" aria-label="Alejar" onClick={() => zoom(0.83)}><Minus size={16} /></button>
          <button className="btn icon-btn" aria-label="Ajustar a la pantalla" onClick={fit}><Maximize2 size={16} /></button>
        </div>
      </div>

      <div className="grid g2 mt">
        <div className="card">
          <h2>{selS ? selS.name : 'Seleccioná una materia'}</h2>
          {selS ? (
            <div className="small col">
              <div><b style={{ color: 'var(--reg)' }}>Correlativas anteriores ({anc.size}):</b> {[...anc].map((i) => getSubject(plan, i).name).join(', ') || 'ninguna'}</div>
              <div><b style={{ color: 'var(--hab)' }}>Dependen directamente ({direct.size}):</b> {[...direct].map((i) => getSubject(plan, i).name).join(', ') || 'ninguna'}</div>
              <div><b style={{ color: 'var(--cur)' }}>Dependen indirectamente ({desc.size - direct.size}):</b> {[...desc].filter((i) => !direct.has(i)).map((i) => getSubject(plan, i).name).join(', ') || 'ninguna'}</div>
              <div><b style={{ color: 'var(--lib)' }}>Cadenas pendientes:</b> {[...anc].filter((i) => a.ctx.st[i] !== 'aprobada').length} correlativas anteriores sin aprobar (líneas rojas).</div>
              <div className="row"><button className="btn sm" onClick={() => openSubject(selS.id)}>Ver detalle y cambiar estado</button></div>
            </div>
          ) : <p className="muted small">Se resaltan: correlativas anteriores (azul), dependientes directos (turquesa), indirectos (ámbar) y las cadenas pendientes (rojo).</p>}
        </div>
        <div className="card">
          <h2>Cuellos de botella</h2>
          <p className="xs muted">Materias sin aprobar que impiden avanzar en más materias posteriores todavía no cursadas.</p>
          {bnList.length === 0 && <p className="small muted">Sin cuellos de botella pendientes.</p>}
          {bnList.map((b) => <div key={b.id} className="row between small" style={{ padding: '.2rem 0' }}><a href="#" onClick={(e) => { e.preventDefault(); setSel(b.id); }}>{getSubject(plan, b.id).name}</a><span className="chip n">{b.blocked} dependientes · {b.status.replace('_', ' ')}</span></div>)}
        </div>
      </div>
    </>
  );
}
