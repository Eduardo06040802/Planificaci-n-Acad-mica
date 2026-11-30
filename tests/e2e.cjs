// Prueba de extremo a extremo (Playwright): node tests/e2e.cjs  (requiere `npm run build` previo)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const http = require('http');
const DIST = path.resolve(__dirname, '../dist/index.html');
let URL;
const server = http.createServer((req, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(fs.readFileSync(DIST)); });
const SHOTS = process.env.SHOTS || '/tmp/e2e-shots';
fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  URL = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL);
  await page.waitForSelector('text=Tu carrera de un vistazo');
  ok(true, 'La app carga');

  // todas las secciones renderizan
  for (const r of ['dashboard', 'plan', 'obligatorias', 'electivas', 'correlatividades', 'finales', 'simulador', 'planificador', 'excepcion', 'estadisticas', 'configuracion']) {
    await page.goto(URL + '#/' + r);
    await page.waitForSelector('h1');
    ok((await page.locator('h1').first().innerText()).length > 0, `Sección ${r}`);
  }

  // Aprobar una materia actualiza indicadores
  await page.goto(URL + '#/dashboard');
  const pct0 = await page.locator('text=Avance de aprobación').first().locator('xpath=ancestor::div[contains(@class,"row")][1]//strong').last().innerText();
  await page.goto(URL + '#/plan');
  await page.locator('[data-testid=card-1] select').selectOption('aprobada');
  await page.goto(URL + '#/dashboard');
  const pct1 = await page.locator('text=Avance de aprobación').first().locator('xpath=ancestor::div[contains(@class,"row")][1]//strong').last().innerText();
  ok(pct0 !== pct1, `Aprobar actualiza avance (${pct0} → ${pct1})`);

  // Persistencia tras recargar
  await page.reload();
  await page.goto(URL + '#/plan');
  ok((await page.locator('[data-testid=card-1] select').inputValue()) === 'aprobada', 'Persiste tras recargar');

  // Correlatividades: AM II habilitada sólo con regular de 1 y 2
  await page.locator('[data-testid=card-9]').click();
  const reasonBefore = await page.locator('.modal').innerText();
  ok(reasonBefore.includes('No podés cursar'), 'Materia bloqueada explica motivo');
  ok(reasonBefore.includes('Álgebra y Geometría Analítica'), 'Motivo menciona la materia faltante');
  await page.keyboard.press('Escape').catch(() => {});
  await page.locator('.modal [aria-label=Cerrar]').click();
  await page.locator('[data-testid=card-2] select').selectOption('regular');
  await page.locator('[data-testid=card-9]').click();
  ok((await page.locator('.modal').innerText()).includes('Podés cursar'), 'Regularizar Álgebra habilita Análisis II');
  await page.locator('.modal [aria-label=Cerrar]').click();

  // Datos de prueba
  await page.goto(URL + '#/configuracion');
  await page.getByRole('button', { name: 'Cargar datos de prueba' }).first().click();
  await page.locator('.modal').getByRole('button', { name: 'Cargar datos de prueba' }).click();
  await page.waitForSelector('.banner-demo');
  ok(true, 'Datos de prueba con banner identificatorio');

  // Finales
  await page.goto(URL + '#/finales');
  ok((await page.locator('[data-testid^=final-]').count()) > 0, 'Hay finales recomendados');
  const firstBefore = await page.locator('[data-testid^=final-]').first().getAttribute('data-testid');
  await page.locator('[data-testid^=final-]').first().getByRole('button', { name: 'Ya la aprobé' }).click();
  const firstAfter = await page.locator('[data-testid^=final-]').first().getAttribute('data-testid');
  ok(firstBefore !== firstAfter, `Ranking se actualiza (${firstBefore} → ${firstAfter})`);
  await page.screenshot({ path: SHOTS + '/finales.png' });

  // Simulador no modifica datos reales
  await page.goto(URL + '#/simulador');
  await page.getByRole('button', { name: 'Aprobar todos los finales habilitados' }).click();
  const simTxt = await page.locator('[data-testid=sim-compare]').innerText();
  ok(simTxt.includes('●'), 'Simulador muestra cambios proyectados');
  await page.screenshot({ path: SHOTS + '/simulador.png' });
  await page.goto(URL + '#/dashboard');
  const rawBefore = await page.evaluate(() => localStorage.getItem('isi2023.personal.v1'));
  await page.goto(URL + '#/simulador');
  await page.getByRole('button', { name: 'Aprobar todos los finales habilitados' }).click();
  const rawAfter = await page.evaluate(() => localStorage.getItem('isi2023.personal.v1'));
  ok(JSON.parse(rawBefore).states['10'].status === JSON.parse(rawAfter).states['10'].status, 'Simulación no altera datos guardados');

  // Excepción: alerta
  await page.goto(URL + '#/excepcion');
  const t0 = await page.locator('[data-testid=exc-title]').innerText();
  await page.goto(URL + '#/configuracion');
  await page.getByLabel('Umbral de alerta (hs)').fill('200');
  await page.getByLabel('Límite de referencia excepción (hs)').fill('190');
  await page.goto(URL + '#/excepcion');
  const t1 = await page.locator('[data-testid=exc-title]').innerText();
  ok(t0 !== t1 && t1.includes('Alcanzaste'), `Alerta de umbral cambia ("${t0}" → "${t1}")`);
  await page.screenshot({ path: SHOTS + '/excepcion.png' });
  await page.goto(URL + '#/configuracion');
  await page.getByLabel('Umbral de alerta (hs)').fill('32');
  await page.getByLabel('Límite de referencia excepción (hs)').fill('30');

  // Mapa: seleccionar nodo
  await page.goto(URL + '#/correlatividades');
  await page.locator('[data-testid=gnode-19]').click();
  ok((await page.locator('.card h2').first().innerText()).includes('Base de Datos'), 'Mapa: selección resalta materia');
  await page.screenshot({ path: SHOTS + '/mapa.png' });

  // Electivas y planificador
  await page.goto(URL + '#/electivas');
  ok((await page.locator('text=Combinaciones para llegar').count()) > 0, 'Electivas: combinaciones');
  await page.screenshot({ path: SHOTS + '/electivas.png', fullPage: true });
  await page.goto(URL + '#/planificador');
  await page.getByRole('button', { name: 'Generar propuesta' }).click();
  ok((await page.locator('[data-testid=proposal]').count()) === 1, 'Planificador genera propuesta');
  await page.getByRole('button', { name: 'Usar como mi plan (reemplaza)' }).click();
  ok((await page.locator('[data-testid^=period-]').count()) > 0, 'Propuesta adoptada en el planificador');
  await page.screenshot({ path: SHOTS + '/planificador.png', fullPage: true });

  // Exportar / importar respaldo
  await page.goto(URL + '#/configuracion');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar copia (JSON)' }).click()]);
  const file = SHOTS + '/backup.json';
  await dl.saveAs(file);
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(j.app === 'plan-academico-isi' && j.data.states['1'], 'Exporta respaldo JSON');
  // exportes de reporte
  await page.goto(URL + '#/estadisticas');
  for (const [name, ext] of [['Excel', 'xlsx'], ['CSV', 'csv'], ['PDF', 'pdf']]) {
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
    ok(d.suggestedFilename().endsWith('.' + ext), `Exporta reporte ${name}`);
  }
  await page.screenshot({ path: SHOTS + '/estadisticas.png', fullPage: true });
  // reiniciar + importar
  await page.goto(URL + '#/configuracion');
  await page.getByRole('button', { name: /Reiniciar situación/ }).click();
  await page.locator('.modal').getByRole('button', { name: 'Reiniciar todo' }).click();
  await page.waitForSelector('text=Situación académica reiniciada');
  await page.waitForTimeout(400);
  ok((await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('isi2023.personal.v1')).states).length)) === 0, 'Reinicio vacía los datos');
  await page.setInputFiles('[data-testid=import-file]', file);
  await page.locator('.modal').getByRole('button', { name: 'Importar' }).click();
  await page.waitForSelector('text=Copia importada correctamente');
  ok(true, 'Importa respaldo');
  await page.setInputFiles('[data-testid=import-file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"foo":1}') });
  await page.locator('.modal').getByRole('button', { name: 'Importar' }).click();
  await page.waitForSelector('text=no parece una copia');
  ok(true, 'Rechaza archivo inválido');

  // Dashboard desktop / dark / mobile
  await page.goto(URL + '#/dashboard');
  await page.screenshot({ path: SHOTS + '/dashboard.png', fullPage: true });
  await page.goto(URL + '#/plan');
  await page.screenshot({ path: SHOTS + '/plan.png' });
  await page.locator('[aria-label*="modo oscuro"]').click();
  await page.goto(URL + '#/dashboard');
  await page.screenshot({ path: SHOTS + '/dashboard-dark.png' });
  const m = await ctx.newPage();
  await m.setViewportSize({ width: 390, height: 800 });
  await m.goto(URL + '#/dashboard');
  await m.waitForSelector('h1');
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
  ok(!overflow, 'Mobile: sin scroll horizontal en dashboard');
  await m.screenshot({ path: SHOTS + '/mobile.png' });
  await m.getByLabel('Abrir menú').click();
  await m.screenshot({ path: SHOTS + '/mobile-menu.png' });
  await m.goto(URL + '#/plan');
  await m.screenshot({ path: SHOTS + '/mobile-plan.png' });
  for (const r of ['obligatorias', 'electivas', 'correlatividades', 'excepcion', 'finales', 'simulador', 'planificador', 'estadisticas', 'configuracion']) {
    await m.goto(URL + '#/' + r); await m.waitForSelector('h1');
    const o = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    ok(!o, `Mobile: sin overflow en ${r}`);
  }
  ok(errors.length === 0, 'Sin errores de consola: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  server.close();
  console.log(fails ? `\n${fails} FALLAS` : '\nTODO OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
