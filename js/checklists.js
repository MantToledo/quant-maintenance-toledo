// =====================================================================
//  Registro diario · TOLEDO
//  Dos check lists que rellenan los técnicos y el supervisor importa en
//  sus Excel de SharePoint ("Importar desde la APP"):
//   · Check list diario BACTOFUGADORA  → colección chkBacto
//   · Check list SOPLANTE (semanal, como la hoja de papel) → chkSoplante
//  Un registro se puede corregir o borrar mientras no esté importado.
// =====================================================================
import { h, toast, confirmar, pad2, isoWeek, mondayOf, fmtDate, fmtDateTime } from './utils.js?v=1.0.9';
import { tr } from './i18n.js?v=1.0.9';

export const CHECKS = {
  bacto: { col: 'chkBacto', titulo: 'Check list diario BACTOFUGADORA', ic: '🧪', color: '#2494A2',
    desc: 'Horas de trabajo, nivel y aspecto del aceite. Una línea por día.' },
  soplante: { col: 'chkSoplante', titulo: 'Check list SOPLANTE', ic: '🌀', color: '#002C5F',
    desc: 'Lectura diaria de la soplante. Hoja semanal como la de papel.' },
};
export const SOPLANTES = ['A', 'B', 'C'];
const NIVEL = ['OK', 'BAJO', 'ALTO'], ASPECTO = ['OK', 'TURBIO', 'SUCIO'], OKNOK = ['OK', 'NOK'];
const DIAS = ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO', 'DOMINGO'];

const fISO = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const aFecha = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const sumar = (s, n) => { const d = aFecha(s); d.setDate(d.getDate() + n); return fISO(d); };
const ahoraHM = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const num = v => { const t = String(v ?? '').trim().replace(',', '.'); return t === '' ? null : Number(t); };
const fmtN = (v, dec) => v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const fechaCorta = s => { const d = aFecha(s); return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`; };
const kids = c => c.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== '');
const rc = (el, ...c) => el.replaceChildren(...kids(c));

export function crearModuloChecklists(ctx) {
  const { S, navegar, esSup, mensajeError } = ctx;
  const puedeEditar = r => esSup() || (r.usuario === S.user.usuario && !r.importadoEn);
  const migas = (href, txt, titulo) => h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href }, txt), titulo ? h('span', { class: 'migas-t' }, titulo) : null);
  const etqImp = r => r.importadoEn ? h('span', { class: 'etq ok' }, 'En la Excel') : h('span', { class: 'etq aviso' }, 'Pendiente de importar');

  // Botonera de opciones (OK / NOK…). Devuelve el nodo; el valor se guarda en obj[k].
  function opciones(obj, k, valores, alCambiar) {
    const cont = h('div', { class: 'seg' });
    const pintar = () => rc(cont, valores.map(v => h('button', { type: 'button', class: obj[k] === v ? (v === 'OK' ? 'sel-ok' : 'sel-nok') : '',
      onclick: () => { obj[k] = v; pintar(); alCambiar?.(); } }, tr(v))));
    pintar();
    return cont;
  }
  // signo: añade un botón ± (el teclado numérico de muchos Android no tiene el signo menos)
  const campoNum = (obj, k, etiqueta, ph, signo = false) => {
    const inp = h('input', { type: 'text', inputmode: 'decimal', value: obj[k] ?? '', placeholder: ph || '', oninput: e => { obj[k] = e.target.value.replace('−', '-'); } });
    if (!signo) return h('div', {}, h('label', {}, etiqueta), inp);
    const cambiar = () => { const v = String(inp.value || '').trim().replace('−', '-'); inp.value = v.startsWith('-') ? v.slice(1) : '-' + v; obj[k] = inp.value; inp.focus(); };
    return h('div', {}, h('label', {}, etiqueta), h('div', { class: 'num-signo' }, h('button', { type: 'button', class: 'btn-sec', title: 'Cambiar signo', onclick: cambiar }, '±'), inp));
  };

  // ---------------------------------------------------------------- menú
  async function vistaMenu() {
    const hoy = fISO(new Date());
    const ult = {};
    await Promise.all(Object.entries(CHECKS).map(async ([k, c]) => {
      try { const l = await S.db.checksRango(c.col, sumar(hoy, -10), hoy); ult[k] = l.sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora))[0]; } catch { }
    }));
    return h('div', {},
      migas('#/inicio', '◀ Inicio'),
      h('h1', {}, 'Registro diario'),
      h('p', { class: 'sub' }, 'Elija el check list. Al guardar, el supervisor lo importa en su Excel desde SharePoint.'),
      h('div', { class: 'tiles' }, Object.entries(CHECKS).map(([k, c]) => h('a', { class: 'tile', href: `#/registro/${k}`, style: { borderTopColor: c.color } },
        h('div', { class: 'tile-ic' }, c.ic), h('div', { class: 'tile-t' }, c.titulo), h('div', { class: 'tile-d' }, c.desc),
        h('div', { class: 'tile-d' }, ult[k] ? `${tr('Último')}: ${fechaCorta(ult[k].fecha)} ${ult[k].hora} · ${ult[k].tecnico}` : tr('Sin registros en los últimos 10 días'))))));
  }

  // ---------------------------------------------------------------- guardar / borrar
  async function guardar(col, id, R) {
    const base = { ...R, actualizado: new Date().toISOString(), actualizadoPor: S.user.nombre };
    delete base.id;
    if (!id) { base.usuario = S.user.usuario; base.tecnico = S.user.nombre; base.creado = new Date().toISOString(); }
    return S.db.guardarCheck(col, id, base);
  }
  async function borrar(col, r, vuelta) {
    if (!confirmar(`¿Borrar el registro del ${fmtDate(r.fecha)} ${r.hora}?`)) return;
    try { await S.db.borrarCheck(col, r.id); toast('Registro borrado'); navegar(vuelta); } catch (e) { toast(mensajeError(e), 'error'); }
  }

  // ---------------------------------------------------------------- BACTOFUGADORA
  async function vistaBacto(id) {
    const C = CHECKS.bacto, hoy = fISO(new Date());
    const lista = (await S.db.checksRango(C.col, sumar(hoy, -45), sumar(hoy, 1))).sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
    let R = id ? lista.find(x => x.id === id) || await S.db.leerCheck(C.col, id) : null;
    if (id && !R) return h('div', { class: 'card error' }, 'Registro no encontrado.');
    if (R && !puedeEditar(R)) return h('div', { class: 'card error' }, 'Este registro ya está en la Excel o es de otro técnico: solo el supervisor puede cambiarlo.');
    R = R ? { ...R } : { fecha: hoy, hora: ahoraHM(), horas: '', nivel: '', aspecto: '', obs: '' };
    const err = h('div', { class: 'error' });
    const anterior = () => lista.filter(x => x.id !== id && (x.fecha + x.hora) < (R.fecha + R.hora) && num(x.horas) !== null)[0];
    const btn = h('button', { class: 'btn-verde btn-bloque', onclick: async () => {
      err.textContent = '';
      const horas = num(R.horas);
      const falta = [];
      if (!R.fecha) falta.push(tr('fecha')); if (!R.hora) falta.push(tr('hora'));
      if (horas === null || !Number.isFinite(horas) || horas < 0) falta.push(tr('horas de trabajo (número)'));
      if (!R.nivel) falta.push(tr('nivel del aceite')); if (!R.aspecto) falta.push(tr('aspecto del aceite'));
      if ((R.nivel && R.nivel !== 'OK') || (R.aspecto && R.aspecto !== 'OK')) { if (!R.obs.trim()) falta.push(tr('observaciones (nivel o aspecto no OK)')); }
      if (falta.length) { err.textContent = tr('Falta:') + ' ' + falta.join(', '); return; }
      const ant = anterior();
      if (ant && horas < num(ant.horas) && !confirmar(`Las horas (${horas}) son menores que las del registro anterior (${ant.horas}, ${fmtDate(ant.fecha)}). ¿Guardar igualmente?`)) return;
      btn.disabled = true;
      try { await guardar(C.col, id, { ...R, horas, tipo: 'bacto' }); toast('Registro guardado'); navegar('#/registro/bacto'); }
      catch (e) { btn.disabled = false; err.textContent = mensajeError(e); }
    } }, id ? '💾 Guardar cambios' : '💾 Guardar');
    const ant0 = anterior();
    const form = h('div', { class: 'card' },
      h('h3', {}, id ? 'Corregir registro' : 'Nuevo registro'),
      h('div', { class: 'grid2' },
        h('div', {}, h('label', {}, 'Fecha'), h('input', { type: 'date', value: R.fecha, max: sumar(hoy, 1), onchange: e => { R.fecha = e.target.value; } })),
        h('div', {}, h('label', {}, 'Hora'), h('input', { type: 'time', value: R.hora, onchange: e => { R.hora = e.target.value; } }))),
      campoNum(R, 'horas', tr('Horas de trabajo (contador)'), ant0 ? `${tr('anterior')}: ${ant0.horas}` : ''),
      h('label', {}, 'Nivel del aceite'), opciones(R, 'nivel', NIVEL),
      h('label', {}, 'Aspecto del aceite'), opciones(R, 'aspecto', ASPECTO),
      h('label', {}, 'Observaciones'), h('textarea', { rows: 2, value: R.obs || '', oninput: e => { R.obs = e.target.value; } }),
      btn, err,
      id ? h('div', { class: 'acciones-fila' }, h('a', { class: 'btn btn-sec', href: '#/registro/bacto' }, 'Cancelar'),
        h('button', { class: 'btn-rojo', onclick: () => borrar(C.col, R, '#/registro/bacto') }, '🗑 Borrar')) : null);
    const filas = lista.map(r => h('div', { class: 'card chk-linea' + (r.nivel !== 'OK' || r.aspecto !== 'OK' ? ' chk-nok' : '') },
      h('div', { class: 'fila' },
        h('div', { class: 'grow' },
          h('b', {}, `${fechaCorta(r.fecha)} · ${r.hora}`), ` · ${fmtN(r.horas, 0)} h`,
          h('div', {}, h('span', { class: 'etq ' + (r.nivel === 'OK' ? 'ok' : 'mal') }, `${tr('Nivel')} ${tr(r.nivel || '—')}`), ' ',
            h('span', { class: 'etq ' + (r.aspecto === 'OK' ? 'ok' : 'mal') }, `${tr('Aspecto')} ${tr(r.aspecto || '—')}`), ' ', etqImp(r)),
          h('div', { class: 'muted' }, r.tecnico + (r.obs ? ` · 💬 ${r.obs}` : ''))),
        puedeEditar(r) && r.id !== id ? h('button', { class: 'btn-sec btn-peq', onclick: () => navegar(`#/registro/bacto/${r.id}`) }, 'Corregir') : null)));
    return h('div', {}, migas('#/registro', '◀ Registro diario', C.titulo), form,
      h('h2', {}, `${tr('Últimos 45 días')} (${lista.length})`),
      filas.length ? filas : h('div', { class: 'card muted' }, 'Sin registros.'));
  }

  // ---------------------------------------------------------------- SOPLANTE (hoja semanal)
  let filtroSop = 'todas';
  async function vistaSoplante(param) {
    const C = CHECKS.soplante;
    if (param === 'nueva') return formSoplante(null);
    if (param && !/^\d{4}-\d{2}$/.test(param)) return formSoplante(param);
    const { year, week } = isoWeek();
    const clave = param || `${year}-${pad2(week)}`;
    const [cy, cw] = clave.split('-').map(Number);
    const lunes = fISO(mondayOf(cy, cw)), domingo = sumar(lunes, 6);
    const mover = n => { const d = mondayOf(cy, cw); d.setDate(d.getDate() + 7 * n); const k = isoWeek(d); navegar(`#/registro/soplante/${k.year}-${pad2(k.week)}`); };
    const todas = (await S.db.checksRango(C.col, lunes, domingo)).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
    const cont = h('div', {}), chips = h('div', { class: 'chips filtros' });
    function pintarS() {
      const presentes = SOPLANTES.filter(s => todas.some(r => r.soplante === s));
      rc(chips, ['todas', ...SOPLANTES].map(s => h('button', { type: 'button', class: 'chip' + (filtroSop === s ? ' sel' : ''), onclick: () => { filtroSop = s; pintarS(); } },
        s === 'todas' ? `${tr('Todas')} (${todas.length})` : `${tr('Soplante')} ${s} (${todas.filter(r => r.soplante === s).length})`)));
      const l = todas.filter(r => filtroSop === 'todas' || r.soplante === filtroSop);
      const horas = l.map(r => num(r.horas)).filter(v => v !== null);
      const sops = filtroSop === 'todas' ? presentes.join(' / ') || '—' : filtroSop;
      const filas = [];
      for (let i = 0; i < 7; i++) {
        const f = sumar(lunes, i), delDia = l.filter(r => r.fecha === f);
        if (!delDia.length) { if (i < 6) filas.push(h('tr', { class: 'vacia' }, h('td', {}, h('b', {}, tr(DIAS[i])), h('div', { class: 'muted' }, fechaCorta(f))), h('td', { colSpan: 9, class: 'muted' }, '—'))); continue; }
        delDia.forEach(r => filas.push(h('tr', { class: (r.ruido === 'NOK' || r.visual === 'NOK' ? 'nok ' : '') + (puedeEditar(r) ? 'editable' : ''),
          onclick: () => { if (puedeEditar(r)) navegar(`#/registro/soplante/${r.id}`); } },
          h('td', {}, h('b', {}, tr(DIAS[i])), h('div', { class: 'muted' }, `${fechaCorta(f)} · ${r.hora}`), h('div', {}, `${fmtN(r.horas, 0)} h`)),
          h('td', { class: 'c' }, r.soplante),
          h('td', { class: 'c' }, tr(r.ruido || '—')),
          h('td', { class: 'c' }, `${fmtN(r.tImp, 1)} ºC`),
          h('td', {}, h('div', {}, `${tr('Eje')}: ${fmtN(r.tEje, 1)} ºC`), h('div', {}, `${tr('Piñones')}: ${fmtN(r.tPin, 1)} ºC`)),
          h('td', {}, h('div', {}, `${tr('Impulsión')}: ${fmtN(r.pImp, 2)} bar`), h('div', {}, `${tr('Aspiración')}: ${fmtN(r.pAsp, 0)} mbar`)),
          h('td', { class: 'c' }, tr(r.visual || '—')),
          h('td', {}, r.responsable || r.tecnico, h('div', {}, etqImp(r))))));
      }
      const obs = l.filter(r => (r.obs || '').trim());
      rc(cont,
        h('div', { class: 'card hoja-sop' },
          h('div', { class: 'hoja-tit' }, `CHECK LIST SOPLANTE ${sops} · ${tr('SEMANAL')} W${pad2(cw)}`),
          h('div', { class: 'hoja-cab' },
            h('div', {}, h('span', {}, tr('FECHA INICIO')), h('b', {}, fmtDate(lunes))),
            h('div', {}, h('span', {}, tr('HORAS INICIO SEMANA')), h('b', {}, horas.length ? fmtN(Math.min(...horas), 0) : '—')),
            h('div', {}, h('span', {}, tr('HORAS FINAL SEMANA')), h('b', {}, horas.length ? fmtN(Math.max(...horas), 0) : '—'))),
          h('div', { class: 'scroll-x' }, h('table', { class: 't t-sop' },
            h('thead', {}, h('tr', {}, ['Día / horas', 'Soplante', 'Ruido', 'Tª impulsión', 'Tª aceite', 'Presiones', 'Inspección visual', 'Técnico'].map(t => h('th', {}, tr(t))))),
            h('tbody', {}, filas))),
          h('div', { class: 'hoja-obs' }, h('b', {}, tr('OBSERVACIONES')),
            obs.length ? obs.map(r => h('div', {}, `${fechaCorta(r.fecha)} (${r.soplante}): ${r.obs}`)) : h('div', { class: 'muted' }, '—'))),
        h('p', { class: 'muted' }, 'Toque una fila para corregirla (solo las suyas y antes de que el supervisor la importe).'));
    }
    pintarS();
    return h('div', {}, migas('#/registro', '◀ Registro diario', C.titulo),
      h('div', { class: 'nav-semana' }, h('button', { onclick: () => mover(-1) }, '◀'),
        h('div', { class: 'grow' }, h('b', {}, `${tr('Semana')} ${cw}/${cy}`), h('div', { class: 'muted' }, `${fmtDate(lunes)} – ${fmtDate(domingo)}`)),
        h('button', { onclick: () => mover(1) }, '▶')),
      h('button', { class: 'btn-verde btn-bloque', onclick: () => navegar('#/registro/soplante/nueva') }, '+ Nueva lectura'),
      chips, cont);
  }

  async function formSoplante(id) {
    const C = CHECKS.soplante, hoy = fISO(new Date());
    let R = id ? await S.db.leerCheck(C.col, id) : null;
    if (id && !R) return h('div', { class: 'card error' }, 'Registro no encontrado.');
    if (R && !puedeEditar(R)) return h('div', { class: 'card error' }, 'Este registro ya está en la Excel o es de otro técnico: solo el supervisor puede cambiarlo.');
    const recientes = (await S.db.checksRango(C.col, sumar(hoy, -21), sumar(hoy, 1))).sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
    const ultimo = recientes.find(x => x.id !== id);
    R = R ? { ...R } : { fecha: hoy, hora: ahoraHM(), soplante: ultimo?.soplante || '', horas: '', ruido: '', tImp: '', tEje: '', tPin: '', pImp: '', pAsp: '', visual: '', responsable: S.user.nombre, obs: '' };
    const semanaDe = f => { const k = isoWeek(aFecha(f)); return `${k.year}-${pad2(k.week)}`; };
    const vuelta = () => `#/registro/soplante/${semanaDe(R.fecha)}`;
    const err = h('div', { class: 'error' });
    const refHoras = h('div', { class: 'muted' });
    const pintarRef = () => {
      const a = recientes.find(x => x.id !== id && x.soplante === R.soplante && (x.fecha + x.hora) < (R.fecha + R.hora) && num(x.horas) !== null);
      refHoras.textContent = a ? `${tr('Última lectura de la soplante')} ${R.soplante}: ${a.horas} h (${fechaCorta(a.fecha)})` : '';
    };
    pintarRef();
    const btn = h('button', { class: 'btn-verde btn-bloque', onclick: async () => {
      err.textContent = '';
      const v = { horas: num(R.horas), tImp: num(R.tImp), tEje: num(R.tEje), tPin: num(R.tPin), pImp: num(R.pImp), pAsp: num(R.pAsp) };
      const falta = [];
      if (!R.fecha || !R.hora) falta.push(tr('fecha y hora'));
      if (!R.soplante) falta.push(tr('soplante'));
      const nombres = { horas: 'horas', tImp: 'Tª impulsión', tEje: 'Tª aceite eje', tPin: 'Tª aceite piñones', pImp: 'presión impulsión', pAsp: 'presión aspiración' };
      Object.entries(v).forEach(([k, x]) => { if (x === null || !Number.isFinite(x)) falta.push(tr(nombres[k])); });
      if (!R.ruido) falta.push(tr('ruido')); if (!R.visual) falta.push(tr('inspección visual'));
      if ((R.ruido === 'NOK' || R.visual === 'NOK') && !R.obs.trim()) falta.push(tr('observaciones (ruido o inspección NOK)'));
      if (falta.length) { err.textContent = tr('Falta:') + ' ' + falta.join(', '); return; }
      const avisos = [];
      if (v.pImp > 5) avisos.push(`${tr('presión de impulsión')} ${v.pImp} bar (¿mbar?)`);
      if (v.pAsp > 0) avisos.push(`${tr('presión de aspiración positiva')} (${v.pAsp} mbar)`);
      [['tImp', 'Tª impulsión'], ['tEje', 'Tª eje'], ['tPin', 'Tª piñones']].forEach(([k, t]) => { if (v[k] > 110 || v[k] < 0) avisos.push(`${tr(t)} ${v[k]} ºC`); });
      const a = recientes.find(x => x.id !== id && x.soplante === R.soplante && (x.fecha + x.hora) < (R.fecha + R.hora) && num(x.horas) !== null);
      if (a && v.horas < num(a.horas)) avisos.push(`${tr('horas menores que la lectura anterior')} (${a.horas})`);
      if (avisos.length && !confirmar(`${tr('Revise')}: ${avisos.join(' · ')}. ¿Guardar igualmente?`)) return;
      btn.disabled = true;
      try { await guardar(C.col, id, { ...R, ...v, responsable: (R.responsable || '').trim() || S.user.nombre, tipo: 'soplante' }); toast('Lectura guardada'); navegar(vuelta()); }
      catch (e) { btn.disabled = false; err.textContent = mensajeError(e); }
    } }, id ? '💾 Guardar cambios' : '💾 Guardar lectura');
    const chipsS = h('div', { class: 'chips' });
    const pintarS = () => rc(chipsS, SOPLANTES.map(s => h('button', { type: 'button', class: 'chip' + (R.soplante === s ? ' sel' : ''), onclick: () => { R.soplante = s; pintarS(); pintarRef(); } }, `${tr('Soplante')} ${s}`)));
    pintarS();
    return h('div', {}, migas(vuelta(), '◀ Hoja de la semana', C.titulo),
      h('div', { class: 'card' },
        h('h3', {}, id ? 'Corregir lectura' : 'Nueva lectura'),
        h('div', { class: 'grid2' },
          h('div', {}, h('label', {}, 'Fecha'), h('input', { type: 'date', value: R.fecha, max: sumar(hoy, 1), onchange: e => { R.fecha = e.target.value; pintarRef(); } })),
          h('div', {}, h('label', {}, 'Hora'), h('input', { type: 'time', value: R.hora, onchange: e => { R.hora = e.target.value; pintarRef(); } }))),
        h('label', {}, 'Soplante'), chipsS,
        campoNum(R, 'horas', tr('Horas (contador)')), refHoras,
        h('label', {}, 'Ruido'), opciones(R, 'ruido', OKNOK),
        h('div', { class: 'grid2' },
          campoNum(R, 'tImp', tr('Tª impulsión (ºC)')),
          campoNum(R, 'tEje', tr('Tª aceite · eje (ºC)')),
          campoNum(R, 'tPin', tr('Tª aceite · piñones (ºC)')),
          campoNum(R, 'pImp', tr('Presión impulsión (bar)'), 'ej. 0,65'),
          campoNum(R, 'pAsp', tr('Presión aspiración (mbar)'), 'ej. -10 (± para el signo)', true)),
        h('label', {}, 'Inspección visual'), opciones(R, 'visual', OKNOK),
        h('label', {}, 'Técnico / responsable'), h('input', { value: R.responsable || '', oninput: e => { R.responsable = e.target.value; } }),
        h('label', {}, 'Observaciones'), h('textarea', { rows: 2, value: R.obs || '', oninput: e => { R.obs = e.target.value; } }),
        btn, err,
        id ? h('div', { class: 'acciones-fila' }, h('a', { class: 'btn btn-sec', href: vuelta() }, 'Cancelar'),
          h('button', { class: 'btn-rojo', onclick: () => borrar(C.col, R, vuelta()) }, '🗑 Borrar')) : null));
  }

  async function vista(b, c) {
    if (b === 'bacto') return vistaBacto(c);
    if (b === 'soplante') return vistaSoplante(c);
    return vistaMenu();
  }
  return { vista };
}
