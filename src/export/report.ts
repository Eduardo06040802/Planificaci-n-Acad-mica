// ===== Exportación de reportes (CSV / Excel / PDF) =====
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MODALITY_LABEL } from '../data/plan2023';
import { STATUS_LABEL, type PersonalData, type Plan } from '../domain/types';
import type { Analysis } from '../engine/analyze';
import { getSubject } from '../engine/core';
import { recommendFinals } from '../engine/finals';
import { TERM_LABEL, evaluatePeriods } from '../engine/planner';
import { weeklyOf } from '../engine/hours';

export interface Sheet { name: string; head: string[]; rows: (string | number)[][] }

export function buildReport(plan: Plan, data: PersonalData, a: Analysis): Sheet[] {
  const nm = (id: string) => getSubject(plan, id).name;
  const materias: Sheet = {
    name: 'Materias',
    head: ['Nº', 'Asignatura', 'Tipo', 'Nivel', 'Modalidad', 'hs semanales', 'Créditos', 'Estado', 'Nota', 'Fecha aprobación', 'Vencimiento regularidad', 'Habilitación', 'Observaciones'],
    rows: plan.subjects.map((s) => {
      const e = a.evals[s.id], st = data.states[s.id];
      const hab = e.status === 'aprobada' ? 'Aprobada' : e.habilitadaCursar ? 'Habilitada para cursar' : e.habilitadoRendir ? 'Final habilitado' : e.status === 'regular' ? 'Final no habilitado' : e.status === 'cursando' ? 'En curso' : 'Bloqueada para cursar';
      return [s.kind !== 'electiva' ? s.id : '', s.name, s.kind === 'obligatoria' ? 'Obligatoria' : s.kind === 'intermedio' ? 'Título intermedio' : 'Electiva', s.level, MODALITY_LABEL[s.modality], weeklyOf(s, data.settings) ?? 'sin dato', s.credits ?? '', STATUS_LABEL[e.status] + (a.expired.has(s.id) ? ' (vencida)' : ''), st?.nota ?? '', st?.fechaAprobacion ?? '', st?.vencimientoRegularidad ?? '', hab, st?.obs ?? ''];
    }),
  };
  const pend: Sheet = {
    name: 'Correlatividades pendientes', head: ['Materia', 'Situación', 'Qué falta'],
    rows: plan.subjects.flatMap((s) => {
      const e = a.evals[s.id];
      if (e.status === 'aprobada' || e.status === 'cursando') return [];
      if (e.status === 'regular') return e.habilitadoRendir ? [] : [[s.name, 'Final no habilitado', e.rendirReason]];
      return e.habilitadaCursar ? [] : [[s.name, 'Bloqueada para cursar', e.cursarReason]];
    }),
  };
  const c = a.credits;
  const cred: Sheet = {
    name: 'Créditos electivos', head: ['Indicador', 'Valor'],
    rows: [['Créditos requeridos', c.required], ['Aprobados (obtenidos)', c.approved], ['Regulares', c.regular], ['Cursando', c.cursando], ['Elegidos (intención)', c.selected], ['Proyectados', c.projected], ['Pendientes', c.pending], ['Mín. electivas para completar', c.minElectivesTotal ?? 'n/d'], ['Electivas habilitadas', c.habilitadas], ['Electivas bloqueadas', c.bloqueadas]],
  };
  const h = a.hours;
  const hs: Sheet = {
    name: 'Carga horaria', head: ['Concepto', 'hs semanales', 'hs totales (estimadas)'],
    rows: [['Obligatorias (total plan)', h.obligAll.weekly, h.obligAll.total], ['Obligatorias aprobadas', h.obligAprobadas.weekly, h.obligAprobadas.total], ['Obligatorias regulares', h.obligRegulares.weekly, h.obligRegulares.total], ['Obligatorias cursando', h.obligCursando.weekly, h.obligCursando.total], ['Obligatorias pendientes de cursar', h.obligPendientes.weekly, h.obligPendientes.total], ['Electivas elegidas pendientes', h.electPendientes.weekly, h.electPendientes.total], ['Estimación mínima electivas', h.electEstimate?.weekly ?? 'sin dato', h.electEstimate?.total ?? 'sin dato'], ['PENDIENTE TOTAL', h.pendingWeekly, h.pendingTotal], ['Umbral alerta / referencia', `${data.settings.umbralAlerta} / ${data.settings.umbralExcepcion} (${data.settings.unidadExcepcion})`, '']],
  };
  const input = { plan, states: data.states, settings: data.settings, selection: data.electiveSelection };
  const rep = recommendFinals(input, a, 'general');
  const fin: Sheet = {
    name: 'Finales recomendados', head: ['#', 'Materia', 'Habilitado', 'Prioridad', 'Habilita obligatorias', 'Habilita electivas', 'Finales adicionales', 'Detalle'],
    rows: [...rep.habilitados, ...rep.noHabilitados].map((f, i) => [i + 1, nm(f.id), f.habilitado ? 'Sí' : 'No', f.priority, f.newCursableObl.length, f.newCursableElec.length, f.newFinals.length, f.habilitado ? f.bullets.join(' | ') : f.faltante]),
  };
  const per: Sheet = {
    name: 'Planificación', head: ['Período', 'Materia', 'Resultado previsto', 'Habilitada', 'Observaciones'],
    rows: evaluatePeriods(plan, data).flatMap((r) => r.items.map((i) => [`${r.period.year} ${TERM_LABEL[r.period.term]}${r.period.estimated ? ' (estimado)' : ''}`, nm(i.id), i.outcome === 'aprobada' ? 'Aprobar' : 'Regularizar', i.habilitada ? 'Sí' : 'No', i.warnings.join(' | ')])),
  };
  return [materias, pend, cred, hs, fin, per];
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const el = document.createElement('a');
  el.href = url; el.download = name; document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const stamp = () => new Date().toISOString().slice(0, 10);
export const downloadText = (text: string, name: string, type = 'application/json') => download(new Blob([text], { type }), name);

const csvCell = (v: string | number) => { const s = String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCSV(sheets: Sheet[]): string {
  return '﻿' + sheets.map((s) => [`# ${s.name}`, s.head.map(csvCell).join(','), ...s.rows.map((r) => r.map(csvCell).join(','))].join('\n')).join('\n\n');
}
export const exportCSV = (sheets: Sheet[]) => download(new Blob([toCSV(sheets)], { type: 'text/csv;charset=utf-8' }), `situacion-academica-${stamp()}.csv`);

export function exportXLSX(sheets: Sheet[]) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([s.head, ...s.rows]);
    ws['!cols'] = s.head.map((_, i) => ({ wch: Math.min(60, Math.max(10, ...[s.head[i], ...s.rows.map((r) => r[i])].map((v) => String(v ?? '').length))) }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  download(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `situacion-academica-${stamp()}.xlsx`);
}

export function exportPDF(plan: Plan, data: PersonalData, a: Analysis, sheets: Sheet[]) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16); doc.text('Situación académica · ' + plan.title, 14, 16);
  doc.setFontSize(10);
  doc.text(`Generado el ${new Date().toLocaleDateString('es-AR')} · Avance de aprobación ${a.progress.pctAprobacion}% · Avance de cursado ${a.progress.pctCursado}% · Créditos ${a.credits.approved}/${a.credits.required} · Horas pendientes ${a.hours.pendingWeekly} hs/sem`, 14, 23);
  if (data.isDemo) doc.text('DATOS DE PRUEBA (no corresponden a una situación real)', 14, 29);
  let y = 34;
  for (const s of sheets) {
    doc.setFontSize(12); doc.text(s.name, 14, y);
    autoTable(doc, { startY: y + 3, head: [s.head], body: s.rows.map((r) => r.map(String)), styles: { fontSize: 7, cellPadding: 1.5 }, headStyles: { fillColor: [79, 70, 229] }, margin: { left: 14, right: 14 } });
    y = (doc as any).lastAutoTable.finalY + 10;
    if (y > 180) { doc.addPage(); y = 16; }
  }
  doc.save(`situacion-academica-${stamp()}.pdf`);
}
