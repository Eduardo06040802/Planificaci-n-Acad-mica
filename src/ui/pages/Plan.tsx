import { useState } from 'react';
import type { Subject } from '../../domain/types';
import { useStore } from '../../store/AppStore';
import { Legend, PageHead } from '../components/common';
import { FilterBar, SubjectCard, useFilterState, useFilteredSubjects } from '../components/subject';

export function PlanPage() {
  const { plan } = useStore();
  const [f, setF] = useFilterState();
  const list = useFilteredSubjects(f);
  const [view, setView] = useState<'todas' | 'obl' | 'ele'>('todas');
  const sections = [
    { key: 'obl', title: 'Materias obligatorias', test: (s: Subject) => s.kind !== 'electiva' },
    { key: 'ele', title: 'Materias electivas', test: (s: Subject) => s.kind === 'electiva' },
  ].filter((x) => view === 'todas' || x.key === view);
  return (
    <>
      <PageHead title="Mi plan de estudios" sub="Tocá una tarjeta para ver el detalle de correlatividades; cambiá el estado desde el selector de cada tarjeta." />
      <div className="card flat mb"><div className="legend">
        <Legend items={[{ color: 'var(--apr)', label: 'Aprobada' }, { color: 'var(--reg)', label: 'Regular' }, { color: 'var(--cur)', label: 'Cursando' }, { color: '#9aa3b5', label: 'No cursada' }, { color: 'var(--lib)', label: 'Libre' }]} />
        <span className="small muted">La habilitación se indica aparte: 🔓 habilitada · 🔒 bloqueada (tarjeta rayada).</span>
      </div></div>
      <FilterBar f={f} set={setF} />
      <p className="small muted">{list.length} materias</p>
      <div className="row mb" style={{ gap: '.4rem', flexWrap: 'wrap' }}>
        {([['todas', 'Todas'], ['obl', 'Obligatorias'], ['ele', 'Electivas']] as const).map(([k, t]) => (
          <button key={k} className={`btn${view === k ? ' primary' : ''}`} onClick={() => setView(k)}>{t}</button>
        ))}
      </div>
      {sections.map((sec) => {
        const items = list.filter(sec.test);
        const lv = plan.levels.filter((l) => items.some((s) => s.level === l));
        if (items.length === 0) return null;
        return (
          <section key={sec.key} className="mb" style={{ marginBottom: '1.6rem' }}>
            <h2 style={{ margin: '.8rem 0 .5rem', paddingBottom: '.3rem', borderBottom: '2px solid var(--line, #d0d5e0)' }}>
              {sec.title} <span className="muted small">{items.length}</span>
            </h2>
            <div className={`levels${lv.length < 5 ? ' few' : ''}`}>
              {lv.map((l) => (
                <div key={l} className="level-col">
                  <h3>Nivel {l} <span className="muted small">{items.filter((s) => s.level === l).length}</span></h3>
                  {items.filter((s) => s.level === l).map((s) => <SubjectCard key={s.id} s={s} />)}
                </div>
              ))}
            </div>
          </section>
        );
      })}
      {list.length === 0 && <p className="muted">Ninguna materia coincide con los filtros.</p>}
    </>
  );
}
