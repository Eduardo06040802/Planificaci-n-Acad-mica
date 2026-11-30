// ===== Estado global: una sola fuente de datos para toda la plataforma =====
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { PLAN_2023 } from '../data/plan2023';
import type { ExceptionCheck, PersonalData, Period, Scenario, Settings, Status, SubjectState } from '../domain/types';
import { Analysis, analyze } from '../engine/analyze';
import { demoPersonal, emptyPersonal, makeSnapshot, parseBackup, sanitize } from './personal';
import { isPersistent, listBackups, loadRaw, pushBackup, saveRaw, type AutoBackup } from './storage';

const plan = PLAN_2023;

type Action =
  | { t: 'setState'; id: string; patch: Partial<SubjectState> }
  | { t: 'setSettings'; patch: Partial<Settings> }
  | { t: 'setSelection'; ids: string[] }
  | { t: 'replace'; data: PersonalData }
  | { t: 'scenarios'; list: Scenario[] }
  | { t: 'periods'; list: Period[] }
  | { t: 'exc'; list: ExceptionCheck[] }
  | { t: 'setStatuses'; changes: Record<string, Status> };

function touch(d: PersonalData): PersonalData { return { ...d, updatedAt: new Date().toISOString() }; }

function reducer(d: PersonalData, a: Action): PersonalData {
  switch (a.t) {
    case 'setState': {
      const prev = d.states[a.id] ?? { status: 'no_cursada' as Status };
      const next: SubjectState = { ...prev, ...a.patch };
      if (a.patch.status && a.patch.status !== prev.status) next.statusChangedAt = new Date().toISOString();
      return touch({ ...d, isDemo: d.isDemo, states: { ...d.states, [a.id]: next } });
    }
    case 'setStatuses': {
      const states = { ...d.states };
      for (const [id, status] of Object.entries(a.changes)) {
        const prev = states[id] ?? { status: 'no_cursada' as Status };
        states[id] = { ...prev, status, statusChangedAt: new Date().toISOString() };
      }
      return touch({ ...d, states });
    }
    case 'setSettings': return touch({ ...d, settings: { ...d.settings, ...a.patch } });
    case 'setSelection': return touch({ ...d, electiveSelection: a.ids });
    case 'replace': return a.data;
    case 'scenarios': return touch({ ...d, scenarios: a.list });
    case 'periods': return touch({ ...d, periods: a.list });
    case 'exc': return touch({ ...d, exceptionChecks: a.list });
  }
}

export interface Store {
  plan: typeof plan;
  data: PersonalData;
  analysis: Analysis;
  persistent: boolean;
  setStatus: (id: string, status: Status) => void;
  patchState: (id: string, patch: Partial<SubjectState>) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setSelection: (ids: string[]) => void;
  setScenarios: (l: Scenario[]) => void;
  setPeriods: (l: Period[]) => void;
  setExceptionChecks: (l: ExceptionCheck[]) => void;
  applyStatuses: (changes: Record<string, Status>) => void;
  importBackup: (text: string) => { ok: boolean; message: string; warnings: string[] };
  reset: () => void;
  loadDemo: () => void;
  restore: (b: AutoBackup) => void;
  backups: () => AutoBackup[];
  lastSaved: string | null;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error('Store'); return s; };

function init(): PersonalData {
  const raw = loadRaw();
  return raw ? sanitize(raw, plan).data : emptyPersonal(plan);
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, init);
  const saved = useRef<string | null>(null);
  const [, force] = useReducer((x: number) => x + 1, 0);

  const analysis = useMemo(() => analyze({ plan, states: data.states, settings: data.settings, selection: data.electiveSelection }), [data.states, data.settings, data.electiveSelection]);

  // Guardado inmediato al cerrar/ocultar la página (evita perder cambios dentro del retardo)
  const latest = useRef(data);
  latest.current = data;
  useEffect(() => {
    const flush = () => saveRaw(latest.current);
    const vis = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('pagehide', flush); window.removeEventListener('beforeunload', flush); document.removeEventListener('visibilitychange', vis); };
  }, []);

  // Guardado automático (con historial de evolución al cambiar el avance)
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    const id = setTimeout(() => {
      const snap = makeSnapshot(analysis);
      const last = data.snapshots[data.snapshots.length - 1];
      const same = last && last.aprobadas === snap.aprobadas && last.regulares === snap.regulares && last.creditos === snap.creditos;
      let toSave = data;
      if (!same) {
        const day = snap.t.slice(0, 10);
        const snaps = last && last.t.slice(0, 10) === day ? [...data.snapshots.slice(0, -1), snap] : [...data.snapshots, snap];
        toSave = { ...data, snapshots: snaps.slice(-500) };
        dispatch({ t: 'replace', data: toSave });
      }
      saveRaw(toSave);
      saved.current = new Date().toISOString();
      force();
    }, 120);
    return () => clearTimeout(id);
  }, [data, analysis]);

  // Tema
  useEffect(() => {
    const apply = () => {
      const t = data.settings.theme;
      const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [data.settings.theme]);

  const keepBackup = useCallback((reason: string) => { pushBackup(reason, data); }, [data]);

  const store: Store = {
    plan, data, analysis, persistent: isPersistent(), lastSaved: saved.current,
    setStatus: (id, status) => dispatch({ t: 'setState', id, patch: { status } }),
    patchState: (id, patch) => dispatch({ t: 'setState', id, patch }),
    setSettings: (patch) => dispatch({ t: 'setSettings', patch }),
    setSelection: (ids) => dispatch({ t: 'setSelection', ids }),
    setScenarios: (list) => dispatch({ t: 'scenarios', list }),
    setPeriods: (list) => dispatch({ t: 'periods', list }),
    setExceptionChecks: (list) => dispatch({ t: 'exc', list }),
    applyStatuses: (changes) => { keepBackup('Antes de confirmar un escenario'); dispatch({ t: 'setStatuses', changes }); },
    importBackup: (text) => {
      const r = parseBackup(text, plan);
      if (!r.ok) return { ok: false, message: r.error, warnings: [] };
      keepBackup('Antes de importar una copia');
      dispatch({ t: 'replace', data: r.data });
      return { ok: true, message: 'Copia importada correctamente.', warnings: r.warnings };
    },
    reset: () => { keepBackup('Antes de reiniciar'); dispatch({ t: 'replace', data: { ...emptyPersonal(plan), settings: data.settings } }); },
    loadDemo: () => { keepBackup('Antes de cargar datos de prueba'); dispatch({ t: 'replace', data: { ...demoPersonal(plan), settings: data.settings } }); },
    restore: (b) => { keepBackup('Antes de restaurar'); dispatch({ t: 'replace', data: sanitize(b.data, plan).data }); },
    backups: listBackups,
  };
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
