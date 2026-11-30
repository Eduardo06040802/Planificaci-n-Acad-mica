// ===== DATOS OFICIALES: Plan 2023 · Ingeniería en Sistemas de Información (UTN-FRC) =====
// Fuente: "Régimen de correlativas Plan 2023" y "Electivas vigentes Plan 2023" (AETI / Consejeros Sistemas).
// Este archivo NO contiene datos personales. Para modificar el plan, editar sólo este archivo.
import type { Modality, Plan, Subject } from '../domain/types';

type Row = [number, string, number, Modality, number, number[], number[]];

// [Nº, Asignatura, Nivel, Modalidad, Carga horaria, Regular, Aprobada]
const OBLIGATORIAS: Row[] = [
  [1, 'Análisis Matemático I', 1, 'A', 5, [], []],
  [2, 'Álgebra y Geometría Analítica', 1, 'A', 5, [], []],
  [3, 'Física I', 1, 'A', 5, [], []],
  [4, 'Inglés I', 1, 'A', 2, [], []],
  [5, 'Lógica y Estructuras Discretas', 1, '1C-2C', 3, [], []],
  [6, 'Algoritmo y Estructura de Datos', 1, 'A', 5, [], []],
  [7, 'Arquitectura de Computadoras', 1, '2C-1C', 4, [], []],
  [8, 'Sistemas y Proceso de Negocios', 1, '1C-2C', 3, [], []],
  [11, 'Ingeniería y Sociedad', 1, '2C-1C', 2, [], []],
  [9, 'Análisis Matemático II', 2, 'A', 5, [1, 2], []],
  [10, 'Física II', 2, 'A', 5, [1, 3], []],
  [12, 'Inglés II', 2, 'A', 2, [4], []],
  [13, 'Sintaxis y Semántica de los Lenguajes', 2, '1C-2C', 4, [5, 6], []],
  [14, 'Paradigmas de Programación', 2, '1C-2C', 4, [5, 6], []],
  [15, 'Sistemas Operativos', 2, 'A', 4, [7], []],
  [16, 'Análisis de Sistemas de Información (Int)', 2, 'A', 6, [6, 8], []],
  [17, 'Probabilidad y Estadística', 2, '1C-2C', 3, [1, 2], []],
  [18, 'Economía', 3, '2C-1C', 3, [], [1, 2]],
  [19, 'Base de Datos', 3, '1C-2C', 4, [13, 16], [5, 6]],
  [20, 'Desarrollo de Software', 3, '1C-2C', 4, [14, 16], [5, 6]],
  [21, 'Comunicación de Datos', 3, 'A', 4, [], [3, 7]],
  [22, 'Análisis Numérico', 3, '2C-1C', 3, [9], [1, 2]],
  [23, 'Diseño de Sistemas de Información (Int)', 3, 'A', 6, [14, 16], [4, 6, 8]],
  [99, 'Seminario Integrador (Analista)', 3, '2C', 4, [16], [6, 8, 13, 14]],
  [24, 'Legislación', 4, '2C-1C', 2, [11], []],
  [25, 'Ingeniería y Calidad de Software', 4, '2C-1C', 3, [19, 20, 23], [13, 14]],
  [26, 'Redes de Datos', 4, 'A', 4, [15, 21], []],
  [27, 'Investigación Operativa', 4, 'A', 4, [17, 22], []],
  [28, 'Simulación', 4, '1C-2C', 3, [17], [9]],
  [29, 'Tecnologías Para la Automatización', 4, '2C-1C', 3, [10, 22], [9]],
  [30, 'Administración de Sistemas de Información (Int)', 4, 'A', 6, [18, 23], [16]],
  [31, 'Inteligencia Artificial', 5, '2C-1C', 3, [28], [17, 22]],
  [32, 'Ciencia de Datos', 5, '2C-1C', 3, [28], [17, 19]],
  [33, 'Sistemas de Gestión', 5, '1C-2C', 4, [18, 27], [23]],
  [34, 'Gestión Gerencial', 5, '1C-2C', 3, [24, 30], [18]],
  [35, 'Seguridad en los Sistemas de Información', 5, '1C-2C', 3, [26, 30], [20, 21]],
  [36, 'Proyecto Final (Int)', 5, 'A', 6, [25, 26, 30], [12, 20, 23]],
];

// [Asignatura, Nivel, Modalidad, Regular, Aprobada, Créditos]  (el documento NO informa carga horaria de electivas)
type ERow = [string, number, Modality, number[], number[], number];
const ELECTIVAS: ERow[] = [
  ['Backend de Aplicaciones', 3, '2C', [14, 13], [6], 4],
  ['Green Software', 4, '1C-2C', [20, 19], [14, 13], 3],
  ['Gestión Industrial de la Producción', 4, '1C', [19], [8, 16], 3],
  ['Gestión de la Mejora de los Procesos', 4, '1C-2C', [19], [8, 16], 3],
  ['Desarrollo y Operaciones devOPS', 4, '2C', [19, 20, 23], [13, 14], 3],
  ['Desarrollo de Aplicaciones Con Objetos', 4, '2C', [13], [6], 2],
  ['Comunicación Multimedial en el desarrollo de Sistemas de Información', 4, '2C', [19], [8, 16], 3],
  ['Seguridad en el Desarrollo de Software', 4, '1C', [19, 20, 23], [8, 15], 3],
  ['Experiencia e Interfaces de Usuario', 4, '1C', [23], [], 3],
  ['Desarrollo de Tecnología Blockchain', 5, '2C', [19, 26], [14, 20], 3],
  ['Gerenciamiento Estratégico', 5, '1C', [30], [20], 3],
  ['Creatividad y Desarrollos en entornos virtuales', 5, '2C', [23], [20], 3],
  ['Consultoría en Negocios Digitales', 5, '2C', [30], [20], 3],
  ['Emprendimientos Tecnológicos', 5, '1C-2C', [30], [16, 19], 3],
  ['Habilidades Blandas', 5, '2C', [30], [], 3],
  ['Decisiones en Escenarios Complejos', 5, '1C-2C', [27], [], 3],
  ['Testing de Software', 5, '2C', [25], [19, 20], 3],
  ['Integración de Aplicaciones en Entorno Web', 5, '2C', [26], [19, 20], 3],
  ['Ingeniería de Software de Fuentes Abiertas/Libres', 5, '1C', [19, 20, 26], [13, 14], 3],
];

const s = (n: number) => String(n);

const subjects: Subject[] = [];
for (const [id, name, level, modality, hours, reg, apr] of OBLIGATORIAS) {
  subjects.push({ id: s(id), name, kind: 'obligatoria', level, modality, weeklyHours: hours, credits: null, reqRegular: reg.map(s), reqApproved: apr.map(s) });
}
ELECTIVAS.forEach(([name, level, modality, reg, apr, credits], i) => {
  subjects.push({ id: `E${i + 1}`, name, kind: 'electiva', level, modality, weeklyHours: credits, credits, reqRegular: reg.map(s), reqApproved: apr.map(s) });
});

const byId = (id: string) => subjects.find((x) => x.id === id)!;
// (***) Seminario Integrador: para rendir, aprobar todas las materias previas (1 a 23).
byId('99').kind = 'intermedio';
byId('99').rendirAprobadas = Array.from({ length: 23 }, (_, i) => s(i + 1));
byId('99').note = 'No es obligatoria: sirve para el título intermedio de Analista. Para rendirla: aprobar las materias 1 a 23.';
// (**) Proyecto Final: para rendir, aprobar todas las asignaturas previas del Plan de Estudios.
const pf = byId('36');
pf.rendirAprobadas = subjects.filter((x) => x.kind === 'obligatoria' && x.id !== '36').map((x) => x.id);
pf.note = 'Para rendir: aprobar todas las asignaturas previas del plan. La Práctica Profesional Supervisada no se modela como condición.';

export const PLAN_2023: Plan = {
  id: 'isi-2023',
  title: 'Ingeniería en Sistemas de Información · Plan 2023',
  source: 'Régimen de correlativas Plan 2023 + Electivas vigentes Plan 2023 (AETI / Consejeros Sistemas, UTN-FRC)',
  subjects,
  levels: [1, 2, 3, 4, 5],
  creditsRequired: 20,
  creditsLevel3ForAnalista: 4,
};

export const MODALITY_LABEL: Record<Modality, string> = {
  A: 'Anual',
  '1C': '1er cuatrimestre',
  '2C': '2do cuatrimestre',
  '1C-2C': '1C (alt. 2C)',
  '2C-1C': '2C (alt. 1C)',
};
