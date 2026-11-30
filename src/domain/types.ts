// ===== Tipos del dominio =====

export type Status = 'no_cursada' | 'cursando' | 'regular' | 'aprobada' | 'libre';
export type Kind = 'obligatoria' | 'electiva' | 'intermedio'; // intermedio: Seminario Integrador (título de Analista), no obligatoria
export type Term = '1C' | '2C';
export type Modality = 'A' | '1C' | '2C' | '1C-2C' | '2C-1C';

/** Materia del plan de estudios (datos OFICIALES, inmutables para el usuario). */
export interface Subject {
  /** Nº del plan para obligatorias ("1".."36","99"); código interno "E1".. para electivas (el documento no les asigna Nº). */
  id: string;
  name: string;
  kind: Kind;
  level: number;
  modality: Modality;
  /** Carga horaria SEMANAL (electivas: equivale a sus créditos). */
  weeklyHours: number | null;
  /** Créditos que otorga (sólo electivas). */
  credits: number | null;
  /** Columna "Regular": materias que deben estar regulares (o aprobadas) para CURSAR. */
  reqRegular: string[];
  /** Columna "Aprobada": materias que deben estar aprobadas para CURSAR. */
  reqApproved: string[];
  /** Condición explícita para RENDIR (notas al pie): materias que deben estar aprobadas. */
  rendirAprobadas?: string[];
  note?: string;
}

export interface Plan {
  id: string;
  title: string;
  source: string;
  subjects: Subject[];
  levels: number[];
  creditsRequired: number;
  /** Mínimo de créditos de tercer nivel para el título intermedio (Analista). */
  creditsLevel3ForAnalista: number;
}

/** Estado académico personal de una materia. */
export interface SubjectState {
  status: Status;
  nota?: number | null;
  fechaAprobacion?: string;
  fechaRegularizacion?: string;
  vencimientoRegularidad?: string;
  anioCursada?: number | null;
  obs?: string;
  /** Última vez que cambió el estado (ISO). */
  statusChangedAt?: string;
}

export type Theme = 'light' | 'dark' | 'system';

export interface Settings {
  theme: Theme;
  /** Las materias "cursando" se cuentan como carga pendiente hasta regularizarlas. */
  contarCursandoComoPendiente: boolean;
  umbralAlerta: number; // 32
  umbralExcepcion: number; // 30
  /** Unidad sobre la que se evalúa el umbral. */
  unidadExcepcion: 'semanal' | 'total';
  semanasAnual: number;
  semanasCuatrimestral: number;
  diasAlertaVencimiento: number;
}

export type SimOutcome = 'cursando' | 'regular' | 'aprobada';
export interface Scenario {
  id: string;
  name: string;
  createdAt: string;
  items: { id: string; outcome: SimOutcome }[];
}

export interface PlanItem { id: string; outcome: 'regular' | 'aprobada' }
export type PeriodTerm = 'F' | 'V' | '1C' | '2C' | 'A'; // F = turnos de finales previos
export interface Period {
  id: string;
  year: number;
  term: PeriodTerm; // V = verano intensivo, A = anual, F = finales
  items: PlanItem[];
  estimated?: boolean;
}

export interface Snapshot { t: string; aprobadas: number; regulares: number; creditos: number; pct: number }

export interface ExceptionCheck { id: string; text: string; done: boolean }

export interface PersonalData {
  schema: number;
  planId: string;
  updatedAt: string;
  isDemo: boolean;
  states: Record<string, SubjectState>;
  settings: Settings;
  electiveSelection: string[];
  scenarios: Scenario[];
  periods: Period[];
  snapshots: Snapshot[];
  exceptionChecks: ExceptionCheck[];
}

export const STATUS_LABEL: Record<Status, string> = {
  no_cursada: 'No cursada',
  cursando: 'Cursando',
  regular: 'Regular',
  aprobada: 'Aprobada',
  libre: 'Libre / regularidad vencida',
};
export const STATUS_ORDER: Status[] = ['no_cursada', 'cursando', 'regular', 'aprobada', 'libre'];
