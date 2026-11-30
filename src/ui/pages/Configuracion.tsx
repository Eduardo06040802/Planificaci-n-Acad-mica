import { useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { STATUS_LABEL } from '../../domain/types';
import { downloadText } from '../../export/report';
import { exportBackup } from '../../store/personal';
import { useStore } from '../../store/AppStore';
import { Callout, PageHead } from '../components/common';
import { useUI } from '../ui-context';

export function ConfiguracionPage() {
  const store = useStore();
  const { plan, data, setSettings, persistent } = store;
  const { confirm, toast } = useUI();
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; warnings: string[] } | null>(null);
  const s = data.settings;
  const num = (k: keyof typeof s, min = 0) => (e: React.ChangeEvent<HTMLInputElement>) => { const v = Number(e.target.value); if (isFinite(v) && v >= min) setSettings({ [k]: v } as never); };

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    if (!(await confirm({ title: 'Importar copia de seguridad', body: 'Se reemplazarán tus datos actuales por los de la copia. Antes se guarda una copia automática que podés restaurar.', confirmLabel: 'Importar', danger: true }))) { if (file.current) file.current.value = ''; return; }
    const r = store.importBackup(text);
    setMsg({ ok: r.ok, text: r.message, warnings: r.warnings });
    if (file.current) file.current.value = '';
  };
  const backups = store.backups();

  return (
    <>
      <PageHead title="Configuración y respaldo de datos" />
      {data.isDemo && <div className="mb"><Callout tone="warn"><strong>Estás viendo DATOS DE PRUEBA</strong> (no son tu situación real). Reiniciá la situación académica para empezar con tus propios datos.</Callout></div>}
      <div className="grid g2 mb">
        <div className="card">
          <h2>Apariencia</h2>
          <label className="f">Tema<select value={s.theme} onChange={(e) => setSettings({ theme: e.target.value as never })}><option value="system">Según el sistema</option><option value="light">Claro</option><option value="dark">Oscuro</option></select></label>
        </div>
        <div className="card">
          <h2>Supuestos de cálculo</h2>
          <p className="small muted">Para rendir un final rigen las mismas correlativas que para cursar (más la condición explícita de Proyecto Final: aprobar todas las obligatorias previas).</p>
          <label className="row small mt"><input type="checkbox" checked={s.contarCursandoComoPendiente} onChange={(e) => setSettings({ contarCursandoComoPendiente: e.target.checked })} /> Contar las materias «Cursando» como carga pendiente hasta regularizarlas</label>
          <div className="grid g2 mt">
            <label className="f">Umbral de alerta (hs)<input type="number" min={0} value={s.umbralAlerta} onChange={num('umbralAlerta')} /></label>
            <label className="f">Límite de referencia excepción (hs)<input type="number" min={0} value={s.umbralExcepcion} onChange={num('umbralExcepcion')} /></label>
            <label className="f">Unidad evaluada<select value={s.unidadExcepcion} onChange={(e) => setSettings({ unidadExcepcion: e.target.value as never })}><option value="semanal">Horas semanales (dato del plan)</option><option value="total">Horas totales estimadas</option></select></label>
            <label className="f">Alerta de vencimiento (días)<input type="number" min={0} value={s.diasAlertaVencimiento} onChange={num('diasAlertaVencimiento')} /></label>
            <label className="f">Semanas materia anual (estimación)<input type="number" min={1} value={s.semanasAnual} onChange={num('semanasAnual', 1)} /></label>
            <label className="f">Semanas cuatrimestral (estimación)<input type="number" min={1} value={s.semanasCuatrimestral} onChange={num('semanasCuatrimestral', 1)} /></label>
          </div>
          <p className="xs muted">El documento informa horas semanales; las horas totales se estiman multiplicando por las semanas configuradas. Las 32 hs son una alerta anticipada propia, no un requisito reglamentario.</p>
        </div>
      </div>

      <div className="card mb">
        <h2>Respaldo y restauración</h2>
        <div className="row">
          <button className="btn primary" onClick={() => { downloadText(exportBackup(data), `respaldo-plan-academico-${new Date().toISOString().slice(0, 10)}.json`); toast('Copia de seguridad exportada.'); }}><Download size={16} /> Exportar copia (JSON)</button>
          <button className="btn" onClick={() => file.current?.click()}><Upload size={16} /> Importar copia…</button>
          <input ref={file} type="file" accept="application/json,.json" hidden data-testid="import-file" onChange={(e) => doImport(e.target.files?.[0])} />
          <button className="btn" onClick={async () => { if (await confirm({ title: 'Cargar datos de prueba', body: 'Se reemplazará tu situación por datos de PRUEBA ficticios (se guarda una copia previa). Sirve para explorar la plataforma.', confirmLabel: 'Cargar datos de prueba' })) { store.loadDemo(); toast('Datos de prueba cargados.'); } }}>Cargar datos de prueba</button>
          <button className="btn danger" onClick={async () => { if (await confirm({ title: 'Reiniciar situación académica', body: 'Se borrarán estados, notas, escenarios y planificación. Se conserva una copia automática para restaurar. ¿Querés continuar?', confirmLabel: 'Reiniciar todo', danger: true })) { store.reset(); toast('Situación académica reiniciada.'); } }}><RotateCcw size={16} /> Reiniciar situación…</button>
        </div>
        {msg && <div className="mt"><Callout tone={msg.ok ? 'good' : 'alert'}>{msg.text}{msg.warnings.length > 0 && <ul className="tight small">{msg.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}</Callout></div>}
        <h3 className="mt">Copias automáticas (últimas {backups.length})</h3>
        <p className="xs muted">Se crean antes de importar, reiniciar, cargar datos de prueba o confirmar un escenario.</p>
        {backups.length === 0 && <p className="small muted">Todavía no hay copias automáticas.</p>}
        {backups.map((b) => (
          <div key={b.t} className="row between small" style={{ borderTop: '1px solid var(--border)', padding: '.3rem 0' }}><span>{new Date(b.t).toLocaleString('es-AR')} — {b.reason}</span>
            <button className="btn sm" onClick={async () => { if (await confirm({ title: 'Restaurar copia', body: `Se restaurará la copia del ${new Date(b.t).toLocaleString('es-AR')}.`, confirmLabel: 'Restaurar' })) { store.restore(b); toast('Copia restaurada.'); } }}>Restaurar</button></div>
        ))}
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Dónde se guardan tus datos</h2>
          <Callout tone={persistent ? 'info' : 'warn'}><span className="small">{persistent ? 'Se guardan automáticamente en el almacenamiento local (localStorage) de este navegador.' : 'El almacenamiento local no está disponible (modo privado o bloqueado): los datos se pierden al cerrar. Exportá una copia.'}</span></Callout>
          <ul className="tight small mt">
            <li>Los datos viven <strong>sólo en este navegador y dispositivo</strong>; no se envían a ningún servidor.</li>
            <li>Si borrás los datos del sitio, usás otro navegador/dispositivo o modo privado, no estarán. Exportá una copia JSON para llevarlos y luego importala allí.</li>
            <li>El almacenamiento local no está cifrado: no cargues datos sensibles en equipos compartidos.</li>
            <li>Límite típico de ~5 MB (de sobra para este uso).</li>
          </ul>
        </div>
        <div className="card">
          <h2>Datos oficiales del plan</h2>
          <p className="small"><strong>{plan.title}</strong><br />Fuente: {plan.source}. {plan.subjects.filter((x) => x.kind === 'obligatoria').length} obligatorias, {plan.subjects.filter((x) => x.kind === 'electiva').length} electivas, {plan.creditsRequired} créditos electivos requeridos. Separados de tus datos personales (archivo <code>src/data/plan2023.ts</code>).</p>
          <p className="xs muted">Estados posibles: {Object.values(STATUS_LABEL).join(' · ')}. La regularidad se considera vencida sólo si cargás una fecha de vencimiento ya pasada (el documento no informa su duración).</p>
        </div>
      </div>
    </>
  );
}
