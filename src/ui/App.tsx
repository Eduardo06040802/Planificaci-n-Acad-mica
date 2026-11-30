import { useMemo, useState } from 'react';
import { BarChart3, BookOpen, GitBranch, GraduationCap, LayoutDashboard, ListChecks, Menu, Moon, Network, PiggyBank, Search, Settings, Sun, Timer, Trophy, FlaskConical, CalendarRange } from 'lucide-react';
import { useStore } from '../store/AppStore';
import { ROUTES, UIProvider, useRoute, useUI, type RouteId } from './ui-context';
import { GlobalSubjectModal } from './components/subject';
import { StatusChip } from './components/common';
import { Dashboard } from './pages/Dashboard';
import { PlanPage } from './pages/Plan';
import { ObligatoriasPage } from './pages/Obligatorias';
import { ElectivasPage } from './pages/Electivas';
import { CorrelatividadesPage } from './pages/Correlatividades';
import { FinalesPage } from './pages/Finales';
import { SimuladorPage } from './pages/Simulador';
import { PlanificadorPage } from './pages/Planificador';
import { ExcepcionPage } from './pages/Excepcion';
import { EstadisticasPage } from './pages/Estadisticas';
import { ConfiguracionPage } from './pages/Configuracion';

const ICON: Record<RouteId, typeof BookOpen> = {
  dashboard: LayoutDashboard, plan: BookOpen, obligatorias: ListChecks, electivas: PiggyBank, correlatividades: Network,
  finales: Trophy, simulador: FlaskConical, planificador: CalendarRange, excepcion: Timer, estadisticas: BarChart3, configuracion: Settings,
};

function SearchBox() {
  const { plan, analysis } = useStore();
  const { openSubject } = useUI();
  const [q, setQ] = useState('');
  const res = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return plan.subjects.filter((s) => s.name.toLowerCase().includes(t) || (s.kind === 'obligatoria' && s.id === t)).slice(0, 8);
  }, [q, plan]);
  return (
    <div className="search">
      <Search size={16} className="ic" />
      <input type="search" placeholder="Buscar materia…" aria-label="Buscador de materias" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} />
      {res.length > 0 && (
        <div className="results" role="listbox">
          {res.map((s) => <button key={s.id} onClick={() => { openSubject(s.id); setQ(''); }}><span className="grow">{s.name}{s.kind === 'electiva' ? ' (Elec.)' : ''}</span><StatusChip status={analysis.ctx.st[s.id]} /></button>)}
        </div>
      )}
    </div>
  );
}

function Shell() {
  const [route, setRoute] = useRoute();
  const store = useStore();
  const [open, setOpen] = useState(false);
  const a = store.analysis;
  const dark = document.documentElement.dataset.theme === 'dark';
  const alerts = (a.exception.level !== 'lejos' ? 1 : 0) + a.expired.size;
  const Page = { dashboard: Dashboard, plan: PlanPage, obligatorias: ObligatoriasPage, electivas: ElectivasPage, correlatividades: CorrelatividadesPage, finales: FinalesPage, simulador: SimuladorPage, planificador: PlanificadorPage, excepcion: ExcepcionPage, estadisticas: EstadisticasPage, configuracion: ConfiguracionPage }[route];
  return (
    <UIProvider go={setRoute}>
      <div className="app">
        <aside className={`side${open ? ' open' : ''}`} aria-label="Navegación">
          <div className="brand"><div className="logo"><GraduationCap size={20} /></div><div>Plan Académico<br /><span className="muted small" style={{ fontWeight: 500 }}>ISI · UTN-FRC · Plan 2023</span></div></div>
          {ROUTES.map((r) => { const I = ICON[r.id]; return (
            <a key={r.id} href={`#/${r.id}`} className={`nav-item${route === r.id ? ' active' : ''}`} onClick={() => setOpen(false)} aria-current={route === r.id ? 'page' : undefined}>
              <I size={18} /> {r.label}{r.id === 'excepcion' && alerts > 0 && <span className="nav-badge" title="Alerta activa">!</span>}
            </a>); })}
          <div className="grow" />
          <div className="small muted" style={{ padding: '.5rem' }}>{store.persistent ? 'Guardado automático en este navegador.' : '⚠ Sin almacenamiento local: exportá un respaldo.'}</div>
        </aside>
        <div className={`scrim${open ? ' open' : ''}`} onClick={() => setOpen(false)} />
        <div className="main">
          {store.data.isDemo && <div className="banner-demo" role="status">DATOS DE PRUEBA — esta no es tu situación real. Podés reiniciarla en Configuración.</div>}
          <header className="top">
            <button className="btn icon-btn hamb" aria-label="Abrir menú" onClick={() => setOpen(true)}><Menu size={18} /></button>
            <SearchBox />
            <div className="grow" />
            <div className="small muted nowrap" title="Avance de aprobación"><GitBranch size={14} style={{ verticalAlign: -2 }} /> {a.progress.pctAprobacion}%</div>
            <button className="btn icon-btn" aria-label={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} onClick={() => store.setSettings({ theme: dark ? 'light' : 'dark' })}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
          </header>
          <main className="content"><Page /></main>
        </div>
      </div>
      <GlobalSubjectModal />
    </UIProvider>
  );
}

export default function App() { return <Shell />; }
