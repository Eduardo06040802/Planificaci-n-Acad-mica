import { useMemo, useState } from 'react';
import { MODALITY_LABEL } from '../../data/plan2023';
import { weeklyOf } from '../../engine/hours';
import { useStore } from '../../store/AppStore';
import { HabChips, PageHead, StatusSelect } from '../components/common';
import { FilterBar, reqSummary, useFilterState, useFilteredSubjects } from '../components/subject';
import { useUI } from '../ui-context';

type SortKey = 'id' | 'name' | 'level' | 'hs' | 'status';
export function ObligatoriasPage() {
  const { analysis: a, data } = useStore();
  const { openSubject } = useUI();
  const [f, setF] = useFilterState('obligatoria');
  const base = useFilteredSubjects(f);
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'level', dir: 1 });
  const list = useMemo(() => [...base].sort((x, y) => {
    const v = (s: typeof x) => sort.k === 'name' ? s.name : sort.k === 'level' ? s.level * 1000 + Number(s.id) : sort.k === 'hs' ? weeklyOf(s, data.settings) ?? 0 : sort.k === 'status' ? ['aprobada', 'regular', 'cursando', 'no_cursada', 'libre'].indexOf(a.ctx.st[s.id]) : Number(s.id);
    const A = v(x), B = v(y);
    return (A < B ? -1 : A > B ? 1 : 0) * sort.dir;
  }), [base, sort, a, data.settings]);
  const th = (k: SortKey, label: string) => <th className="sortable" onClick={() => setSort({ k, dir: sort.k === k ? (-sort.dir as 1 | -1) : 1 })}>{label}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</th>;
  return (
    <>
      <PageHead title="Materias obligatorias" sub={`${list.length} materias · actualizá el estado directamente desde la tabla`} />
      <FilterBar f={f} set={setF} hideKind />
      <div className="tbl-wrap"><table>
        <thead><tr>{th('id', 'Nº')}{th('name', 'Asignatura')}{th('level', 'Nivel')}<th>Modalidad</th>{th('hs', 'hs/sem')}{th('status', 'Estado')}<th>Habilitación</th><th>Correlativas</th><th>Qué falta</th><th>Nota</th></tr></thead>
        <tbody>
          {list.map((s) => {
            const e = a.evals[s.id];
            const falta = e.status === 'aprobada' ? '—' : (e.status === 'regular' ? (e.habilitadoRendir ? '—' : e.rendirReason.replace(/^No podés rendir el final de «.*?» porque necesitás /, '')) : (e.status === 'no_cursada' || e.status === 'libre') ? (e.habilitadaCursar ? '—' : e.cursarReason.replace(/^No podés cursar «.*?» porque necesitás /, '')) : '—');
            return (
              <tr key={s.id} className="clickable" onClick={() => openSubject(s.id)}>
                <td><span className="code">{s.id}</span></td><td className="strong">{s.name}</td><td>{s.level}</td><td className="nowrap">{MODALITY_LABEL[s.modality]}</td><td>{weeklyOf(s, data.settings)}</td>
                <td><StatusSelect id={s.id} compact /></td><td><div className="row" style={{ gap: '.25rem' }}><HabChips id={s.id} /></div></td>
                <td className="xs muted nowrap">{reqSummary(s)}</td><td className="small">{falta}</td><td>{data.states[s.id]?.nota ?? '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </>
  );
}
