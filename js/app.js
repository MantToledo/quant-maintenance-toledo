// =====================================================================
//  Quant Maintenance - Toledo · aplicación principal
// =====================================================================
import { APP_NOMBRE } from './config.js?v=1.2.0';
const APP_VERSION = '1.2.0';   // versión de la app (config.js ya no la define)
import { crearFirebaseDB, crearDemoDB, firebaseConfigurado, mensajeError, usuarioValido } from './db.js?v=1.2.0';
import { ZONAS, REGISTRO, GRUPOS_ROTACION, ESCALA, MESES } from './data.js?v=1.2.0';
import { h, toast, confirmar, isoWeek, weeksInYear, weekKey, asigId, rangoSemana, pad2, fmtDate, fmtDateTime,
  todayISO, comprimirFoto, monthOfWeek } from './utils.js?v=1.2.0';
import { crearModuloRCA } from './rca.js?v=1.2.0';
import { crearModuloMas } from './mas.js?v=1.2.0';
import { iniciarTraduccion, tr } from './i18n.js?v=1.2.0';
import { crearModuloSolicitudes } from './solicitudes.js?v=1.2.0';
import { crearModuloPartes } from './partes.js?v=1.2.0';
import { crearModuloDesempeno } from './desempeno.js?v=1.2.0';
import { crearModuloPermisos } from './permisos.js?v=1.2.0';
import { crearModuloAlmacen } from './almacen.js?v=1.2.0';
import { crearModuloChecklists } from './checklists.js?v=1.2.0';
import { guardarDiferido, leerBorrador, borrarBorrador, cancelarDiferido } from './borrador.js?v=1.2.0';
import { pdfChecklist, pdfRegistro, pdfCumplimiento, pdfPlanAcciones, precargarLogos } from './pdf.js?v=1.2.0';

const S = { db: null, user: null, sucioC: false, sucioR: false, form: null, registro: null, envio: {} };
// Borradores (ver borrador.js): se guardan en el móvil mientras se rellena.
const kC = () => `check:${S.user.usuario}`, kR = () => `reg:${S.user.usuario}`;
const sucioC = () => { S.sucioC = true; guardarDiferido(kC(), () => S.form); };
const sucioR = () => { S.sucioR = true; guardarDiferido(kR(), () => S.registro); };
function limpiarC() { if (S.user) { cancelarDiferido(kC()); borrarBorrador(kC()); } S.form = null; S.sucioC = false; }
function limpiarR() { if (S.user) { cancelarDiferido(kR()); borrarBorrador(kR()); } S.registro = null; S.sucioR = false; }
const RUTA_KEY = 'qmt_ruta';
// Toledo: 5S y el registro diario de Olvega desactivados (el 5S se activará con la check list de Toledo)
const MOD_5S = false, MOD_REGISTRO_OLVEGA = false;
let RCA = null;   // módulo RCA (se crea en iniciar)
let SOL = null;   // módulo solicitud de material
let MAS = null;
let PAR = null, DES;
let PER = null;   // permisos de trabajo TGT
let ALM = null;   // almacén de repuestos
let CHK = null;   // registro diario Toledo (check lists)   // parte de turno y cierre de semana   // apartado Más (ayuda, apariencia, idioma, soporte, sincronización)
const DIAS_CLAVE = 30;   // cada cuántos días se exige volver a escribir la contraseña
function recordarRuta(r) { try { localStorage.setItem(RUTA_KEY, JSON.stringify({ r, ts: Date.now() })); } catch { } }
function rutaRecordada() {
  try { const v = JSON.parse(localStorage.getItem(RUTA_KEY)); return v && Date.now() - v.ts < 12 * 3600e3 ? v.r : null; } catch { return null; }
}
const $view = () => document.getElementById('view');
const zona = id => ZONAS.find(z => z.id === id);
const esSup = () => S.user?.rol === 'supervisor';
const hoy = () => isoWeek();

// ------------------------------------------------------------ arranque
async function iniciar() {
  document.querySelector('.topbar .logo')?.addEventListener('click', () => { if (S.user) navegar('#/inicio'); });
  RCA = crearModuloRCA({ S, pintar, navegar, vistaCompartir, tabsSup, mensajeError });
  SOL = crearModuloSolicitudes({ S, pintar, navegar, mensajeError, enrutar, vistaCompartir });
  CHK = crearModuloChecklists({ S, navegar, esSup, mensajeError });
  PAR = crearModuloPartes({ S, pintar, navegar, esSup, enrutar, mensajeError, vistaCompartir });
  DES = crearModuloDesempeno({ S, pintar, navegar, mensajeError, vistaCompartir });
  PER = crearModuloPermisos({ S, pintar, navegar, vistaCompartir, mensajeError, esSup, PLANTA: 'Toledo' });
  ALM = crearModuloAlmacen({ S, pintar, navegar, vistaCompartir, mensajeError, esSup, PLANTA: 'Toledo' });
  MAS = crearModuloMas({ S, pintar, navegar, enrutar, esSup, SOL, PAR, APP_VERSION, vistaCuenta, vistaUsuarios, cerrarSesion });
  iniciarTraduccion();
  const demo = new URLSearchParams(location.search).has('demo');
  if (demo) {
    S.db = crearDemoDB();
    document.getElementById('banner').append(h('div', { class: 'demo' }, 'MODO DEMOSTRACIÓN · los datos no se guardan · usuarios: supervisor / jlumbreras · contraseña: demo'));
  } else if (firebaseConfigurado()) {
    try { S.db = await crearFirebaseDB(); }
    catch (e) { return pintar(h('div', { class: 'card error' }, 'No se pudo cargar Firebase: ' + e.message)); }
  } else {
    return pintar(vistaSinConfigurar());
  }
  S.db.onAuth(async (perfil, err) => {
    if (perfil && claveCaducada(perfil)) {
      perfil = null; err = S.msgLogin = `Por seguridad, vuelva a escribir su contraseña (se pide cada ${DIAS_CLAVE} días).`;
      try { await S.db.logout(); } catch { }
    }
    S.user = perfil;
    pintarUsuarioTop();
    if (!perfil) { S.form = null; S.registro = null; S.sucioC = S.sucioR = false; mostrarNav(false); pintar(await vistaLogin(err || S.msgLogin)); return; }
    S.msgLogin = '';
    // Configuración y borradores en paralelo (antes iban uno tras otro)
    const [cfg, bc, br, brca, bsol] = await Promise.all([S.db.leerConfig().catch(() => ({})), leerBorrador(kC()), leerBorrador(kR()), RCA.recuperar(), SOL.recuperar()]);
    S.envio = cfg || {};
    setTimeout(() => precargarLogos().catch(() => {}), 3000);   // descarga jsPDF en segundo plano, sin frenar el arranque
    mostrarNav(true);
    // Recuperar formularios sin terminar (si la app se recargó o el sistema la cerró)
    if (bc && !S.form) { S.form = bc; S.sucioC = true; }
    if (br && !S.registro) { S.registro = br; S.sucioR = true; }
    if (bc || br || brca || bsol) toast('Se ha recuperado un formulario sin terminar', 'ok', 4000);
    if (!location.hash || location.hash === '#/login' || location.hash === '#') {
      const destino = bc && MOD_5S ? `#/5s/check/${bc.id}` : br && MOD_REGISTRO_OLVEGA ? '#/registro' : brca ? '#/rca' : bsol ? '#/material/nueva' : '#/inicio';
      navegar(destino);
    } else enrutar();
  });
  window.addEventListener('hashchange', enrutar);
  window.addEventListener('beforeunload', e => { if (S.sucioC || S.sucioR || S.sucioRCA || S.sucioSol) { e.preventDefault(); e.returnValue = ''; } });
}

const kids = (...c) => c.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false);
const rc = (el, ...c) => el.replaceChildren(...kids(c));
// Contraseña obligatoria cada DIAS_CLAVE días (fecha del último inicio de sesión con contraseña, guardada por Firebase)
function claveCaducada(p) {
  const t = Date.parse(p?.ultimoLogin || '');
  return Number.isFinite(t) && Date.now() - t > DIAS_CLAVE * 864e5;
}
function vigilarClave() {
  if (S.user && claveCaducada(S.user)) {
    S.msgLogin = `Por seguridad, vuelva a escribir su contraseña (se pide cada ${DIAS_CLAVE} días).`;
    S.db.logout();
  }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') vigilarClave(); });
setInterval(vigilarClave, 60 * 60e3);

function navegar(hash) { if (location.hash === hash) enrutar(); else location.hash = hash; }
function pintar(...nodos) { const v = $view(); rc(v, ...nodos); window.scrollTo(0, 0); }

function pintarUsuarioTop() {
  const el = document.getElementById('usuario-top');
  rc(el, );
  if (S.user) el.append(h('a', { href: '#/mas/cuenta', class: 'user-link', title: 'Mi cuenta' }, h('b', {}, S.user.nombre), S.user.rol === 'supervisor' ? 'Supervisor' : 'Técnico'));
}

function mostrarNav(ver) {
  const nav = document.getElementById('nav');
  nav.classList.toggle('hidden', !ver);
  if (!ver) return;
  const items = [['#/inicio', '🏠', 'Inicio'], ['#/mas', '☰', 'Más']];
  rc(nav, ...items.map(([href, ic, t]) => h('a', { href, 'data-r': href }, h('span', { class: 'ic' }, ic), t)));
}
function marcarNav() {
  const r = location.hash;
  document.querySelectorAll('#nav a').forEach(a => {
    const enMas = r.startsWith('#/mas') || r.startsWith('#/cuenta');
    a.classList.toggle('activo', a.dataset.r === '#/mas' ? enMas : !enMas);
  });
}

let rutaAnterior = '';
let navSeq = 0;
async function enrutar() {
  if (!S.user) return;
  const token = ++navSeq;   // evita que una carga lenta anterior pinte encima de la vista actual
  const pintarSi = (...n) => { if (token === navSeq) pintar(...n); };
  const r = location.hash || '#/inicio';
  // Cambiar de pestaña NO borra los formularios: siguen en memoria hasta Finalizar / Cancelar.
  rutaAnterior = r;
  recordarRuta(r);
  marcarNav();
  pintar(h('div', { class: 'cargando' }, 'Cargando…'));
  try {
    const [, a, b, c] = r.split('/');
    if (a === 'inicio') return pintarSi(vistaInicioApp());
    if (a === '5s' && !MOD_5S) return navegar('#/inicio');
    if (a === 'registro' && !MOD_REGISTRO_OLVEGA) return pintarSi(await CHK.vista(b, c));
    if (a === '5s' && b === 'check') return pintarSi(await vistaChecklist(c));
    if (a === '5s') return pintarSi(await vista5S());
    if (a === 'registro') return pintarSi(vistaRegistro());
    if (a === 'rca') return pintarSi(await RCA.vistaRCA());
    if (a === 'material') return pintarSi(await SOL.vistaMaterial(b, c));
    if (a === 'parte') return pintarSi(await PAR.vistaTecnico(b));
    if (a === 'permisos') return pintarSi(await PER.vista(b, c));
    if (a === 'almacen') return pintarSi(await ALM.vista(b, c));
    if (a === 'cuenta') return navegar('#/mas/cuenta');
    if (a === 'mas') return pintarSi(await MAS.vista(b));
    if (a === 'sup' && esSup()) {
      if (!b) return pintarSi(await vistaSupInicio());
      if (b === 'usuarios') return navegar('#/mas/usuarios');
      if (b === 'partes') return pintarSi(await PAR.vistaSupPartes(c));
      if (b === 'parte') return pintarSi(await PAR.editor(c, 'sup'));
      if (b === 'cierre') return pintarSi(await PAR.vistaCierre(c));
      if (b === 'desempeno') return pintarSi(await DES.vista(c));
      if (b === 'permisos') return pintarSi(h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: '#/sup' }, '◀ Supervisor')), await PER.vistaSup(c));
      const tabs = tabsSup(b);
      if (b === 'stats') return pintarSi(tabs, await vistaStats(c));
      if (b === 'acciones') return pintarSi(tabs, await vistaAcciones());
      if (b === 'rca') return pintarSi(tabs, await RCA.vistaSupRCA(c));
      if (b === 'solicitudes') return pintarSi(tabs, await SOL.vistaSupSolicitudes(c));
      if (!MOD_5S) return navegar('#/sup');
      return pintarSi(tabs, await vistaPlan(c));
    }
    location.hash = '#/inicio';
  } catch (e) {
    console.error(e);
    pintarSi(h('div', { class: 'card' }, h('div', { class: 'error' }, 'Error: ' + mensajeError(e)), h('button', { class: 'btn-sec btn-bloque', onclick: enrutar }, 'Reintentar')));
  }
}

// ------------------------------------------------------------ portada
function tile(href, ic, tit, txt, b, color) {
  return h('a', { class: 'tile', href, style: { borderTopColor: color } }, h('div', { class: 'tile-ic' }, ic), b, h('div', { class: 'tile-t' }, tit), h('div', { class: 'tile-d' }, txt));
}
// Portada del supervisor (mismo formato que Inicio)
async function vistaSupInicio() {
  const bSol = h('span', { class: 'badge hidden' }), bPer = h('span', { class: 'badge hidden' });
  S.db.permisosAnio(new Date().getFullYear()).then(l => { const n = l.filter(p => p.estado === 'abierto').length; if (n) { bPer.textContent = n; bPer.classList.remove('hidden'); } }).catch(() => {});
  S.db.solicitudesPorEstado(['pendiente']).then(l => { if (l.length) { bSol.textContent = l.length; bSol.classList.remove('hidden'); } }).catch(() => {});
  return h('div', {},
    h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: '#/inicio' }, '◀ Inicio')),
    h('h1', {}, 'Supervisor'),
    h('p', { class: 'sub' }, 'Planificación y seguimiento del equipo'),
    h('div', { class: 'tiles' },
      MOD_5S ? [tile('#/sup/plan', '📅', 'Planificar 5S', 'Calendario 5S, rotación y asignación de zonas', null, '#00C46B'),
      tile('#/sup/stats', '📊', 'Estadística 5S', 'Cumplimiento 5S por zona, semana, mes y técnico', null, '#002C5F'),
      tile('#/sup/acciones', '📝', 'Plan de acción 5S', 'Acciones 5S y PDF para el tablero', null, '#2494A2')] : null,
      tile('#/sup/solicitudes', '📦', 'Solicitudes de los técnicos', 'Validar, filtrar y consultar las solicitudes de material', bSol, '#FFDC41'),
      tile('#/sup/rca', '🔍', 'RCA', 'Umbrales, registro y Pareto de paros', null, '#F53F5B'),
      tile('#/sup/partes', '🗒', 'Planificar Partes', 'Planificar el día de cada técnico y ver lo registrado', null, '#2494A2'),
      tile('#/sup/cierre', '🏁', 'Cierre de semana', 'Plan publicado frente a partes y estado en Máximo', null, '#00C46B'),
      tile('#/sup/desempeno', '📈', 'Desempeño de los técnicos', 'Finalizadas, completadas en Máximo, en seguimiento y pasadas a compañeros', null, '#002C5F'),
      tile('#/sup/permisos', '🦺', 'Permisos de trabajo', 'Permisos abiertos y cerrados de los técnicos', bPer, '#C00000')));
}

function vistaInicioApp() {
  const { year, week } = hoy();
  const badge = () => h('span', { class: 'badge hidden' });
  const b5s = badge(), bMat = badge(), bSup = badge(), bPar = badge(), bPer = badge(), bAlm = badge();
  const vista = h('div', {},
    h('h1', {}, `Hola, ${S.user.nombre.split(' ')[0]}`),
    h('p', { class: 'sub' }, `${APP_NOMBRE} · semana W${pad2(week)}/${year}`),
    h('div', { class: 'tiles' },
      MOD_5S ? tile('#/5s', '✓', '5S', 'Checklists de zona asignados', b5s, '#00C46B') : null,
      MOD_REGISTRO_OLVEGA ? tile('#/registro', '📋', 'Registro diario', 'Ronda diaria de mantenimiento', null, '#002C5F')
        : tile('#/registro', '📋', 'Registro diario', 'Check list Bactofugadora y Soplante', null, '#002C5F'),
      tile('#/rca', '🔍', 'RCA', 'Análisis de causa raíz de paros', null, '#2494A2'),
      tile('#/material', '📦', 'Material', 'Solicitud de material con fotos', bMat, '#FFDC41'),
      tile('#/parte', '🗒', 'Parte de turno', 'Trabajos del turno, horas y PDF para firmar', bPar, '#ADAFAF'),
      tile('#/permisos', '🦺', 'Permisos de Trabajo', 'Caliente, LOTO, altura y espacios confinados', bPer, '#C00000'),
      tile('#/almacen', '🗄', 'Almacén', 'Repuestos: buscar, retirar para OT con QR, altas', bAlm, '#2494A2'),
      esSup() ? tile('#/sup', '📅', 'Supervisor', 'Planificar partes, cierre de semana, solicitudes…', bSup, '#4D4F53') : null),
    MAS.avisoRecorrido());
  const poner = (el, n, txt) => { if (n > 0) { el.textContent = txt ?? String(n); el.classList.remove('hidden'); } };
  // Avisos (no bloquean la portada)
  if (MOD_5S) S.db.asignacionesUsuario(S.user.usuario).then(l => {
    const k = weekKey(year, week);
    poner(b5s, l.filter(a => a.estado === 'pendiente' && weekKey(a.year, a.week) <= k).length);
  }).catch(() => {});
  S.db.solicitudesUsuario(S.user.usuario).then(l => poner(bMat, l.filter(x => SOL.rechazadaReciente(x)).length, '!')).catch(() => {});
  if (esSup()) S.db.solicitudesPorEstado(['pendiente']).then(l => poner(bSup, l.length)).catch(() => {});
  PAR.pendientesHoy().then(n => poner(bPar, n)).catch(() => {});
  PER.abiertosUsuario().then(n => poner(bPer, n)).catch(() => {});
  if (esSup()) ALM.bajoMinimo().then(n => poner(bAlm, n)).catch(() => {});
  return vista;
}

// ------------------------------------------------------------ login
function vistaSinConfigurar() {
  return h('div', { class: 'login card' },
    h('img', { src: 'img/quant-logo-hd.png', class: 'logo-grande', alt: 'Quant' }),
    h('h1', {}, APP_NOMBRE),
    h('p', {}, 'La aplicación aún no está conectada a Firebase. Edite el archivo js/config.js y pegue los datos de su proyecto (ver GUIA.md, paso 3).'),
    h('a', { class: 'btn btn-sec btn-bloque', href: '?demo=1' }, 'Probar en modo demostración'));
}

async function vistaLogin(errInicial) {
  const cajaInicial = h('div', {});
  // Comprobación en segundo plano: el formulario se muestra al instante
  S.db.inicializado().then(inic => { if (!inic) cajaInicial.replaceWith(h('div', { class: 'card' }, h('h3', {}, 'Configuración inicial'),
    h('p', { class: 'muted' }, 'No existe ningún supervisor todavía. Cree el primero (solo se puede hacer una vez).'),
    h('button', { class: 'btn-verde btn-bloque', onclick: () => pintar(vistaPrimerSupervisor()) }, 'Crear primer supervisor'))); }).catch(() => {});
  const u = h('input', { autocomplete: 'username', autocapitalize: 'none', placeholder: 'ej. rsouza (sin @)' });
  const p = h('input', { type: 'password', autocomplete: 'current-password' });
  const err = h('div', { class: 'error' }, errInicial || '');
  const btn = h('button', { class: 'btn-bloque', type: 'submit' }, 'Entrar');
  const form = h('form', { onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    if (u.value.includes('@')) { err.textContent = 'Escriba solo su nombre de usuario (ej. rsouza), no un correo electrónico.'; btn.disabled = false; return; }
    try { await S.db.login(u.value.trim(), p.value); } catch (x) { err.textContent = mensajeError(x); }
    btn.disabled = false;
  } }, h('label', {}, 'Usuario'), u, h('label', {}, 'Contraseña'), p, btn, err);
  return h('div', { class: 'login' },
    h('div', { class: 'card' },
      h('img', { src: 'img/quant-logo-hd.png', class: 'logo-grande', alt: 'Quant' }),
      h('h1', {}, APP_NOMBRE), h('p', { class: 'sub' }, 'Material · Parte de turno · RCA'), form),
    cajaInicial,
    h('p', { class: 'muted', style: { textAlign: 'center' } }, `v${APP_VERSION}`));
}

function vistaPrimerSupervisor() {
  const n = h('input'), u = h('input', { autocapitalize: 'none' }), p = h('input', { type: 'password' }), p2 = h('input', { type: 'password' });
  const err = h('div', { class: 'error' });
  return h('div', { class: 'login card' },
    h('img', { src: 'img/quant-logo-hd.png', class: 'logo-grande' }),
    h('h1', {}, 'Primer supervisor'),
    h('label', {}, 'Nombre y apellidos'), n, h('label', {}, 'Usuario (minúsculas, sin espacios)'), u,
    h('label', {}, 'Contraseña (mín. 6)'), p, h('label', {}, 'Repetir contraseña'), p2,
    h('button', { class: 'btn-verde btn-bloque', onclick: async e => {
      err.textContent = '';
      const usr = u.value.trim().toLowerCase();
      if (!n.value.trim() || !usuarioValido(usr)) return err.textContent = 'Nombre obligatorio. Usuario: 3-30 caracteres a-z, 0-9, punto, guion.';
      if (p.value.length < 6 || p.value !== p2.value) return err.textContent = 'Las contraseñas no coinciden o tienen menos de 6 caracteres.';
      e.target.disabled = true;
      try { await S.db.crearPrimerSupervisor({ nombre: n.value.trim(), usuario: usr, pass: p.value }); }
      catch (x) { err.textContent = mensajeError(x); e.target.disabled = false; }
    } }, 'Crear y entrar'), err,
    h('button', { class: 'btn-sec btn-bloque', onclick: async () => pintar(await vistaLogin()) }, 'Volver'));
}

// ------------------------------------------------------------ 5S técnico
async function vista5S() {
  const { year, week } = hoy();
  const kHoy = weekKey(year, week);
  const mias = await S.db.asignacionesUsuario(S.user.usuario);
  const pend = mias.filter(a => a.estado === 'pendiente' && weekKey(a.year, a.week) <= kHoy)
    .sort((a, b) => weekKey(a.year, a.week) - weekKey(b.year, b.week) || a.zona - b.zona);
  const futuras = mias.filter(a => a.estado === 'pendiente' && weekKey(a.year, a.week) > kHoy)
    .sort((a, b) => weekKey(a.year, a.week) - weekKey(b.year, b.week) || a.zona - b.zona).slice(0, 4);
  const hechas = mias.filter(a => a.estado === 'realizado')
    .sort((a, b) => weekKey(b.year, b.week) - weekKey(a.year, a.week)).slice(0, 5);
  const kMasVieja = pend.length ? weekKey(pend[0].year, pend[0].week) : null;

  const tarjeta = (a, modo) => {
    const z = zona(a.zona);
    const k = weekKey(a.year, a.week);
    const habilitada = modo === 'pend' && k === kMasVieja;
    const vencida = k < kHoy;
    return h('div', { class: 'card' + (modo === 'pend' && !habilitada ? ' bloqueada' : '') },
      h('div', { class: 'fila' },
        h('span', { class: 'zona-chip', style: { background: z.color, color: z.texto } }, `Z${z.id}`),
        h('div', { class: 'grow' },
          h('div', {}, h('b', {}, `Zona ${z.id} · ${z.nombre}`)),
          h('div', { class: 'muted' }, `Semana W${pad2(a.week)}/${a.year} · ${rangoSemana(a.year, a.week)}`),
          modo === 'pend' ? h('span', { class: 'etq ' + (vencida ? 'mal' : 'aviso') }, vencida ? 'Atrasado' : 'Esta semana') : null,
          modo === 'hecha' ? h('span', { class: 'etq ok' }, `Realizado ${fmtDate(a.fecha)}`) : null,
          modo === 'fut' ? h('span', { class: 'etq' }, 'Planificado') : null),
        modo === 'pend' ? h('button', { disabled: !habilitada, onclick: () => location.hash = `#/5s/check/${a.id}` }, S.form?.id === a.id ? 'Continuar' : 'Rellenar') : null),
      modo === 'pend' && !habilitada ? h('div', { class: 'muted', style: { marginTop: '6px' } }, `Primero debe completar el 5S de la semana W${pad2(pend[0].week)}/${pend[0].year}.`) : null);
  };

  return h('div', {},
    h('h1', {}, 'Mis 5S'),
    h('p', { class: 'sub' }, `Semana actual: W${pad2(week)}/${year} (${rangoSemana(year, week)})`),
    h('h2', {}, `Pendientes (${pend.length})`),
    pend.length ? pend.map(a => tarjeta(a, 'pend')) : h('div', { class: 'card muted' }, 'No tiene checklists 5S pendientes.'),
    futuras.length ? [h('h2', {}, 'Próximos'), futuras.map(a => tarjeta(a, 'fut'))] : null,
    hechas.length ? [h('h2', {}, 'Últimos realizados'), hechas.map(a => tarjeta(a, 'hecha'))] : null);
}

// ------------------------------------------------------------ checklist
async function vistaChecklist(id) {
  const mias = await S.db.asignacionesUsuario(S.user.usuario);
  const a = mias.find(x => x.id === id);
  if (!a || a.estado !== 'pendiente') { if (S.form?.id === id) limpiarC(); }
  if (!a) return h('div', { class: 'card error' }, 'Checklist no encontrado o no asignado a este usuario.');
  if (a.estado !== 'pendiente') return h('div', { class: 'card' }, 'Este checklist ya no está pendiente.');
  const kHoy = weekKey(hoy().year, hoy().week);
  const pend = mias.filter(x => x.estado === 'pendiente' && weekKey(x.year, x.week) <= kHoy);
  const min = Math.min(...pend.map(x => weekKey(x.year, x.week)));
  if (weekKey(a.year, a.week) > kHoy || weekKey(a.year, a.week) !== min) return h('div', { class: 'card error' }, 'Hay un checklist más antiguo abierto. Complételo primero.');

  const z = zona(a.zona);
  if (!S.form || S.form.id !== id) { limpiarC(); S.form = { id, respuestas: {}, comentarios: '', fotosComentario: [] }; }
  const F = S.form;
  const total = z.secciones.reduce((n, s) => n + s.items.length, 0);
  const barra = h('div', {}), txtProg = h('div', { class: 'muted' });
  const actualizarProg = () => {
    const n = Object.values(F.respuestas).filter(r => r.estado).length;
    barra.style.width = `${100 * n / total}%`; txtProg.textContent = `${n} de ${total} puntos respondidos`;
  };

  const bloquePregunta = (si, ii, texto) => {
    const key = `${si}-${ii}`;
    const r = F.respuestas[key] ||= { estado: null, accion: '', st: false, fotos: [] };
    const caja = h('div', { class: 'pregunta' });
    const pintarCaja = () => {
      caja.className = 'pregunta ' + (r.estado === 'OK' ? 'ok' : r.estado === 'NOK' ? 'nok' : '');
      const inputFoto = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'hidden', onchange: async e => {
        for (const f of e.target.files) { try { r.fotos.push(await comprimirFoto(f)); } catch { toast('No se pudo leer la foto', 'error'); } }
        sucioC(); pintarCaja();
      } });
      rc(caja, 
        h('div', { class: 'texto' }, texto),
        h('div', { class: 'seg' },
          h('button', { class: r.estado === 'OK' ? 'sel-ok' : '', onclick: () => { r.estado = 'OK'; sucioC(); pintarCaja(); actualizarProg(); } }, 'OK'),
          h('button', { class: r.estado === 'NOK' ? 'sel-nok' : '', onclick: () => { r.estado = 'NOK'; sucioC(); pintarCaja(); actualizarProg(); } }, 'NOK'),
          h('button', { class: 'foto-btn', title: 'Hacer foto', onclick: () => inputFoto.click() }, '📷'), inputFoto),
        r.estado === 'NOK' ? h('div', {},
          h('label', {}, 'Acción correctora *'),
          h('textarea', { rows: 2, value: r.accion, oninput: e => { r.accion = e.target.value; sucioC(); } }),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: r.st, onchange: e => { r.st = e.target.checked; sucioC(); } }), 'ST: deficiencia subsanada (cerrada)')) : null,
        r.fotos.length ? h('div', { class: 'fotos' }, r.fotos.map((f, i) => h('div', { class: 'th' }, h('img', { src: f.data }),
          h('button', { class: 'del', onclick: () => { r.fotos.splice(i, 1); sucioC(); pintarCaja(); } }, '×')))) : null);
    };
    pintarCaja();
    return caja;
  };

  const fotosCom = h('div', { class: 'fotos' });
  const pintarFotosCom = () => rc(fotosCom, ...F.fotosComentario.map((f, i) => h('div', { class: 'th' }, h('img', { src: f.data }),
    h('button', { class: 'del', onclick: () => { F.fotosComentario.splice(i, 1); sucioC(); pintarFotosCom(); } }, '×'))));
  pintarFotosCom();
  const inputFotoCom = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'hidden', onchange: async e => {
    for (const f of e.target.files) { try { F.fotosComentario.push(await comprimirFoto(f)); } catch { } }
    sucioC(); pintarFotosCom();
  } });
  const err = h('div', { class: 'error' });
  const btnGuardar = h('button', { class: 'btn-verde btn-bloque', onclick: () => guardarChecklist(a, z, err, btnGuardar) }, 'Guardar y generar PDF');

  const vista = h('div', {},
    h('div', { class: 'card cab-check', style: { borderLeftColor: z.color } },
      h('h1', {}, `Checklist 5S · Zona ${z.id}`),
      h('div', {}, h('b', {}, z.nombre)),
      h('div', { class: 'muted' }, `Realizado: ${S.user.nombre} · Fecha: ${fmtDate(new Date())} · Semana W${pad2(a.week)}/${a.year}`)),
    h('div', { class: 'barra-progreso' }, h('div', { class: 'progreso' }, barra), txtProg),
    z.secciones.map((s, si) => [h('div', { class: 'seccion-tit' }, s.titulo), s.items.map((q, ii) => bloquePregunta(si, ii, q))]),
    h('div', { class: 'seccion-tit' }, 'COMENTARIOS, RED TAGS Y OPORTUNIDADES DE MEJORA'),
    h('div', { class: 'pregunta' },
      h('textarea', { rows: 4, value: F.comentarios, placeholder: 'Opcional', oninput: e => { F.comentarios = e.target.value; sucioC(); } }),
      h('button', { class: 'btn-sec btn-peq', style: { marginTop: '8px' }, onclick: () => inputFotoCom.click() }, '📷 Añadir foto'), inputFotoCom, fotosCom),
    btnGuardar, err,
    h('button', { class: 'btn-sec btn-bloque', onclick: () => {
      if (S.sucioC && !confirmar('¿Cancelar el checklist? Se borrarán las respuestas y fotos.')) return;
      limpiarC(); navegar('#/5s');
    } }, 'Cancelar'),
    h('p', { class: 'muted', style: { textAlign: 'center' } }, 'Puede cambiar de pestaña: lo rellenado se conserva hasta Guardar o Cancelar.'));
  actualizarProg();
  return vista;
}

function puntuar(z, respuestas) {
  let ok = 0, nok = 0, nokAbiertos = 0;
  z.secciones.forEach((s, si) => s.items.forEach((_, ii) => {
    const r = respuestas[`${si}-${ii}`];
    if (r?.estado === 'OK') ok++;
    if (r?.estado === 'NOK') { nok++; if (!r.st) nokAbiertos++; }
  }));
  // Escala de la hoja "2. Accomplishment": 1 = tareas pendientes, 2 = finalizado y subsanado
  return { ok, nok, nokAbiertos, valor: nokAbiertos > 0 ? 1 : 2 };
}

async function guardarChecklist(a, z, err, btn) {
  const F = S.form; err.textContent = '';
  const faltan = [], sinAccion = [];
  z.secciones.forEach((s, si) => s.items.forEach((q, ii) => {
    const r = F.respuestas[`${si}-${ii}`];
    if (!r?.estado) faltan.push(q);
    else if (r.estado === 'NOK' && !r.accion.trim()) sinAccion.push(q);
  }));
  if (faltan.length) { err.textContent = `Faltan ${faltan.length} puntos por responder (OK/NOK).`; return; }
  if (sinAccion.length) { err.textContent = `Indique la acción correctora en ${sinAccion.length} punto(s) NOK.`; return; }
  btn.disabled = true; btn.textContent = 'Generando PDF…';
  const score = puntuar(z, F.respuestas);
  let archivo;
  try {
    archivo = await pdfChecklist({ zonaId: z.id, year: a.year, week: a.week, tecnico: S.user.nombre, fecha: new Date(),
      respuestas: F.respuestas, comentarios: F.comentarios, fotosComentario: F.fotosComentario, score });
  } catch (e) { console.error(e); err.textContent = 'Error al generar el PDF: ' + e.message; btn.disabled = false; btn.textContent = 'Guardar y generar PDF'; return; }
  try {
    await S.db.completarAsignacion(a.id, { estado: 'realizado', fecha: todayISO(), completadoEn: new Date().toISOString(),
      realizadoPor: S.user.nombre, nok: score.nok, nokAbiertos: score.nokAbiertos, scoreAuto: score.valor });
  } catch (e) {
    err.textContent = 'El PDF se generó pero NO se pudo registrar en el calendario (' + mensajeError(e) + '). Compruebe la conexión y pulse de nuevo.';
    btn.disabled = false; btn.textContent = 'Reintentar registro';
    return;
  }
  // El 5S ya consta como realizado: el borrador deja de ser necesario.
  cancelarDiferido(kC()); borrarBorrador(kC()); S.sucioC = false;
  pintar(vistaCompartir(archivo, {
    asunto: `5S Zona ${z.id} – W${pad2(a.week)}/${a.year} – ${S.user.nombre}`,
    texto: `Checklist 5S Zona ${z.id} (${z.nombre}), semana W${pad2(a.week)}/${a.year}. Realizado por ${S.user.nombre} el ${fmtDate(new Date())}. Resultado: ${score.ok} OK, ${score.nok} NOK (${score.nokAbiertos} abiertos).`,
    alFinalizar: () => { limpiarC(); navegar('#/5s'); },
    textoFin: 'Finalizar (se borran los datos del formulario)',
  }));
}

// ------------------------------------------------------------ compartir
function vistaCompartir(archivo, { asunto, texto, alFinalizar, textoFin = 'Finalizar' }) {
  const url = URL.createObjectURL(archivo);
  const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [archivo] }));
  const descargar = () => { const l = h('a', { href: url, download: archivo.name }); document.body.append(l); l.click(); l.remove(); };
  // Algunos Android rechazan compartir archivo + texto ("Permission denied"): se reintenta solo con el PDF
  // (necesita otra pulsación) y, mientras tanto, se descarga para adjuntarlo a mano.
  const ayuda = h('div', {});
  const compartir = async (soloArchivo = false) => {
    rc(ayuda);
    try { await navigator.share(soloArchivo ? { files: [archivo] } : { files: [archivo], title: asunto, text: texto }); }
    catch (e) {
      if (e.name === 'AbortError') return;
      console.warn('share', e);
      if (!soloArchivo) {
        rc(ayuda, h('div', { class: 'aviso aviso-aviso' }, 'El móvil no abrió el menú de compartir. Pulse ', h('b', {}, 'Reintentar'), ' (envía solo el PDF) o use ', h('b', {}, 'Descargar PDF'), ' y adjúntelo en WhatsApp (📎 → Documento → Descargas).'),
          h('button', { class: 'btn-verde', onclick: () => compartir(true) }, '📤 Reintentar enviar el PDF'));
      } else {
        descargar();
        rc(ayuda, h('div', { class: 'aviso aviso-aviso' }, 'Este móvil no permite enviar el PDF desde la app (', e.message, '). Se ha descargado: en WhatsApp o en el correo, adjúntelo desde Descargas (📎 → Documento).'));
      }
    }
  };
  const wa = (S.envio.whatsapp || '').replace(/\D/g, '');
  const mail = S.envio.email || '';
  return h('div', { class: 'card compartir' },
    h('div', { class: 'icono-pdf' }, '📄'),
    h('h2', {}, 'PDF generado'),
    h('div', { class: 'nombre' }, archivo.name), h('div', { class: 'muted' }, `${(archivo.size / 1024).toFixed(0)} KB`),
    h('div', { class: 'acciones-fila' },
      puedeCompartir ? h('button', { class: 'btn-verde', onclick: () => compartir(false) }, '📤 Enviar PDF (WhatsApp, correo…)') : null, ayuda,
      h('a', { class: 'btn btn-sec', href: url, target: '_blank', rel: 'noopener' }, '👁 Ver PDF'),
      h('button', { class: 'btn-sec', onclick: descargar }, '⬇ Descargar PDF'),
      !puedeCompartir ? h('p', { class: 'muted' }, 'Este navegador no permite adjuntar el PDF directamente. Descárguelo y adjúntelo en WhatsApp o en el correo con los botones siguientes.') : null,
      h('a', { class: 'btn btn-wa', href: wa ? `https://wa.me/${wa}?text=${encodeURIComponent(texto)}` : `https://wa.me/?text=${encodeURIComponent(texto)}`, target: '_blank', rel: 'noopener' }, 'WhatsApp al supervisor (texto)'),
      h('a', { class: 'btn btn-sec', href: `mailto:${mail}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto + '\n\n(Adjuntar el PDF descargado)')}` }, '✉ Correo al supervisor (texto)'),
      h('button', { class: '', onclick: () => { URL.revokeObjectURL(url); alFinalizar(); } }, textoFin)));
}

// ------------------------------------------------------------ registro diario
function nuevoRegistro() {
  const dia = new Date().getDay();
  return { fecha: todayISO(), produccion: dia >= 1 && dia <= 5, respuestas: {}, obsGenerales: '' };
}
function vistaRegistro() {
  if (!S.registro) S.registro = nuevoRegistro();
  const R = S.registro;
  const marcar = sucioR;
  const contadores = [];
  const actualizarCnt = () => contadores.forEach(f => f());

  const areaNodo = (a, ai) => {
    const cnt = h('span', { class: 'cnt' });
    const items = a.grupos.flatMap((g, gi) => g.items.map((_, ii) => `${ai}-${gi}-${ii}`));
    const na = () => a.prod && !R.produccion;
    const upd = () => { cnt.textContent = na() ? 'NA - No aplica' : `${items.filter(k => R.respuestas[k]?.estado).length}/${items.length}`; };
    contadores.push(upd); upd();
    const cuerpo = h('div', { class: 'cuerpo' });
    const pintarCuerpo = () => {
      if (na()) { rc(cuerpo, h('p', { class: 'muted' }, 'NA - No aplica: día sin producción. Si hay producción, marque "Día de producción" arriba para rellenarla.')); return; }
      rc(cuerpo, ...kids([
        h('button', { class: 'btn-sec btn-peq', onclick: () => { items.forEach(k => { (R.respuestas[k] ||= {}).estado = 'C'; }); marcar(); pintarCuerpo(); upd(); } }, '✓ Marcar todo conforme'),
        a.grupos.map((g, gi) => [h('div', { class: 'grupo-tit' }, g.titulo), g.items.map((it, ii) => {
          const k = `${ai}-${gi}-${ii}`;
          const r = R.respuestas[k] ||= {};
          const fila = h('div', { class: 'item-reg' });
          const pf = () => rc(fila, 
            h('div', { class: 'n' }, it.n), it.d ? h('div', { class: 'd' }, it.d) : null,
            h('div', { class: 'seg' },
              h('button', { class: r.estado === 'C' ? 'sel-ok' : '', onclick: () => { r.estado = 'C'; marcar(); pf(); upd(); } }, 'Conforme'),
              h('button', { class: r.estado === 'NC' ? 'sel-nok' : '', onclick: () => { r.estado = 'NC'; marcar(); pf(); upd(); } }, 'No conforme')),
            it.valores ? h('div', { class: 'valores' }, it.valores.map(v => {
              const inp = h('input', { type: 'text', inputmode: 'decimal', value: r[v.k] ?? '', oninput: e => { r[v.k] = e.target.value.trim().replace('−', '-'); marcar(); } });
              // ºC: botón ± porque el teclado numérico de muchos Android no tiene el signo menos
              const signo = v.u === 'ºC' ? h('button', { type: 'button', class: 'btn-sec', title: 'Cambiar signo', onclick: () => { const x = String(inp.value || '').trim(); inp.value = x.startsWith('-') ? x.slice(1) : '-' + x; r[v.k] = inp.value; marcar(); inp.focus(); } }, '±') : null;
              return h('div', {}, h('label', {}, `${v.l} (${v.u})`), signo ? h('div', { class: 'num-signo' }, signo, inp) : inp);
            })) : null,
            h('input', { class: 'obs', placeholder: r.estado === 'NC' ? 'Observaciones (obligatorio si no conforme)' : 'Observaciones', value: r.obs || '', oninput: e => { r.obs = e.target.value; marcar(); } }));
          pf();
          return fila;
        })])]));
    };
    pintarCuerpo();
    const det = h('details', { class: 'area', open: ai === 0 }, h('summary', {}, a.area + (a.prod ? ' (producción)' : ''), cnt), cuerpo);
    det._repintar = () => { pintarCuerpo(); upd(); };
    return det;
  };
  const areas = REGISTRO.map(areaNodo);
  const err = h('div', { class: 'error' });
  const btn = h('button', { class: 'btn-verde btn-bloque', onclick: () => concluirRegistro(err, btn) }, 'Concluir y generar PDF');
  return h('div', {},
    h('h1', {}, 'Registro diario de mantenimiento'),
    h('div', { class: 'card' },
      h('div', { class: 'grid2' },
        h('div', {}, h('label', {}, 'Fecha'), h('input', { type: 'date', value: R.fecha, onchange: e => { R.fecha = e.target.value; marcar(); } })),
        h('div', {}, h('label', {}, 'Técnico'), h('input', { value: S.user.nombre, disabled: true }))),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: R.produccion, onchange: e => { R.produccion = e.target.checked; marcar(); areas.forEach(a => a._repintar()); } }), 'Día de producción (Sala Calderas VAPOR, Fabricación, Saladero, Envasadora, Encajado)')),
    areas,
    h('div', { class: 'card' }, h('label', {}, 'Observaciones generales'),
      h('textarea', { value: R.obsGenerales, oninput: e => { R.obsGenerales = e.target.value; marcar(); } })),
    btn, err,
    h('button', { class: 'btn-sec btn-bloque', onclick: () => { if (confirmar('¿Borrar todos los datos del registro?')) { limpiarR(); pintar(vistaRegistro()); } } }, 'Borrar formulario'));
}

async function concluirRegistro(err, btn) {
  const R = S.registro; err.textContent = '';
  const falta = [], ncSinObs = [];
  REGISTRO.forEach((a, ai) => {
    if (a.prod && !R.produccion) return;
    a.grupos.forEach((g, gi) => g.items.forEach((it, ii) => {
      const r = R.respuestas[`${ai}-${gi}-${ii}`];
      if (!r?.estado) falta.push(`${a.area}: ${it.n}`);
      else if (r.estado === 'NC' && !r.obs?.trim()) ncSinObs.push(it.n);
    }));
  });
  if (falta.length) { err.textContent = `Faltan ${falta.length} puntos por marcar. Primero: ${falta[0]}`; return; }
  if (ncSinObs.length) { err.textContent = `Añada observaciones en los puntos no conformes: ${ncSinObs.slice(0, 3).join(', ')}${ncSinObs.length > 3 ? '…' : ''}`; return; }
  btn.disabled = true; btn.textContent = 'Generando PDF…';
  try {
    const archivo = await pdfRegistro({ fecha: R.fecha, tecnico: S.user.nombre, produccion: R.produccion, respuestas: R.respuestas, obsGenerales: R.obsGenerales });
    const nc = Object.values(R.respuestas).filter(r => r.estado === 'NC').length;
    pintar(vistaCompartir(archivo, {
      asunto: `Registro diario mantenimiento ${fmtDate(R.fecha)} – ${S.user.nombre}`,
      texto: `Registro diario de mantenimiento del ${fmtDate(R.fecha)} realizado por ${S.user.nombre}. No conformes: ${nc}.`,
      alFinalizar: () => { limpiarR(); navegar('#/registro'); },
      textoFin: 'Finalizar (se borran los datos del formulario)',
    }));
  } catch (e) { console.error(e); err.textContent = 'Error al generar el PDF: ' + e.message; btn.disabled = false; btn.textContent = 'Concluir y generar PDF'; }
}

// ------------------------------------------------------------ cuenta
async function cerrarSesion(preguntar) {
  if (preguntar && (S.sucioC || S.sucioR || S.sucioRCA || S.sucioSol) && !confirmar('Hay formularios sin terminar. Al cerrar sesión se borrarán. ¿Continuar?')) return;
  limpiarC(); limpiarR(); RCA.limpiar(); SOL.limpiar(); S._usuarios = null; try { localStorage.removeItem(RUTA_KEY); } catch { }
  await S.db.logout(); location.hash = '';
}
function vistaCuenta() {
  const a = h('input', { type: 'password' }), n = h('input', { type: 'password' }), n2 = h('input', { type: 'password' });
  const err = h('div', { class: 'error' });
  return h('div', {},
    h('h1', {}, 'Mi cuenta'),
    h('div', { class: 'card' }, h('div', {}, h('b', {}, S.user.nombre)), h('div', { class: 'muted' }, `Usuario: ${S.user.usuario} · ${esSup() ? 'Supervisor' : 'Técnico'}`)),
    h('div', { class: 'card' }, h('h3', {}, 'Cambiar contraseña'),
      h('label', {}, 'Contraseña actual'), a, h('label', {}, 'Nueva contraseña (mín. 6)'), n, h('label', {}, 'Repetir nueva'), n2,
      h('button', { class: 'btn-bloque', onclick: async () => {
        err.textContent = '';
        if (n.value.length < 6 || n.value !== n2.value) return err.textContent = 'Las contraseñas no coinciden o tienen menos de 6 caracteres.';
        try { await S.db.cambiarPassword(a.value, n.value); toast('Contraseña cambiada'); a.value = n.value = n2.value = ''; }
        catch (e) { err.textContent = mensajeError(e); }
      } }, 'Cambiar'), err),
    h('div', { class: 'card' }, h('h3', {}, 'Seguridad'),
      h('p', { class: 'muted' }, `Por seguridad, la contraseña se pide de nuevo cada ${DIAS_CLAVE} días en cada dispositivo.`),
      S.user.ultimoLogin ? h('p', {}, `Último inicio de sesión con contraseña: ${fmtDateTime(S.user.ultimoLogin)}`,
        h('br'), `Se pedirá de nuevo a partir del ${fmtDate(new Date(Date.parse(S.user.ultimoLogin) + DIAS_CLAVE * 864e5))}`) : null),
    h('button', { class: 'btn-rojo btn-bloque', onclick: () => cerrarSesion(true) }, 'Cerrar sesión'),
    h('p', { class: 'muted', style: { textAlign: 'center', marginTop: '16px' } }, `${APP_NOMBRE} · v${APP_VERSION} · ${S.db.modo === 'demo' ? 'modo demostración' : 'Firebase'}`));
}

// ============================================================ SUPERVISOR
const TITULOS_SUP = { plan: 'Planificar 5S', stats: 'Estadística 5S', acciones: 'Plan de acción 5S', solicitudes: 'Solicitudes de los técnicos', rca: 'RCA', partes: 'Planificar Partes', cierre: 'Cierre de semana', desempeno: 'Desempeño de los técnicos' };
function tabsSup(actual = 'plan') {
  return h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: '#/sup' }, '◀ Supervisor'), h('span', { class: 'migas-t' }, TITULOS_SUP[actual || 'plan'] || ''));
}
function estadoCelda(a, kHoy) {
  if (!a) return { cls: '', txt: '' };
  const k = weekKey(a.year, a.week);
  if (a.estado === 'realizado') {
    const v = a.scoreManual ?? a.scoreAuto ?? 2;
    return { cls: v === 2 ? 'c-ok' : v === 1 ? 'c-aviso' : 'c-mal', txt: 'Realizado', v };
  }
  if (a.estado === 'no_realizado') return { cls: 'c-mal', txt: 'Cerrado sin realizar', v: 0 };
  if (k < kHoy) return { cls: 'c-mal', txt: 'No realizado (abierto)', v: 0 };
  if (k === kHoy) return { cls: 'c-pend', txt: 'Pendiente', v: 'P' };
  return { cls: 'c-pend', txt: 'Planificado', v: null };
}
const iniciales = n => (n || '').split(/\s+/).filter(Boolean).map(p => p[0]).join('').slice(0, 3).toUpperCase();

async function vistaPlan(param) {
  const ahora = hoy();
  let [year, week] = param ? param.split('-W').map(Number) : [ahora.year, ahora.week];
  if (!year || !week) ({ year, week } = ahora);
  const kHoy = weekKey(ahora.year, ahora.week);
  const [usuarios, asigs] = await Promise.all([S.db.listarUsuarios(), S.db.asignacionesAnio(year)]);
  const tecs = usuarios.filter(u => u.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const mapa = new Map(asigs.map(a => [a.id, a]));
  const nW = weeksInYear(year);
  const ir = (y, w) => {
    if (w < 1) { y--; w = weeksInYear(y); } else if (w > weeksInYear(y)) { y++; w = 1; }
    location.hash = `#/sup/plan/${y}-W${pad2(w)}`;
  };

  // --- editor de la semana
  const filas = ZONAS.map(z => {
    const id = asigId(year, week, z.id);
    const a = mapa.get(id);
    const est = estadoCelda(a, kHoy);
    const realizado = a?.estado === 'realizado';
    const cerrado = realizado || a?.estado === 'no_realizado';
    const vencidoAbierto = a?.estado === 'pendiente' && weekKey(year, week) < kHoy;
    const sel = h('select', { disabled: cerrado, onchange: async e => {
      const u = tecs.find(t => t.usuario === e.target.value);
      try {
        if (!u) { if (a) await S.db.borrarAsignacion(id); }
        else await S.db.guardarAsignacion({ year, week, zona: z.id, usuario: u.usuario, tecnico: u.nombre, estado: 'pendiente' });
        toast('Guardado'); enrutar();
      } catch (x) { toast(mensajeError(x), 'error'); }
    } }, h('option', { value: '' }, '— sin asignar —'), tecs.map(t => h('option', { value: t.usuario, selected: a?.usuario === t.usuario }, t.nombre)));
    if (a && !tecs.some(t => t.usuario === a.usuario)) sel.append(h('option', { value: a.usuario, selected: true }, `${a.tecnico} (inactivo)`));
    const score = realizado ? h('select', { onchange: async e => {
      const v = e.target.value === '' ? null : Number(e.target.value);
      const { id: _x, ...resto } = a;
      try { await S.db.guardarAsignacion({ ...resto, scoreManual: v }); toast('Puntuación guardada'); enrutar(); } catch (x) { toast(mensajeError(x), 'error'); }
    } }, h('option', { value: '' }, `Auto (${a.scoreAuto ?? '-'})`), [0, 1, 2].map(v => h('option', { value: v, selected: a.scoreManual === v }, String(v)))) : '';
    const cerrarSin = vencidoAbierto ? h('button', { class: 'btn-rojo btn-peq', onclick: async () => {
      if (!confirmar(`¿Cerrar el 5S de la Zona ${z.id} (W${pad2(week)}) como NO realizado? Puntuará 0 y dejará de bloquear al técnico.`)) return;
      const { id: _i, ...resto } = a;
      try { await S.db.guardarAsignacion({ ...resto, estado: 'no_realizado', completadoEn: new Date().toISOString() }); enrutar(); } catch (x) { toast(mensajeError(x), 'error'); }
    } }, 'Cerrar sin realizar') : '';
    const reabrir = cerrado ? h('button', { class: 'btn-sec btn-peq', onclick: async () => {
      if (!confirmar(`¿Reabrir el 5S de la Zona ${z.id}? Volverá a aparecer como pendiente al técnico.`)) return;
      const { id: _i, ...resto } = a;
      try { await S.db.guardarAsignacion({ ...resto, estado: 'pendiente', fecha: null, completadoEn: null, realizadoPor: null, scoreAuto: null, scoreManual: null, nok: null, nokAbiertos: null }); enrutar(); } catch (x) { toast(mensajeError(x), 'error'); }
    } }, 'Reabrir') : '';
    return h('tr', {},
      h('td', {}, h('span', { class: 'zona-chip', style: { background: z.color, color: z.texto, minWidth: '30px', height: '30px', fontSize: '13px' } }, `Z${z.id}`)),
      h('td', {}, sel, h('div', { class: 'muted' }, z.nombre)),
      h('td', { class: est.cls }, est.txt, realizado ? h('div', { class: 'muted' }, `${fmtDate(a.fecha)} · NOK ${a.nok ?? 0} (${a.nokAbiertos ?? 0} abiertos)`) : null),
      h('td', {}, score, reabrir, cerrarSin));
  });

  // --- vista anual
  const filasAnual = [];
  for (let w = 1; w <= nW; w++) {
    filasAnual.push(h('tr', { class: weekKey(year, w) === kHoy ? 'actual' : '' },
      h('td', { class: 'sem', onclick: () => ir(year, w) }, `W${pad2(w)}`),
      ZONAS.map(z => { const a = mapa.get(asigId(year, w, z.id)); const e = estadoCelda(a, kHoy); return h('td', { class: e.cls, title: a ? `${a.tecnico} · ${e.txt}` : '' }, a ? iniciales(a.tecnico) : ''); })));
  }

  return h('div', {},
    h('div', { class: 'card' },
      h('div', { class: 'nav-semana' },
        h('button', { class: 'btn-sec', onclick: () => ir(year, week - 1) }, '◀'),
        h('div', { class: 'grow' }, h('b', {}, `W${pad2(week)} / ${year}`), h('span', { class: 'muted' }, rangoSemana(year, week))),
        h('button', { class: 'btn-sec', onclick: () => ir(year, week + 1) }, '▶')),
      h('div', { class: 'acciones-fila' },
        h('button', { class: 'btn-sec btn-peq', onclick: () => ir(ahora.year, ahora.week) }, 'Semana actual'),
        h('button', { class: 'btn-sec btn-peq', onclick: () => copiarSemanaAnterior(year, week, mapa, tecs) }, 'Copiar rotación de la semana anterior'))),
    h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Zona'), h('th', {}, 'Técnico'), h('th', {}, 'Estado'), h('th', {}, 'Puntuación'))), h('tbody', {}, filas))),
    panelRotacion(year, week, tecs),
    h('h2', {}, `Vista anual ${year}`),
    h('div', { class: 'leyenda' }, h('span', {}, h('i', { class: 'c-ok', style: { border: '1px solid #ccc' } }), 'Realizado (2)'), h('span', {}, h('i', { class: 'c-aviso', style: { border: '1px solid #ccc' } }), 'Realizado con pendientes (1)'), h('span', {}, h('i', { class: 'c-mal', style: { border: '1px solid #ccc' } }), 'No realizado (0)'), h('span', {}, h('i', { style: { border: '1px solid #ccc' } }), 'Planificado / pendiente')),
    h('div', { class: 'scroll-x', style: { maxHeight: '420px' } }, h('table', { class: 'anual' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Sem.'), ZONAS.map(z => h('th', {}, `Z${z.id}`)))), h('tbody', {}, filasAnual))),
    h('p', { class: 'muted' }, 'Pulse una semana para editarla. Iniciales = técnico asignado.'));
}

async function copiarSemanaAnterior(year, week, mapa, tecs) {
  let py = year, pw = week - 1;
  if (pw < 1) { py--; pw = weeksInYear(py); }
  const prev = py === year ? mapa : new Map((await S.db.asignacionesAnio(py)).map(a => [a.id, a]));
  // Desplaza cada grupo de zonas al siguiente técnico (como la rotación de la Excel)
  const grupos = GRUPOS_ROTACION.map(g => prev.get(asigId(py, pw, g[0])));
  if (grupos.some(g => !g)) return toast('La semana anterior no tiene todas las zonas asignadas.', 'error');
  const lote = [];
  GRUPOS_ROTACION.forEach((g, gi) => {
    const origen = grupos[(gi + 1) % GRUPOS_ROTACION.length];
    g.forEach(z => { const ex = mapa.get(asigId(year, week, z)); if (ex?.estado === 'realizado') return;
      lote.push({ year, week, zona: z, usuario: origen.usuario, tecnico: origen.tecnico, estado: 'pendiente' }); });
  });
  if (!confirmar(`Se asignará la W${pad2(week)} rotando un puesto la W${pad2(pw)}. ¿Continuar?`)) return;
  await S.db.guardarLote(lote); toast('Semana planificada'); enrutar();
}

function panelRotacion(year, week, tecs) {
  const sels = GRUPOS_ROTACION.map((g, i) => h('select', {}, h('option', { value: '' }, '—'), tecs.map((t, ti) => h('option', { value: t.usuario, selected: ti === i }, t.nombre))));
  const desde = h('input', { type: 'number', min: 1, max: weeksInYear(year), value: week });
  const n = h('input', { type: 'number', min: 1, max: 53, value: 8 });
  const err = h('div', { class: 'error' });
  return h('details', { class: 'card', style: { marginTop: '12px' } },
    h('summary', { style: { fontWeight: 700, color: 'var(--azulT)', cursor: 'pointer' } }, '⟳ Generar rotación automática (varias semanas)'),
    h('p', { class: 'muted' }, 'Técnico que hace cada grupo de zonas en la semana inicial. Cada semana siguiente rota un puesto (mismo patrón que la Excel de calendario). No modifica los 5S ya realizados.'),
    GRUPOS_ROTACION.map((g, i) => h('div', {}, h('label', {}, `Zonas ${g.join(' + ')}`), sels[i])),
    h('div', { class: 'grid2' }, h('div', {}, h('label', {}, `Desde semana (${year})`), desde), h('div', {}, h('label', {}, 'Nº de semanas'), n)),
    h('button', { class: 'btn-verde btn-bloque', onclick: async () => {
      err.textContent = '';
      const orden = sels.map(s => tecs.find(t => t.usuario === s.value));
      if (orden.some(t => !t)) return err.textContent = 'Seleccione un técnico para cada grupo.';
      const w0 = Number(desde.value), nn = Number(n.value);
      if (!(w0 >= 1 && w0 <= weeksInYear(year)) || !(nn >= 1 && nn <= 53)) return err.textContent = 'Semana o número de semanas no válido.';
      const existentes = new Map();
      const lote = [];
      for (let i = 0; i < nn; i++) {
        let y = year, w = w0 + i;
        while (w > weeksInYear(y)) { w -= weeksInYear(y); y++; }
        if (!existentes.has(y)) existentes.set(y, new Map((await S.db.asignacionesAnio(y)).map(a => [a.id, a])));
        GRUPOS_ROTACION.forEach((g, gi) => {
          const t = orden[(gi + i) % orden.length];
          g.forEach(z => { if (existentes.get(y).get(asigId(y, w, z))?.estado === 'realizado') return;
            lote.push({ year: y, week: w, zona: z, usuario: t.usuario, tecnico: t.nombre, estado: 'pendiente' }); });
        });
      }
      if (!confirmar(`Se van a planificar ${nn} semanas (${lote.length} asignaciones). Se sobrescriben las pendientes existentes. ¿Continuar?`)) return;
      try { await S.db.guardarLote(lote); toast('Rotación generada'); enrutar(); } catch (x) { err.textContent = mensajeError(x); }
    } }, 'Generar'), err);
}

// ------------------------------------------------------------ estadísticas
function calcularEstadisticas(year, asigs) {
  const ahora = hoy(); const kHoy = weekKey(ahora.year, ahora.week);
  const nW = weeksInYear(year);
  const celdas = {}; ZONAS.forEach(z => celdas[z.id] = {});
  const porTec = new Map();
  const sumaSem = {}, nSem = {}, sumaMes = Array(12).fill(0), nMes = Array(12).fill(0);
  const vencidas = [];
  asigs.forEach(a => {
    const e = estadoCelda(a, kHoy);
    celdas[a.zona][a.week] = e.v;
    if (typeof e.v === 'number') {
      sumaSem[a.week] = (sumaSem[a.week] || 0) + e.v; nSem[a.week] = (nSem[a.week] || 0) + 1;
      const m = monthOfWeek(year, a.week); sumaMes[m] += e.v; nMes[m]++;
      const t = porTec.get(a.usuario) || { nombre: a.tecnico, plan: 0, hechas: 0, suma: 0 };
      t.plan++; t.suma += e.v; if (a.estado === 'realizado') t.hechas++;
      porTec.set(a.usuario, t);
      if (a.estado !== 'realizado') vencidas.push(a);
    }
  });
  const totalSemana = {};
  for (let w = 1; w <= nW; w++) totalSemana[w] = nSem[w] ? 100 * sumaSem[w] / (2 * nSem[w]) : null;
  const mensual = sumaMes.map((s, i) => nMes[i] ? 100 * s / (2 * nMes[i]) : null);
  const porTecnico = [...porTec.values()].map(t => ({ ...t, scorePct: t.plan ? 100 * t.suma / (2 * t.plan) : 0 })).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const plan = porTecnico.reduce((n, t) => n + t.plan, 0), hechas = porTecnico.reduce((n, t) => n + t.hechas, 0), suma = porTecnico.reduce((n, t) => n + t.suma, 0);
  return { celdas, totalSemana, mensual, porTecnico, plan, hechas, scorePct: plan ? 100 * suma / (2 * plan) : null, vencidas: vencidas.sort((a, b) => a.week - b.week || a.zona - b.zona), nW };
}

async function vistaStats(param) {
  const year = Number(param) || hoy().year;
  const asigs = await S.db.asignacionesAnio(year);
  const st = calcularEstadisticas(year, asigs);
  const cls = v => v === 2 ? 'v2' : v === 1 ? 'v1' : v === 0 ? 'v0' : v === 'P' ? 'vP' : '';
  const semanas = Array.from({ length: st.nW }, (_, i) => i + 1);
  const btnPdf = h('button', { class: 'btn-verde', onclick: async () => {
    btnPdf.disabled = true;
    try {
      const f = await pdfCumplimiento({ year, ...st });
      pintar(tabsSup('stats'), vistaCompartir(f, { asunto: `Cumplimiento 5S ${year}`, texto: `Cumplimiento 5S ${year}: ${st.hechas}/${st.plan} realizados, score ${st.scorePct === null ? '-' : Math.round(st.scorePct) + '%'}.`, alFinalizar: () => enrutar(), textoFin: 'Volver a estadísticas' }));
    } catch (e) { toast(e.message, 'error'); btnPdf.disabled = false; }
  } }, '📄 Generar PDF de cumplimiento');

  return h('div', {},
    h('div', { class: 'nav-semana' },
      h('button', { class: 'btn-sec', onclick: () => location.hash = `#/sup/stats/${year - 1}` }, '◀'),
      h('div', { class: 'grow' }, h('b', {}, `Cumplimiento 5S ${year}`)),
      h('button', { class: 'btn-sec', onclick: () => location.hash = `#/sup/stats/${year + 1}` }, '▶')),
    h('p', { class: 'muted' }, `Periodo: semanas cerradas hasta hoy (${fmtDate(new Date())}). Muestra: ${st.plan} checklists planificados vencidos o realizados. La semana en curso no se cuenta hasta que termina o se realiza.`),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('div', { class: 'v' }, st.plan ? `${Math.round(100 * st.hechas / st.plan)}%` : '—'), h('div', { class: 'l' }, `Realizados (${st.hechas}/${st.plan})`)),
      h('div', { class: 'kpi' }, h('div', { class: 'v' }, st.scorePct === null ? '—' : `${Math.round(st.scorePct)}%`), h('div', { class: 'l' }, 'Score total (escala 0-2)')),
      h('div', { class: 'kpi' }, h('div', { class: 'v', style: { color: st.vencidas.length ? 'var(--rojo)' : 'var(--azulT)' } }, st.vencidas.length), h('div', { class: 'l' }, 'No realizados (vencidos)'))),
    h('div', { class: 'acciones-fila', style: { marginBottom: '10px' } }, btnPdf),
    h('h2', {}, 'Por zona y semana'),
    h('div', { class: 'scroll-x' }, h('table', { class: 'cump' },
      h('tbody', {},
        ZONAS.map(z => h('tr', {}, h('th', { class: 'zl', style: { background: z.color, color: z.texto } }, `Zona ${z.id}`),
          semanas.map(w => { const v = st.celdas[z.id][w]; return h('td', { class: cls(v) }, v ?? ''); }))),
        h('tr', {}, h('th', { class: 'zl', style: { background: 'var(--sup)' } }, 'Total %'), semanas.map(w => h('td', {}, st.totalSemana[w] === null ? '' : Math.round(st.totalSemana[w])))),
        h('tr', {}, h('th', { class: 'zl', style: { background: 'var(--sup)' } }, 'Semana'), semanas.map(w => h('th', {}, h('div', { class: 'wk' }, `W${w}`))))))),
    h('div', { class: 'leyenda' }, ESCALA.map(e => h('span', {}, h('i', { class: 'v' + e.v, style: { background: ['#F53F5B', '#FFDC41', '#00C46B'][e.v] } }), `${e.v} = ${e.t}`)), h('span', {}, h('i', { style: { background: '#E0E1DD' } }), 'P = pendiente semana actual')),
    h('h2', {}, 'Cumplimiento mensual'),
    h('div', { class: 'barras' }, st.mensual.map((m, i) => h('div', { class: 'b' }, h('div', { class: 'm' }, m === null ? '' : `${Math.round(m)}%`), h('div', { class: 'col', style: { height: `${m === null ? 0 : m * 0.8}%` } }), h('div', { class: 'm' }, MESES[i].slice(0, 3))))),
    h('h2', {}, 'Por técnico'),
    h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Técnico', 'Planificados', 'Realizados', '% realizado', 'Score %'].map(t => h('th', {}, t)))),
      h('tbody', {}, st.porTecnico.map(t => h('tr', {}, h('td', {}, t.nombre), h('td', {}, t.plan), h('td', {}, t.hechas), h('td', {}, `${Math.round(100 * t.hechas / t.plan)}%`), h('td', {}, `${Math.round(t.scorePct)}%`)))))),
    st.vencidas.length ? [h('h2', {}, 'No realizados'), h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Semana', 'Zona', 'Técnico'].map(t => h('th', {}, t)))),
      h('tbody', {}, st.vencidas.map(a => h('tr', {}, h('td', {}, `W${pad2(a.week)}`), h('td', {}, `Zona ${a.zona}`), h('td', {}, a.tecnico)))))) ] : null);
}

// ------------------------------------------------------------ plan de acción
async function vistaAcciones() {
  const [acciones, usuarios] = await Promise.all([S.db.listarAcciones(), S.db.listarUsuarios()]);
  acciones.sort((a, b) => (a.item || 0) - (b.item || 0));
  let filtro = sessionFiltro;
  const hoyISO = todayISO();
  const lista = h('div', {});
  const datalist = h('datalist', { id: 'dl-quien' }, usuarios.filter(u => u.activo !== false).map(u => h('option', { value: u.nombre })));
  const filtradas = () => acciones.filter(a => filtro === 'todas' || a.st !== 'Cerrada');
  const pintarLista = () => rc(lista, ...(filtradas().length ? filtradas().map(a => {
    const vencida = a.st !== 'Cerrada' && a.fechaObjetivo && a.fechaObjetivo < hoyISO;
    return h('div', { class: 'card' },
      h('div', { class: 'fila' },
        h('span', { class: 'zona-chip', style: { background: 'var(--grisL)', color: 'var(--azulT)' } }, a.item),
        h('div', { class: 'grow' },
          h('div', {}, h('b', {}, a.problema)),
          h('div', { class: 'muted' }, `Solución: ${a.solucion || '—'}`),
          h('div', { class: 'muted' }, `${a.zona ? 'Zona ' + a.zona + ' · ' : ''}Quién: ${a.quien || '—'} · Apertura ${fmtDate(a.fechaApertura)} · Objetivo ${fmtDate(a.fechaObjetivo)}`),
          h('span', { class: 'etq ' + (a.st === 'Cerrada' ? 'ok' : a.st === 'En curso' ? 'aviso' : 'mal') }, a.st), vencida ? h('span', { class: 'etq mal', style: { marginLeft: '6px' } }, 'Fuera de plazo') : null),
        h('button', { class: 'btn-sec btn-peq', onclick: () => pintar(tabsSup('acciones'), formAccion(a, acciones, datalist)) }, 'Editar')));
  }) : [h('div', { class: 'card muted' }, 'Sin acciones.')]));
  pintarLista();
  const selFiltro = h('select', { onchange: e => { filtro = sessionFiltro = e.target.value; pintarLista(); } },
    h('option', { value: 'abiertas', selected: filtro === 'abiertas' }, 'Abiertas y en curso'), h('option', { value: 'todas', selected: filtro === 'todas' }, 'Todas'));
  const btnPdf = h('button', { class: 'btn-verde', onclick: async () => {
    const l = filtradas(); if (!l.length) return toast('No hay acciones en el filtro', 'error');
    btnPdf.disabled = true;
    try {
      const f = await pdfPlanAcciones({ acciones: l, filtro: filtro === 'todas' ? 'Todas las acciones' : 'Acciones abiertas y en curso' });
      pintar(tabsSup('acciones'), vistaCompartir(f, { asunto: 'Plan de acciones 5S', texto: `Plan de acciones 5S (${l.length} acciones) – ${fmtDate(new Date())}`, alFinalizar: () => enrutar(), textoFin: 'Volver al plan de acción' }));
    } catch (e) { toast(e.message, 'error'); btnPdf.disabled = false; }
  } }, '📄 Generar PDF para el tablero');
  return h('div', {},
    h('h1', {}, 'Plan de acciones 5S'),
    h('div', { class: 'acciones-fila' }, h('button', { onclick: () => pintar(tabsSup('acciones'), formAccion(null, acciones, datalist)) }, '+ Nueva acción'), btnPdf),
    h('label', {}, 'Mostrar'), selFiltro, h('div', { style: { height: '10px' } }), lista);
}
let sessionFiltro = 'abiertas';

function formAccion(a, acciones, datalist) {
  const nuevo = !a;
  const d = a ? { ...a } : { item: Math.max(0, ...acciones.map(x => Number(x.item) || 0)) + 1, fechaApertura: todayISO(), problema: '', solucion: '', quien: '', fechaObjetivo: '', st: 'Abierta', zona: '' };
  const campo = (k, tipo = 'text', extra = {}) => h('input', { type: tipo, value: d[k] ?? '', oninput: e => { d[k] = tipo === 'number' ? Number(e.target.value) : e.target.value; }, ...extra });
  const err = h('div', { class: 'error' });
  return h('div', { class: 'card' },
    datalist,
    h('h2', {}, nuevo ? 'Nueva acción' : `Acción ${d.item}`),
    h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'ITEM'), campo('item', 'number')), h('div', {}, h('label', {}, 'Zona'),
      h('select', { onchange: e => { d.zona = e.target.value ? Number(e.target.value) : ''; } }, h('option', { value: '' }, '—'), ZONAS.map(z => h('option', { value: z.id, selected: Number(d.zona) === z.id }, `Zona ${z.id}`))))),
    h('label', {}, 'Problema *'), h('textarea', { rows: 2, value: d.problema, oninput: e => { d.problema = e.target.value; } }),
    h('label', {}, 'Solución'), h('textarea', { rows: 2, value: d.solucion, oninput: e => { d.solucion = e.target.value; } }),
    h('label', {}, 'Quién'), campo('quien', 'text', { list: 'dl-quien' }),
    h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'Fecha de apertura'), campo('fechaApertura', 'date')), h('div', {}, h('label', {}, 'Fecha objetivo'), campo('fechaObjetivo', 'date'))),
    h('label', {}, 'ST (estado)'), h('select', { onchange: e => { d.st = e.target.value; } }, ['Abierta', 'En curso', 'Cerrada'].map(s => h('option', { selected: d.st === s }, s))),
    h('div', { class: 'acciones-fila' },
      h('button', { class: 'btn-verde', onclick: async () => {
        if (!d.problema.trim()) return err.textContent = 'El problema es obligatorio.';
        try { await S.db.guardarAccion(d); toast('Acción guardada'); enrutar(); } catch (x) { err.textContent = mensajeError(x); }
      } }, 'Guardar'),
      h('button', { class: 'btn-sec', onclick: () => enrutar() }, 'Cancelar'),
      !nuevo ? h('button', { class: 'btn-rojo', onclick: async () => { if (!confirmar('¿Eliminar esta acción?')) return; await S.db.borrarAccion(d.id); enrutar(); } }, 'Eliminar') : null),
    err);
}

// ------------------------------------------------------------ usuarios
async function vistaUsuarios() {
  const usuarios = (await S.db.listarUsuarios()).sort((a, b) => (a.activo === false) - (b.activo === false) || a.nombre.localeCompare(b.nombre));
  const f = { nombre: h('input'), usuario: h('input', { autocapitalize: 'none' }), pass: h('input', { type: 'text' }), rol: h('select', {}, h('option', { value: 'tecnico' }, 'Técnico'), h('option', { value: 'supervisor' }, 'Supervisor')), telefono: h('input', { type: 'tel' }), email: h('input', { type: 'email' }) };
  const err = h('div', { class: 'error' });
  const btn = h('button', { class: 'btn-verde btn-bloque', onclick: async () => {
    err.textContent = '';
    const usr = f.usuario.value.trim().toLowerCase();
    if (!f.nombre.value.trim()) return err.textContent = 'Nombre obligatorio.';
    if (!usuarioValido(usr)) return err.textContent = 'Usuario: 3-30 caracteres, minúsculas, números, punto o guion, sin espacios.';
    if (f.pass.value.length < 6) return err.textContent = 'Contraseña inicial: mínimo 6 caracteres.';
    btn.disabled = true;
    try {
      await S.db.crearUsuario({ nombre: f.nombre.value.trim(), usuario: usr, pass: f.pass.value, rol: f.rol.value, telefono: f.telefono.value.trim(), email: f.email.value.trim() });
      toast(`Usuario ${usr} creado`); enrutar();
    } catch (x) { err.textContent = mensajeError(x); btn.disabled = false; }
  } }, 'Crear usuario');

  const env = { email: h('input', { type: 'email', value: S.envio.email || '' }), whatsapp: h('input', { type: 'tel', value: S.envio.whatsapp || '', placeholder: '34600111222' }) };
  return h('div', {},
    h('h1', {}, 'Usuarios'),
    h('div', { class: 'scroll-x' }, h('table', { class: 't' },
      h('thead', {}, h('tr', {}, ['Nombre', 'Usuario', 'Rol', 'Estado', ''].map(t => h('th', {}, t)))),
      h('tbody', {}, usuarios.map(u => h('tr', {},
        h('td', {}, u.nombre, u.telefono ? h('div', { class: 'muted' }, u.telefono) : null,
          h('input', { class: 'cod-max', value: u.codigoMaximo || '', placeholder: 'Código Máximo', title: 'Código de usuario en Máximo (ej. AESJALU)', autocapitalize: 'characters',
            onchange: async e => { const v = e.target.value.trim().toUpperCase(); e.target.value = v; try { await S.db.actualizarUsuario(u.uid, { codigoMaximo: v }); PAR.olvidarUsuarios(); toast('Código de Máximo guardado'); } catch (x) { toast(mensajeError(x), 'error'); } } })),
        h('td', {}, u.usuario),
        h('td', {}, h('select', { disabled: u.uid === S.user.uid, onchange: async e => { await S.db.actualizarUsuario(u.uid, { rol: e.target.value }); toast('Rol actualizado'); } },
          h('option', { value: 'tecnico', selected: u.rol === 'tecnico' }, 'Técnico'), h('option', { value: 'supervisor', selected: u.rol === 'supervisor' }, 'Supervisor'))),
        h('td', {}, h('span', { class: 'etq ' + (u.activo === false ? 'mal' : 'ok') }, u.activo === false ? 'Inactivo' : 'Activo')),
        h('td', {}, u.uid === S.user.uid ? h('span', { class: 'muted' }, '(usted)') : h('button', { class: 'btn-sec btn-peq', onclick: async () => {
          if (!confirmar(`¿${u.activo === false ? 'Activar' : 'Desactivar'} a ${u.nombre}?`)) return;
          await S.db.actualizarUsuario(u.uid, { activo: u.activo === false }); enrutar();
        } }, u.activo === false ? 'Activar' : 'Desactivar'))))))),
    h('div', { class: 'card', style: { marginTop: '12px' } },
      h('h3', {}, 'Añadir técnico o supervisor'),
      h('label', {}, 'Nombre y apellidos *'), f.nombre,
      h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'Usuario *'), f.usuario), h('div', {}, h('label', {}, 'Contraseña inicial *'), f.pass)),
      h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'Rol'), f.rol), h('div', {}, h('label', {}, 'Teléfono'), f.telefono)),
      h('label', {}, 'Correo (opcional, informativo)'), f.email,
      btn, err,
      h('p', { class: 'muted' }, 'Entregue al usuario su nombre de usuario y contraseña inicial; puede cambiarla en "Más → Mi cuenta". El código de Máximo (ej. AESJALU) enlaza al técnico con el plan publicado desde la Excel. Si olvida la contraseña: ver GUIA.md, apartado "Contraseña olvidada".')),
    h('div', { class: 'card' },
      h('h3', {}, 'Destino de los envíos'),
      h('p', { class: 'muted' }, 'Se usan en los botones "WhatsApp al supervisor" y "Correo al supervisor" de la pantalla de envío.'),
      h('label', {}, 'Correo del supervisor'), env.email,
      h('label', {}, 'WhatsApp del supervisor (con prefijo país, solo números)'), env.whatsapp,
      h('button', { class: 'btn-bloque', onclick: async () => {
        const d = { email: env.email.value.trim(), whatsapp: env.whatsapp.value.replace(/\D/g, '') };
        try { await S.db.guardarConfig(d); S.envio = { ...S.envio, ...d }; toast('Guardado'); } catch (x) { toast(mensajeError(x), 'error'); }
      } }, 'Guardar')));
}

iniciar();
