# Plan Académico ISI · UTN-FRC (Plan 2023)

Plataforma web de seguimiento y planificación académica (React + TypeScript + Vite, sin backend).

## Usar
- **Sin instalar nada:** abrí `dist/index.html` servido por cualquier servidor estático (el guardado usa `localStorage`, que requiere http/https; con `file://` algunos navegadores lo bloquean). Ej.: `cd dist && python3 -m http.server 8080` y abrir http://localhost:8080
- **Desarrollo:** `npm install && npm run dev` · **Build:** `npm run build` (genera un único `dist/index.html`) · **Tests:** `npm test` (motor) y `npm run build && node tests/e2e.cjs` (interfaz, Playwright).
- **Desplegar:** subir `dist/index.html` a GitHub Pages, Netlify, etc.

## Estructura (`src/`)
- `data/plan2023.ts` — datos OFICIALES del plan (único archivo a editar si cambia el plan).
- `store/` — datos PERSONALES (estado, ajustes, escenarios, planificación), persistencia, respaldos.
- `engine/` — `core` (correlatividades), `credits`, `hours`, `electives` (combinaciones), `analyze` (indicadores), `finals` (recomendador), `simulator`, `planner`, `assistant`, `bottlenecks`.
- `export/` — reportes PDF/Excel/CSV. `ui/` — páginas y componentes.

## Criterios del plan (confirmados por el usuario)
1. Para rendir un final rigen las **mismas correlativas que para cursar**; además, Proyecto Final exige aprobar todas las obligatorias previas.
2. La carga horaria semanal de cada electiva **equivale a sus créditos**.
3. **Seminario Integrador no es obligatoria**: es del título intermedio (Analista); no cuenta en el avance, horas ni planes.
4. La Práctica Profesional Supervisada **no** se modela como condición.
5. Las horas totales son una estimación (semanas configurables); la normativa de la excepción de 30 hs no está en los documentos, por eso sólo se sigue el umbral horario.

## Publicación (GitHub Pages)
La versión compilada está en `docs/index.html`. En *Settings → Pages* elegir rama `main` y carpeta `/docs`. Para regenerarla: `npm run build && cp dist/index.html docs/index.html`.
