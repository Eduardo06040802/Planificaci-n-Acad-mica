import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { exportCSV, exportPDF, exportXLSX, buildReport } from '../../export/report';
import { useStore } from '../../store/AppStore';
import { Bar, Donut, Legend, PageHead, Stat, fmt } from '../components/common';
import { useUI } from '../ui-context';

export function EstadisticasPage() {
  const { plan, analysis: a, data } = useStore();
  const { toast } = useUI();
  const p = a.progress, c = a.credits;
  const obl = plan.subjects.filter((s) => s.kind === 'obligatoria');

  const notas = obl.concat(plan.subjects.filter((s) => s.kind === 'electiva')).map((s) => ({ s, n: data.states[s.id]?.nota, st: a.ctx.st[s.id] })).filter((x) => x.st === 'aprobada' && typeof x.n === 'number');
  const prom = notas.length ? notas.reduce((acc, x) => acc + (x.n as number), 0) / notas.length : null;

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
    </>
  );
}
