import { useMemo } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { exportCSV, exportPDF, exportXLSX, buildReport } from '../../export/report';
import { useStore } from '../../store/AppStore';
import { Bar, Donut, Legend, LineChart, PageHead, Stat, fmt } from '../components/common';
import { useUI } from '../ui-context';

export function EstadisticasPage() {
  const { plan, analysis: a, data } = useStore();
  const { toast } = useUI();
  const p = a.progress, c = a.credits, h = a.hours;
  const obl = plan.subjects.filter((s) => s.kind === 'obligatoria');

  const byYear = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of plan.subjects) {
      if (a.ctx.st[s.id] !== 'aprobada') continue;
      const x = data.states[s.id];
      const y = x?.fechaAprobacion ? Number(x.fechaAprobacion.slice(0, 4)) : x?.anioCursada ?? (x?.statusChangedAt ? Number(x.statusChangedAt.slice(0, 4)) : 0);
      m.set(y, (m.get(y) ?? 0) + 1);
    }
    return [...m.entries()].sort((x, y) => x[0] - y[0]);
  }, [plan, a, data.states]);
  const maxY = Math.max(1, ...byYear.map((x) => x[1]));
  const notas = obl.concat(plan.subjects.filter((s) => s.kind === 'electiva')).map((s) => ({ s, n: data.states[s.id]?.nota, st: a.ctx.st[s.id] })).filter((x) => x.st === 'aprobada' && typeof x.n === 'number');
  const prom = notas.length ? notas.reduce((acc, x) => acc + (x.n as number), 0) / notas.length : null;
  const evo = data.snapshots.map((s) => ({ x: new Date(s.t).toLocaleDateString('es-AR'), y: s.pct }));
  const done = (k: 'all' | 'apr' | 'reg') => h.obligAprobadas.weekly + (k === 'reg' ? h.obligRegulares.weekly : 0);

  const run = (kind: 'csv' | 'xlsx' | 'pdf') => {
    const sheets = buildReport(plan, data, a);
    try { kind === 'csv' ? exportCSV(sheets) : kind === 'xlsx' ? exportXLSX(sheets) : exportPDF(plan, data, a, sheets); toast(`Reporte ${kind.toUpperCase()} generado.`); } catch (e) { toast('No se pudo generar el reporte: ' + (e as Error).message); }
  };

  return (
    <>
      <PageHead title="Estadísticas y reportes" right={<div className="row no-print">
        <button className="btn" onClick={() => run('pdf')}><FileText size={16} /> PDF</button>
        <button className="btn" onClick={() => run('xlsx')}><FileSpreadsheet size={16} /> Excel</button>
        <button className="btn" onClick={() => run('csv')}><Download size={16} /> CSV</button></div>} />
      <div className="kpis mb">
        <Stat value={`${fmt(p.pctAprobacion, 1)}%`} label="Avance de aprobación" tone="var(--apr)" />
        <Stat value={`${fmt(p.pctCursado, 1)}%`} label="Avance de cursado" tone="var(--reg)" />
        <Stat value={p.pendientesAprobar} label="Obligatorias sin aprobar" />
        <Stat value={p.pendientesFinal} label="Finales pendientes" sub={`${p.finalesHabilitados} habilitados`} />
        <Stat value={`${c.approved}/${c.required}`} label="Créditos electivos" />
        <Stat value={prom != null ? fmt(prom, 2) : '—'} label="Promedio académico" sub={prom != null ? `${notas.length} notas cargadas` : 'cargá notas para calcularlo'} />
      </div>
      <div className="grid g2 mb">
        <div className="card"><h2>Avance por nivel (obligatorias)</h2>
          <div className="col">{p.byLevel.map((l) => (
            <div key={l.level}><div className="row between small"><span>Nivel {l.level}</span><span>{l.aprobadas} aprobadas · {l.regulares} regulares · {l.cursando} cursando / {l.total}</span></div>
              <Bar parts={[{ pct: (l.aprobadas / l.total) * 100, cls: 'seg-apr', title: 'Aprobadas' }, { pct: (l.regulares / l.total) * 100, cls: 'seg-reg', title: 'Regulares' }, { pct: (l.cursando / l.total) * 100, cls: 'seg-cur', title: 'Cursando' }]} /></div>
          ))}</div></div>
        <div className="card"><h2>Distribución general</h2>
          <div className="row gap-lg"><Donut size={150} slices={[{ value: p.aprobadas, color: 'var(--apr)', label: 'Aprobadas' }, { value: p.regulares, color: 'var(--reg)', label: 'Regulares' }, { value: p.cursando, color: 'var(--cur)', label: 'Cursando' }, { value: p.pendientesCursar, color: '#9aa3b5', label: 'Pendientes' }]} center={<strong>{p.total}</strong>} />
            <Legend items={[{ color: 'var(--apr)', label: 'Aprobadas', value: p.aprobadas }, { color: 'var(--reg)', label: 'Regulares', value: p.regulares }, { color: 'var(--cur)', label: 'Cursando', value: p.cursando }, { color: '#9aa3b5', label: 'Pendientes de cursar', value: p.pendientesCursar }]} /></div></div>
      </div>
      <div className="grid g2 mb">
        <div className="card"><h2>Materias aprobadas por año</h2>
          {byYear.length === 0 ? <p className="muted small">Aún no hay materias aprobadas.</p> : (
            <svg viewBox={`0 0 ${Math.max(300, byYear.length * 70)} 160`} style={{ width: '100%', maxHeight: 200 }} role="img" aria-label="Materias aprobadas por año">
              {byYear.map(([y, n], i) => <g key={y}><rect x={20 + i * 70} y={130 - (n / maxY) * 100} width={44} height={(n / maxY) * 100} rx={5} fill="var(--apr)"><title>{`${y || 's/f'}: ${n}`}</title></rect><text x={42 + i * 70} y={124 - (n / maxY) * 100} fontSize="12" textAnchor="middle" fill="var(--text)">{n}</text><text x={42 + i * 70} y={148} fontSize="11" textAnchor="middle" fill="var(--muted)">{y || 's/f'}</text></g>)}
            </svg>)}
          <p className="xs muted">Año según fecha de aprobación; si falta, año de cursada o de la última modificación.</p></div>
        <div className="card"><h2>Evolución del avance de aprobación (%)</h2><LineChart points={evo} yMax={100} label="Evolución del avance" /></div>
      </div>
      <div className="grid g2">
        <div className="card"><h2>Horas</h2>
          <table><tbody>
            <tr><td>Cursadas (aprobadas + regulares)</td><td className="strong">{fmt(done('reg'))} hs/sem</td><td className="muted">≈ {fmt(h.obligAprobadas.total + h.obligRegulares.total)} hs totales</td></tr>
            <tr><td>Aprobadas</td><td className="strong">{fmt(done('apr'))} hs/sem</td><td className="muted">≈ {fmt(h.obligAprobadas.total)} hs totales</td></tr>
            <tr><td>En cursado</td><td className="strong">{fmt(h.obligCursando.weekly)} hs/sem</td><td className="muted">≈ {fmt(h.obligCursando.total)} hs totales</td></tr>
            <tr><td>Pendientes (total)</td><td className="strong">{fmt(h.pendingWeekly, 1)} hs/sem</td><td className="muted">≈ {fmt(h.pendingTotal)} hs totales</td></tr>
          </tbody></table>
          <p className="xs muted">Horas totales = semanales × {data.settings.semanasAnual} semanas (anuales) o × {data.settings.semanasCuatrimestral} (cuatrimestrales): estimación configurable.</p></div>
        <div className="card"><h2>Detalle de carga horaria (semanales / totales est.)</h2>
          <table><tbody>
            <tr><td>Carga de obligatorias del plan</td><td>{fmt(h.obligAll.weekly)}</td><td>{fmt(h.obligAll.total)}</td></tr>
            <tr><td>Pendientes de cursar</td><td>{fmt(h.obligPendientes.weekly)}</td><td>{fmt(h.obligPendientes.total)}</td></tr>
            <tr><td>Electivas elegidas</td><td>{fmt(h.electSeleccionadas.weekly)}</td><td>{fmt(h.electSeleccionadas.total)}</td></tr>
            <tr><td>Estimación mínima electivas</td><td>{h.electEstimate ? fmt(h.electEstimate.weekly) : 'sin dato'}</td><td>{h.electEstimate ? fmt(h.electEstimate.total) : 'sin dato'}</td></tr>
          </tbody></table></div>
      </div>
    </>
  );
}
