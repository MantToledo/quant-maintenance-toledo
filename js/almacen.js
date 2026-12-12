// =====================================================================
//  Almacén de repuestos
//   · Listado (solo consulta) con búsqueda, ficha, fotos, QR y dibujo de la ubicación
//   · Movimiento: retirar (salida) o devolver repuestos para una OT, por QR o búsqueda
//   · Registro nuevo: alta de artículos (todos) / edición (supervisor) / importar Excel
//   · Supervisor: valores, inventario valorado (Excel/PDF), recuento, anulaciones, etiquetas
//  Los valores (precios) están en otra colección que solo leen los supervisores.
// =====================================================================
import { h, toast, confirmar, fmtDate, fmtDateTime, pad2, comprimirFoto } from './utils.js?v=1.0.9';
import { guardarDiferido, leerBorrador, borrarBorrador, cancelarDiferido } from './borrador.js?v=1.0.9';
import { parseUbic, normUbic, textoUbic, claveUbic, svgMapa } from './almacen-mapa.js?v=1.0.9';
import { urlQR, idDeQR, qrCanvas, etiquetaCanvas, canvasAArchivo, escanearQR } from './almacen-qr.js?v=1.0.9';
import { escribirXLSX, leerXLSX, ESTILO, colLetra } from './xlsx-mini.js?v=1.0.9';
import { pdfInventario, pdfEtiquetas } from './pdf.js?v=1.0.9';
import { DEF_EQUIPOS } from './sol-data.js?v=1.0.9';

const rc = (el, ...c) => el.replaceChildren(...c.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const idArticulo = codigo => String(codigo || '').trim().toUpperCase().replace(/[\/\\#?\[\]\s]+/g, '_').slice(0, 120);
const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const fmtN = n => (Number(n) || 0).toLocaleString('es-ES', { maximumFractionDigits: 2 });
const eur = n => (Number(n) || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const UNIDADES = ['ud', 'm', 'kg', 'l', 'juego', 'caja', 'rollo', 'par'];
const TIPOS = { salida: 'Salida (OT)', devolucion: 'Devolución', entrada: 'Entrada', alta: 'Alta', ajuste: 'Ajuste (recuento)', anulacion: 'Anulación' };
const DIAS_RECUENTO = 90;
// Columnas de la Excel del almacén (las 5 primeras son las de la plantilla recibida)
export const COLS_XLSX = ['UBICACIÓN', 'CODIGO REPUESTO', 'DESCRIPCION DEL REPUESTO', 'REFERENCIA', 'CANTIDAD', 'UNIDAD', 'STOCK MÍNIMO', 'PRECIO UNITARIO (€)', 'PROVEEDOR'];

export function crearModuloAlmacen(ctx) {
  const { S, pintar, navegar, vistaCompartir, mensajeError, esSup, PLANTA } = ctx;
  let ARTS = null, ARTS_T = 0, VAL = null;
  async function articulos(forzar = false) {
    if (!ARTS || forzar || Date.now() - ARTS_T > 120e3) { ARTS = (await S.db.almArticulos()).sort((a, b) => claveUbic(a.ubicacion).localeCompare(claveUbic(b.ubicacion))); ARTS_T = Date.now(); }
    return ARTS;
  }
  async function valores(forzar = false) { if (!esSup()) return {}; if (!VAL || forzar) VAL = await S.db.almValores(); return VAL; }
  const invalidar = () => { ARTS = null; VAL = null; };
  const bajo = a => Number(a.stockMin) > 0 && Number(a.cantidad) <= Number(a.stockMin);
  const sinRecuento = a => !a.ultRecuento || Date.now() - new Date(a.ultRecuento) > DIAS_RECUENTO * 864e5;
  const buscar = (lista, q) => { const ps = norm(q).split(/\s+/).filter(Boolean); return ps.length ? lista.filter(a => { const t = norm(`${a.codigo} ${a.descripcion} ${a.referencia} ${a.ubicacion}`); return ps.every(p => t.includes(p)); }) : lista; };
  const migas = (atras = '#/almacen', txt = '◀ Almacén') => h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: atras }, txt));
  const etqStock = a => h('span', { class: 'etq ' + (Number(a.cantidad) <= 0 ? 'mal' : bajo(a) ? 'aviso' : 'ok') }, `${fmtN(a.cantidad)} ${a.unidad || 'ud'}`);

  // ============================================================ PORTADA DEL ALMACÉN
  async function vistaHub() {
    const tile = (href, ic, t, d, col, b) => h('a', { class: 'tile', href, style: { borderTopColor: col } }, h('div', { class: 'tile-ic' }, ic), b, h('div', { class: 'tile-t' }, t), h('div', { class: 'tile-d' }, d));
    const bBajo = h('span', { class: 'badge hidden' });
    const resumen = h('div', {});
    articulos().then(l => {
      const nb = l.filter(bajo).length, nr = l.filter(sinRecuento).length;
      if (esSup() && nb) { bBajo.textContent = nb; bBajo.classList.remove('hidden'); }
      rc(resumen, h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, l.length), h('div', { class: 'l' }, 'Artículos')),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, nb), h('div', { class: 'l' }, 'Bajo stock mínimo')),
        esSup() ? h('div', { class: 'kpi' }, h('div', { class: 'v' }, nr), h('div', { class: 'l' }, `Sin recuento > ${DIAS_RECUENTO} días`)) : null));
    }).catch(e => rc(resumen, h('div', { class: 'aviso aviso-error' }, mensajeError(e))));
    return h('div', {},
      h('h1', {}, 'Almacén'),
      h('p', { class: 'sub' }, `Repuestos de ${PLANTA}: consulta, retirada para OT con QR y altas`),
      resumen,
      h('div', { class: 'tiles' },
        tile('#/almacen/lista', '🔎', 'Listado', 'Buscar artículos, ficha, ubicación y QR (solo consulta)', '#002C5F'),
        tile('#/almacen/mov', '📷', 'Movimiento', 'Retirar o devolver repuestos para una OT', '#00C46B'),
        tile('#/almacen/nuevo', '➕', 'Registro nuevo', esSup() ? 'Alta, edición e importación desde Excel' : 'Alta de un artículo nuevo', '#2494A2'),
        tile('#/almacen/movs', '🧾', esSup() ? 'Movimientos' : 'Mis movimientos', esSup() ? 'Todos los movimientos; anular' : 'Lo que he retirado o devuelto', '#ADAFAF'),
        esSup() ? tile('#/almacen/export', '💶', 'Exportar inventario valorado', 'Excel o PDF con valores; enviar por correo o WhatsApp', '#FFDC41', bBajo) : null,
        esSup() ? tile('#/almacen/recuento', '🔁', 'Recuento', 'Inventario cíclico por estantería y ajustes', '#F53F5B') : null,
        esSup() ? tile('#/almacen/etiquetas', '🏷', 'Etiquetas QR', 'Hoja PDF de etiquetas para imprimir', '#4D4F53') : null));
  }

  // ============================================================ LISTADO (solo consulta)
  async function vistaLista() {
    const [lista, val] = await Promise.all([articulos(), valores()]);
    const estanterias = [...new Set(lista.map(a => parseUbic(a.ubicacion)?.est).filter(Boolean))].sort((a, b) => a - b);
    const f = S._almFiltro ||= { q: '', est: '', bajo: false };
    const caja = h('div', {}), cuenta = h('div', { class: 'muted' });
    const inp = h('input', { type: 'search', placeholder: 'Buscar por código, descripción, referencia o ubicación…', value: f.q, oninput: e => { f.q = e.target.value; pint(); } });
    const pint = () => {
      let l = buscar(lista, f.q);
      if (f.est) l = l.filter(a => String(parseUbic(a.ubicacion)?.est) === f.est);
      if (f.bajo) l = l.filter(bajo);
      cuenta.textContent = `${l.length} de ${lista.length} artículos`;
      rc(caja, l.slice(0, 300).map(a => h('a', { class: 'card alm-item', href: `#/almacen/art/${encodeURIComponent(a.id)}` },
        h('div', { class: 'alm-ubic' }, a.ubicacion || '—'),
        h('div', { class: 'grow' }, h('b', {}, a.codigo), ' · ', a.descripcion, a.referencia ? h('div', { class: 'muted' }, 'Ref. ', a.referencia) : null,
          esSup() && val[a.id]?.precio ? h('div', { class: 'muted' }, eur(val[a.id].precio), ' / ', a.unidad || 'ud') : null),
        etqStock(a))), l.length > 300 ? h('p', { class: 'muted' }, 'Se muestran los 300 primeros; afine la búsqueda.') : null,
        !l.length ? h('div', { class: 'card muted' }, lista.length ? 'Sin resultados.' : 'El almacén está vacío. Añada artículos en Registro nuevo.') : null);
    };
    pint();
    return h('div', {}, migas(),
      h('h1', {}, 'Listado del almacén'),
      h('div', { class: 'fila-busca' }, inp,
        h('button', { type: 'button', class: 'btn-sec', title: 'Buscar por QR', onclick: () => escanearQR(t => { navegar(`#/almacen/art/${encodeURIComponent(idDeQR(t))}`); }) }, '📷')),
      h('div', { class: 'fila-filtros' },
        h('select', { onchange: e => { f.est = e.target.value; pint(); } }, h('option', { value: '' }, 'Todas las estanterías'), estanterias.map(n => h('option', { value: String(n), selected: f.est === String(n) }, `Estantería ${n}`))),
        h('label', { class: 'chk-inline' }, h('input', { type: 'checkbox', checked: f.bajo, onchange: e => { f.bajo = e.target.checked; pint(); } }), ' Bajo mínimo'),
        h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: async () => { await articulos(true); navegar('#/almacen/lista'); } }, '↻')),
      cuenta, caja);
  }

  // ============================================================ FICHA
  async function vistaFicha(id) {
    const [a, lista, val] = await Promise.all([S.db.almArticulo(id), articulos(), valores()]);
    if (!a) return h('div', {}, migas('#/almacen/lista', '◀ Listado'), h('div', { class: 'card' }, `No existe ningún artículo con el código ${id}.`));
    const v = val[id] || {};
    const fotos = h('div', { class: 'fotos' }, h('span', { class: 'muted' }, 'Cargando fotos…'));
    S.db.almFotos(id).then(fs => rc(fotos, fs.length ? fs.map(f => h('a', { href: f.data, target: '_blank', class: 'th' }, h('img', { src: f.data }))) : h('span', { class: 'muted' }, 'Sin fotos'))).catch(() => rc(fotos, ''));
    const movs = h('div', {}, h('span', { class: 'muted' }, 'Cargando…'));
    S.db.almMovimientos({ articuloId: id }).then(l => rc(movs, tablaMovs(l.sort((x, y) => y.fecha.localeCompare(x.fecha)).slice(0, 30), { conArticulo: false }))).catch(e => rc(movs, mensajeError(e)));
    const qr = qrCanvas(urlQR(id), 220); qr.className = 'alm-qr';
    const fila = (k, val2) => h('tr', {}, h('th', {}, k), h('td', {}, val2 ?? '—'));
    const u = parseUbic(a.ubicacion);
    return h('div', {}, migas('#/almacen/lista', '◀ Listado'),
      h('div', { class: 'card alm-cab' }, h('div', { class: 'alm-ubic grande' }, a.ubicacion || '—'),
        h('div', { class: 'grow' }, h('h1', {}, a.codigo), h('div', {}, a.descripcion)), etqStock(a)),
      bajo(a) ? h('div', { class: 'aviso aviso-aviso' }, `Stock por debajo del mínimo (${fmtN(a.stockMin)} ${a.unidad || 'ud'}).`) : null,
      h('div', { class: 'card' }, h('h3', {}, 'Localización'), h('div', { class: 'alm-mapa', html: svgMapa(a.ubicacion, lista.map(x => x.ubicacion)) }), u ? h('p', { class: 'muted c' }, textoUbic(u)) : null),
      h('div', { class: 'card' }, h('table', { class: 't alm-datos' }, h('tbody', {},
        fila('Ubicación', a.ubicacion), fila('Código repuesto', a.codigo), fila('Descripción', a.descripcion), fila('Referencia', a.referencia),
        fila('Cantidad', `${fmtN(a.cantidad)} ${a.unidad || 'ud'}`), fila('Stock mínimo', a.stockMin ? fmtN(a.stockMin) : '—'),
        fila('Último recuento', a.ultRecuento ? fmtDate(a.ultRecuento) : 'Sin recuento'), fila('Alta', `${a.creadoNombre || a.creadoPor || ''} · ${fmtDate(a.creado)}`),
        esSup() ? [fila('Precio unitario', v.precio ? eur(v.precio) : '—'), fila('Valor en almacén', v.precio ? eur(v.precio * a.cantidad) : '—'), fila('Proveedor', v.proveedor)] : null))),
      h('div', { class: 'card' }, h('h3', {}, 'Fotos'), fotos),
      h('div', { class: 'card c' }, h('h3', {}, 'Código QR de la gaveta'), qr,
        h('p', { class: 'muted' }, 'Imprimir y pegar en la gaveta. Al escanearlo se carga el artículo en un movimiento.'),
        h('div', { class: 'acciones-fila' },
          h('button', { type: 'button', class: 'btn-sec', onclick: async () => { const f = await canvasAArchivo(etiquetaCanvas({ ...a, id }, PLANTA), `QR_${id}.png`); descargar(f); } }, '⬇ Etiqueta PNG'),
          navigator.canShare ? h('button', { type: 'button', class: 'btn-sec', onclick: async () => {
            const f = await canvasAArchivo(etiquetaCanvas({ ...a, id }, PLANTA), `QR_${id}.png`);
            if (navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: `QR ${a.codigo}` }).catch(() => {}); else descargar(f);
          } }, '📤 Compartir etiqueta') : null)),
      h('div', { class: 'card' }, h('h3', {}, 'Últimos movimientos'), movs),
      esSup() ? h('div', { class: 'acciones-fila' },
        h('a', { class: 'btn btn-sec', href: `#/almacen/editar/${encodeURIComponent(id)}` }, '✎ Editar'),
        h('button', { type: 'button', class: 'btn-sec', style: { color: 'var(--rojo)', borderColor: 'var(--rojo)' }, onclick: async () => {
          if (!confirmar(`¿Borrar el artículo ${a.codigo}? Sus movimientos se conservan en el historial.`)) return;
          try { await S.db.almBorrar(id); invalidar(); toast('Artículo borrado'); navegar('#/almacen/lista'); } catch (e) { toast(mensajeError(e), 'error'); }
        } }, '🗑 Borrar artículo')) : null);
  }
  function descargar(file) { const u = URL.createObjectURL(file); const l = h('a', { href: u, download: file.name }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }

  // ============================================================ MOVIMIENTO (vale)
  const kV = () => `alm:${S.user.usuario}`;
  let V = null;
  const sucioV = () => guardarDiferido(kV(), () => V);
  const nuevoVale = () => ({ tipo: 'salida', ot: '', equipo: '', obs: '', lineas: [] });
  async function cargarVale() { if (!V) V = (await leerBorrador(kV())) || nuevoVale(); return V; }
  async function anadir(id, porQR) {
    await cargarVale();
    const lista = await articulos();
    const a = lista.find(x => x.id === id) || await S.db.almArticulo(id);
    if (!a) { toast(`El código ${id} no está en el almacén`, 'error', 5000); return null; }
    const l = V.lineas.find(x => x.id === (a.id || id));
    if (l) { l.cantidad = Number(l.cantidad) + 1; l.porQR = l.porQR || porQR; }
    else V.lineas.push({ id: a.id || id, codigo: a.codigo, descripcion: a.descripcion, ubicacion: a.ubicacion, unidad: a.unidad || 'ud', stock: a.cantidad, cantidad: 1, porQR });
    sucioV();
    return a;
  }
  async function vistaQR(id) { const a = await anadir(decodeURIComponent(id), true); if (a) toast(`${a.codigo} añadido al movimiento`); navegar('#/almacen/mov'); return h('div', { class: 'cargando' }, 'Cargando…'); }

  async function vistaMov() {
    await cargarVale();
    const lista = await articulos();
    const equipos = [...new Set([...(DEF_EQUIPOS || [])])];
    const cajaL = h('div', {}), err = h('div', {});
    const tipos = esSup() ? [['salida', 'Salida para OT'], ['devolucion', 'Devolución'], ['entrada', 'Entrada (compra)']] : [['salida', 'Salida para OT'], ['devolucion', 'Devolución']];
    const seg = h('div', { class: 'seg' });
    const pintTipo = () => rc(seg, tipos.map(([k, t]) => h('button', { type: 'button', class: V.tipo === k ? (k === 'salida' ? 'sel-nok' : 'sel-ok') : '', onclick: () => { V.tipo = k; sucioV(); pintTipo(); pintL(); } }, t)));
    pintTipo();
    const pintL = () => rc(cajaL, V.lineas.length ? V.lineas.map((l, i) => {
      const a = lista.find(x => x.id === l.id); const stock = a ? a.cantidad : l.stock;
      const falta = V.tipo === 'salida' && Number(l.cantidad) > Number(stock);
      return h('div', { class: 'card alm-linea' + (falta ? ' alm-falta' : '') },
        h('div', { class: 'alm-ubic' }, l.ubicacion || '—'),
        h('div', { class: 'grow' }, h('b', {}, l.codigo), ' · ', l.descripcion,
          h('div', { class: 'muted' }, `Stock: ${fmtN(stock)} ${l.unidad}`, l.porQR ? ' · 📷 QR' : ' · ⌨ manual'),
          falta ? h('div', { class: 'error' }, 'No hay stock suficiente. Avise al supervisor para revisar el stock.') : null),
        h('div', { class: 'alm-cant' },
          h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { l.cantidad = Math.max(1, Number(l.cantidad) - 1); sucioV(); pintL(); } }, '−'),
          h('input', { type: 'text', inputmode: 'decimal', value: String(l.cantidad), onchange: e => { const n = num(e.target.value); l.cantidad = n > 0 ? n : 1; sucioV(); pintL(); } }),
          h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { l.cantidad = Number(l.cantidad) + 1; sucioV(); pintL(); } }, '+'),
          h('button', { type: 'button', class: 'btn-sec btn-peq', title: 'Quitar', onclick: () => { V.lineas.splice(i, 1); sucioV(); pintL(); } }, '×')));
    }) : h('div', { class: 'card muted' }, 'Escanee el QR de la gaveta o busque el artículo.'));
    pintL();
    const ot = h('input', { type: 'text', value: V.ot, placeholder: 'Nº de OT', oninput: e => { V.ot = e.target.value.trim().toUpperCase(); sucioV(); } });
    const eq = h('input', { type: 'text', value: V.equipo, list: 'dl-alm-eq', placeholder: 'Equipo o máquina donde se usa', oninput: e => { V.equipo = e.target.value; sucioV(); } });
    const obs = h('textarea', { rows: 2, value: V.obs, oninput: e => { V.obs = e.target.value; sucioV(); } });
    const bG = h('button', { class: 'btn-verde btn-bloque', onclick: () => guardar() }, '💾 Guardar movimiento');
    async function guardar() {
      rc(err);
      const f = [];
      if (!V.lineas.length) f.push('al menos un artículo');
      if (V.tipo !== 'entrada' && String(V.ot).length < 3) f.push('nº de OT');
      if (V.tipo !== 'entrada' && !String(V.equipo).trim()) f.push('equipo / máquina');
      if (V.tipo === 'entrada' && !String(V.obs).trim()) f.push('observaciones (albarán / pedido)');
      if (f.length) return rc(err, h('div', { class: 'aviso aviso-error' }, 'Falta: ', f.join(' · ')));
      const res = V.lineas.map(l => `${fmtN(l.cantidad)} ${l.unidad} · ${l.codigo}`).join('\n');
      if (!confirmar(`${TIPOS[V.tipo]} · OT ${V.ot || '—'} · ${V.equipo || ''}\n\n${res}\n\nUna vez guardado, solo el supervisor puede anular el movimiento. ¿Guardar?`)) return;
      bG.disabled = true; bG.textContent = 'Guardando…';
      const d = new Date(), vale = `V-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}-${S.user.usuario.slice(0, 6).toUpperCase()}`;
      try {
        await S.db.almRegistrar(V.lineas.map(l => ({ id: l.id, cantidad: Number(l.cantidad), porQR: l.porQR })),
          { tipo: V.tipo, ot: V.ot, equipo: V.equipo.trim(), obs: V.obs.trim(), usuario: S.user.usuario, nombre: S.user.nombre, vale });
      } catch (e) {
        bG.disabled = false; bG.textContent = '💾 Guardar movimiento'; invalidar();
        return rc(err, h('div', { class: 'aviso aviso-error' }, e.code === 'stock' ? e.message : mensajeError(e)));
      }
      const hecho = V; V = nuevoVale(); cancelarDiferido(kV()); await borrarBorrador(kV()); invalidar();
      pintar(h('div', {}, migas(),
        h('div', { class: 'card c' }, h('div', { class: 'icono-pdf' }, '✅'), h('h2', {}, 'Movimiento guardado'), h('div', { class: 'muted' }, vale),
          h('p', {}, `${TIPOS[hecho.tipo]} · OT ${hecho.ot || '—'} · ${hecho.equipo || ''}`),
          h('ul', { class: 'alm-res' }, hecho.lineas.map(l => h('li', {}, `${fmtN(l.cantidad)} ${l.unidad} · ${l.codigo} · ${l.descripcion} (${l.ubicacion})`))),
          h('div', { class: 'acciones-fila' }, h('a', { class: 'btn btn-verde', href: '#/almacen/mov' }, 'Nuevo movimiento'), h('a', { class: 'btn btn-sec', href: '#/almacen/movs' }, esSup() ? 'Movimientos' : 'Mis movimientos')))));
    }
    return h('div', {}, migas(),
      h('h1', {}, 'Movimiento de almacén'),
      h('div', { class: 'card' }, seg,
        h('p', { class: 'hint' }, V.tipo === 'salida' ? 'Repuestos que se retiran del almacén para una OT.' : V.tipo === 'devolucion' ? 'Repuestos no usados que vuelven a su gaveta.' : 'Material recibido (compra): suma al stock.')),
      h('div', { class: 'acciones-fila' },
        h('button', { type: 'button', class: 'btn-verde', onclick: () => escanearQR(async t => { const a = await anadir(idDeQR(t), true); pintL(); return a ? `✔ ${a.codigo} · ${a.descripcion}` : `✖ ${idDeQR(t)} no encontrado`; }, { continuo: true }) }, '📷 Escanear QR'),
        h('button', { type: 'button', class: 'btn-sec', onclick: () => buscador(lista, async a => { await anadir(a.id, false); pintL(); }) }, '🔍 Buscar artículo')),
      cajaL,
      h('div', { class: 'card' },
        h('div', { class: 'grid2' }, h('div', { class: 'campo' }, h('label', {}, 'OT', V.tipo === 'entrada' ? '' : ' *'), ot), h('div', { class: 'campo' }, h('label', {}, 'Equipo / máquina', V.tipo === 'entrada' ? '' : ' *'), eq)),
        h('datalist', { id: 'dl-alm-eq' }, equipos.map(e => h('option', { value: e }))),
        h('div', { class: 'campo' }, h('label', {}, 'Observaciones', V.tipo === 'entrada' ? ' * (nº de albarán o pedido)' : ''), obs)),
      err, bG,
      h('p', { class: 'muted c' }, 'El movimiento queda registrado con su usuario, fecha y hora. El técnico no puede borrarlo; solo el supervisor puede anularlo.'));
  }
  // Buscador modal (para añadir al movimiento)
  function buscador(lista, alElegir) {
    const caja = h('div', { class: 'alm-busc-lista' });
    const inp = h('input', { type: 'search', placeholder: 'Código, descripción, referencia, ubicación…', oninput: () => pint() });
    const pint = () => rc(caja, buscar(lista, inp.value).slice(0, 60).map(a => h('button', { type: 'button', class: 'alm-busc-item', onclick: () => { fondo.remove(); alElegir(a); } },
      h('span', { class: 'alm-ubic' }, a.ubicacion || '—'), h('span', { class: 'grow' }, h('b', {}, a.codigo), ' · ', a.descripcion), etqStock(a))));
    const fondo = h('div', { class: 'modal-fondo' }, h('div', { class: 'modal firma-modal' }, h('h3', {}, 'Buscar artículo'), inp, caja,
      h('div', { class: 'acciones-fila' }, h('button', { type: 'button', class: 'btn-sec', onclick: () => fondo.remove() }, 'Cerrar'))));
    document.body.append(fondo); pint(); inp.focus();
  }

  // ============================================================ MOVIMIENTOS (historial)
  function tablaMovs(l, { conArticulo = true, anular = false, alAnular } = {}) {
    if (!l.length) return h('div', { class: 'muted' }, 'Sin movimientos.');
    return h('div', { class: 'scroll-x' }, h('table', { class: 't alm-movs' },
      h('thead', {}, h('tr', {}, ['Fecha', 'Tipo', conArticulo ? 'Artículo' : null, 'Cant.', 'Stock', 'OT / equipo', 'Usuario', anular ? '' : null].filter(x => x !== null).map(x => h('th', {}, x)))),
      h('tbody', {}, l.map(m => h('tr', { class: 'mv-' + m.tipo },
        h('td', {}, fmtDateTime(m.fecha)), h('td', {}, TIPOS[m.tipo] || m.tipo, m.porQR ? ' 📷' : ''),
        conArticulo ? h('td', {}, h('a', { href: `#/almacen/art/${encodeURIComponent(m.articuloId)}` }, m.codigo), h('div', { class: 'muted' }, m.descripcion)) : null,
        h('td', { class: 'num' }, `${m.signo < 0 ? '−' : '+'}${fmtN(m.cantidad)}`), h('td', { class: 'num muted' }, `${fmtN(m.stockAntes)} → ${fmtN(m.stockDespues)}`),
        h('td', {}, m.ot || '', m.equipo ? h('div', { class: 'muted' }, m.equipo) : null, m.obs || m.motivo ? h('div', { class: 'muted' }, [m.motivo, m.obs].filter(Boolean).join(' · ')) : null),
        h('td', {}, m.nombre),
        anular ? h('td', {}, m.tipo === 'anulacion' ? '' : h('button', { type: 'button', class: 'btn-sec btn-peq', title: 'Anular (borrar) movimiento', onclick: () => alAnular(m) }, '🗑')) : null)))));
  }
  async function vistaMovs(param) {
    const dias = Number(param) || 30;
    const desde = new Date(Date.now() - dias * 864e5).toISOString();
    let l = esSup() ? await S.db.almMovimientos({ desde }) : (await S.db.almMovimientos({ usuario: S.user.usuario })).filter(m => m.fecha >= desde);
    l.sort((a, b) => b.fecha.localeCompare(a.fecha));
    const f = { q: '', tipo: '' };
    const caja = h('div', {});
    const filtrados = () => buscarMov(l.filter(m => !f.tipo || m.tipo === f.tipo), f.q);
    const pint = () => rc(caja, h('div', { class: 'muted' }, `${filtrados().length} movimientos · ${filtrados().filter(m => m.porQR).length} leídos por QR`),
      tablaMovs(filtrados(), { anular: esSup(), alAnular: async m => {
        const motivo = prompt(`Anular ${TIPOS[m.tipo]} de ${fmtN(m.cantidad)} ${m.unidad} · ${m.codigo} (${m.nombre}).\nEl stock se corrige y queda registro de la anulación.\n\nMotivo:`);
        if (motivo === null) return;
        if (!motivo.trim()) return toast('Indique el motivo', 'error');
        try { await S.db.almAnular(m, motivo.trim(), { usuario: S.user.usuario, nombre: S.user.nombre }); invalidar(); toast('Movimiento anulado'); pintar(await vistaMovs(param)); } catch (e) { toast(mensajeError(e), 'error', 6000); }
      } }));
    pint();
    return h('div', {}, migas(),
      h('h1', {}, esSup() ? 'Movimientos del almacén' : 'Mis movimientos'),
      h('div', { class: 'fila-filtros' },
        h('select', { onchange: e => navegar(`#/almacen/movs/${e.target.value}`) }, [7, 30, 90, 365].map(n => h('option', { value: n, selected: n === dias }, `Últimos ${n} días`))),
        h('select', { onchange: e => { f.tipo = e.target.value; pint(); } }, h('option', { value: '' }, 'Todos los tipos'), Object.entries(TIPOS).map(([k, t]) => h('option', { value: k }, t))),
        h('input', { type: 'search', placeholder: 'OT, código, equipo, técnico…', oninput: e => { f.q = e.target.value; pint(); } }),
        esSup() ? h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => exportarMovs(filtrados(), dias) }, '⬇ Excel') : null),
      caja);
  }
  const buscarMov = (l, q) => { const ps = norm(q).split(/\s+/).filter(Boolean); return ps.length ? l.filter(m => { const t = norm(`${m.ot} ${m.codigo} ${m.descripcion} ${m.equipo} ${m.nombre} ${m.vale}`); return ps.every(p => t.includes(p)); }) : l; };
  async function exportarMovs(l, dias) {
    const filas = [['Fecha', 'Tipo', 'Vale', 'Código', 'Descripción', 'Ubicación', 'Cantidad', 'Unidad', 'Stock antes', 'Stock después', 'OT', 'Equipo', 'Observaciones', 'Motivo', 'QR', 'Usuario'].map(v => ({ v, s: ESTILO.cabecera })),
      ...l.map(m => [fmtDateTime(m.fecha), TIPOS[m.tipo] || m.tipo, m.vale, m.codigo, m.descripcion, m.ubicacion, (m.signo < 0 ? -1 : 1) * Number(m.cantidad), m.unidad, m.stockAntes, m.stockDespues, m.ot, m.equipo, m.obs, m.motivo, m.porQR ? 'SÍ' : 'NO', m.nombre])];
    const f = new File([escribirXLSX([{ nombre: 'Movimientos', filas, anchos: [16, 16, 26, 14, 40, 10, 10, 8, 11, 12, 14, 22, 30, 24, 5, 20] }])], `Movimientos_almacen_${PLANTA}_${dias}d.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    pintar(vistaCompartir(f, { asunto: `Movimientos del almacén ${PLANTA} (${dias} días)`, texto: `Movimientos del almacén de ${PLANTA}, últimos ${dias} días.`, alFinalizar: () => navegar('#/almacen/movs'), textoFin: 'Volver' }));
  }

  // ============================================================ REGISTRO NUEVO / EDITAR
  async function vistaForm(idEditar) {
    if (idEditar && !esSup()) return h('div', { class: 'card' }, 'Solo los supervisores pueden editar artículos.');
    const lista = await articulos();
    const orig = idEditar ? await S.db.almArticulo(idEditar) : null;
    if (idEditar && !orig) return h('div', { class: 'card' }, 'Artículo no encontrado.');
    const val = idEditar ? ((await valores())[idEditar] || {}) : {};
    const A = orig ? { ...orig } : { codigo: '', descripcion: '', referencia: '', ubicacion: '', cantidad: '', unidad: 'ud', stockMin: '' };
    const P = { precio: val.precio ?? '', proveedor: val.proveedor ?? '' };
    let fotos = idEditar ? (await S.db.almFotos(idEditar)).map(f => ({ data: f.data, w: f.w, h: f.h })) : [];
    let fotosCambiadas = false;
    const u0 = parseUbic(A.ubicacion);
    const U = { est: u0?.est ?? '', balda: u0?.balda ?? 'A', col: u0?.col ?? 1, niv: u0?.niv ?? 1, libre: !!A.ubicacion && !u0, txt: !u0 ? A.ubicacion : '' };
    const mapa = h('div', { class: 'alm-mapa' }), ubTxt = h('b', {}), aviso = h('div', {});
    const ubic = () => U.libre ? String(U.txt || '').trim().toUpperCase() : (U.est ? `${U.est}${U.balda}-${U.col}${U.niv}` : '');
    const pintMapa = () => {
      const t = ubic(); ubTxt.textContent = t || '—';
      mapa.innerHTML = t ? svgMapa(t, lista.filter(x => x.id !== idEditar).map(x => x.ubicacion)) : '<p class="muted c">Indique la estantería para ver la localización.</p>';
      const ocup = lista.filter(x => x.id !== idEditar && normUbic(x.ubicacion) === normUbic(t));
      rc(aviso, ocup.length ? h('div', { class: 'aviso aviso-aviso' }, `En ${t} ya hay: ${ocup.map(x => x.codigo).join(', ')}`) : null);
    };
    const sel = (k, ops) => h('select', { onchange: e => { U[k] = isNaN(Number(e.target.value)) ? e.target.value : Number(e.target.value); pintMapa(); } }, ops.map(o => h('option', { value: o, selected: String(U[k]) === String(o) }, o)));
    const cajaUb = h('div', {});
    const pintUb = () => rc(cajaUb, U.libre
      ? h('div', { class: 'campo' }, h('label', {}, 'Ubicación (texto libre)'), h('input', { type: 'text', value: U.txt, oninput: e => { U.txt = e.target.value; pintMapa(); } }))
      : h('div', { class: 'alm-ub-grid' },
        h('div', { class: 'campo' }, h('label', {}, 'Estantería *'), h('input', { type: 'number', min: 1, max: 999, value: U.est, inputmode: 'numeric', oninput: e => { U.est = e.target.value ? Number(e.target.value) : ''; pintMapa(); } })),
        h('div', { class: 'campo' }, h('label', {}, 'Balda'), sel('balda', 'ABCDEFGH'.split(''))),
        h('div', { class: 'campo' }, h('label', {}, 'Gaveta: columna'), sel('col', [1, 2, 3, 4, 5, 6, 7, 8, 9])),
        h('div', { class: 'campo' }, h('label', {}, 'Gaveta: altura'), sel('niv', [1, 2, 3, 4, 5, 6, 7, 8, 9]))),
      h('label', { class: 'chk-inline' }, h('input', { type: 'checkbox', checked: U.libre, onchange: e => { U.libre = e.target.checked; pintUb(); pintMapa(); } }), ' Ubicación con otro formato'));
    pintUb(); pintMapa();
    const campo = (l, k, o = {}) => h('div', { class: 'campo' }, h('label', {}, l, o.req ? ' *' : ''),
      h('input', { type: o.tipo || 'text', value: A[k] ?? '', disabled: o.dis, inputmode: o.im, placeholder: o.ph || '', oninput: e => { A[k] = o.may ? e.target.value.toUpperCase() : e.target.value; } }), o.hint ? h('div', { class: 'hint' }, o.hint) : null);
    const cajaF = h('div', { class: 'fotos' });
    const inF = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'hidden', onchange: async e => {
      for (const f of e.target.files) { if (fotos.length >= 3) { toast('Máximo 3 fotos', 'error'); break; } try { fotos.push(await comprimirFoto(f, 1024, 0.7)); fotosCambiadas = true; } catch { toast('No se pudo leer la foto', 'error'); } }
      e.target.value = ''; pintF(); } });
    const pintF = () => rc(cajaF, fotos.map((f, i) => h('div', { class: 'th' }, h('img', { src: f.data }), h('button', { class: 'del', onclick: () => { fotos.splice(i, 1); fotosCambiadas = true; pintF(); } }, '×'))),
      fotos.length < 3 ? h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => inF.click() }, `📷 Añadir foto (${fotos.length}/3)`) : null);
    pintF();
    const err = h('div', {});
    const bG = h('button', { class: 'btn-verde btn-bloque', onclick: () => guardar() }, idEditar ? '💾 Guardar cambios' : '💾 Dar de alta');
    async function guardar() {
      rc(err);
      const codigo = String(A.codigo || '').trim().toUpperCase(), id = idEditar || idArticulo(codigo);
      const cant = num(A.cantidad), smin = A.stockMin === '' || A.stockMin === undefined ? 0 : num(A.stockMin), precio = P.precio === '' ? null : num(P.precio);
      const f = [];
      if (!codigo) f.push('código'); if (!String(A.descripcion || '').trim()) f.push('descripción'); if (!ubic()) f.push('ubicación');
      if (!(cant >= 0)) f.push('cantidad (número ≥ 0)'); if (!(smin >= 0)) f.push('stock mínimo (número)'); if (precio !== null && !(precio >= 0)) f.push('precio (número)');
      if (!idEditar && lista.some(x => x.id === id)) f.push(`el código ${codigo} ya existe`);
      if (f.length) return rc(err, h('div', { class: 'aviso aviso-error' }, 'Revise: ', f.join(' · ')));
      const ref = String(A.referencia || '').trim();
      if (!idEditar && ref && lista.some(x => norm(x.referencia) === norm(ref)) && !confirmar(`Ya hay un artículo con la referencia ${ref}. ¿Dar de alta igualmente?`)) return;
      bG.disabled = true;
      const ahora = new Date().toISOString();
      const datos = { codigo, descripcion: String(A.descripcion).trim(), referencia: ref, ubicacion: normUbic(ubic()), unidad: A.unidad || 'ud', stockMin: smin, actualizado: ahora };
      try {
        if (idEditar) {
          await S.db.almEditar(id, datos, fotosCambiadas ? fotos : null);
          if (cant !== Number(orig.cantidad)) await S.db.almRegistrar([{ id, contado: cant }], { tipo: 'ajuste', motivo: 'Edición de la ficha', usuario: S.user.usuario, nombre: S.user.nombre, vale: 'EDICION' });
        } else {
          const art = { ...datos, cantidad: cant, creadoPor: S.user.usuario, creadoNombre: S.user.nombre, creado: ahora, ultRecuento: ahora };
          const mov = cant > 0 ? { vale: 'ALTA', tipo: 'alta', articuloId: id, codigo, descripcion: datos.descripcion, ubicacion: datos.ubicacion, unidad: datos.unidad, cantidad: cant, signo: 1,
            stockAntes: 0, stockDespues: cant, ot: '', equipo: '', obs: 'Alta del artículo', motivo: '', porQR: false, usuario: S.user.usuario, nombre: S.user.nombre, fecha: ahora } : null;
          await S.db.almCrear(id, art, fotos.map(x => ({ data: x.data, w: x.w, h: x.h })), mov);
        }
        if (esSup() && (precio !== null || P.proveedor)) await S.db.almGuardarValor(id, { precio: precio ?? 0, proveedor: String(P.proveedor || '').trim(), actualizado: ahora });
        invalidar(); toast(idEditar ? 'Cambios guardados' : 'Artículo dado de alta');
        navegar(`#/almacen/art/${encodeURIComponent(id)}`);
      } catch (e) { bG.disabled = false; rc(err, h('div', { class: 'aviso aviso-error' }, mensajeError(e))); }
    }
    return h('div', {}, migas(idEditar ? `#/almacen/art/${encodeURIComponent(idEditar)}` : '#/almacen', idEditar ? '◀ Ficha' : '◀ Almacén'),
      h('h1', {}, idEditar ? `Editar ${orig.codigo}` : 'Registro nuevo'),
      !idEditar && esSup() ? h('div', { class: 'acciones-fila' }, h('a', { class: 'btn btn-sec', href: '#/almacen/importar' }, '📥 Importar desde Excel')) : null,
      h('div', { class: 'card' }, h('h3', {}, 'Datos del repuesto'),
        campo('Código repuesto', 'codigo', { req: true, dis: !!idEditar, may: true, hint: idEditar ? 'El código no se puede cambiar (identifica el QR).' : 'Único. Es el que lleva el QR.' }),
        campo('Descripción del repuesto', 'descripcion', { req: true }),
        campo('Referencia', 'referencia', { ph: 'Referencia del fabricante' }),
        h('div', { class: 'grid2' },
          campo(idEditar ? 'Cantidad (un cambio crea un ajuste)' : 'Cantidad inicial', 'cantidad', { req: true, im: 'decimal' }),
          h('div', { class: 'campo' }, h('label', {}, 'Unidad'), h('select', { onchange: e => { A.unidad = e.target.value; } }, UNIDADES.map(x => h('option', { value: x, selected: A.unidad === x }, x))))),
        campo('Stock mínimo (aviso)', 'stockMin', { im: 'decimal', hint: 'Si la cantidad llega a este valor, aparece en «Bajo mínimo».' })),
      h('div', { class: 'card' }, h('h3', {}, 'Ubicación'), cajaUb, h('div', {}, 'Ubicación: ', ubTxt), aviso, mapa),
      h('div', { class: 'card' }, h('h3', {}, 'Fotos (máximo 3)'), cajaF, inF),
      esSup() ? h('div', { class: 'card alm-valores' }, h('h3', {}, '💶 Valores (solo supervisores)'),
        h('div', { class: 'grid2' },
          h('div', { class: 'campo' }, h('label', {}, 'Precio unitario (€)'), h('input', { type: 'text', inputmode: 'decimal', value: P.precio, oninput: e => { P.precio = e.target.value; } })),
          h('div', { class: 'campo' }, h('label', {}, 'Proveedor'), h('input', { type: 'text', value: P.proveedor, oninput: e => { P.proveedor = e.target.value; } }))),
        h('p', { class: 'hint' }, 'Los técnicos no ven estos datos.')) : null,
      err, bG);
  }

  // ============================================================ IMPORTAR EXCEL (supervisor)
  async function vistaImportar() {
    const caja = h('div', {});
    const inp = h('input', { type: 'file', accept: '.xlsx', onchange: async e => {
      const file = e.target.files[0]; if (!file) return;
      rc(caja, h('p', { class: 'muted' }, 'Leyendo…'));
      try { await previsualizar(await leerXLSX(await file.arrayBuffer()), file.name); } catch (x) { rc(caja, h('div', { class: 'aviso aviso-error' }, x.message)); }
    } });
    async function previsualizar({ filas }, nombre) {
      const ic = filas.findIndex(f => f.some(c => norm(c).includes('codigo repuesto')));
      if (ic < 0) throw new Error('No se encuentra la fila de títulos (columna «CODIGO REPUESTO»).');
      const cab = filas[ic].map(c => norm(c));
      const col = t => cab.findIndex(c => c.startsWith(norm(t)));
      const C = { ub: col('ubicac'), cod: col('codigo repuesto'), des: col('descripcion'), ref: col('referencia'), can: col('cantidad'), uni: col('unidad'), min: col('stock m'), pre: col('precio'), prov: col('proveedor') };
      const [lista, val] = await Promise.all([articulos(true), valores(true)]);
      const vistos = new Set(), nuevos = [], cambios = [], errores = [];
      filas.slice(ic + 1).forEach((f, i) => {
        const fila = ic + i + 2, g = k => C[k] >= 0 ? f[C[k]] : undefined;
        if (!f.some(x => x !== null && x !== undefined && String(x).trim() !== '')) return;
        const codigo = String(g('cod') ?? '').trim().toUpperCase();
        if (!codigo) return errores.push(`Fila ${fila}: sin código`);
        const id = idArticulo(codigo);
        if (vistos.has(id)) return errores.push(`Fila ${fila}: código ${codigo} repetido en la Excel`); vistos.add(id);
        const cant = g('can') === undefined || g('can') === null || g('can') === '' ? 0 : num(g('can'));
        if (!(cant >= 0)) return errores.push(`Fila ${fila}: cantidad no válida (${g('can')})`);
        const d = { codigo, descripcion: String(g('des') ?? '').trim(), referencia: String(g('ref') ?? '').trim(), ubicacion: normUbic(g('ub')), unidad: String(g('uni') ?? '').trim() || 'ud',
          stockMin: num(g('min')) >= 0 ? num(g('min')) : 0, cantidad: cant, precio: g('pre') === undefined || g('pre') === null || g('pre') === '' ? null : num(g('pre')), proveedor: String(g('prov') ?? '').trim() };
        if (!d.descripcion) return errores.push(`Fila ${fila}: ${codigo} sin descripción`);
        if (d.precio !== null && !(d.precio >= 0)) d.precio = null;
        const ex = lista.find(a => a.id === id);
        if (!ex) nuevos.push({ id, ...d });
        else {
          const dif = ['descripcion', 'referencia', 'ubicacion', 'unidad', 'stockMin', 'cantidad'].filter(k => String(ex[k] ?? '') !== String(d[k] ?? ''));
          if (d.precio !== null && Number(val[id]?.precio) !== d.precio) dif.push('precio');
          if (dif.length) cambios.push({ id, ex, d, dif });
        }
      });
      const bI = h('button', { class: 'btn-verde btn-bloque', disabled: !nuevos.length && !cambios.length, onclick: () => importar() }, `Importar (${nuevos.length} nuevos · ${cambios.length} con cambios)`);
      const prog = h('div', {});
      async function importar() {
        if (!confirmar(`Se darán de alta ${nuevos.length} artículos y se actualizarán ${cambios.length}. Los cambios de cantidad quedan como ajustes en el historial. ¿Continuar?`)) return;
        bI.disabled = true; let n = 0; const tot = nuevos.length + cambios.length, ahora = new Date().toISOString(), fallos = [];
        const paso = () => { n++; prog.textContent = `${n} / ${tot}`; };
        for (const x of nuevos) {
          try {
            await S.db.almCrear(x.id, { codigo: x.codigo, descripcion: x.descripcion, referencia: x.referencia, ubicacion: x.ubicacion, unidad: x.unidad, stockMin: x.stockMin, cantidad: x.cantidad,
              creadoPor: S.user.usuario, creadoNombre: S.user.nombre, creado: ahora, actualizado: ahora, ultRecuento: ahora }, [],
              x.cantidad > 0 ? { vale: 'IMPORTACION', tipo: 'alta', articuloId: x.id, codigo: x.codigo, descripcion: x.descripcion, ubicacion: x.ubicacion, unidad: x.unidad, cantidad: x.cantidad, signo: 1,
                stockAntes: 0, stockDespues: x.cantidad, ot: '', equipo: '', obs: `Importación Excel ${nombre}`, motivo: '', porQR: false, usuario: S.user.usuario, nombre: S.user.nombre, fecha: ahora } : null);
            if (x.precio !== null || x.proveedor) await S.db.almGuardarValor(x.id, { precio: x.precio ?? 0, proveedor: x.proveedor, actualizado: ahora });
          } catch (e) { fallos.push(`${x.codigo}: ${mensajeError(e)}`); }
          paso();
        }
        for (const c of cambios) {
          try {
            const { d } = c;
            await S.db.almEditar(c.id, { descripcion: d.descripcion, referencia: d.referencia, ubicacion: d.ubicacion, unidad: d.unidad, stockMin: d.stockMin, actualizado: ahora });
            if (c.dif.includes('cantidad')) await S.db.almRegistrar([{ id: c.id, contado: d.cantidad }], { tipo: 'ajuste', motivo: `Importación Excel ${nombre}`, usuario: S.user.usuario, nombre: S.user.nombre, vale: 'IMPORTACION' });
            if (c.dif.includes('precio') || d.proveedor) await S.db.almGuardarValor(c.id, { precio: d.precio ?? Number(val[c.id]?.precio) ?? 0, proveedor: d.proveedor || val[c.id]?.proveedor || '', actualizado: ahora });
          } catch (e) { fallos.push(`${c.d.codigo}: ${mensajeError(e)}`); }
          paso();
        }
        invalidar();
        rc(caja, h('div', { class: 'aviso ' + (fallos.length ? 'aviso-aviso' : 'aviso-info') }, `Importación terminada: ${tot - fallos.length} de ${tot} correctos.`),
          fallos.length ? h('ul', {}, fallos.map(x => h('li', {}, x))) : null, h('a', { class: 'btn btn-verde', href: '#/almacen/lista' }, 'Ver listado'));
      }
      rc(caja, h('div', { class: 'card' }, h('h3', {}, nombre),
        h('p', {}, `Nuevos: `, h('b', {}, nuevos.length), ` · Con cambios: `, h('b', {}, cambios.length), ` · Errores: `, h('b', {}, errores.length)),
        errores.length ? h('details', {}, h('summary', {}, 'Ver errores (no se importan)'), h('ul', {}, errores.slice(0, 200).map(x => h('li', {}, x)))) : null,
        cambios.length ? h('details', {}, h('summary', {}, 'Ver cambios'), h('ul', {}, cambios.slice(0, 200).map(c => h('li', {}, `${c.d.codigo}: `, c.dif.map(k => k === 'precio' ? `precio → ${c.d.precio}` : `${k}: ${c.ex[k] ?? '—'} → ${c.d[k]}`).join(' · '))))) : null),
        bI, prog);
    }
    return h('div', {}, migas('#/almacen/nuevo', '◀ Registro nuevo'),
      h('h1', {}, 'Importar desde Excel'),
      h('div', { class: 'card' },
        h('p', {}, 'Excel con las columnas: ', h('b', {}, COLS_XLSX.join(' · ')), '. Las 5 primeras son las de la plantilla del almacén; el resto son opcionales.'),
        h('ul', { class: 'muted' }, h('li', {}, 'Código nuevo → alta del artículo (la cantidad queda como alta en el historial).'),
          h('li', {}, 'Código existente → se actualizan los datos; si cambia la cantidad, se registra un ajuste.'),
          h('li', {}, 'Ubicación en formato 1B-11 (estantería, balda, gaveta).')),
        h('div', { class: 'acciones-fila' }, h('button', { type: 'button', class: 'btn-sec', onclick: () => descargar(plantilla()) }, '⬇ Descargar plantilla'), h('button', { type: 'button', class: 'btn-verde', onclick: () => inp.click() }, '📂 Elegir Excel')), inp),
      caja);
  }
  function plantilla() {
    const filas = [COLS_XLSX.map(v => ({ v, s: ESTILO.cabecera })), ['1B-11', 'R-0001', 'RODAMIENTO 6205-2RS', '6205-2RSH/C3', 4, 'ud', 2, 6.8, 'SKF']];
    return new File([escribirXLSX([{ nombre: 'Almacen', filas, anchos: [12, 18, 45, 22, 10, 8, 12, 16, 20] }])], `Plantilla_Almacen_${PLANTA}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ============================================================ EXPORTAR INVENTARIO VALORADO (supervisor)
  async function vistaExport() {
    const [lista, val] = await Promise.all([articulos(true), valores(true)]);
    const estanterias = [...new Set(lista.map(a => parseUbic(a.ubicacion)?.est).filter(Boolean))].sort((a, b) => a - b);
    const o = { est: '', conStock: false, movs: false };
    const datos = () => lista.filter(a => (!o.est || String(parseUbic(a.ubicacion)?.est) === o.est) && (!o.conStock || Number(a.cantidad) > 0))
      .map(a => ({ ...a, precio: Number(val[a.id]?.precio) || 0, proveedor: val[a.id]?.proveedor || '', valor: (Number(val[a.id]?.precio) || 0) * (Number(a.cantidad) || 0), bajo: bajo(a) }));
    const res = h('div', {});
    const pintRes = () => { const d = datos(); rc(res, h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('div', { class: 'v' }, d.length), h('div', { class: 'l' }, 'Artículos')),
      h('div', { class: 'kpi' }, h('div', { class: 'v' }, eur(d.reduce((s, x) => s + x.valor, 0))), h('div', { class: 'l' }, 'Valor total')),
      h('div', { class: 'kpi' }, h('div', { class: 'v' }, d.filter(x => !x.precio).length), h('div', { class: 'l' }, 'Sin precio')))); };
    pintRes();
    const filtroTxt = () => `${o.est ? 'Estantería ' + o.est : 'Todas las estanterías'}${o.conStock ? ' · solo con stock' : ''}`;
    const compartir = (f, tipo) => pintar(vistaCompartir(f, { asunto: `Inventario valorado almacén ${PLANTA} · ${fmtDate(new Date())}`,
      texto: `Inventario valorado del almacén de ${PLANTA} (${filtroTxt()}) · ${tipo}. Documento confidencial.`, alFinalizar: () => navegar('#/almacen/export'), textoFin: 'Volver' }));
    async function excel() {
      const d = datos(), cab = ['UBICACIÓN', 'CODIGO REPUESTO', 'DESCRIPCION DEL REPUESTO', 'REFERENCIA', 'UNIDAD', 'CANTIDAD', 'STOCK MÍNIMO', 'PRECIO UNITARIO (€)', 'VALOR (€)', 'PROVEEDOR', 'BAJO MÍNIMO'];
      const r0 = 3;   // fila de títulos (1-based)
      const filas = [[{ v: `Inventario valorado · Almacén ${PLANTA}`, s: ESTILO.titulo }], [`Emitido ${fmtDateTime(new Date())} por ${S.user.nombre} · ${filtroTxt()} · CONFIDENCIAL`], cab.map(v => ({ v, s: ESTILO.cabecera })),
        ...d.map((a, i) => { const r = r0 + 1 + i; return [a.ubicacion, a.codigo, a.descripcion, a.referencia, a.unidad || 'ud', { v: Number(a.cantidad) || 0, s: ESTILO.numero }, { v: Number(a.stockMin) || 0, s: ESTILO.numero },
          { v: a.precio, s: ESTILO.importe }, { f: `F${r}*H${r}`, v: a.valor, s: ESTILO.importe }, a.proveedor, a.bajo ? 'SÍ' : '']; }),
        ['', '', '', '', '', '', '', { v: 'TOTAL', s: ESTILO.negrita }, { f: `SUM(I${r0 + 1}:I${r0 + d.length})`, v: d.reduce((s, x) => s + x.valor, 0), s: ESTILO.totalImporte }]];
      const hojas = [{ nombre: 'Inventario valorado', filas, filaCabecera: 2, filtroHasta: r0 + d.length, anchos: [12, 18, 45, 22, 8, 10, 12, 16, 16, 20, 11] }];
      if (o.movs) {
        const m = (await S.db.almMovimientos({ desde: new Date(Date.now() - 90 * 864e5).toISOString() })).sort((a, b) => b.fecha.localeCompare(a.fecha));
        hojas.push({ nombre: 'Movimientos 90 días', filas: [['Fecha', 'Tipo', 'Código', 'Descripción', 'Cantidad', 'Unidad', 'OT', 'Equipo', 'Usuario', 'QR'].map(v => ({ v, s: ESTILO.cabecera })),
          ...m.map(x => [fmtDateTime(x.fecha), TIPOS[x.tipo] || x.tipo, x.codigo, x.descripcion, (x.signo < 0 ? -1 : 1) * Number(x.cantidad), x.unidad, x.ot, x.equipo, x.nombre, x.porQR ? 'SÍ' : 'NO'])], anchos: [16, 16, 14, 40, 10, 8, 14, 22, 20, 5] });
      }
      compartir(new File([escribirXLSX(hojas)], `Inventario_valorado_${PLANTA}_${new Date().toISOString().slice(0, 10)}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'Excel');
    }
    async function pdf(b) { b.disabled = true; try { compartir(await pdfInventario({ filas: datos(), planta: PLANTA, filtro: filtroTxt() }), 'PDF'); } catch (e) { b.disabled = false; toast(mensajeError(e), 'error'); } }
    const bP = h('button', { class: 'btn-sec', onclick: () => pdf(bP) }, '📄 PDF');
    return h('div', {}, migas(),
      h('h1', {}, 'Exportar inventario valorado'),
      h('div', { class: 'card' },
        h('div', { class: 'campo' }, h('label', {}, 'Estantería'), h('select', { onchange: e => { o.est = e.target.value; pintRes(); } }, h('option', { value: '' }, 'Todas'), estanterias.map(n => h('option', { value: String(n) }, `Estantería ${n}`)))),
        h('label', { class: 'chk-inline' }, h('input', { type: 'checkbox', onchange: e => { o.conStock = e.target.checked; pintRes(); } }), ' Solo artículos con stock'),
        h('label', { class: 'chk-inline' }, h('input', { type: 'checkbox', onchange: e => { o.movs = e.target.checked; } }), ' Excel: incluir hoja de movimientos (90 días)')),
      res,
      h('div', { class: 'acciones-fila' }, h('button', { class: 'btn-verde', onclick: excel }, '📗 Excel (.xlsx)'), bP),
      h('p', { class: 'muted' }, 'Después se puede enviar por WhatsApp o correo. El documento contiene precios: no reenviar a personal sin autorización.'));
  }

  // ============================================================ RECUENTO (supervisor)
  async function vistaRecuento() {
    const lista = await articulos(true);
    const estanterias = [...new Set(lista.map(a => parseUbic(a.ubicacion)?.est).filter(Boolean))].sort((a, b) => a - b);
    const o = { est: String(estanterias[0] || ''), soloPend: false }, cont = {};
    const caja = h('div', {}), err = h('div', {});
    const sel = () => lista.filter(a => (!o.est || String(parseUbic(a.ubicacion)?.est) === o.est || (o.est === 'otras' && !parseUbic(a.ubicacion))) && (!o.soloPend || sinRecuento(a)));
    const pint = () => rc(caja, h('div', { class: 'muted' }, `${sel().length} artículos · introduzca la cantidad contada (vacío = no contado)`),
      sel().map(a => h('div', { class: 'card alm-linea' }, h('div', { class: 'alm-ubic' }, a.ubicacion || '—'),
        h('div', { class: 'grow' }, h('b', {}, a.codigo), ' · ', a.descripcion, h('div', { class: 'muted' }, `Sistema: ${fmtN(a.cantidad)} ${a.unidad || 'ud'} · último recuento ${a.ultRecuento ? fmtDate(a.ultRecuento) : 'nunca'}`)),
        h('input', { type: 'text', inputmode: 'decimal', class: 'alm-contado', value: cont[a.id] ?? '', placeholder: 'Contado', oninput: e => { cont[a.id] = e.target.value; } }))));
    pint();
    const bG = h('button', { class: 'btn-verde btn-bloque', onclick: async () => {
      rc(err);
      const l = Object.entries(cont).filter(([, v]) => String(v).trim() !== '').map(([id, v]) => ({ id, contado: num(v) }));
      if (!l.length) return rc(err, h('div', { class: 'aviso aviso-error' }, 'No hay cantidades contadas.'));
      if (l.some(x => !(x.contado >= 0))) return rc(err, h('div', { class: 'aviso aviso-error' }, 'Hay cantidades no válidas.'));
      const dif = l.filter(x => Number(lista.find(a => a.id === x.id).cantidad) !== x.contado);
      if (!confirmar(`Recuento de ${l.length} artículos: ${dif.length} con diferencia. Se registrarán como ajustes. ¿Guardar?`)) return;
      bG.disabled = true;
      try {
        for (let i = 0; i < l.length; i += 20) await S.db.almRegistrar(l.slice(i, i + 20), { tipo: 'ajuste', motivo: `Recuento estantería ${o.est || '—'}`, usuario: S.user.usuario, nombre: S.user.nombre, vale: `RECUENTO-${new Date().toISOString().slice(0, 10)}` });
        invalidar();
        pintar(h('div', {}, migas(), h('div', { class: 'card' }, h('h2', {}, 'Recuento guardado'), h('p', {}, `${l.length} artículos contados · ${dif.length} ajustes.`),
          dif.length ? h('ul', {}, dif.map(x => { const a = lista.find(z => z.id === x.id); return h('li', {}, `${a.codigo} · ${a.descripcion}: ${fmtN(a.cantidad)} → ${fmtN(x.contado)}`); })) : null,
          h('a', { class: 'btn btn-verde', href: '#/almacen/recuento' }, 'Otro recuento'))));
      } catch (e) { bG.disabled = false; rc(err, h('div', { class: 'aviso aviso-error' }, mensajeError(e))); }
    } }, '💾 Guardar recuento');
    return h('div', {}, migas(),
      h('h1', {}, 'Recuento (inventario cíclico)'),
      h('p', { class: 'sub' }, `Recomendado: una estantería por semana, de modo que cada artículo se cuente al menos cada ${DIAS_RECUENTO} días.`),
      h('div', { class: 'fila-filtros' },
        h('select', { onchange: e => { o.est = e.target.value; pint(); } }, estanterias.map(n => h('option', { value: String(n) }, `Estantería ${n}`)), h('option', { value: 'otras' }, 'Otras ubicaciones'), h('option', { value: '' }, 'Todo el almacén')),
        h('label', { class: 'chk-inline' }, h('input', { type: 'checkbox', onchange: e => { o.soloPend = e.target.checked; pint(); } }), ` Solo sin recuento > ${DIAS_RECUENTO} días`)),
      caja, err, bG);
  }

  // ============================================================ ETIQUETAS QR (supervisor)
  async function vistaEtiquetas() {
    const lista = await articulos();
    const estanterias = [...new Set(lista.map(a => parseUbic(a.ubicacion)?.est).filter(Boolean))].sort((a, b) => a - b);
    const o = { est: '', q: '' }; const info = h('div', { class: 'muted' });
    const sel = () => buscar(lista.filter(a => !o.est || String(parseUbic(a.ubicacion)?.est) === o.est), o.q);
    const pint = () => { const n = sel().length; info.textContent = `${n} etiquetas · ${Math.ceil(n / 24)} hojas A4 (3 × 8, etiqueta 70 × 37 mm)`; };
    pint();
    const bG = h('button', { class: 'btn-verde btn-bloque', onclick: async () => {
      const l = sel(); if (!l.length) return toast('No hay artículos', 'error');
      bG.disabled = true; bG.textContent = 'Generando…';
      try {
        const imgs = l.map(a => etiquetaCanvas(a, PLANTA).toDataURL('image/png'));
        const f = await pdfEtiquetas(imgs, `Etiquetas_QR_${PLANTA}${o.est ? '_E' + o.est : ''}.pdf`);
        pintar(vistaCompartir(f, { asunto: `Etiquetas QR almacén ${PLANTA}`, texto: `Etiquetas QR del almacén (${l.length}).`, alFinalizar: () => navegar('#/almacen/etiquetas'), textoFin: 'Volver' }));
      } catch (e) { bG.disabled = false; bG.textContent = '🏷 Generar PDF de etiquetas'; toast(mensajeError(e), 'error'); }
    } }, '🏷 Generar PDF de etiquetas');
    return h('div', {}, migas(),
      h('h1', {}, 'Etiquetas QR'),
      h('div', { class: 'card' },
        h('div', { class: 'campo' }, h('label', {}, 'Estantería'), h('select', { onchange: e => { o.est = e.target.value; pint(); } }, h('option', { value: '' }, 'Todas'), estanterias.map(n => h('option', { value: String(n) }, `Estantería ${n}`)))),
        h('div', { class: 'campo' }, h('label', {}, 'Filtrar (opcional)'), h('input', { type: 'search', oninput: e => { o.q = e.target.value; pint(); } })), info,
        h('p', { class: 'hint' }, 'Imprimir al 100 % (sin «ajustar a la página») en hojas de etiquetas adhesivas A4 de 3 × 8 (70 × 37 mm) o en papel normal y recortar.')),
      bG);
  }

  // ============================================================ ROUTER
  async function vista(a, b) {
    switch (a) {
      case undefined: case '': return vistaHub();
      case 'lista': return vistaLista();
      case 'art': return vistaFicha(decodeURIComponent(b || ''));
      case 'qr': return vistaQR(b || '');
      case 'mov': return vistaMov();
      case 'movs': return vistaMovs(b);
      case 'nuevo': return vistaForm(null);
      case 'editar': return vistaForm(decodeURIComponent(b || ''));
      case 'importar': return esSup() ? vistaImportar() : vistaHub();
      case 'export': return esSup() ? vistaExport() : vistaHub();
      case 'recuento': return esSup() ? vistaRecuento() : vistaHub();
      case 'etiquetas': return esSup() ? vistaEtiquetas() : vistaHub();
    }
    return vistaHub();
  }
  const bajoMinimo = async () => (await articulos()).filter(bajo).length;
  return { vista, bajoMinimo, hayVale: () => !!(V && V.lineas.length) };
}
