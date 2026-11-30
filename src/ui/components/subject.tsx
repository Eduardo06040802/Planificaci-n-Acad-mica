import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { MODALITY_LABEL } from '../../data/plan2023';
import type { Status, Subject } from '../../domain/types';
import { analyze } from '../../engine/analyze';
import { ancestorsOf, descendantsOf, directDependents, getSubject } from '../../engine/core';
import { weeklyOf } from '../../engine/hours';
import { useStore } from '../../store/AppStore';
import { useUI } from '../ui-context';
import { HabChips, Modal, ReqRow, StatusChip, StatusSelect, Callout } from './common';

const nm = (s: Subject) => (s.kind !== 'electiva' ? `${s.name} (${s.id})` : s.name);

export function reqSummary(s: Subject): string {
  const p: string[] = [];
  if (s.reqRegular.length) p.push(`Reg: ${s.reqRegular.join('-')}`);
  if (s.reqApproved.length) p.push(`Apr: ${s.reqApproved.join('-')}`);
  return p.length ? p.join(' · ') : 'Sin correlativas';
}

export function SubjectCard({ s }: { s: Subject }) {
  const { analysis, data } = useStore();
  const { openSubject } = useUI();
  const e = analysis.evals[s.id];
  const w = weeklyOf(s, data.settings);
  const locked = (e.status === 'no_cursada' || e.status === 'libre') && !e.habilitadaCursar;
  return (
    <div className={`scard s-${e.status}${locked ? ' locked' : ''}${e.habilitadaCursar ? ' enabled' : ''}`} onClick={() => openSubject(s.id)} data-testid={`card-${s.id}`}>
      <div className="row between" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        <div className="nm">{s.name}{s.kind === 'electiva' ? ' (Elec.)' : ''}</div>
        {s.kind !== 'electiva' ? <span className="code">{s.id}</span> : null}
      </div>
      <div className="meta">
        <span>Nivel {s.level}</span>
        <span>{MODALITY_LABEL[s.modality]}</span>
        <span>{w} hs/sem</span>
        {s.credits != null && <span>{s.credits} créditos</span>}
      </div>
      <div className="xs muted" style={{ marginBottom: '.35rem' }}>{reqSummary(s)}</div>
      <div className="row" style={{ gap: '.35rem' }}>
        <StatusSelect id={s.id} compact />
        <HabChips id={s.id} />
      </div>
    </div>
  );
}

export function SubjectDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const store = useStore();
  const { plan, analysis: a, data, patchState } = store;
  const { openSubject } = useUI();
  const s = getSubject(plan, id);
  const e = a.evals[id];
  const state = data.states[id] ?? { status: 'no_cursada' as Status };
  const w = weeklyOf(s, data.settings);

  const impact = useMemo(() => {
    const run = (status: Status) => {
      const over = { ...a.ctx.st, [id]: status };
      const after = analyze({ plan, states: data.states, settings: data.settings, selection: data.electiveSelection, statusOverride: over });
      const set = new Set(a.enabledCursar);
      return after.enabledCursar.filter((x) => !set.has(x) && x !== id);
    };
    return { reg: a.ctx.st[id] === 'no_cursada' || a.ctx.st[id] === 'libre' || a.ctx.st[id] === 'cursando' ? run('regular') : [], apr: a.ctx.st[id] !== 'aprobada' ? run('aprobada') : [] };
  }, [a, id, data.states, data.settings, data.electiveSelection, plan]);

  const anc = [...ancestorsOf(plan, id)];
  const desc = [...descendantsOf(plan, id)];
  const direct = directDependents(plan, id);
  const link = (x: string) => { const q = getSubject(plan, x); return <a key={x} href="#" onClick={(ev) => { ev.preventDefault(); openSubject(x); }}>{nm(q)}</a>; };
  const list = (ids: string[]) => ids.length ? ids.map((x, i) => <span key={x}>{i > 0 && ', '}{link(x)}</span>) : <span className="muted">Ninguna</span>;

  const reg = e.cursar.requirements.filter((r) => r.type === 'regular');
  const apr = e.cursar.requirements.filter((r) => r.type === 'aprobada');
  const rend = e.rendir.requirements;

  return (
    <Modal title={<><span>{s.name}{s.kind === 'electiva' ? ' (Elec.)' : ''}</span> {s.kind !== 'electiva' ? <span className="code">{s.id}</span> : null}</>} onClose={onClose}
      footer={<button className="btn primary" onClick={onClose}>Listo</button>}>
      <div className="row">
        <span className="chip n">Nivel {s.level}</span><span className="chip n">{MODALITY_LABEL[s.modality]}</span>
        <span className="chip n">{w} hs semanales</span>
        {s.credits != null && <span className="chip n">{s.credits} créditos</span>}
        <StatusChip status={e.status} expired={a.expired.has(id)} /><HabChips id={id} />
      </div>
      {s.note && <Callout tone="info"><span className="small">{s.note}</span></Callout>}

      <div className="grid g2">
        <label className="f">Estado académico<StatusSelect id={id} /></label>
        <label className="f">Nota de aprobación<input type="number" min={0} max={10} step={0.5} value={state.nota ?? ''} onChange={(ev) => patchState(id, { nota: ev.target.value === '' ? null : Math.min(10, Math.max(0, Number(ev.target.value))) })} /></label>
        <label className="f">Fecha de aprobación<input type="date" value={state.fechaAprobacion ?? ''} onChange={(ev) => patchState(id, { fechaAprobacion: ev.target.value || undefined })} /></label>
        <label className="f">Fecha de regularización<input type="date" value={state.fechaRegularizacion ?? ''} onChange={(ev) => patchState(id, { fechaRegularizacion: ev.target.value || undefined })} /></label>
        <label className="f">Vencimiento de regularidad<input type="date" value={state.vencimientoRegularidad ?? ''} onChange={(ev) => patchState(id, { vencimientoRegularidad: ev.target.value || undefined })} /></label>
        <label className="f">Año en que la cursé<input type="number" min={1990} max={2100} value={state.anioCursada ?? ''} onChange={(ev) => patchState(id, { anioCursada: ev.target.value === '' ? null : Number(ev.target.value) })} /></label>
      </div>
      <label className="f">Observaciones personales<textarea value={state.obs ?? ''} onChange={(ev) => patchState(id, { obs: ev.target.value })} /></label>

      <div className="card flat">
        <h3>Para cursar</h3>
        <Callout tone={e.cursar.met ? 'good' : 'warn'}><span className="small">{e.cursarReason}</span></Callout>
        <div className="grid g2 mt">
          <div><div className="small strong">Necesitás tener REGULARES (o aprobadas)</div>{reg.length ? reg.map((r) => <ReqRow key={r.id} ok={r.met}>{nm(getSubject(plan, r.id))} <span className="muted xs">({r.met ? 'cumplida' : 'hoy: ' + r.have.replace('_', ' ')})</span></ReqRow>) : <span className="muted small">Ninguna</span>}</div>
          <div><div className="small strong">Necesitás tener APROBADAS</div>{apr.length ? apr.map((r) => <ReqRow key={r.id} ok={r.met}>{nm(getSubject(plan, r.id))} <span className="muted xs">({r.met ? 'cumplida' : 'hoy: ' + r.have.replace('_', ' ')})</span></ReqRow>) : <span className="muted small">Ninguna</span>}</div>
        </div>
      </div>

      <div className="card flat">
        <h3>Para rendir (aprobar el final)</h3>
        <Callout tone={e.status === 'aprobada' || e.habilitadoRendir ? 'good' : 'warn'}><span className="small">{e.rendirReason}</span></Callout>
        <div className="mt"><div className="small strong">Necesitás tener APROBADAS</div>{rend.length ? (rend.length > 12 ? <><ReqRow ok={e.rendir.missing.length === 0}>{rend.length} materias previas · {rend.length - e.rendir.missing.length} aprobadas</ReqRow>{e.rendir.missing.length > 0 && <p className="small muted">Faltan: {e.rendir.missing.map((r) => getSubject(plan, r.id).name).join(', ')}</p>}</> : rend.map((r) => <ReqRow key={r.id} ok={r.met}>{nm(getSubject(plan, r.id))}</ReqRow>)) : <span className="muted small">Ninguna</span>}</div>
      </div>

      <div className="grid g2">
        <div className="card flat"><h3>Si la regularizás, podrías cursar</h3><p className="small">{list(impact.reg.filter((x) => !!x))}</p></div>
        <div className="card flat"><h3>Si la aprobás, podrías cursar</h3><p className="small">{list(impact.apr)}</p></div>
      </div>
      <div className="small"><span className="strong">Correlativas anteriores ({anc.length}):</span> {list(anc)}</div>
      <div className="small"><span className="strong">Dependen directamente ({new Set(direct.map((d) => d.to)).size}):</span> {list([...new Set(direct.map((d) => d.to))])}</div>
      <div className="small"><span className="strong">Dependen indirectamente ({desc.length - new Set(direct.map((d) => d.to)).size}):</span> {list(desc.filter((x) => !direct.some((d) => d.to === x)))}</div>
    </Modal>
  );
}

export function GlobalSubjectModal() {
  const { openId, openSubject } = useUI();
  return openId ? <SubjectDetail id={openId} onClose={() => openSubject(null)} /> : null;
}

// ===== Filtros compartidos =====
export interface Filters { q: string; level: string; status: string; modality: string; kind: string; avail: string }
export const emptyFilters = (kind = ''): Filters => ({ q: '', level: '', status: '', modality: '', kind, avail: '' });

export function useFilteredSubjects(f: Filters) {
  const { plan, analysis: a } = useStore();
  return useMemo(() => plan.subjects.filter((s) => {
    const e = a.evals[s.id];
    if (f.q) {
      const q = f.q.toLowerCase();
      if (!s.name.toLowerCase().includes(q) && !(s.kind === 'obligatoria' && s.id === q.trim())) return false;
    }
    if (f.level && String(s.level) !== f.level) return false;
    if (f.status && e.status !== f.status) return false;
    if (f.kind && s.kind !== f.kind) return false;
    if (f.modality) {
      const m = f.modality;
      if (m === 'A' ? s.modality !== 'A' : s.modality === 'A' || !s.modality.includes(m)) return false;
    }
    if (f.avail === 'cursar' && !e.habilitadaCursar) return false;
    if (f.avail === 'bloqueada' && !((e.status === 'no_cursada' || e.status === 'libre') && !e.habilitadaCursar)) return false;
    if (f.avail === 'final' && !e.habilitadoRendir) return false;
    return true;
  }), [f, plan, a]);
}

export function FilterBar({ f, set, hideKind }: { f: Filters; set: (f: Filters) => void; hideKind?: boolean }) {
  const { plan } = useStore();
  const up = (p: Partial<Filters>) => set({ ...f, ...p });
  return (
    <div className="filters">
      <div className="search" style={{ maxWidth: 260, flex: '1 1 200px' }}><Search size={16} className="ic" /><input type="search" placeholder="Buscar materia o Nº…" value={f.q} onChange={(e) => up({ q: e.target.value })} aria-label="Buscar materia" /></div>
      <select value={f.level} onChange={(e) => up({ level: e.target.value })} aria-label="Nivel"><option value="">Todos los niveles</option>{plan.levels.map((l) => <option key={l} value={l}>Nivel {l}</option>)}</select>
      <select value={f.status} onChange={(e) => up({ status: e.target.value })} aria-label="Estado"><option value="">Todos los estados</option><option value="no_cursada">No cursada</option><option value="cursando">Cursando</option><option value="regular">Regular</option><option value="aprobada">Aprobada</option><option value="libre">Libre</option></select>
      <select value={f.modality} onChange={(e) => up({ modality: e.target.value })} aria-label="Modalidad"><option value="">Toda modalidad</option><option value="A">Anual</option><option value="1C">1er cuatrimestre</option><option value="2C">2do cuatrimestre</option></select>
      {!hideKind && <select value={f.kind} onChange={(e) => up({ kind: e.target.value })} aria-label="Tipo"><option value="">Obligatorias y electivas</option><option value="obligatoria">Obligatorias</option><option value="electiva">Electivas</option><option value="intermedio">Título intermedio (Seminario)</option></select>}
      <select value={f.avail} onChange={(e) => up({ avail: e.target.value })} aria-label="Disponibilidad"><option value="">Toda disponibilidad</option><option value="cursar">Habilitadas para cursar</option><option value="bloqueada">Bloqueadas para cursar</option><option value="final">Con final habilitado</option></select>
      <button className="btn sm" onClick={() => set(emptyFilters(hideKind ? f.kind : ''))}>Limpiar</button>
    </div>
  );
}

export function useFilterState(kind = '') {
  const [f, set] = useState<Filters>(emptyFilters(kind));
  return [f, set] as const;
}
