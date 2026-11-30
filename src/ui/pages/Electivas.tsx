import { MODALITY_LABEL } from '../../data/plan2023';
import { useStore } from '../../store/AppStore';
import { Bar, Callout, HabChips, PageHead, Stat, StatusSelect, fmt } from '../components/common';
import { FilterBar, reqSummary, useFilterState, useFilteredSubjects } from '../components/subject';
import { useUI } from '../ui-context';

export function ElectivasPage() {
  const { plan, analysis: a, data, setSelection } = useStore();
  const { openSubject } = useUI();
  const c = a.credits, h = a.hours;
  const [f, setF] = useFilterState('electiva');
  const list = useFilteredSubjects(f);
  const sel = new Set(data.electiveSelection);
  const toggle = (id: string) => setSelection(sel.has(id) ? data.electiveSelection.filter((x) => x !== id) : [...data.electiveSelection, id]);
  const pct = (n: number) => (n / c.required) * 100;
  const projectedExtra = Math.max(0, Math.min(c.projected, c.required) - Math.min(c.approved, c.required));

  return (
    <>
      <PageHead title="Electivas y créditos" sub={`Para recibirte necesitás ${c.required} créditos de electivas (cualesquiera). Las electivas otorgan créditos sólo al aprobarse.`} />
      <div className="kpis mb">
        <Stat value={`${c.approved}/${c.required}`} label="Créditos aprobados (obtenidos)" tone="var(--apr)" />
        <Stat value={c.cursando} label="Créditos cursando" tone="var(--cur)" sub={`${c.cursandoCount} electivas`} />
        <Stat value={c.pending} label="Créditos pendientes" sub={`${c.pendingAfterProjected} tras lo proyectado`} />
        <Stat value={c.minElectivesTotal ?? '—'} label="Mín. electivas para completar" sub={`${c.minElectivesAdditional ?? '—'} adicionales a las ya en juego`} />
        <Stat value={c.habilitadas} label="Electivas habilitadas" tone="var(--hab)" />
        <Stat value={c.bloqueadas} label="Bloqueadas por correlativas" />
      </div>
      <div className="card mb">
        <div className="row between small"><strong>Créditos obtenidos vs. proyectados</strong><span>Proyectados: {c.projected} (incluye regulares, cursando y electivas elegidas)</span></div>
        <Bar lg parts={[{ pct: pct(Math.min(c.approved, c.required)), cls: 'seg-apr', title: 'Obtenidos' }, { pct: pct(projectedExtra), cls: 'seg-proj', title: 'Proyectados' }]} />
        {c.analistaLevel3Ok ? null : <p className="xs muted mt">Para el título de Analista Desarrollador Universitario se requieren además {plan.creditsLevel3ForAnalista} créditos de tercer nivel (hoy: {c.level3Approved}).</p>}
        {c.completed && <Callout tone="good">Ya completaste los {c.required} créditos requeridos.</Callout>}
      </div>

      <h2>Todas las electivas</h2>
      <p className="small muted">Marcá «Intención» para proyectar créditos y horas. La carga horaria semanal de cada electiva equivale a sus créditos.</p>
      <FilterBar f={f} set={setF} hideKind />
      <div className="tbl-wrap"><table>
        <thead><tr><th>Intención</th><th>Electiva</th><th>Nivel</th><th>Créd.</th><th>Modalidad</th><th>hs/sem (= créditos)</th><th>Estado</th><th>Disponibilidad</th><th>Correlativas</th><th>Requisitos pendientes</th></tr></thead>
        <tbody>
          {list.map((s) => {
            const e = a.evals[s.id];
            const pend = e.status === 'aprobada' ? '—' : e.cursar.met ? '—' : e.cursarReason.replace(/^No podés cursar «.*?» \(electiva\) porque necesitás /, '').replace(/^No podés cursar .*? porque necesitás /, '');
            return (
              <tr key={s.id} className="clickable" onClick={() => openSubject(s.id)}>
                <td onClick={(ev) => ev.stopPropagation()}><input type="checkbox" aria-label={`Intención de cursar ${s.name}`} checked={sel.has(s.id)} disabled={e.status === 'aprobada'} onChange={() => toggle(s.id)} /></td>
                <td className="strong">{s.name}</td><td>{s.level}</td><td>{s.credits}</td><td className="nowrap">{MODALITY_LABEL[s.modality]}</td>
                <td>{s.weeklyHours}</td>
                <td><StatusSelect id={s.id} compact /></td><td><HabChips id={s.id} /></td><td className="xs muted nowrap">{reqSummary(s)}</td><td className="small">{pend}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      {data.electiveSelection.length > 0 && (
        <div className="card mt">
          <h3>Impacto de tu selección ({data.electiveSelection.length} electivas)</h3>
          <p className="small">Créditos obtenidos: <strong>{c.approved}</strong> · proyectados: <strong>{c.projected}</strong> ({c.projected >= c.required ? 'alcanzás' : `faltarían ${c.pendingAfterProjected}`} los {c.required}). Horas semanales de la selección: <strong>{h.electSeleccionadas.weekly}</strong>{h.electSeleccionadas.unknown ? ` (${h.electSeleccionadas.unknown} sin dato)` : ''}.</p>
          <button className="btn sm" onClick={() => setSelection([])}>Limpiar selección</button>
        </div>
      )}
    </>
  );
}
