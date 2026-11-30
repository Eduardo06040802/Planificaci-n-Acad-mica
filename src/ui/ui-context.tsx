import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Modal } from './components/common';

export const ROUTES = [
  { id: 'dashboard', label: 'Inicio / Dashboard' },
  { id: 'plan', label: 'Mi plan de estudios' },
  { id: 'obligatorias', label: 'Materias obligatorias' },
  { id: 'electivas', label: 'Electivas y créditos' },
  { id: 'correlatividades', label: 'Correlatividades' },
  { id: 'finales', label: 'Finales recomendados' },
  { id: 'simulador', label: 'Simulador académico' },
  { id: 'planificador', label: 'Planificador de cursado' },
  { id: 'excepcion', label: 'Excepción de 30 horas' },
  { id: 'estadisticas', label: 'Estadísticas y reportes' },
  { id: 'configuracion', label: 'Configuración y respaldo' },
] as const;
export type RouteId = (typeof ROUTES)[number]['id'];

export function useRoute(): [RouteId, (r: RouteId) => void] {
  const read = (): RouteId => {
    const h = window.location.hash.replace(/^#\/?/, '');
    return (ROUTES.find((r) => r.id === h)?.id ?? 'dashboard') as RouteId;
  };
  const [r, setR] = useState<RouteId>(read);
  useEffect(() => {
    const on = () => setR(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [r, (x) => { window.location.hash = `#/${x}`; }];
}

interface UI {
  openId: string | null;
  openSubject: (id: string | null) => void;
  toast: (msg: string) => void;
  confirm: (o: { title: string; body: string; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
  go: (r: RouteId) => void;
}
const C = createContext<UI | null>(null);
export const useUI = () => { const c = useContext(C); if (!c) throw new Error('UI'); return c; };

export function UIProvider({ children, go }: { children: ReactNode; go: (r: RouteId) => void }) {
  const [openId, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [dlg, setDlg] = useState<null | { o: { title: string; body: string; confirmLabel?: string; danger?: boolean }; res: (b: boolean) => void }>(null);
  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg(null), 3500); }, []);
  const confirm = useCallback((o: { title: string; body: string; confirmLabel?: string; danger?: boolean }) => new Promise<boolean>((res) => setDlg({ o, res })), []);
  const close = (b: boolean) => { dlg?.res(b); setDlg(null); };
  return (
    <C.Provider value={{ openId, openSubject: setOpen, toast, confirm, go }}>
      {children}
      {dlg && (
        <Modal small title={dlg.o.title} onClose={() => close(false)} footer={<>
          <button className="btn" onClick={() => close(false)}>Cancelar</button>
          <button className={`btn ${dlg.o.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>{dlg.o.confirmLabel ?? 'Confirmar'}</button>
        </>}>
          <p>{dlg.o.body}</p>
        </Modal>
      )}
      {msg && <div className="toast" role="status">{msg}</div>}
    </C.Provider>
  );
}
