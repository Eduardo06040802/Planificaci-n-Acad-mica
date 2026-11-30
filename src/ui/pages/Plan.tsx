import { useStore } from '../../store/AppStore';
import { Legend, PageHead } from '../components/common';
import { FilterBar, SubjectCard, useFilterState, useFilteredSubjects } from '../components/subject';

export function PlanPage() {
  const { plan } = useStore();
  const [f, setF] = useFilterState();
  const list = useFilteredSubjects(f);
  const levels = plan.levels.filter((l) => list.some((s) => s.level === l));
  return (
    <>
      <PageHead title="Mi plan de estudios" sub="Tocá una tarjeta para ver el detalle de correlatividades; cambiá el estado desde el selector de cada tarjeta." />
      <div className="card flat mb"><div className="legend">
        <Legend items={[{ color: 'var(--apr)', label: 'Aprobada' }, { color: 'var(--reg)', label: 'Regular' }, { color: 'var(--cur)', label: 'Cursando' }, { color: '#9aa3b5', label: 'No cursada' }, { color: 'var(--lib)', label: 'Libre / vencida' }]} />
        <span className="small muted">La habilitación se indica aparte: 🔓 habilitada · 🔒 bloqueada (tarjeta rayada).</span>
      </div></div>
      <FilterBar f={f} set={setF} />
      <p className="small muted">{list.length} materias</p>
      <div className={`levels${levels.length < 5 ? ' few' : ''}`}>
        {levels.map((l) => (
          <div key={l} className="level-col">
            <h3>Nivel {l} <span className="muted small">{list.filter((s) => s.level === l).length}</span></h3>
            {list.filter((s) => s.level === l && s.kind !== 'electiva').map((s) => <SubjectCard key={s.id} s={s} />)}
            {list.some((s) => s.level === l && s.kind === 'electiva') && <div className="small strong muted" style={{ margin: '.4rem 0', textTransform: 'uppercase', letterSpacing: '.04em' }}>Electivas</div>}
            {list.filter((s) => s.level === l && s.kind === 'electiva').map((s) => <SubjectCard key={s.id} s={s} />)}
          </div>
        ))}
      </div>
      {list.length === 0 && <p className="muted">Ninguna materia coincide con los filtros.</p>}
    </>
  );
}
