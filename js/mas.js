// =====================================================================
//  Apartado "Más": Ayuda (con recorrido guiado), Apariencia, Mi cuenta,
//  Usuarios (solo supervisor), Sincronización, Idioma y Soporte.
//  El correo de soporte NO va en el código: lo configura un supervisor
//  en Más → Soporte (se guarda en config/envio.soporteCorreo).
// =====================================================================
import { h, toast, fmtDateTime } from './utils.js?v=1.0.9';
import { idioma, setIdioma, IDIOMAS, tema, setTema, TEMAS, tr } from './i18n.js?v=1.0.9';

const SOPORTE = { anio: 2026, dev: 'Rodrigo Souza' };
const DOCS = [
  { f: 'docs/Manual_usuario.pdf', t: 'Manual de usuario (PDF)', sup: false },
  { f: 'docs/Guia_rapida.pdf', t: 'Guía rápida (PDF)', sup: false },
  { f: 'docs/Manual_tecnico.pdf', t: 'Manual técnico (PDF)', sup: true },
];

export function crearModuloMas(ctx) {
  const { S, navegar, esSup, SOL, PAR, APP_VERSION, vistaCuenta, vistaUsuarios } = ctx;
  const tile = (href, ic, tit, txt, color) => h('a', { class: 'tile', href, style: { borderTopColor: color } },
    h('div', { class: 'tile-ic' }, ic), h('div', { class: 'tile-t' }, tit), h('div', { class: 'tile-d' }, txt));
  const migas = titulo => h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: '#/mas' }, '◀ Más'), h('span', { class: 'migas-t' }, titulo));
  const enlacesDocs = () => h('div', { class: 'acciones-fila' }, DOCS.filter(d => !d.sup || esSup()).map(d => h('a', { class: 'btn btn-sec', href: d.f, target: '_blank', rel: 'noopener' }, '📄 ' + d.t)));

  async function vista(sec) {
    switch (sec) {
      case 'ayuda': return vistaAyuda();
      case 'apariencia': return vistaApariencia();
      case 'cuenta': return h('div', {}, migas(''), await vistaCuenta());
      case 'usuarios': return esSup() ? h('div', {}, migas(''), await vistaUsuarios()) : portada();
      case 'sincro': return vistaSincro();
      case 'idioma': return vistaIdioma();
      case 'soporte': return vistaSoporte();
      default: return portada();
    }
  }

  function portada() {
    return h('div', {},
      h('h1', {}, 'Más'),
      h('p', { class: 'sub' }, 'Ayuda, preferencias, cuenta y soporte'),
      h('div', { class: 'tiles' },
        tile('#/mas/ayuda', '❓', 'Ayuda', 'Cómo moverse por la app, con recorrido guiado', '#00C46B'),
        tile('#/mas/apariencia', '🌓', 'Apariencia', 'Modo claro, oscuro o automático', '#002C5F'),
        tile('#/mas/cuenta', '👤', 'Mi cuenta', 'Contraseña, seguridad y cierre de sesión', '#2494A2'),
        esSup() ? tile('#/mas/usuarios', '👥', 'Usuarios', 'Altas, roles y bajas de técnicos y supervisores', '#4D4F53') : null,
        tile('#/mas/sincro', '🔄', 'Sincronización', 'Estado de los datos y de la Excel; actualizar ahora', '#FFDC41'),
        tile('#/mas/idioma', '🌐', 'Idioma', 'Español / English', '#ADAFAF'),
        tile('#/mas/soporte', '🛟', 'Soporte', 'Versión, contacto e información de la app', '#F53F5B')));
  }

  // ------------------------------------------------------------ apariencia / idioma
  function opciones(lista, actual, alElegir) {
    return h('div', { class: 'opciones' }, lista.map(o => h('button', { type: 'button', class: 'opcion' + (o.k === actual ? ' sel' : ''), onclick: () => alElegir(o.k) },
      h('span', { class: 'radio' }), o.n)));
  }
  function vistaApariencia() {
    return h('div', {}, migas('Apariencia'),
      h('div', { class: 'card' }, h('h3', {}, 'Modo de apariencia'),
        h('p', { class: 'muted' }, 'Se guarda en este dispositivo. Por defecto: claro.'),
        opciones(TEMAS, tema(), k => { setTema(k); toast('Apariencia aplicada'); ctx.enrutar(); })));
  }
  function vistaIdioma() {
    return h('div', {}, migas('Idioma'),
      h('div', { class: 'card' }, h('h3', {}, 'Idioma de la aplicación'),
        h('p', { class: 'muted' }, 'Cambia los textos de la app y de los PDF que se generen. Los datos guardados (listas de la Excel, estados) no cambian. Se guarda en este dispositivo.'),
        h('div', { class: 'no-tr' }, opciones(IDIOMAS, idioma(), k => { if (k === idioma()) return; setIdioma(k); location.reload(); }))));
  }

  // ------------------------------------------------------------ sincronización
  async function vistaSincro() {
    const cont = h('div', {});
    const pintarS = async () => {
      let L = {}; try { L = await SOL.listas(); } catch { }
      let n = null; try { if (esSup()) n = await SOL.contar(); } catch { }
      let mias = null; try { mias = (await S.db.solicitudesUsuario(S.user.usuario)).filter(x => x.estado === 'pendiente').length; } catch { }
      cont.replaceChildren(
        h('div', { class: 'card' }, h('h3', {}, 'Estado'),
          h('table', { class: 't' }, h('tbody', {},
            h('tr', {}, h('td', {}, 'Conexión'), h('td', {}, navigator.onLine ? h('span', { class: 'etq ok' }, 'En línea') : h('span', { class: 'etq mal' }, 'Sin conexión'))),
            h('tr', {}, h('td', {}, 'Datos de la app actualizados'), h('td', {}, S.ultimaSync ? fmtDateTime(S.ultimaSync) : 'al iniciar sesión')),
            h('tr', {}, h('td', {}, 'Listas publicadas desde la Excel'), h('td', {}, L.actualizado ? `${L.actualizado}${L.actualizadoPor ? ' · ' + L.actualizadoPor : ''}` : 'Sin publicar (se usan las listas incluidas en la app)')),
            mias !== null ? h('tr', {}, h('td', {}, 'Mis solicitudes pendientes de validar'), h('td', {}, String(mias))) : null,
            n ? h('tr', {}, h('td', {}, 'Solicitudes por validar (todas)'), h('td', {}, String(n.pendiente || 0))) : null,
            n ? h('tr', {}, h('td', {}, 'Validadas esperando a la Excel'), h('td', {}, n.validada ? h('b', { class: 'txt-aviso' }, String(n.validada)) : '0')) : null))),
        h('button', { class: 'btn-verde btn-bloque', onclick: async e => {
          e.target.disabled = true;
          try {
            await SOL.recargarListas();
            S.envio = await S.db.leerConfig().catch(() => S.envio);
            S._usuarios = null;
            S.ultimaSync = new Date().toISOString();
            toast('Datos actualizados');
          } catch (x) { toast(String(x.message || x), 'error'); }
          pintarS();
        } }, '🔄 Actualizar datos ahora'),
        h('div', { class: 'card' }, h('h3', {}, 'Sincronización con la Excel de solicitudes'),
          h('p', {}, 'La Excel solo se puede ejecutar en un PC con la Excel abierta, por eso la sincronización con ella se hace desde la propia Excel (hoja INICIO), con la clave de COMPRAS o MASTER:'),
          h('ul', {},
            h('li', {}, h('b', {}, 'IMPORTAR DESDE APP'), ': registra en la Excel las solicitudes validadas.'),
            h('li', {}, h('b', {}, 'SINCRONIZAR ESTADOS APP'), ': envía a la app el estado, plazo y entrega.'),
            h('li', {}, h('b', {}, 'PUBLICAR LISTAS EN APP'), ': actualiza centros de coste, unidades, equipos y proveedores.')),
          esSup() && n?.validada ? h('div', { class: 'aviso aviso-aviso' }, `Hay ${n.validada} solicitud(es) validada(s) esperando: abra la Excel y pulse IMPORTAR DESDE APP.`) : null),
        esSup() ? h('div', { class: 'card' }, h('h3', {}, 'Mantenimiento de fotos'),
          h('p', { class: 'muted' }, 'Borra las fotos de solicitudes ya gestionadas hace más de 90 días (el plan gratuito de Firebase tiene 1 GB). Recomendado cada trimestre.'),
          h('button', { class: 'btn-sec', onclick: async e => { e.target.disabled = true; try { await SOL.borrarFotosAntiguas(); } finally { e.target.disabled = false; } } }, 'Borrar fotos antiguas')) : null,
        esSup() ? h('div', { class: 'card' }, h('h3', {}, 'Partes de turno antiguos'),
          h('p', { class: 'muted' }, 'Los partes se conservan 90 días en la app; el registro oficial es el PDF firmado. Recomendado cada mes.'),
          h('button', { class: 'btn-sec', onclick: async e => { e.target.disabled = true; try { await PAR.borrarAntiguos(); } finally { e.target.disabled = false; } } }, 'Borrar partes de más de 90 días')) : null);
    };
    await pintarS();
    return h('div', {}, migas('Sincronización'), cont);
  }

  // ------------------------------------------------------------ soporte
  function infoTecnica() {
    const ua = navigator.userAgent;
    const nav = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : 'Otro';
    const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : 'Otro';
    return [
      ['Aplicación', 'Quant Maintenance - Toledo'], ['Versión', APP_VERSION],
      ['Usuario', `${S.user.nombre} (${S.user.usuario}) · ${esSup() ? 'Supervisor' : 'Técnico'}`],
      ['Dispositivo', `${so} · ${nav}${window.matchMedia?.('(display-mode: standalone)').matches ? ' · app instalada' : ''}`],
      ['Idioma / apariencia', `${idioma()} / ${tema()}`], ['Conexión', navigator.onLine ? 'En línea' : 'Sin conexión'],
      ['Modo', S.db.modo === 'demo' ? 'Demostración' : 'Firebase'], ['Fecha', fmtDateTime(new Date())],
    ];
  }
  function vistaSoporte() {
    const info = infoTecnica();
    const texto = info.map(([k, v]) => `${tr(k)}: ${tr(v)}`).join('\n');
    const correo = (S.envio && S.envio.soporteCorreo) || '';
    const asunto = `Soporte Quant Maintenance - Toledo v${APP_VERSION}`;
    const cuerpo = `${tr('Describa el problema o la consulta:')}\n\n\n${tr('Pasos para reproducirlo:')}\n1.\n2.\n\n----\n${texto}`;
    const enlaceCorreo = correo ? 'mailto:' + correo + '?subject=' + encodeURIComponent(asunto) + '&body=' + encodeURIComponent(cuerpo) : null;

    let cfg = null;
    if (esSup()) {
      const inp = h('input', { type: 'email', value: correo, placeholder: 'correo de soporte' });
      cfg = h('div', { class: 'card' }, h('h3', {}, 'Correo de soporte (solo supervisores)'),
        h('p', { class: 'muted' }, 'Dirección que verán todos los usuarios en este apartado.'),
        h('div', { class: 'acciones-fila' }, inp,
          h('button', { class: 'btn-verde', onclick: async () => {
            const v = inp.value.trim();
            if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return toast('Correo no válido', 'error');
            try { await S.db.guardarConfig({ soporteCorreo: v }); S.envio = { ...S.envio, soporteCorreo: v }; toast('Guardado'); ctx.enrutar(); }
            catch (x) { toast(String(x.message || x), 'error'); }
          } }, 'Guardar')));
    }

    return h('div', {}, migas('Soporte'),
      h('div', { class: 'card soporte-cab' },
        h('img', { src: 'img/quant-logo-hd.png', alt: 'Quant', class: 'logo-soporte' }),
        h('h2', {}, 'Quant Maintenance - Toledo'),
        h('table', { class: 't' }, h('tbody', {},
          h('tr', {}, h('td', {}, 'Versión'), h('td', {}, h('b', {}, APP_VERSION))),
          h('tr', {}, h('td', {}, 'Año de creación'), h('td', {}, String(SOPORTE.anio))),
          h('tr', {}, h('td', {}, 'Desarrollador'), h('td', {}, SOPORTE.dev)),
          h('tr', {}, h('td', {}, 'Contacto'), h('td', {}, correo ? h('a', { href: 'mailto:' + correo }, correo) : h('span', { class: 'muted' }, 'Sin configurar (un supervisor puede indicarlo abajo)'))),
          h('tr', {}, h('td', {}, 'Plataforma'), h('td', {}, 'Aplicación web instalable (PWA) · GitHub Pages · Firebase'))))),
      h('div', { class: 'card' }, h('h3', {}, 'Pedir ayuda o informar de un problema'),
        h('ol', {}, h('li', {}, 'Haga una captura de pantalla del mensaje o de la pantalla.'),
          h('li', {}, 'Pulse "Contactar con soporte": se abre un correo con la información técnica ya incluida.'),
          h('li', {}, 'Describa qué estaba haciendo y adjunte la captura.')),
        h('div', { class: 'acciones-fila' },
          enlaceCorreo ? h('a', { class: 'btn btn-verde', href: enlaceCorreo }, '✉ Contactar con soporte') : null,
          h('button', { class: 'btn-sec', onclick: async () => { try { await navigator.clipboard.writeText(texto); toast('Información copiada'); } catch { toast('No se pudo copiar', 'error'); } } }, '📋 Copiar información técnica'))),
      cfg,
      h('div', { class: 'card' }, h('h3', {}, 'Información técnica de este dispositivo'),
        h('table', { class: 't' }, h('tbody', {}, info.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, v)))))),
      DOCS.length ? h('div', { class: 'card' }, h('h3', {}, 'Documentación'), enlacesDocs()) : null,
      h('div', { class: 'card' }, h('h3', {}, 'Datos y privacidad'),
        h('ul', {},
          h('li', {}, 'El contenido de los RCA solo está en el móvil mientras se rellena y en el PDF enviado.'),
          h('li', {}, 'En la base de datos se guardan: usuarios, registro mínimo de RCA, solicitudes de material con sus fotos, partes de turno y el plan publicado desde la Excel.'),
          h('li', {}, 'Por seguridad, la contraseña se pide de nuevo cada 30 días en cada dispositivo.'))));
  }

  // ------------------------------------------------------------ ayuda
  const TEMAS_AYUDA = [
    { t: 'Moverse por la app', sup: false, p: [
      'Abajo hay dos botones: Inicio (los apartados de trabajo) y Más (ayuda, preferencias, cuenta y soporte).',
      'En la portada, toque una tarjeta para entrar en un apartado. El número rojo indica tareas pendientes.',
      'El logo de Quant (arriba a la izquierda) vuelve siempre a Inicio. Su nombre (arriba a la derecha) abre Mi cuenta.',
      'Los botones "◀" de la parte superior vuelven a la pantalla anterior.',
      'Lo que rellena no se pierde al cambiar de pantalla: se guarda en el móvil hasta Finalizar o Cancelar (máximo 12 horas).'] },
    { t: 'Registro diario · check lists', sup: false, p: [
      'Inicio → Registro diario → elija Check list diario BACTOFUGADORA o Check list SOPLANTE.',
      'Bactofugadora: fecha, hora, horas de trabajo del contador, nivel y aspecto del aceite. Si algo no está OK, escriba observaciones. Pulse Guardar.',
      'Soplante: se ve la hoja de la semana como la de papel. "+ Nueva lectura": soplante, horas, ruido, temperaturas, presiones e inspección visual. Pulse Guardar lectura.',
      'Puede corregir o borrar sus registros tocándolos, mientras el supervisor no los haya importado en la Excel ("En la Excel").'] },
    { t: 'RCA · análisis de causa raíz', sup: false, p: [
      'Indique inicio y fin del paro: la app propone RCA (desde 2 h) o RCA+ (desde 8 h).',
      'Defina el problema como un objeto + un defecto, pregunte "¿por qué?" varias veces y proponga acciones con responsable y fecha.',
      'Use 💡 Ayuda y 🧭 Preguntas de orientación en cada paso. "Exportar PDF y enviar" genera el informe.'] },
    { t: 'Material', sup: false, p: [
      'Inicio → Material → "+ Nueva solicitud". Si aún no tiene OT, marque "Aún no tengo OT".',
      'Puede pedir varios materiales con hasta 3 fotos cada uno. En "Mis solicitudes" las ve todas (Ver) y puede anular las pendientes.',
      'Rechazadas y anuladas se ven 15 días; entregadas, 7 días. 🔎 Historial / buscar muestra todas: abra una y pulse "Re-solicitar" para volver a pedirla.'] },
    { t: 'Parte de turno', sup: false, p: [
      'Inicio → Parte de turno: abra el parte de hoy (lo planifica el supervisor) o cree uno con "+ Nuevo parte" (fecha y turno).',
      'Marque los 5 puntos de seguridad antes de empezar. En cada trabajo anote hora de inicio y fin, estado (F, N, P, S), tiempo de parada si hubo paro y comentarios.',
      'Añada averías u OT nuevas con "+ Trabajo no planificado" o desde el plan de la semana. Se guarda solo.',
      'Al terminar: "PDF para imprimir y firmar", imprímalo, pida la firma de los responsables de zona y "Entregar parte".'] },
    { t: 'Enviar un PDF', sup: false, p: [
      '"Enviar PDF" abre el menú del móvil para elegir WhatsApp o correo. "Finalizar" borra los datos: compruebe antes el envío.',
      'En un PC sin el botón "Enviar PDF", use "Descargar PDF" y adjúntelo.'] },
    { t: 'Supervisor', sup: true, p: [
      'Inicio → Supervisor: Solicitudes de los técnicos, RCA, Planificar Partes y Cierre de semana.',
      'Solicitudes de los técnicos: los botones de arriba filtran por estado (Por validar, Validadas, En la Excel, Entregadas, Rechazadas, Anuladas, Todas) y el buscador encuentra cualquier solicitud. Revise, complete la OT real y el centro de coste, y Valide o Rechace.',
      'Usuarios está en Más → Usuarios. Ponga a cada técnico su código de Máximo (ej. AESJALU) para enlazarlo con el plan.'] },
    { t: 'Planificar Partes y cierre de semana', sup: true, p: [
      'Supervisor → Planificar Partes: elija el día, pulse "+ Planificar parte" en cada técnico (turno) y añada trabajos fijos, libres o del plan de la semana. "Copiar pendientes de ayer" pasa lo que quedó sin finalizar.',
      'Supervisor → Cierre de semana: plan publicado desde la Excel "Seguimiento Programación - TOLEDO" frente a los partes. "F en parte, sin cerrar en Máximo" son las OT que hay que cerrar en Máximo antes de cerrar la semana.',
      'En una OT pendiente, "👷 Asignar a un técnico": elija técnico, fecha y turno. La OT se añade a su parte (si no existe, se crea como planificado) y el técnico la ve en Parte de turno.',
      'Los datos de Máximo llegan cuando en la Excel se pulsa 2 · IMPORTAR COMPLETADAS y 4 · PUBLICAR EN APP.'] },
    { t: 'Más', sup: false, p: [
      'Apariencia: claro, oscuro o automático. Idioma: español o inglés.',
      'Sincronización: estado de los datos y botón "Actualizar datos ahora". Soporte: versión y contacto.',
      'Mi cuenta: cambiar contraseña y cerrar sesión. La contraseña se pide de nuevo cada 30 días.'] },
  ];
  function vistaAyuda() {
    return h('div', {}, migas('Ayuda'),
      h('div', { class: 'card' }, h('h3', {}, 'Recorrido guiado'),
        h('p', { class: 'muted' }, 'Le enseña, pantalla a pantalla, dónde está cada cosa. Dura un minuto.'),
        h('button', { class: 'btn-verde btn-bloque', onclick: () => iniciarRecorrido() }, '▶ Iniciar recorrido guiado')),
      h('h2', {}, 'Temas de ayuda'),
      TEMAS_AYUDA.filter(x => !x.sup || esSup()).map((x, i) => h('details', { class: 'card ayuda-tema', open: i === 0 },
        h('summary', {}, x.t), h('ul', {}, x.p.map(p => h('li', {}, p))))),
      DOCS.length ? h('div', { class: 'card' }, h('h3', {}, 'Manuales'), enlacesDocs()) : null);
  }

  // ------------------------------------------------------------ recorrido guiado
  function pasosRecorrido() {
    const p = [
      { r: '#/inicio', s: '.tiles', t: 'Portada', x: 'Aquí están los apartados de trabajo. Toque una tarjeta para entrar.' },
      { r: '#/inicio', s: '.tile[href="#/registro"]', t: 'Registro diario', x: 'Check list de la Bactofugadora y de la Soplante. El supervisor los importa en su Excel.' },
      { r: '#/inicio', s: '.tile[href="#/rca"]', t: 'RCA', x: 'Análisis de causa raíz de un paro, guiado paso a paso.' },
      { r: '#/inicio', s: '.tile[href="#/material"]', t: 'Material', x: 'Pida material con fotos, aunque todavía no tenga OT.' },
      { r: '#/inicio', s: '.tile[href="#/parte"]', t: 'Parte de turno', x: 'Registre los trabajos del turno y genere el PDF para firmar.' },
    ];
    if (esSup()) p.push(
      { r: '#/inicio', s: '.tile[href="#/sup"]', t: 'Supervisor', x: 'Su portada de supervisor. El número indica solicitudes por validar.' },
      { r: '#/sup', s: '.tiles', t: 'Portada del supervisor', x: 'Solicitudes, RCA, Planificar Partes y Cierre de semana.' });
    p.push(
      { r: '#/inicio', s: '#nav a[data-r="#/inicio"]', t: 'Inicio', x: 'Vuelve a la portada desde cualquier pantalla.' },
      { r: '#/inicio', s: '#nav a[data-r="#/mas"]', t: 'Más', x: 'Ayuda, apariencia, cuenta, sincronización, idioma y soporte.' },
      { r: '#/mas', s: '.tiles', t: 'Más', x: 'Toque una tarjeta para abrir cada opción.' },
      { r: '#/mas', s: '.tile[href="#/mas/ayuda"]', t: 'Ayuda', x: 'Vuelva aquí cuando quiera para repetir este recorrido o leer los temas de ayuda.' },
      { r: '#/mas', s: '.user-link', t: 'Su nombre', x: 'Acceso rápido a Mi cuenta (contraseña y cierre de sesión).' },
      { r: '#/inicio', s: '.tiles', t: '¡Listo!', x: 'Ya puede empezar. El recorrido está siempre en Más → Ayuda.' });
    return p;
  }
  async function esperar(sel, ms = 4000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const e = document.querySelector(sel); if (e && e.getBoundingClientRect().width) return e; await new Promise(r => setTimeout(r, 80)); }
    return null;
  }
  function iniciarRecorrido() {
    try { localStorage.setItem('qmt_tour_' + S.user.usuario, '1'); } catch { }
    const pasos = pasosRecorrido();
    let i = 0, objetivo = null;
    const capa = h('div', { class: 'tour-capa' });
    const hueco = h('div', { class: 'tour-hueco' });
    const caja = h('div', { class: 'tour-caja', role: 'dialog' });
    document.body.append(capa, hueco, caja);
    function colocar() {
      if (!objetivo) return;
      const r = objetivo.getBoundingClientRect(), m = 6;
      Object.assign(hueco.style, { top: `${r.top - m}px`, left: `${r.left - m}px`, width: `${r.width + 2 * m}px`, height: `${r.height + 2 * m}px` });
      const abajo = r.bottom + 12 + caja.offsetHeight < window.innerHeight;
      caja.style.top = abajo ? `${r.bottom + 12}px` : `${Math.max(8, r.top - caja.offsetHeight - 12)}px`;
    }
    const fin = () => { capa.remove(); hueco.remove(); caja.remove(); window.removeEventListener('resize', colocar); window.removeEventListener('scroll', colocar, true); };
    async function mostrar() {
      const p = pasos[i];
      if (location.hash !== p.r) navegar(p.r);
      objetivo = await esperar(p.s);
      if (!document.body.contains(caja)) return;
      if (!objetivo) { if (i < pasos.length - 1) { i++; return mostrar(); } return fin(); }
      objetivo.scrollIntoView({ block: 'center', behavior: 'instant' });
      caja.replaceChildren(
        h('div', { class: 'tour-n' }, `${i + 1} / ${pasos.length}`),
        h('h3', {}, p.t), h('p', {}, p.x),
        h('div', { class: 'tour-btns' },
          h('button', { class: 'btn-sec btn-peq', onclick: fin }, 'Salir'),
          i > 0 ? h('button', { class: 'btn-sec btn-peq', onclick: () => { i--; mostrar(); } }, '◀ Anterior') : null,
          h('button', { class: 'btn-peq', onclick: () => { if (i < pasos.length - 1) { i++; mostrar(); } else { fin(); navegar('#/inicio'); } } }, i < pasos.length - 1 ? 'Siguiente ▶' : 'Terminar')));
      requestAnimationFrame(colocar);
    }
    window.addEventListener('resize', colocar);
    window.addEventListener('scroll', colocar, true);
    capa.addEventListener('click', fin);
    mostrar();
  }
  // Aviso en la portada la primera vez que el usuario entra en este dispositivo
  function avisoRecorrido() {
    let visto = true;
    try { visto = !!localStorage.getItem('qmt_tour_' + S.user.usuario); } catch { }
    if (visto) return null;
    const c = h('div', { class: 'card aviso-tour' },
      h('b', {}, '¿Primera vez en la app?'), h('p', { class: 'muted' }, 'Le mostramos en un minuto cómo moverse por ella.'),
      h('div', { class: 'acciones-fila' },
        h('button', { class: 'btn-verde btn-peq', onclick: () => { c.remove(); iniciarRecorrido(); } }, '▶ Ver recorrido'),
        h('button', { class: 'btn-sec btn-peq', onclick: () => { try { localStorage.setItem('qmt_tour_' + S.user.usuario, '1'); } catch { } c.remove(); } }, 'Ahora no')));
    return c;
  }

  return { vista, avisoRecorrido, iniciarRecorrido };
}
