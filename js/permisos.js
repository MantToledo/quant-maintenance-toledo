// =====================================================================
//  Permisos de trabajo TGT: Trabajos en caliente, LOTO, Trabajos en altura
//  y Espacios confinados. El técnico rellena el permiso ANTES de intervenir
//  (PDF de inicio al supervisor) y, al terminar, la parte de finalización
//  (PDF de finalización). El permiso abierto se guarda en Firebase
//  (colección "permisos") para poder cerrarlo desde cualquier móvil.
// =====================================================================
import { h, toast, confirmar, fmtDate, fmtDateTime, pad2, todayISO } from './utils.js?v=1.0.8';
import { guardarDiferido, leerBorrador, borrarBorrador, cancelarDiferido } from './borrador.js?v=1.0.8';
import { PERMISOS, ORDEN_PERMISOS, camposDe, GASES } from './permisos-data.js?v=1.0.8';
import { rellenarPermiso } from './pdf-permisos.js?v=1.0.8';

const rc = (el, ...c) => el.replaceChildren(...c.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
const ahora = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const ESTADOS = { abierto: 'Abierto', cerrado: 'Finalizado', cerrado_turno: 'Cerrado por cambio de turno', borrador: 'Borrador' };
const COLS_SERIE = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'];

let LIB = null;
function cargarPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (!LIB) LIB = new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/pdf-lib.min.js'; s.onload = () => ok(window.PDFLib); s.onerror = () => { LIB = null; mal(new Error('No se pudo cargar lib/pdf-lib.min.js')); }; document.head.append(s); });
  return LIB;
}

export function crearModuloPermisos(ctx) {
  const { S, pintar, navegar, vistaCompartir, mensajeError, esSup, PLANTA } = ctx;
  let R = null;            // permiso en edición
  let modo = 'inicio';     // inicio | fin | turno | ver
  const clave = () => R.id ? `pt:${S.user.usuario}:${R.id}` : `pt:${S.user.usuario}:${R.tipo}`;
  const sucio = () => { guardarDiferido(clave(), () => R); };

  // ----------------------------------------------------------- valores por defecto
  function valorDef(c) {
    switch (c.def) {
      case 'planta': return PLANTA;
      case 'hoy': return todayISO();
      case 'ahora': return ahora();
      case 'empresa': return 'Quant';
      case 'yo': return S.user.nombre;
      case 'solicitante': return R.d.solicitante || R.d.fSol || '';
      case 'responsable': return R.d.responsable || R.d.fResp || '';
      case 'fAut': return R.d.fAut || '';
      default: return undefined;
    }
  }
  function nuevo(tipo) {
    R = { v: 1, tipo, id: null, estado: 'borrador', d: {}, firmas: {}, gasHora: {} };
    for (const c of camposDe(PERMISOS[tipo])) if (c.k && c.def && c.fase === 'i') { const v = valorDef(c); if (v !== undefined) R.d[c.k] = v; }
    return R;
  }

  // ----------------------------------------------------------- reglas de visibilidad / edición
  const visibleSec = s => !s.si || s.si.some(k => R.d[k]);
  const visibleCampo = c => !c.oculto && (!c.si || !!R.d[c.si]);
  function editable(fase) {
    if (modo === 'ver') return false;
    if (modo === 'inicio') return fase === 'i';
    if (modo === 'fin') return fase === 'f' || fase === 'm';
    if (modo === 'turno') return fase === 't' || fase === 'm';
    return false;
  }
  function seccionesModo(def) {
    return def.secciones.filter(s => {
      if (!visibleSec(s)) return false;
      if (s.fase === 'i') return true;
      if (s.fase === 'm') return modo !== 'inicio' || R.estado !== 'borrador';
      if (s.fase === 'f') return modo === 'fin' || (modo === 'ver' && R.estado === 'cerrado');
      if (s.fase === 't') return modo === 'turno' || (modo === 'ver' && R.estado === 'cerrado_turno');
      return true;
    });
  }

  // ----------------------------------------------------------- firma manuscrita
  function padFirma(titulo, alGuardar) {
    const cv = h('canvas', { class: 'firma-cv', width: 600, height: 220 });
    const ctx2 = cv.getContext('2d');
    ctx2.lineWidth = 3.2; ctx2.lineCap = 'round'; ctx2.lineJoin = 'round'; ctx2.strokeStyle = '#0D1F5C';
    let dib = false, hay = false, ult = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', e => { dib = true; ult = pos(e); cv.setPointerCapture(e.pointerId); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { if (!dib) return; const p = pos(e); ctx2.beginPath(); ctx2.moveTo(...ult); ctx2.lineTo(...p); ctx2.stroke(); ult = p; hay = true; e.preventDefault(); });
    const fin = () => { dib = false; };
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    const cerrar = () => fondo.remove();
    const fondo = h('div', { class: 'modal-fondo' }, h('div', { class: 'modal firma-modal' },
      h('h3', {}, titulo), h('p', { class: 'muted' }, 'Firme con el dedo dentro del recuadro.'), cv,
      h('div', { class: 'acciones-fila' },
        h('button', { type: 'button', class: 'btn-sec', onclick: () => { ctx2.clearRect(0, 0, cv.width, cv.height); hay = false; } }, 'Borrar'),
        h('button', { type: 'button', class: 'btn-sec', onclick: cerrar }, 'Cancelar'),
        h('button', { type: 'button', class: 'btn-verde', onclick: () => { if (!hay) return toast('Firme dentro del recuadro', 'error'); alGuardar(recortar(cv)); cerrar(); } }, 'Guardar firma'))));
    document.body.append(fondo);
  }
  // Recorta el lienzo al trazo y lo reduce (PNG pequeño para Firebase y el PDF)
  function recortar(cv) {
    const { width: W, height: H } = cv, px = cv.getContext('2d').getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const m = 6; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W, x1 + m); y1 = Math.min(H, y1 + m);
    const k = Math.min(1, 300 / (x1 - x0));
    const o = document.createElement('canvas'); o.width = Math.max(1, Math.round((x1 - x0) * k)); o.height = Math.max(1, Math.round((y1 - y0) * k));
    o.getContext('2d').drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }

  // ----------------------------------------------------------- campos
  function campo(c, onCambio) {
    const ed = editable(c.fase);
    const v = R.d[c.k];
    const set = val => { R.d[c.k] = val; sucio(); onCambio?.(c); };
    const etq = (txt = c.l) => txt ? h('label', {}, txt, c.req || c.obligatorio ? ' *' : '') : null;
    switch (c.tipo) {
      case 'info': return h('p', { class: 'pt-info' }, c.l);
      case 'aviso': return h('p', { class: 'pt-aviso' }, c.l);
      case 'sub': return h('div', { class: 'pt-sub' }, c.l);
      case 'txt': case 'fecha': case 'hora': case 'area': {
        const attrs = { value: v ?? '', disabled: !ed, oninput: e => set(e.target.value) };
        const el = c.tipo === 'area' ? h('textarea', { rows: 3, ...attrs })
          : h('input', { type: c.tipo === 'fecha' ? 'date' : c.tipo === 'hora' ? 'time' : 'text', ...attrs });
        return h('div', { class: 'campo' }, etq(), el);
      }
      case 'chk': {
        const b = h('button', { type: 'button', class: 'pt-chk' + (v ? ' sel' : ''), disabled: !ed, onclick: () => { set(!R.d[c.k]); b.classList.toggle('sel', !!R.d[c.k]); b.firstChild.textContent = R.d[c.k] ? '☒' : '☐'; } },
          h('span', { class: 'pt-box' }, v ? '☒' : '☐'), h('span', {}, c.l, c.obligatorio ? ' *' : ''));
        return b;
      }
      case 'chktxt':
        return h('div', { class: 'campo' }, h('label', {}, '☐ ', c.l, c.req ? ' *' : ''),
          h('input', { type: 'text', value: v ?? '', disabled: !ed, placeholder: 'Nombre y referencia', oninput: e => set(e.target.value) }));
      case 'sn': case 'snna': {
        const ops = c.tipo === 'snna' ? [['si', 'SÍ', 'sel-ok'], ['no', 'NO', 'sel-nok'], ['na', 'NA', 'sel-na']] : [['si', 'SÍ', 'sel-ok'], ['no', 'NO', 'sel-nok']];
        if (c.na) ops.push(['na', 'No procede', 'sel-na']);
        const val = c.na && R.d[c.na] ? 'na' : v;
        const seg = h('div', { class: 'seg' }, ops.map(([k, t, cl]) => h('button', { type: 'button', disabled: !ed, class: val === k ? cl : '', onclick: () => {
          if (c.na) { R.d[c.na] = k === 'na'; set(k === 'na' ? '' : k); } else set(R.d[c.k] === k ? '' : k);
          [...seg.children].forEach((b, i) => b.className = (c.na && R.d[c.na] ? 'na' : R.d[c.k]) === ops[i][0] ? ops[i][2] : '');
        } }, t)));
        return h('div', { class: 'campo pt-sn' }, etq(), c.nota ? h('div', { class: 'hint' }, c.nota) : null, seg);
      }
      case 'firma': case 'firmaDni': case 'firmaSola': {
        const mini = h('div', { class: 'pt-firma-img' });
        const pintarMini = () => rc(mini, R.firmas[c.k] ? h('img', { src: R.firmas[c.k], alt: 'firma' }) : h('span', { class: 'muted' }, 'Sin firma'));
        pintarMini();
        const nombre = c.tipo === 'firmaSola' ? null : h('input', { type: 'text', value: v ?? '', disabled: !ed,
          placeholder: c.tipo === 'firmaDni' ? 'DNI/NIE' : 'Nombre y apellidos', oninput: e => set(e.target.value) });
        const bF = ed ? h('button', { type: 'button', class: 'btn-sec btn-peq' }) : null;
        const bX = ed ? h('button', { type: 'button', class: 'btn-sec btn-peq', title: 'Quitar firma' }, '×') : null;
        const pintarB = () => { if (!ed) return; bF.textContent = R.firmas[c.k] ? '✍ Repetir firma' : '✍ Firmar'; bX.classList.toggle('hidden', !R.firmas[c.k]); };
        if (ed) {
          bF.onclick = () => padFirma(c.l, img => { R.firmas[c.k] = img; sucio(); pintarMini(); pintarB(); });
          bX.onclick = () => { delete R.firmas[c.k]; sucio(); pintarMini(); pintarB(); };
          pintarB();
        }
        return h('div', { class: 'campo pt-firma' }, etq(c.tipo === 'firmaSola' ? 'Firma' : c.l), nombre, h('div', { class: 'fila' }, mini, bF, bX));
      }
      case 'gas': return tablaGas(['h0'], ed);
      case 'gasSerie': return tablaGas(COLS_SERIE, editable('m'));
    }
    return null;
  }
  // Mediciones de gases: una columna por medición (HORA 0 = previo acceso; Nº1…Nº8 durante el trabajo)
  function tablaGas(cols, ed) {
    const def = PERMISOS[R.tipo];
    const caja = h('div', {});
    let actual = cols.length === 1 ? cols[0] : (cols.find(k => !GASES.some(([g]) => R.d[`g_${k}_${g}`])) || cols[cols.length - 1]);
    const nombre = k => k === 'h0' ? 'HORA 0' : 'Nº' + k.slice(1);
    const pint = () => rc(caja,
      cols.length > 1 ? h('div', { class: 'chips' }, cols.map(k => h('button', { type: 'button', class: 'chip' + (k === actual ? ' sel' : '') + (GASES.some(([g]) => R.d[`g_${k}_${g}`]) ? ' hecho' : ''), onclick: () => { actual = k; pint(); } }, nombre(k)))) : null,
      h('div', { class: 'campo' }, h('label', {}, `Hora de la medición ${nombre(actual)}`, actual === 'h0' ? ' *' : ''),
        h('input', { type: 'time', value: R.gasHora[actual] || '', disabled: !ed, oninput: e => { R.gasHora[actual] = e.target.value; sucio(); } })),
      h('table', { class: 't pt-gas' }, h('thead', {}, h('tr', {}, h('th', {}, 'Agente'), h('th', {}, nombre(actual)), h('th', {}, 'Límite permisible'))),
        h('tbody', {}, GASES.map(([g, l, lim]) => h('tr', {}, h('td', {}, l, actual === 'h0' && ['o2', 'lel', 'co', 'h2s'].includes(g) ? ' *' : ''),
          h('td', {}, h('input', { type: 'text', inputmode: 'decimal', value: R.d[`g_${actual}_${g}`] ?? '', disabled: !ed, oninput: e => { R.d[`g_${actual}_${g}`] = e.target.value; sucio(); } })),
          h('td', { class: 'muted' }, lim))))),
      cols.length > 1 ? h('p', { class: 'hint' }, 'Las horas de cada medición se guardan en la app; el formulario TGT solo tiene casillas para los valores.') : null);
    pint();
    return caja;
  }

  // ----------------------------------------------------------- validación
  function faltan(fases) {
    const def = PERMISOS[R.tipo], f = [];
    for (const s of seccionesModo(def)) {
      if (!fases.includes(s.fase)) continue;
      const cs = s.campos.filter(c => c.k && visibleCampo(c) && fases.includes(c.fase || s.fase));
      for (const c of cs) {
        const v = R.d[c.k];
        if (c.tipo === 'chk' && c.obligatorio && !v) f.push(c.l.slice(0, 60));
        else if (c.req && ['txt', 'area', 'fecha', 'hora', 'chktxt', 'firma'].includes(c.tipo) && !String(v ?? '').trim()) f.push(c.l || s.t);
        else if (c.req && c.tipo === 'chk' && !v) f.push(c.l.slice(0, 60));
        else if (c.req && (c.tipo === 'sn' || c.tipo === 'snna') && !v && !(c.na && R.d[c.na])) f.push(c.l.slice(0, 60));
        if (s.todasSi && c.tipo === 'sn' && v === 'no') f.push(`${c.l.slice(0, 50)}… debe ser SÍ`);
        if (c.debeSi && v === 'no') f.push('ACCESO NO PERMITIDO: no se puede iniciar el trabajo');
      }
      if (s.unoDe && !s.unoDe.some(k => R.d[k])) f.push(`${s.t}: marque al menos una opción`);
      if (cs.some(c => c.tipo === 'gas')) {
        for (const g of ['o2', 'lel', 'co', 'h2s']) if (!String(R.d[`g_h0_${g}`] ?? '').trim()) f.push(`Medición previa (HORA 0): ${g.toUpperCase()}`);
        if (!R.gasHora.h0) f.push('Hora de la medición previa (HORA 0)');
      }
    }
    // Confinado: hora de salida de cada persona con nombre
    if (R.tipo === 'confinado' && fases.includes('f'))
      for (const p of ['i1', 'i2', 'vg']) if (R.d[p + 'Nombre'] && !R.d[p + 'Out']) f.push(`Hora de salida de ${R.d[p + 'Nombre']}`);
    return [...new Set(f)];
  }

  // ----------------------------------------------------------- PDF
  async function generarPDF(sufijo) {
    const def = PERMISOS[R.tipo];
    const [PDFLib, bytes] = await Promise.all([cargarPdfLib(), fetch(def.archivo).then(r => { if (!r.ok) throw new Error('No se encontró ' + def.archivo); return r.arrayBuffer(); })]);
    // En el PDF de cambio de turno no van los datos del desbloqueo, y al revés
    const excluir = sufijo === 'cambio_turno' ? ['f'] : sufijo === 'finalizacion' ? ['t'] : sufijo === 'inicio' ? ['f', 't'] : [];
    const out = await rellenarPermiso(PDFLib, bytes, def, R, { excluir });
    const lugar = (R.d.area || R.d.localizacion || R.d.fabrica || '').replace(/[^\wÀ-ÿ]+/g, '_').slice(0, 30);
    const fecha = (R.d.fecha || R.d.fSolFecha || todayISO()).replace(/-/g, '');
    return new File([out], `PT_${def.codigo.slice(0, 11)}_${fecha}_${lugar}_${sufijo}.pdf`, { type: 'application/pdf' });
  }
  const resumen = () => (R.d.area || R.d.localizacion || '').slice(0, 80);
  const descr = () => (R.d.descripcion || '').replace(/\s+/g, ' ').slice(0, 160);

  async function enviar(btn, accion) {
    const def = PERMISOS[R.tipo];
    const fases = accion === 'inicio' ? ['i'] : accion === 'turno' ? ['t'] : ['f', 'm'];
    const f = faltan(fases);
    if (f.length) { rc(cajaFaltan, h('div', { class: 'aviso aviso-error' }, 'Falta: ', f.slice(0, 12).join(' · '), f.length > 12 ? ` (+${f.length - 12})` : '')); cajaFaltan.scrollIntoView({ block: 'center' }); return; }
    if (accion === 'fin' && def.id === 'caliente') R.d.horaFin = R.d.horaFinTrab;
    btn.disabled = true; const txt0 = btn.textContent; btn.textContent = 'Generando PDF…';
    let archivo;
    try {
      const ahoraIso = new Date().toISOString();
      const base = { tipo: R.tipo, codigo: def.codigo, d: R.d, firmas: R.firmas, gasHora: R.gasHora, area: resumen(), descripcion: descr(), actualizado: ahoraIso };
      if (accion === 'inicio' && R.id) {   // reintento tras un fallo al generar el PDF: no se duplica
        await S.db.actualizarPermiso(R.id, base);
      } else if (accion === 'inicio') {
        R.estado = 'abierto';
        const doc = { ...base, estado: 'abierto', usuario: S.user.usuario, nombre: S.user.nombre, creado: ahoraIso, fechaIni: R.d.fecha || R.d.fSolFecha || todayISO() };
        R.id = await S.db.crearPermiso(doc);
      } else {
        const estado = accion === 'turno' ? 'cerrado_turno' : accion === 'guardar' ? 'abierto' : 'cerrado';
        await S.db.actualizarPermiso(R.id, { ...base, estado, ...(estado !== 'abierto' ? { cerrado: ahoraIso, cerradoPor: S.user.nombre } : {}) });
        R.estado = estado;
      }
      if (accion === 'guardar') { toast('Permiso guardado'); btn.disabled = false; btn.textContent = txt0; return; }
      if (accion === 'cierre') {   // sin apartado de finalización en el documento (trabajos en altura)
        await borrarBorrador(clave()); toast('Permiso cerrado'); R = null; return navegar('#/permisos');
      }
      archivo = await generarPDF(accion === 'inicio' ? 'inicio' : accion === 'turno' ? 'cambio_turno' : 'finalizacion');
    } catch (e) {
      console.error(e); toast('Error: ' + mensajeError(e), 'error', 7000); btn.disabled = false; btn.textContent = txt0; return;
    }
    cancelarDiferido(clave()); await borrarBorrador(`pt:${S.user.usuario}:${R.tipo}`); await borrarBorrador(clave());
    const etapa = accion === 'inicio' ? 'INICIO' : accion === 'turno' ? 'CIERRE POR CAMBIO DE TURNO' : 'FINALIZACIÓN';
    pintar(vistaCompartir(archivo, {
      asunto: `Permiso ${def.corto} · ${etapa} · ${resumen()} · ${S.user.nombre}`,
      texto: `Permiso de trabajo ${def.corto} (${def.codigo}) · ${etapa}. Lugar: ${resumen()}. Trabajo: ${descr()}. Enviado por ${S.user.nombre} el ${fmtDateTime(new Date())}.`,
      alFinalizar: () => { R = null; navegar('#/permisos'); },
      textoFin: 'Finalizar',
    }));
  }

  // ----------------------------------------------------------- vista del formulario
  let cajaFaltan = null;
  function vistaForm() {
    const def = PERMISOS[R.tipo];
    const cont = h('div', {});
    cajaFaltan = h('div', {});
    const pint = () => {
      const y = window.scrollY;
      rc(cont, seccionesModo(def).map(s => {
        const cs = s.campos.filter(visibleCampo);
        const bandaCol = s.banda || def.color;
        const cuerpo = s.grupos
          ? s.grupos.map(([tit, pref]) => h('div', { class: 'pt-grupo' }, h('b', {}, tit), cs.filter(c => c.k?.startsWith(pref)).map(c => campo({ ...c, fase: c.fase || s.fase }, alCambiar))))
          : cs.map(c => campo({ ...c, fase: c.fase || s.fase }, alCambiar));
        const algunoEd = cs.some(c => editable(c.fase || s.fase));
        return h('div', { class: 'card pt-sec' + (algunoEd ? '' : ' pt-bloq') },
          s.t ? h('div', { class: 'pt-banda', style: { background: bandaCol, color: s.txtBanda || '#fff' } }, s.t) : null,
          s.nota ? h('p', { class: 'hint' }, s.nota) : null, cuerpo);
      }));
      window.scrollTo(0, y);
    };
    // Repintar solo cuando cambia algo que muestra u oculta campos
    const disparadores = new Set(def.secciones.flatMap(s => [...(s.si || []), ...s.campos.filter(c => c.si).map(c => c.si)]));
    function alCambiar(c) { if (disparadores.has(c.k)) pint(); }
    pint();

    const botones = [];
    if (modo === 'inicio') {
      const b = h('button', { class: 'btn-verde btn-bloque', onclick: () => enviar(b, 'inicio') }, '📄 Generar PDF de inicio y enviar al supervisor');
      botones.push(b, h('p', { class: 'muted c' }, 'El permiso queda ABIERTO. Al terminar el trabajo, ábralo en "Mis permisos abiertos" para rellenar la finalización.'));
    } else if (modo === 'fin' || modo === 'turno') {
      if (def.sinFin) {
        const b = h('button', { class: 'btn-verde btn-bloque', onclick: () => { if (confirmar('¿Cerrar el permiso? El trabajo ha terminado.')) enviar(b, 'cierre'); } }, '✔ Cerrar permiso (trabajo terminado)');
        botones.push(h('div', { class: 'aviso aviso-info' }, 'El formulario TGT de trabajos en altura no tiene apartado de finalización: no se genera un PDF nuevo. El cierre queda registrado en la app.'), b);
      } else {
        const bG = h('button', { class: 'btn-sec btn-bloque', onclick: () => enviar(bG, 'guardar') }, '💾 Guardar (sigue abierto)');
        const bF = h('button', { class: 'btn-verde btn-bloque', onclick: () => enviar(bF, modo === 'turno' ? 'turno' : 'fin') }, modo === 'turno' ? '📄 Generar PDF de cierre por cambio de turno y enviar' : '📄 Generar PDF de finalización y enviar al supervisor');
        botones.push(bG, bF);
      }
      const bR = h('button', { class: 'btn-sec btn-bloque', onclick: async () => { bR.disabled = true; try { const a = await generarPDF('inicio'); pintar(vistaCompartir(a, { asunto: `Permiso ${def.corto} · INICIO (reenvío)`, texto: `Permiso de trabajo ${def.corto} · ${resumen()}`, alFinalizar: () => navegar(`#/permisos/ver/${R.id}`), textoFin: 'Volver al permiso' })); } catch (e) { toast(mensajeError(e), 'error'); bR.disabled = false; } } }, '↻ Reenviar PDF de inicio');
      botones.push(bR);
    } else if (modo === 'ver') {
      const bP = h('button', { class: 'btn-sec btn-bloque', onclick: async () => { bP.disabled = true; try { const a = await generarPDF(R.estado === 'abierto' ? 'inicio' : R.estado === 'cerrado_turno' ? 'cambio_turno' : 'finalizacion'); pintar(vistaCompartir(a, { asunto: `Permiso ${def.corto} · ${resumen()}`, texto: `Permiso de trabajo ${def.corto} · ${resumen()} · ${ESTADOS[R.estado]}`, alFinalizar: () => history.back(), textoFin: 'Volver' })); } catch (e) { toast(mensajeError(e), 'error'); bP.disabled = false; } } }, '📄 Ver / enviar PDF');
      botones.push(bP);
      if (esSup()) botones.push(h('button', { class: 'btn-sec btn-bloque', style: { color: 'var(--rojo)', borderColor: 'var(--rojo)' }, onclick: async () => {
        if (!confirmar('¿Borrar este permiso de la app? El PDF enviado no se ve afectado.')) return;
        try { await S.db.borrarPermiso(R.id); toast('Permiso borrado'); navegar('#/sup/permisos'); } catch (e) { toast(mensajeError(e), 'error'); }
      } }, '🗑 Borrar permiso'));
    }

    // Selector de cierre en LOTO (desbloqueo o cambio de turno)
    const selLoto = def.cambioTurno && (modo === 'fin' || modo === 'turno') ? h('div', { class: 'card' }, h('b', {}, '¿Cómo se cierra el permiso?'),
      h('div', { class: 'seg' },
        h('button', { type: 'button', class: modo === 'fin' ? 'sel-ok' : '', onclick: () => { modo = 'fin'; navegarForm(); } }, 'Trabajo terminado · DESBLOQUEO'),
        h('button', { type: 'button', class: modo === 'turno' ? 'sel-na' : '', onclick: () => { modo = 'turno'; navegarForm(); } }, 'NO terminado · cambio de turno'))) : null;

    return h('div', {},
      h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: esSup() && modo === 'ver' ? '#/sup/permisos' : '#/permisos' }, '◀ Permisos')),
      h('div', { class: 'pt-cab card' },
        h('img', { src: 'img/tgt.png', alt: 'TGT', class: 'pt-logo' }),
        h('div', { class: 'grow' }, h('div', { class: 'pt-tit', style: { color: def.color === '#FF9393' ? '#C00000' : def.color } }, def.titulo),
          h('div', { class: 'muted' }, `Nombre doc.: ${def.codigo}`, R.id ? ` · ${ESTADOS[R.estado] || R.estado}` : ' · nuevo')),
        modo === 'inicio' ? h('button', { class: 'btn-sec btn-peq', onclick: async () => { if (!confirmar('¿Descartar este permiso? Se borrará lo escrito.')) return; cancelarDiferido(clave()); await borrarBorrador(clave()); R = null; navegar('#/permisos'); } }, 'Descartar') : null),
      R.nombre && R.usuario !== S.user.usuario ? h('p', { class: 'muted' }, `Técnico: ${R.nombre} · creado ${fmtDateTime(R.creado)}${R.cerrado ? ' · cerrado ' + fmtDateTime(R.cerrado) + ' por ' + (R.cerradoPor || '') : ''}`) : null,
      modo === 'fin' || modo === 'turno' ? h('div', { class: 'aviso aviso-info' }, 'Los datos de inicio no se pueden cambiar. Rellene la parte de finalización.') : null,
      selLoto, cont, cajaFaltan, botones);
  }
  function navegarForm() {
    if (R?.estado === 'abierto' && !esPropio()) modo = 'ver';
    if (R?.estado && !['abierto', 'borrador'].includes(R.estado)) modo = 'ver';
    pintar(vistaForm());
    window.scrollTo(0, 0);
  }
  const esPropio = () => !R.usuario || R.usuario === S.user.usuario;

  // ----------------------------------------------------------- vistas
  async function vista(a, b) {
    if (a === 'nuevo' && PERMISOS[b]) {
      const prev = await leerBorrador(`pt:${S.user.usuario}:${b}`);
      R = prev && prev.tipo === b && !prev.id ? prev : nuevo(b);
      modo = 'inicio';
      return vistaForm();
    }
    if (a === 'ver' && b) {
      const doc = await S.db.leerPermiso(b);
      if (!doc) return h('div', { class: 'card' }, 'Permiso no encontrado.');
      R = { v: 1, firmas: {}, gasHora: {}, ...doc, id: b };
      const loc = await leerBorrador(`pt:${S.user.usuario}:${b}`);
      if (loc && loc.id === b && R.estado === 'abierto') R = loc;
      modo = R.estado === 'abierto' && esPropio() ? 'fin' : 'ver';
      if (modo === 'fin')   // valores por defecto de la finalización (fecha, hora, firmantes)
        for (const c of camposDe(PERMISOS[R.tipo])) if (c.k && c.def && (c.fase === 'f' || c.fase === 't') && !R.d[c.k]) { const v = valorDef(c); if (v !== undefined) R.d[c.k] = v; }
      return vistaForm();
    }
    return vistaInicio();
  }

  async function vistaInicio() {
    let mios = [];
    try { mios = await S.db.permisosUsuario(S.user.usuario); } catch (e) { console.warn(e); }
    const abiertos = mios.filter(p => p.estado === 'abierto').sort((x, y) => (y.creado || '').localeCompare(x.creado || ''));
    const recientes = mios.filter(p => p.estado !== 'abierto').sort((x, y) => (y.cerrado || '').localeCompare(x.cerrado || '')).slice(0, 10);
    const borradores = (await Promise.all(ORDEN_PERMISOS.map(t => leerBorrador(`pt:${S.user.usuario}:${t}`)))).filter(x => x && !x.id);
    const fila = p => h('a', { class: 'card pt-item', href: `#/permisos/ver/${p.id}` },
      h('span', { class: 'pt-ic' }, PERMISOS[p.tipo]?.icono || '📄'),
      h('div', { class: 'grow' }, h('b', {}, PERMISOS[p.tipo]?.corto || p.tipo), h('div', { class: 'muted' }, `${p.area || '—'} · ${fmtDate(p.fechaIni || p.creado)}`)),
      h('span', { class: 'etq ' + (p.estado === 'abierto' ? 'aviso' : 'info') }, ESTADOS[p.estado] || p.estado));
    return h('div', {},
      h('h1', {}, 'Permisos de Trabajo'),
      h('p', { class: 'sub' }, 'Formularios TGT. Rellénelo antes de la intervención y envíe el PDF al supervisor; al terminar, complete la finalización.'),
      h('div', { class: 'tiles' }, ORDEN_PERMISOS.map(t => { const d = PERMISOS[t];
        return h('a', { class: 'tile', href: `#/permisos/nuevo/${t}`, style: { borderTopColor: d.color } }, h('div', { class: 'tile-ic' }, d.icono), h('div', { class: 'tile-t' }, d.corto), h('div', { class: 'tile-d' }, d.codigo)); })),
      borradores.length ? [h('h2', {}, 'Borradores en este móvil'), borradores.map(x => h('a', { class: 'card pt-item', href: `#/permisos/nuevo/${x.tipo}` },
        h('span', { class: 'pt-ic' }, PERMISOS[x.tipo].icono), h('div', { class: 'grow' }, h('b', {}, PERMISOS[x.tipo].corto), h('div', { class: 'muted' }, x.d.area || x.d.localizacion || 'Sin enviar')), h('span', { class: 'etq' }, 'Borrador')))] : null,
      h('h2', {}, `Mis permisos abiertos (${abiertos.length})`),
      abiertos.length ? abiertos.map(fila) : h('div', { class: 'card muted' }, 'No tiene permisos abiertos.'),
      recientes.length ? [h('h2', {}, 'Últimos cerrados'), recientes.map(fila)] : null);
  }

  async function vistaSup(param) {
    const year = Number(param) || new Date().getFullYear();
    const lista = (await S.db.permisosAnio(year)).sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
    let filtro = 'abierto';
    const caja = h('div', {});
    const cuenta = e => lista.filter(p => p.estado === e).length;
    const pint = () => rc(caja,
      h('div', { class: 'seg' }, [['abierto', 'Abiertos'], ['cerrado', 'Finalizados'], ['cerrado_turno', 'Cambio de turno'], ['todos', 'Todos']].map(([k, t]) =>
        h('button', { type: 'button', class: filtro === k ? 'sel-ok' : '', onclick: () => { filtro = k; pint(); } }, `${t} (${k === 'todos' ? lista.length : cuenta(k)})`))),
      (() => { const l = lista.filter(p => filtro === 'todos' || p.estado === filtro);
        return l.length ? h('div', { class: 'scroll-x' }, h('table', { class: 't' },
          h('thead', {}, h('tr', {}, ['Fecha', 'Permiso', 'Lugar', 'Técnico', 'Estado', ''].map(x => h('th', {}, x)))),
          h('tbody', {}, l.map(p => h('tr', {}, h('td', {}, fmtDate(p.fechaIni || p.creado)), h('td', {}, PERMISOS[p.tipo]?.icono || '', ' ', PERMISOS[p.tipo]?.corto || p.tipo),
            h('td', {}, p.area || '—', p.descripcion ? h('div', { class: 'muted' }, p.descripcion.slice(0, 60)) : null), h('td', {}, p.nombre),
            h('td', {}, ESTADOS[p.estado] || p.estado, p.cerrado ? h('div', { class: 'muted' }, fmtDateTime(p.cerrado)) : null),
            h('td', {}, h('a', { class: 'btn btn-sec btn-peq', href: `#/permisos/ver/${p.id}` }, 'Ver'))))))) : h('div', { class: 'card muted' }, 'Sin permisos.'); })());
    pint();
    return h('div', {},
      h('div', { class: 'nav-semana' },
        h('button', { class: 'btn-sec', onclick: () => location.hash = `#/sup/permisos/${year - 1}` }, '◀'),
        h('div', { class: 'grow' }, h('b', {}, `Permisos de trabajo ${year}`)),
        h('button', { class: 'btn-sec', onclick: () => location.hash = `#/sup/permisos/${year + 1}` }, '▶')),
      h('p', { class: 'muted' }, 'Permisos enviados por los técnicos. "Ver" muestra el contenido y permite regenerar el PDF.'),
      caja);
  }

  const abiertosUsuario = async () => (await S.db.permisosUsuario(S.user.usuario)).filter(p => p.estado === 'abierto').length;
  return { vista, vistaSup, abiertosUsuario, hayBorrador: () => !!R };
}
