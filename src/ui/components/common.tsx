import { type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, Lock, Unlock, X, XCircle, Gavel } from 'lucide-react';
import { STATUS_LABEL, STATUS_ORDER, type Status } from '../../domain/types';
import { useStore } from '../../store/AppStore';

export const fmt = (n: number, d = 0) => n.toLocaleString('es-AR', { maximumFractionDigits: d });

export function StatusChip({ status, expired }: { status: Status; expired?: boolean }) {
  return <span className={`chip st-${status}`}>{STATUS_LABEL[status]}{expired ? ' (vencida)' : ''}</span>;
}

export function StatusSelect({ id, compact }: { id: string; compact?: boolean }) {
  const { analysis, setStatus } = useStore();
  const st = analysis.ctx.st[id];
  const raw = useStore().data.states[id]?.status ?? 'no_cursada';
  return (
    <select
      className={`select-st st-${raw}`}
      aria-label="Estado académico"
      value={raw}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setStatus(id, e.target.value as Status)}
      title={st !== raw ? 'Regularidad vencida según la fecha cargada' : undefined}
    >
      {STATUS_ORDER.map((s) => (<option key={s} value={s}>{compact && s === 'libre' ? 'Libre / vencida' : STATUS_LABEL[s]}</option>))}
    </select>
  );
}

/** Indicadores de habilitación (NO son estados académicos). */
export function HabChips({ id }: { id: string }) {
  const { analysis } = useStore();
  const e = analysis.evals[id];
  const out: ReactNode[] = [];
  if (e.status === 'aprobada') return <span className="chip n"><CheckCircle2 size={12} /> Requisitos cumplidos</span>;
  if (e.status === 'no_cursada' || e.status === 'libre') {
    out.push(e.habilitadaCursar
      ? <span key="c" className="chip hab-ok" title={e.cursarReason}><Unlock size={12} /> Habilitada para cursar</span>
      : <span key="c" className="chip hab-no" title={e.cursarReason}><Lock size={12} /> Bloqueada para cursar</span>);
  }
  if (e.status === 'regular') {
    out.push(e.habilitadoRendir
      ? <span key="r" className="chip hab-ok" title={e.rendirReason}><Gavel size={12} /> Final habilitado</span>
      : <span key="r" className="chip hab-no" title={e.rendirReason}><Lock size={12} /> Final no habilitado</span>);
  }
  if (e.status === 'cursando') out.push(<span key="x" className="chip n">En curso</span>);
  return <>{out}</>;
}

export function Bar({ parts, lg }: { parts: { pct: number; cls: string; title?: string }[]; lg?: boolean }) {
  return (
    <div className={`bar${lg ? ' lg' : ''}`} role="img" aria-label={parts.map((p) => `${p.title ?? ''} ${p.pct}%`).join(', ')}>
      {parts.map((p, i) => <i key={i} className={p.cls} style={{ width: `${Math.max(0, Math.min(100, p.pct))}%` }} title={`${p.title ?? ''} ${fmt(p.pct, 1)}%`} />)}
    </div>
  );
}

export function Stat({ value, label, sub, onClick, tone }: { value: ReactNode; label: string; sub?: string; onClick?: () => void; tone?: string }) {
  return (
    <div className="card stat" style={{ cursor: onClick ? 'pointer' : undefined, borderTop: tone ? `3px solid ${tone}` : undefined }} onClick={onClick}>
      <div className="v">{value}</div>
      <div className="l">{label}</div>
      {sub && <div className="s">{sub}</div>}
    </div>
  );
}

const ICONS = { info: Info, good: CheckCircle2, warn: AlertTriangle, alert: AlertTriangle };
export function Callout({ tone = 'info', children }: { tone?: 'info' | 'good' | 'warn' | 'alert'; children: ReactNode }) {
  const I = ICONS[tone];
  return <div className={`callout ${tone}`} role={tone === 'alert' ? 'alert' : undefined}><I size={18} /><div className="grow">{children}</div></div>;
}

export function Modal({ title, children, onClose, footer, small }: { title: ReactNode; children: ReactNode; onClose: () => void; footer?: ReactNode; small?: boolean }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal${small ? ' sm' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-h"><div className="grow"><h2 style={{ margin: 0 }}>{title}</h2></div><button className="btn icon-btn" aria-label="Cerrar" onClick={onClose}><X size={18} /></button></div>
        <div className="modal-b">{children}</div>
        {footer && <div className="modal-f">{footer}</div>}
      </div>
    </div>
  );
}

export function ReqRow({ ok, children }: { ok: boolean; children: ReactNode }) {
  return <div className={`req ${ok ? 'ok' : 'no'}`}>{ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}<span>{children}</span></div>;
}

export function Donut({ slices, size = 160, center }: { slices: { value: number; color: string; label: string }[]; size?: number; center?: ReactNode }) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const r = size / 2 - 14, c = 2 * Math.PI * r;
  let off = 0;
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={slices.map((s) => `${s.label}: ${s.value}`).join(', ')}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface2)" strokeWidth={22} />
        {slices.map((s, i) => {
          const len = (s.value / total) * c;
          const el = s.value > 0 && <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth={22} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`}><title>{`${s.label}: ${s.value}`}</title></circle>;
          off += len;
          return el;
        })}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', pointerEvents: 'none' }}>{center}</div>
    </div>
  );
}

export function Legend({ items }: { items: { color: string; label: string; value?: ReactNode }[] }) {
  return <div className="col" style={{ gap: '.25rem' }}>{items.map((i) => <div key={i.label} className="row small" style={{ gap: '.4rem' }}><span className="dot" style={{ background: i.color }} /><span>{i.label}</span>{i.value != null && <strong>{i.value}</strong>}</div>)}</div>;
}

export function LineChart({ points, height = 180, yMax, label }: { points: { x: string; y: number }[]; height?: number; yMax?: number; label: string }) {
  const W = 560, H = height, P = 28;
  if (points.length < 1) return <p className="muted small">Todavía no hay historial: se registra cada vez que modificás tu situación.</p>;
  const max = yMax ?? Math.max(1, ...points.map((p) => p.y));
  const X = (i: number) => P + (points.length === 1 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (points.length - 1));
  const Y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(i)},${Y(p.y)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto' }} role="img" aria-label={label}>
      {[0, 0.5, 1].map((t) => <g key={t}><line x1={P} x2={W - P} y1={Y(max * t)} y2={Y(max * t)} stroke="var(--border)" /><text x={4} y={Y(max * t) + 4} fontSize="10" fill="var(--muted)">{fmt(max * t, 0)}</text></g>)}
      <path d={d} fill="none" stroke="var(--primary)" strokeWidth={2.5} />
      {points.map((p, i) => <circle key={i} cx={X(i)} cy={Y(p.y)} r={3.5} fill="var(--primary)"><title>{`${p.x}: ${fmt(p.y, 1)}`}</title></circle>)}
      <text x={P} y={H - 8} fontSize="10" fill="var(--muted)">{points[0].x}</text>
      <text x={W - P} y={H - 8} fontSize="10" fill="var(--muted)" textAnchor="end">{points[points.length - 1].x}</text>
    </svg>
  );
}

export function PageHead({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return <div className="row between mb" style={{ alignItems: 'flex-end' }}><div><h1>{title}</h1>{sub && <p className="muted" style={{ margin: 0 }}>{sub}</p>}</div>{right}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="muted" style={{ padding: '.6rem 0' }}>{children}</p>;
}
