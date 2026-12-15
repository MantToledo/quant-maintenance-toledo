// =====================================================================
//  Parte de turno y Cierre de semana
//  · El supervisor planifica los partes (día, turno, técnico) con OT del
//    plan publicado desde la Excel "Seguimiento Programación - TOLEDO".
//  · El técnico registra horas, estado F/N/P/S, parada y comentarios, y
//    puede añadir trabajos. El PDF se imprime y firma en papel.
//  · Cierre de semana: plan publicado (estado en Máximo) frente a partes.
//  Los partes se guardan en Firebase (colección "partes") 90 días.
// =====================================================================
import { h, toast, confirmar, pad2, isoWeek, mondayOf } from './utils.js?v=1.2.1';
import { tr } from './i18n.js?v=1.2.1';
import { pdfParte, SEGURIDAD_PARTE } from './pdf.js?v=1.2.1';

export const TURNOS = ['Mañana', 'Tarde', 'Noche', 'Partido'];
export const DIAS_CONSERVAR_PARTES = 90;
const FIJAS = ['PREVENTIVOS', 'REGISTRO DIARIO (BACTOFUGADORA / SOPLANTE)', 'TRABAJOS TURNO'];
const ESTADOS_OT = [['F', 'Finalizado', 'ok'], ['N', 'No realizado', 'mal'], ['P', 'Pendiente', 'aviso'], ['S', 'En seguimiento', 'info']];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

const rc = (el, ...c) => el.replaceChildren(...c.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
const slug = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const idParte = (fecha, usuario, turno) => `${fecha}_${usuario}_${slug(turno)}`;
const fISO = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const aFecha = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const sumarDias = (s, n) => { const d = aFecha(s); d.setDate(d.getDate() + n); return fISO(d); };
const fechaTxt = s => { const d = aFecha(s); return `${tr(DIAS[d.getDay()])} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`; };
const claveSemana = s => { const { year, week } = isoWeek(aFecha(s)); return `${year}-${pad2(week)}`; };
const nuevaId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function minutos(t) {
  if (!t.horaIni || !t.horaFin) return null;
  const [a, b] = t.horaIni.split(':').map(Number), [c, d] = t.horaFin.split(':').map(Number);
  let m = (c * 60 + d) - (a * 60 + b); if (m < 0) m += 1440;
  return m;
}
const hm = m => m === null || m === undefined ? '—' : `${Math.floor(m / 60)}:${pad2(m % 60)}`;
const etqEstado = p => p.estado === 'entregado' ? h('span', { class: 'etq ok' }, 'Entregado')
  : p.estado === 'en_curso' ? h('span', { class: 'etq info' }, 'En curso') : h('span', { class: 'etq aviso' }, 'Planificado');

export function crearModuloPartes(ctx) {
  const { S, pintar, navegar, esSup, enrutar, mensajeError, vistaCompartir } = ctx;
  let USUARIOS = null;
  async function usuarios() {
    if (!USUARIOS) USUARIOS = (await S.db.listarUsuarios()).filter(u => u.activo !== false);
    return USUARIOS;
  }
  // ---------------------------------------------------------------- OT no planificadas sin finalizar
  // Trabajos añadidos fuera del plan (avería, OT nueva…) cuyo último registro en los partes no es F.
  // Se identifican por la OT o, si no tienen OT, por "raiz" (id del trabajo original que se continúa).
  const DIAS_ABIERTAS = 14;
  const ordTurno = t => Math.max(0, TURNOS.indexOf(t));
  const esFijaTxt = s => FIJAS.includes((s || '').trim().toUpperCase());
  const claveTarea = t => { const ot = (t.ot || '').trim().toUpperCase(); return ot ? 'OT:' + ot : 'ID:' + (t.raiz || t.id); };
  async function noPlanAbiertas(hasta, partesDadas) {
    const desde = sumarDias(hasta, -DIAS_ABIERTAS);
    const partes = (partesDadas || await S.db.partesRango(desde, hasta)).filter(p => p.fecha >= desde && p.fecha <= hasta);
    const planes = {};
    await Promise.all([...new Set(partes.map(p => claveSemana(p.fecha)))].map(async k => {
      try { const d = await S.db.leerProgramacion(k); planes[k] = new Set((d?.ots || []).map(o => (o.ot || '').trim().toUpperCase())); } catch { planes[k] = new Set(); }
    }));
    const ult = {};
    partes.sort((a, b) => a.fecha.localeCompare(b.fecha) || ordTurno(a.turno) - ordTurno(b.turno)).forEach(p => (p.tareas || []).forEach(t => {
      const ot = (t.ot || '').trim().toUpperCase(), k = claveTarea(t);
      const noPlan = (t.noPlan || t.raiz || t.origen === 'libre' || (t.origen === 'tecnico' && !t.deplan && !t.fija))
        && !(ot && planes[claveSemana(p.fecha)]?.has(ot)) && !(!ot && esFijaTxt(t.desc)) && !!(ot || (t.desc || '').trim());
      if (!noPlan && !ult[k]) return;   // trabajo del plan o fijo: solo cuenta si continúa uno no planificado
      const prev = ult[k];
      ult[k] = { clave: k, raiz: prev?.raiz || t.raiz || t.id, ot, desc: t.desc || prev?.desc || '', estado: t.estado || '', comentario: t.comentario || '',
        fecha: p.fecha, turno: p.turno, tecnico: p.tecnico, usuario: p.usuario, parteId: p.id,
        creada: prev?.creada || { fecha: p.fecha, tecnico: p.tecnico }, veces: (prev?.veces || 0) + 1,
        pasarA: t.estado === 'F' ? '' : (t.pasarA || ''), pasarANombre: t.estado === 'F' ? '' : (t.pasarANombre || ''), notaPase: t.estado === 'F' ? '' : (t.notaPase || '') };
    }));
    return Object.values(ult).filter(x => x.estado !== 'F').sort((a, b) => b.fecha.localeCompare(a.fecha) || ordTurno(b.turno) - ordTurno(a.turno));
  }
  const ESTADO_TXT = { '': 'sin estado (en curso)', N: 'N · No realizado', P: 'P · Pendiente', S: 'S · En seguimiento' };
  // pasada = la OT viene "pasada" por otro técnico: entra en seguimiento (S), en rojo y la primera del parte
  const tareaContinuar = (x, sup, pasada) => ({ id: nuevaId(), origen: sup ? 'libre' : 'tecnico', noPlan: true, raiz: x.raiz, ot: x.ot || '', desc: x.desc,
    horaIni: '', horaFin: '', estado: pasada ? 'S' : '', parada: '', comentario: '', ...(pasada ? { prioritaria: true, pasadaPor: x.tecnico, ...(x.notaPase ? { notaRecibida: x.notaPase } : {}) } : {}), continuaDe: `${fechaTxt(x.fecha)} · ${tr(x.turno)} · ${x.tecnico} · ${tr(ESTADO_TXT[x.estado] || x.estado)}` });
  const migasSup = titulo => h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: '#/sup' }, '◀ Supervisor'), h('span', { class: 'migas-t' }, titulo));

  // ================================================================ técnico
  async function vistaTecnico(param) {
    if (param && param !== 'nuevo') return editor(param, 'tec');
    const hoyS = fISO(new Date());
    const mios = (await S.db.partesUsuario(S.user.usuario)).filter(p => p.fecha >= sumarDias(hoyS, -30) && p.fecha <= sumarDias(hoyS, 7)).sort((a, b) => (b.fecha + b.turno).localeCompare(a.fecha + a.turno));
    const deHoy = mios.filter(p => p.fecha === hoyS), resto = mios.filter(p => p.fecha < hoyS);
    let pasadas = [];
    try { pasadas = (await noPlanAbiertas(hoyS)).filter(x => x.pasarA === S.user.usuario && !(deHoy.some(p => (p.tareas || []).some(t => claveTarea(t) === x.clave)))); } catch { pasadas = []; }
    const proximos = mios.filter(p => p.fecha > hoyS).sort((a, b) => (a.fecha + a.turno).localeCompare(b.fecha + b.turno));
    const form = h('div', { class: 'card hidden' });
    const fecha = h('input', { type: 'date', value: hoyS, max: sumarDias(hoyS, 1) });
    let turno = null;
    const chipsT = h('div', { class: 'chips' });
    const pintarT = () => chipsT.replaceChildren(...TURNOS.map(t => h('button', { type: 'button', class: 'chip' + (turno === t ? ' sel' : ''), onclick: () => { turno = t; pintarT(); } }, t)));
    pintarT();
    form.append(h('h3', {}, 'Nuevo parte'), h('label', {}, 'Fecha'), fecha, h('label', {}, 'Turno'), chipsT,
      h('button', { class: 'btn-verde btn-bloque', onclick: async () => {
        if (!turno) return toast('Elija el turno', 'error');
        const id = idParte(fecha.value, S.user.usuario, turno);
        try {
          const ya = await S.db.leerParte(id);
          if (!ya) await S.db.guardarParte(id, nuevoParte(fecha.value, turno, S.user.usuario, S.user.nombre, 'en_curso'));
          navegar(`#/parte/${id}`);
        } catch (e) { toast(mensajeError(e), 'error'); }
      } }, 'Abrir parte'));
    return h('div', {},
      h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: '#/inicio' }, '◀ Inicio')),
      h('h1', {}, 'Parte de turno'),
      h('p', { class: 'sub' }, 'Registre lo realizado en el turno. Al terminar, genere el PDF, imprímalo y pida la firma de los responsables de zona.'),
      h('h2', {}, `Hoy · ${fechaTxt(hoyS)}`),
      deHoy.length ? deHoy.map(tarjetaParte) : h('div', { class: 'card muted' }, 'No tiene parte asignado para hoy. Puede crearlo con "+ Nuevo parte".'),
      pasadas.length ? h('div', { class: 'card pasadas' }, h('h3', {}, `🔴 ${tr('Te han pasado')} (${pasadas.length}) · ${tr('hacer primero')}`),
        pasadas.map(x => h('div', { class: 'fila item-plan' }, h('div', { class: 'grow' }, x.ot ? h('b', {}, x.ot + ' · ') : null, x.desc,
          h('div', { class: 'muted' }, `${x.tecnico} · ${fechaTxt(x.fecha)} · ${tr(x.turno)} · ${tr(ESTADO_TXT[x.estado] || x.estado)}${x.comentario ? ' · 💬 ' + x.comentario : ''}`),
          x.notaPase ? h('div', { class: 'nota-pase' }, h('b', {}, `📝 ${tr('Nota de')} ${x.tecnico}: `), x.notaPase) : null),
          deHoy.length ? h('button', { type: 'button', class: 'btn-peq', onclick: async () => {
            try {
              const par = await S.db.leerParte(deHoy[0].id); par.tareas = par.tareas || [];
              if (par.tareas.some(t => claveTarea(t) === x.clave)) return toast(tr('Ya está en ese parte'), 'error');
              par.tareas.unshift(tareaContinuar(x, false, true)); par.actualizado = new Date().toISOString(); par.actualizadoPor = S.user.nombre;
              if (par.estado === 'planificado') par.estado = 'en_curso';
              const { id: _i, ...resto } = par; await S.db.guardarParte(deHoy[0].id, resto); navegar(`#/parte/${deHoy[0].id}`);
            } catch (e) { toast(mensajeError(e), 'error'); }
          } }, tr('+ A mi parte de hoy')) : null)),
        h('div', { class: 'muted' }, tr('Al abrir su parte de hoy se añaden solas, las primeras, en rojo y en seguimiento (S).'))) : null,
      h('button', { class: 'btn-sec btn-bloque', onclick: () => form.classList.toggle('hidden') }, '+ Nuevo parte'), form,
      proximos.length ? [h('h2', {}, 'Próximos días'), proximos.map(tarjetaParte)] : null,
      resto.length ? [h('h2', {}, 'Últimos 30 días'), resto.map(tarjetaParte)] : null);
  }
  function nuevoParte(fecha, turno, usuario, nombre, estado) {
    return { fecha, turno, usuario, tecnico: nombre, estado, tareas: [], seguridad: { ok: false }, cambioTurno: '',
      creadoPor: S.user.nombre, creado: new Date().toISOString(), actualizado: new Date().toISOString(), actualizadoPor: S.user.nombre };
  }
  function tarjetaParte(p) {
    const n = (p.tareas || []).length, f = (p.tareas || []).filter(t => t.estado === 'F').length;
    const ruta = esSup() && p.usuario !== S.user.usuario ? `#/sup/parte/${p.id}` : `#/parte/${p.id}`;
    return h('div', { class: 'card' }, h('div', { class: 'fila' },
      h('div', { class: 'grow' }, h('b', {}, `${fechaTxt(p.fecha)} · ${tr(p.turno)}`), h('div', { class: 'muted' }, `${p.tecnico} · ${n} trabajo(s) · ${f} finalizado(s)`),
        etqEstado(p), p.seguridad?.ok ? h('span', { class: 'etq ok', style: { marginLeft: '6px' } }, 'Seguridad ✔') : null),
      h('button', { class: 'btn-peq', onclick: () => navegar(ruta) }, 'Abrir')));
  }

  // ================================================================ editor (técnico y supervisor)
  async function editor(id, modo) {
    const p0 = await S.db.leerParte(id);
    if (!p0) return h('div', { class: 'card error' }, 'Parte no encontrado.');
    if (modo === 'tec' && p0.usuario !== S.user.usuario && !esSup()) return h('div', { class: 'card error' }, 'Este parte es de otro técnico.');
    const P = JSON.parse(JSON.stringify(p0));
    P.tareas = P.tareas || []; P.seguridad = P.seguridad || { ok: false };
    const sup = modo === 'sup';
    let otrosTec = [];
    try { otrosTec = (await usuarios()).filter(u => u.rol === 'tecnico' && u.usuario !== P.usuario).sort((a, b) => a.nombre.localeCompare(b.nombre)); } catch { otrosTec = []; }
    const esNoPlan = t => t.noPlan || t.raiz || t.origen === 'libre' || (t.origen === 'tecnico' && !t.deplan && !t.fija);
    let autoPasadas = 0;
    if (!sup && P.usuario === S.user.usuario && P.fecha === fISO(new Date()) && P.estado !== 'entregado') {
      try {
        const ya = new Set(P.tareas.map(claveTarea));
        const pas = (await noPlanAbiertas(P.fecha)).filter(x => x.pasarA === P.usuario && x.parteId !== id && !ya.has(x.clave));
        pas.reverse().forEach(x => P.tareas.unshift(tareaContinuar(x, false, true)));
        autoPasadas = pas.length;
      } catch { autoPasadas = 0; }
    }
    const estadoG = h('span', { class: 'muted guardado' }, '');
    let tGuardar = null;
    async function guardarYa() {
      clearTimeout(tGuardar); tGuardar = null;
      P.actualizado = new Date().toISOString(); P.actualizadoPor = S.user.nombre;
      try { await S.db.guardarParte(id, P); estadoG.textContent = `${tr('Guardado')} ${new Date().toTimeString().slice(0, 5)}`; }
      catch (e) { estadoG.textContent = tr('Sin guardar'); toast(mensajeError(e), 'error'); }
    }
    const marca = () => {
      if (!sup && P.estado === 'planificado') P.estado = 'en_curso';
      estadoG.textContent = tr('Guardando…');
      clearTimeout(tGuardar); tGuardar = setTimeout(guardarYa, 1200);
    };
    const cont = h('div', {});
    const rehacer = () => { const y = window.scrollY; pintarE(); window.scrollTo(0, y); marca(); };

    function cardTarea(t, i) {
      const puedeQuitar = sup || t.origen === 'tecnico';
      const tot = h('b', {}, hm(minutos(t)));
      const tiempo = () => { tot.textContent = hm(minutos(t)); };
      const inp = (k, attrs = {}) => h('input', { ...attrs, value: t[k] || '', oninput: e => { t[k] = e.target.value; tiempo(); marca(); } });
      const chips = h('div', { class: 'chips estados-ot' });
      const pintarC = () => chips.replaceChildren(...ESTADOS_OT.map(([k, txt, c]) => h('button', { type: 'button', title: txt,
        class: 'chip est-' + c + (t.estado === k ? ' sel' : ''), onclick: () => { t.estado = t.estado === k ? '' : k; pintarC(); marca(); } }, `${k} · ${tr(txt)}`)));
      pintarC();
      const editableTexto = sup || t.origen === 'tecnico';
      return h('div', { class: 'card tarea' + (t.estado === 'F' ? ' hecha' : t.prioritaria ? ' prioritaria' : '') },
        t.prioritaria && t.estado !== 'F' ? h('div', { class: 'etq mal prio' }, `🔴 ${tr('Hacer primero')} · ${tr('pasada por')} ${t.pasadaPor || '—'}`) : null,
        t.notaRecibida ? h('div', { class: 'nota-pase' }, h('b', {}, `📝 ${tr('Nota de')} ${t.pasadaPor || '—'}: `), t.notaRecibida) : null,
        h('div', { class: 'fila-tit' },
          h('b', {}, `${i + 1}.`),
          h('span', { class: 'etq ' + (t.origen === 'plan' || t.deplan ? 'info' : t.noPlan || t.origen === 'tecnico' ? 'aviso' : '') },
            tr(t.origen === 'plan' ? 'Plan' : t.origen === 'fija' || t.fija ? 'Fija' : t.noPlan ? 'No planificada' : t.deplan ? 'Plan · añadida por el técnico' : t.origen === 'tecnico' ? 'Añadida por el técnico' : 'Supervisor')),
          h('span', { class: 'grow' }),
          sup ? h('button', { type: 'button', class: 'btn-sec btn-peq', disabled: i === 0, onclick: () => { P.tareas.splice(i - 1, 0, P.tareas.splice(i, 1)[0]); rehacer(); } }, '▲') : null,
          sup ? h('button', { type: 'button', class: 'btn-sec btn-peq', disabled: i === P.tareas.length - 1, onclick: () => { P.tareas.splice(i + 1, 0, P.tareas.splice(i, 1)[0]); rehacer(); } }, '▼') : null,
          puedeQuitar ? h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { if (!confirmar('¿Quitar este trabajo del parte?')) return; P.tareas.splice(i, 1); rehacer(); } }, '🗑') : null),
        editableTexto
          ? h('div', { class: 'grid2' },
            h('div', {}, h('label', {}, 'OT (opcional)'), inp('ot', { placeholder: 'ES3300000', autocapitalize: 'characters' })),
            h('div', {}, h('label', {}, 'Descripción *'), h('textarea', { rows: 2, value: t.desc || '', oninput: e => { t.desc = e.target.value; marca(); } })))
          : h('div', {}, t.ot ? h('b', {}, t.ot + ' · ') : null, t.desc),
        t.continuaDe ? h('div', { class: 'muted' }, `↪ ${tr('Continúa de')} ${t.continuaDe}`) : null,
        h('div', { class: 'horas-parte' },
          h('div', {}, h('label', {}, 'Hora inicio'), inp('horaIni', { type: 'time' })),
          h('div', {}, h('label', {}, 'Hora fin'), inp('horaFin', { type: 'time' }))),
        h('div', { class: 'tiempo-total' }, h('span', {}, tr('Tiempo total') + ': '), tot),
        h('label', {}, 'Estado de la OT'), chips,
        h('div', { class: 'grid2' },
          h('div', {}, h('label', {}, 'Tiempo de parada en producción (min)'), inp('parada', { type: 'number', min: 0, inputmode: 'numeric', placeholder: 'Solo si hubo paro' })),
          h('div', {}, h('label', {}, 'Comentarios'), h('textarea', { rows: 2, value: t.comentario || '', oninput: e => { t.comentario = e.target.value; marca(); } }))),
        esNoPlan(t) && t.estado !== 'F' && otrosTec.length && (t.ot || (t.desc || '').trim()) ? h('div', { class: 'pasar-a' },
          h('label', {}, tr('👷 Pasar a otro técnico para que la continúe (opcional)')),
          h('select', { onchange: e => { const u = otrosTec.find(x => x.usuario === e.target.value); t.pasarA = u ? u.usuario : ''; t.pasarANombre = u ? u.nombre : ''; rehacer(); } },
            h('option', { value: '' }, tr('— Nadie: queda en la lista de no planificadas —')),
            otrosTec.map(u => h('option', { value: u.usuario, selected: t.pasarA === u.usuario }, u.nombre))),
          t.pasarA ? [h('label', {}, `${tr('Nota para')} ${t.pasarANombre}`), h('textarea', { rows: 2, placeholder: tr('Qué falta, dónde está el material, precauciones…'), value: t.notaPase || '', oninput: e => { t.notaPase = e.target.value; marca(); } })] : null,
          t.pasarA ? h('div', { class: 'muted' }, `${tr('La verá')} ${t.pasarANombre} ${tr('en Parte de turno → "Te han pasado" y en 📅 OT de la semana. Marque el estado (P, S o N) y deje en Comentarios lo que falta.')}`) : null) : null);
    }

    // Añadir desde el plan publicado
    const zonaPlan = h('div', {});
    async function abrirPlan() {
      if (zonaPlan.childNodes.length) return zonaPlan.replaceChildren();
      zonaPlan.replaceChildren(h('div', { class: 'cargando' }, 'Cargando…'));
      const clave = claveSemana(P.fecha);
      let doc = null, codigo = '';
      try {
        doc = await S.db.leerProgramacion(clave);
        if (sup) codigo = ((await usuarios()).find(u => u.usuario === P.usuario)?.codigoMaximo || '').toUpperCase();
        else codigo = (S.user.codigoMaximo || '').toUpperCase();
      } catch (e) { return zonaPlan.replaceChildren(h('div', { class: 'card error' }, mensajeError(e))); }
      // OT no planificadas sin finalizar (de cualquier técnico, últimos días)
      let abiertas = [], errAb = '';
      try { abiertas = (await noPlanAbiertas(P.fecha)).filter(x => x.parteId !== id); }
      catch (e) { errAb = mensajeError(e); }
      const zonaNP = h('div', {});
      function pintarNP() {
        const ya = new Set(P.tareas.map(claveTarea));
        const l = abiertas.filter(x => !ya.has(x.clave) && (!txtNP || (x.ot + ' ' + x.desc).toLowerCase().includes(txtNP)))
          .sort((a, b) => (b.pasarA === P.usuario) - (a.pasarA === P.usuario));
        rc(zonaNP, h('h3', {}, `${tr('OT no planificadas sin finalizar')} (${l.length})`),
          h('div', { class: 'muted' }, tr('Trabajos fuera del plan (avería, OT nueva…) que otro técnico dejó sin finalizar en los últimos 14 días. "+ Continuar" la añade a este parte; queda enlazada a la original.')),
          errAb ? h('div', { class: 'aviso aviso-aviso' }, `${tr('No se pudo leer la lista')}: ${errAb}. ${tr('El supervisor debe publicar las reglas de Firestore de la versión 1.8.0 o posterior.')}`) : null,
          ...(l.length ? l.map(x => h('div', { class: 'fila item-plan noplan' },
            h('div', { class: 'grow' }, h('span', { class: 'etq aviso' }, tr('No planificada')), ' ',
              x.pasarA ? h('span', { class: 'etq ' + (x.pasarA === P.usuario ? 'ok' : 'info') }, x.pasarA === P.usuario ? `👉 ${tr('Para')} ${P.tecnico}` : `👉 ${tr('Pasada a')} ${x.pasarANombre}`) : null, ' ',
              x.ot ? h('b', {}, x.ot + ' · ') : null, x.desc,
              h('div', { class: 'muted' }, `${tr('Último registro')}: ${fechaTxt(x.fecha)} · ${tr(x.turno)} · ${x.tecnico} · ${tr(ESTADO_TXT[x.estado] || x.estado)}${x.comentario ? ' · 💬 ' + x.comentario : ''}`),
              x.notaPase ? h('div', { class: 'nota-pase' }, h('b', {}, `📝 ${tr('Nota de')} ${x.tecnico}: `), x.notaPase) : null,
              x.creada.fecha !== x.fecha || x.creada.tecnico !== x.tecnico ? h('div', { class: 'muted' }, `${tr('Creada por')} ${x.creada.tecnico} · ${fechaTxt(x.creada.fecha)}`) : null),
            h('button', { type: 'button', class: 'btn-peq', onclick: () => { if (x.pasarA === P.usuario) P.tareas.unshift(tareaContinuar(x, sup, true)); else P.tareas.push(tareaContinuar(x, sup)); rehacer(); } }, tr('+ Continuar'))))
            : errAb ? [] : [h('div', { class: 'muted' }, tr('No hay OT no planificadas pendientes.'))]));
      }
      let txtNP = '';
      if (!doc) {
        pintarNP();
        return zonaPlan.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'aviso aviso-aviso' }, `La semana ${clave} no está publicada. En la Excel "Seguimiento Programación - TOLEDO" pulse 4 · PUBLICAR EN APP.`),
          h('input', { type: 'search', placeholder: tr('Buscar OT o descripción…'), oninput: e => { txtNP = e.target.value.toLowerCase(); pintarNP(); } }), zonaNP));
      }
      let soloMias = !!codigo, txt = '';
      const lista = h('div', {});
      const buscar = h('input', { type: 'search', placeholder: 'Buscar OT o descripción…', oninput: e => { txt = txtNP = e.target.value.toLowerCase(); pintarL(); pintarNP(); } });
      const chk = h('input', { type: 'checkbox', checked: soloMias, onchange: e => { soloMias = e.target.checked; pintarL(); } });
      function pintarL() {
        const ya = new Set(P.tareas.map(t => t.ot).filter(Boolean));
        const l = (doc.ots || []).filter(o => !ya.has(o.ot) && (!soloMias || (o.tec || '').toUpperCase().includes(codigo))
          && (!txt || (o.ot + ' ' + o.desc).toLowerCase().includes(txt)));
        lista.replaceChildren(...(l.length ? l.map(o => h('div', { class: 'fila item-plan' },
          h('div', { class: 'grow' }, h('b', {}, o.ot), ' · ', o.desc, h('div', { class: 'muted' }, `${o.tec || '—'} · ${o.ini || ''} · ${tr(o.res || '')}`)),
          h('button', { type: 'button', class: 'btn-peq', onclick: () => { P.tareas.push({ id: nuevaId(), origen: sup ? 'plan' : 'tecnico', ...(sup ? {} : { deplan: true }), ot: o.ot, desc: o.desc, horaIni: '', horaFin: '', estado: '', parada: '', comentario: '' }); rehacer(); } }, '+ Añadir')))
          : [h('div', { class: 'muted' }, 'No hay más OT que añadir con este filtro.')]));
      }
      pintarL(); pintarNP();
      const nPlan = (doc.ots || []).length;
      zonaPlan.replaceChildren(h('div', { class: 'card' }, h('h3', {}, `${tr('OT de la semana')} ${clave}`),
        h('div', {}, `${tr('Plan')}: ${nPlan} · ${tr('No planificadas sin finalizar')}: ${abiertas.length} · ${tr('Total')}: ${nPlan + abiertas.length}`),
        h('h3', {}, `${tr('Plan de la semana')} ${clave}`),
        h('div', { class: 'muted' }, `Datos de Máximo hasta ${doc.datosHasta || '—'} · publicado ${doc.publicado || '—'}`),
        codigo ? h('label', { class: 'check' }, chk, `Solo las de ${codigo}`) : h('div', { class: 'muted' }, 'Sin código de Máximo para este técnico (Más → Usuarios): se muestran todas.'),
        buscar, lista, h('hr', {}), zonaNP));
    }

    function pintarE() {
      const seg = h('div', { class: 'card' + (P.seguridad.ok ? ' seg-ok' : ' seg-pend') }, h('h3', {}, 'Seguridad antes de iniciar la tarea'),
        SEGURIDAD_PARTE.map((s, k) => h('label', { class: 'check' }, h('input', { type: 'checkbox', disabled: sup, checked: !!P.seguridad.ok || !!P.seguridad['c' + k], onchange: e => {
          P.seguridad['c' + k] = e.target.checked;
          P.seguridad.ok = SEGURIDAD_PARTE.every((_, j) => P.seguridad['c' + j]);
          if (P.seguridad.ok) P.seguridad.en = new Date().toISOString();
          rehacer();
        } }), `${k + 1}. ${tr(s)}`)),
        h('div', { class: 'muted' }, 'Asegurar limpieza antes y después de cada intervención para garantizar la seguridad alimentaria del producto.'));
      const totalMin = P.tareas.reduce((a, t) => a + (minutos(t) || 0), 0);
      const hechas = P.tareas.filter(t => t.estado === 'F').length;
      rc(cont,
        h('div', { class: 'card cab-parte' },
          h('h1', {}, 'Parte de turno'),
          h('div', {}, h('b', {}, P.tecnico), ` · ${fechaTxt(P.fecha)} · ${tr(P.turno)}`),
          h('div', { class: 'fila' }, etqEstado(P), h('span', { class: 'muted' }, `${hechas}/${P.tareas.length} ${tr('finalizados')} · ${hm(totalMin)} h`), h('span', { class: 'grow' }), estadoG),
          P.creadoPor ? h('div', { class: 'muted' }, `Planificado por ${P.creadoPor}`) : null),
        sup ? null : seg,
        P.tareas.length ? P.tareas.map(cardTarea) : h('div', { class: 'card muted' }, 'Sin trabajos. Añada trabajos con los botones de abajo.'),
        h('div', { class: 'card' }, h('h3', {}, 'Añadir trabajo'),
          h('div', { class: 'chips' }, FIJAS.map(f => h('button', { type: 'button', class: 'chip', onclick: () => { P.tareas.push({ id: nuevaId(), origen: sup ? 'fija' : 'tecnico', ...(sup ? {} : { fija: true }), ot: '', desc: f, horaIni: '', horaFin: '', estado: '', parada: '', comentario: '' }); rehacer(); } }, '+ ' + f))),
          h('div', { class: 'acciones-fila' },
            h('button', { type: 'button', class: 'btn-sec', onclick: () => { P.tareas.push({ id: nuevaId(), origen: sup ? 'libre' : 'tecnico', noPlan: true, ot: '', desc: '', horaIni: '', horaFin: '', estado: '', parada: '', comentario: '' }); rehacer(); } },
              sup ? '+ Trabajo libre' : '+ Trabajo no planificado (avería, OT nueva…)'),
            h('button', { type: 'button', class: 'btn-sec', onclick: abrirPlan }, '📅 OT de la semana (plan + no planificadas)')),
          zonaPlan),
        h('div', { class: 'card' }, h('h3', {}, 'Comentarios / cambio de turno'),
          h('textarea', { rows: 3, value: P.cambioTurno || '', oninput: e => { P.cambioTurno = e.target.value; marca(); } })),
        sup ? seg : null,
        h('div', { class: 'acciones-fila' },
          h('button', { class: 'btn-verde', onclick: async () => {
            await guardarYa();
            try { const f = await pdfParte(P); pintar(vistaCompartir(f, { asunto: `Parte de turno ${P.fecha} ${P.tecnico}`, texto: `Parte de turno ${fechaTxt(P.fecha)} · ${P.turno} · ${P.tecnico}`, alFinalizar: () => enrutar(), textoFin: tr('◀ Volver al parte') })); }
            catch (e) { toast('Error al generar el PDF: ' + mensajeError(e), 'error'); }
          } }, '📄 PDF para imprimir y firmar'),
          !sup && P.estado !== 'entregado' ? h('button', { onclick: async () => {
            const falta = [];
            if (!P.seguridad.ok) falta.push(tr('confirmar la seguridad'));
            if (!P.tareas.length) falta.push(tr('al menos un trabajo'));
            const sinEst = P.tareas.filter(t => !t.estado).length; if (sinEst) falta.push(`${sinEst} ${tr('trabajo(s) sin estado')}`);
            const sinDesc = P.tareas.filter(t => !(t.desc || '').trim()).length; if (sinDesc) falta.push(`${sinDesc} ${tr('trabajo(s) sin descripción')}`);
            if (falta.length) return toast(tr('Falta:') + ' ' + falta.join(', '), 'error');
            if (!confirmar('¿Entregar el parte? Después imprima el PDF y entréguelo firmado al supervisor.')) return;
            P.estado = 'entregado'; P.entregadoEn = new Date().toISOString();
            await guardarYa(); toast('Parte entregado'); navegar('#/parte');
          } }, '✔ Entregar parte') : null,
          sup ? h('button', { class: 'btn-rojo', onclick: async () => {
            if (!confirmar('¿Eliminar este parte? No se puede deshacer.')) return;
            clearTimeout(tGuardar);
            try { await S.db.borrarParte(id); toast('Parte eliminado'); navegar(`#/sup/partes/${P.fecha}`); } catch (e) { toast(mensajeError(e), 'error'); }
          } }, '🗑 Eliminar parte') : null),
        h('p', { class: 'muted' }, 'Se guarda solo mientras escribe. El documento oficial es el PDF impreso y firmado.'));
    }
    pintarE();
    if (autoPasadas) { marca(); setTimeout(() => toast(`${autoPasadas} ${tr('trabajo(s) pasados por otro técnico añadidos al principio del parte')}`), 300); }
    return h('div', {},
      h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: sup ? `#/sup/partes/${P.fecha}` : '#/parte' }, sup ? '◀ Partes del día' : '◀ Mis partes')),
      cont);
  }

  // ================================================================ supervisor · partes del día
  async function vistaSupPartes(fecha) {
    const hoyS = fISO(new Date());
    fecha = /^\d{4}-\d{2}-\d{2}$/.test(fecha || '') ? fecha : hoyS;
    const [us, partes] = await Promise.all([usuarios(), S.db.partesRango(fecha, fecha)]);
    const tecs = us.filter(u => u.rol === 'tecnico').sort((a, b) => a.nombre.localeCompare(b.nombre));
    const ir = f => navegar(`#/sup/partes/${f}`);
    const inpF = h('input', { type: 'date', value: fecha, onchange: e => e.target.value && ir(e.target.value) });
    async function planificar(u, turno) {
      const id = idParte(fecha, u.usuario, turno);
      try {
        if (!(await S.db.leerParte(id))) await S.db.guardarParte(id, nuevoParte(fecha, turno, u.usuario, u.nombre, 'planificado'));
        navegar(`#/sup/parte/${id}`);
      } catch (e) { toast(mensajeError(e), 'error'); }
    }
    async function copiarAyer(u) {
      const ayer = sumarDias(fecha, -1);
      const prev = (await S.db.partesRango(ayer, ayer)).filter(p => p.usuario === u.usuario);
      if (!prev.length) return toast(`${u.nombre}: ${tr('no tiene parte el día anterior')}`, 'error');
      let n = 0;
      for (const p of prev) {
        const id = idParte(fecha, u.usuario, p.turno);
        const ya = await S.db.leerParte(id) || nuevoParte(fecha, p.turno, u.usuario, u.nombre, 'planificado');
        const tienen = new Set((ya.tareas || []).map(t => (t.ot || '') + '|' + t.desc));
        (p.tareas || []).filter(t => t.estado !== 'F' && t.estado !== 'N').forEach(t => {
          if (tienen.has((t.ot || '') + '|' + t.desc)) return;
          const np = t.noPlan || t.raiz || t.origen === 'libre' || (t.origen === 'tecnico' && !t.deplan && !t.fija);
          ya.tareas.push({ id: nuevaId(), origen: t.origen === 'tecnico' ? (t.deplan ? 'plan' : t.fija ? 'fija' : 'libre') : t.origen, ...(np ? { noPlan: true, raiz: t.raiz || t.id } : {}), ot: t.ot || '', desc: t.desc, horaIni: '', horaFin: '', estado: '', parada: '', comentario: t.estado ? `${tr('Viene de')} ${fechaTxt(ayer)} (${t.estado})` : '' });
          n++;
        });
        await S.db.guardarParte(id, ya);
      }
      toast(`${n} ${tr('trabajo(s) copiados (fijos y pendientes de ayer)')}`); enrutar();
    }
    return h('div', {}, migasSup('Planificar Partes'),
      h('div', { class: 'nav-semana' },
        h('button', { onclick: () => ir(sumarDias(fecha, -1)) }, '◀'),
        h('div', { class: 'grow' }, h('b', {}, fechaTxt(fecha)), inpF),
        h('button', { onclick: () => ir(sumarDias(fecha, 1)) }, '▶')),
      fecha !== hoyS ? h('button', { class: 'btn-sec btn-bloque', onclick: () => ir(hoyS) }, 'Hoy') : null,
      tecs.map(u => {
        const mias = partes.filter(p => p.usuario === u.usuario).sort((a, b) => TURNOS.indexOf(a.turno) - TURNOS.indexOf(b.turno));
        const turnoChips = h('div', { class: 'chips hidden' }, TURNOS.map(t => h('button', { type: 'button', class: 'chip', onclick: () => planificar(u, t) }, t)));
        return h('div', { class: 'card' },
          h('div', { class: 'fila' }, h('div', { class: 'grow' }, h('b', {}, u.nombre), u.codigoMaximo ? h('span', { class: 'muted' }, ` · ${u.codigoMaximo}`) : null)),
          mias.length ? mias.map(p => {
            const n = (p.tareas || []).length, f = (p.tareas || []).filter(t => t.estado === 'F').length;
            return h('div', { class: 'fila sub-parte' }, h('div', { class: 'grow' }, h('b', {}, tr(p.turno)), ` · ${f}/${n} ${tr('finalizados')} `, etqEstado(p),
              p.seguridad?.ok ? h('span', { class: 'etq ok', style: { marginLeft: '4px' } }, 'Seguridad ✔') : null),
              h('button', { class: 'btn-peq', onclick: () => navegar(`#/sup/parte/${p.id}`) }, 'Abrir'));
          }) : h('div', { class: 'muted' }, 'Sin parte este día.'),
          h('div', { class: 'acciones-fila' },
            h('button', { class: 'btn-sec btn-peq', onclick: () => turnoChips.classList.toggle('hidden') }, '+ Planificar parte'),
            h('button', { class: 'btn-sec btn-peq', onclick: () => copiarAyer(u) }, '↻ Copiar pendientes de ayer')),
          turnoChips);
      }),
      h('p', { class: 'muted' }, `Los partes se conservan ${DIAS_CONSERVAR_PARTES} días en la app (Más → Sincronización). El registro oficial es el PDF firmado.`));
  }

  // ================================================================ supervisor · cierre de semana
  let filtroCierre = 'pend';
  async function vistaCierre(clave) {
    const { year, week } = isoWeek();
    if (!/^\d{4}-\d{2}$/.test(clave || '')) clave = `${year}-${pad2(week)}`;
    const [cy, cw] = clave.split('-').map(Number);
    const mover = n => { const d = mondayOf(cy, cw); d.setDate(d.getDate() + 7 * n); const k = isoWeek(d); navegar(`#/sup/cierre/${k.year}-${pad2(k.week)}`); };
    const nav = h('div', { class: 'nav-semana' }, h('button', { onclick: () => mover(-1) }, '◀'),
      h('div', { class: 'grow' }, h('b', {}, `${tr('Semana')} ${cw}/${cy}`)), h('button', { onclick: () => mover(1) }, '▶'));
    const [doc, us, resumen] = await Promise.all([S.db.leerProgramacion(clave), usuarios(), S.db.leerProgramacion(`resumen-${cy}`).catch(() => null)]);
    if (!doc) return h('div', {}, migasSup('Cierre de semana'), nav,
      h('div', { class: 'card' }, h('p', {}, `La semana ${clave} no está publicada en la app.`),
        h('p', { class: 'muted' }, 'En la Excel "Seguimiento Programación - TOLEDO": 2 · IMPORTAR COMPLETADAS y después 4 · PUBLICAR EN APP (publica la semana anterior, la actual y la siguiente).')));
    const hoyS = fISO(new Date()), hastaP = [doc.hasta, sumarDias(hoyS, 7)].sort()[1];
    const partes = await S.db.partesRango(doc.desde, hastaP);
    const tecs = us.filter(u => u.rol === 'tecnico').sort((a, b) => a.nombre.localeCompare(b.nombre));
    const nombre = {}; us.forEach(u => { if (u.codigoMaximo) nombre[u.codigoMaximo.toUpperCase()] = u.nombre; });
    const nomTec = tec => (tec || '').split(',').map(c => nombre[c.trim().toUpperCase()] || c.trim()).filter(Boolean).join(', ');
    // último registro de cada OT en los partes de la semana
    const enParte = {};
    partes.sort((a, b) => (a.fecha + a.turno).localeCompare(b.fecha + b.turno)).forEach(p => (p.tareas || []).forEach(t => {
      if (t.ot) enParte[t.ot.trim().toUpperCase()] = { estado: t.estado, fecha: p.fecha, turno: p.turno, tecnico: p.tecnico, comentario: t.comentario };
    }));
    const ots = (doc.ots || []).map(o => {
      const pa = enParte[(o.ot || '').toUpperCase()];
      const res = o.res || '';
      let cat = res === 'Cumplida' ? 'cump' : res.startsWith('Excluida') ? 'excl' : 'pend';
      let sub = null;
      if (cat === 'pend') sub = !pa ? 'sinparte' : pa.estado === 'F' ? 'sincerrar' : 'parte';
      const sintec = cat === 'pend' && !pa && !(o.tec || '').trim();
      return { ...o, pa, cat, sub, sintec };
    });
    const planSet = new Set((doc.ots || []).map(o => (o.ot || '').trim().toUpperCase()));
    let abiertasNP = [];
    // todas las no planificadas sin finalizar de los últimos 14 días creadas hasta el domingo de la semana
    try { abiertasNP = (await noPlanAbiertas(hastaP)).filter(x => x.creada.fecha <= doc.hasta && !(x.ot && planSet.has(x.ot))); } catch { abiertasNP = []; }
    abiertasNP.forEach(x => ots.push({ ot: x.ot || '—', desc: x.desc, tec: '', ini: '', estado: '', res: '', cat: 'noplan', sub: null, sintec: false, np: x }));
    const iniTxt = s => { const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?/.exec(s || ''); return m ? `${m[3]}/${m[2]}${m[4] ? ' ' + m[4] : ''}` : '—'; };
    const k = doc.kpi || {};
    const enFiltro = (o, c) => c === 'todas' || o.cat === c || o.sub === c || (c === 'sintec' && o.sintec);
    const n = c => ots.filter(o => enFiltro(o, c)).length;
    const sinCerrar = n('sincerrar'), comp = k.computables || ots.filter(o => o.cat !== 'excl').length, cump = k.cumplidas || n('cump');
    const pct = x => comp ? `${(x / comp * 100).toFixed(1)}%` : '—';
    const FIL = [['pend', 'Pendientes'], ['sincerrar', 'F en parte, sin cerrar en Máximo'], ['sinparte', 'Sin parte'], ['sintec', 'Sin técnico asignado'], ['noplan', 'No planificadas sin finalizar'], ['cump', 'Cumplidas'], ['excl', 'Excluidas'], ['todas', 'Todas']];
    const lista = h('div', {}), chips = h('div', { class: 'chips filtros' });
    function pintarL() {
      chips.replaceChildren(...FIL.map(([kk, t]) => h('button', { type: 'button', class: 'chip' + (filtroCierre === kk ? ' sel' : ''), onclick: () => { filtroCierre = kk; pintarL(); } },
        `${tr(t)} (${kk === 'todas' ? ots.length : n(kk)})`)));
      const l = ots.filter(o => enFiltro(o, filtroCierre))
        .sort((a, b) => (a.sintec === b.sintec ? 0 : a.sintec ? 1 : -1) || nomTec(a.tec).localeCompare(nomTec(b.tec)) || (a.ini || '').localeCompare(b.ini || ''));
      lista.replaceChildren(...(l.length ? l.map(o => o.np ? h('div', { class: 'card ot-cierre noplan' },
        h('div', {}, h('span', { class: 'etq aviso' }, tr('No planificada')), ' ', h('b', {}, o.ot), ' · ', o.desc),
        h('div', { class: 'muted' }, `${tr('Creada por')} ${o.np.creada.tecnico} · ${fechaTxt(o.np.creada.fecha)} · ${tr('Último registro')}: ${fechaTxt(o.np.fecha)} · ${tr(o.np.turno)} · ${o.np.tecnico} · ${tr(ESTADO_TXT[o.np.estado] || o.np.estado)}`),
        o.np.pasarA ? h('div', {}, h('span', { class: 'etq info' }, `👉 ${tr('Pasada a')} ${o.np.pasarANombre}`), o.np.notaPase ? h('span', { class: 'muted' }, ` 📝 ${o.np.notaPase}`) : null) : null,
        o.np.comentario ? h('div', { class: 'muted' }, `💬 ${o.np.comentario}`) : null,
        h('div', { class: 'muted' }, tr('No computa en el % (no está en el plan congelado).')),
        panelAsignar(o)) : h('div', { class: 'card ot-cierre ' + (o.sub || o.cat) },
        h('div', {}, h('b', {}, o.ot), ' · ', o.desc),
        h('div', { class: 'muted' }, `${nomTec(o.tec) || '—'} · ${tr('prog.')} ${iniTxt(o.ini)} · Máximo: ${o.estado || '—'}${o.fin ? ' · ' + tr('fin') + ' ' + o.fin : ''}`),
        h('div', {}, h('span', { class: 'etq ' + (o.cat === 'cump' ? 'ok' : o.cat === 'excl' ? '' : 'mal') }, tr(o.res || '—')),
          o.pa ? h('span', { class: 'etq ' + (o.pa.estado === 'F' ? 'ok' : o.pa.estado ? 'aviso' : ''), style: { marginLeft: '6px' } },
            `${tr('Parte')}: ${o.pa.estado || '—'} · ${fechaTxt(o.pa.fecha)} · ${o.pa.tecnico}`) : (o.cat === 'pend' ? (o.sintec
              ? h('span', { class: 'etq aviso', style: { marginLeft: '6px' } }, tr('Sin técnico asignado'))
              : [h('span', { class: 'etq ok', style: { marginLeft: '6px' } }, `✔ ${tr('Asignada')}: ${nomTec(o.tec)}`),
                 h('span', { class: 'etq', style: { marginLeft: '6px' } }, tr('Aún no está en su parte'))]) : null)),
        o.sub === 'sincerrar' ? h('div', { class: 'aviso aviso-aviso' }, 'Finalizada según el parte: falta cerrarla en Máximo.') : null,
        o.pa?.comentario ? h('div', { class: 'muted' }, `💬 ${o.pa.comentario}`) : null,
        o.cat === 'pend' && o.sub !== 'sincerrar' ? panelAsignar(o) : null))
        : [h('div', { class: 'card muted' }, 'Ninguna OT en este filtro.')]));
    }
    // Asignar una OT pendiente a un técnico: se añade a su parte (fecha + turno); si no existe, se crea planificado.
    function panelAsignar(o) {
      const codigos = (o.tec || '').split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
      const porDefecto = (o.np?.pasarA && tecs.find(u => u.usuario === o.np.pasarA)) || tecs.find(u => u.codigoMaximo && codigos.includes(u.codigoMaximo.toUpperCase())) || tecs[0];
      const zona = h('div', { class: 'asignar-ot hidden' });
      const selT = h('select', {}, tecs.map(u => h('option', { value: u.usuario, selected: u === porDefecto }, u.nombre + (u.codigoMaximo ? ` · ${u.codigoMaximo}` : ''))));
      const inpF = h('input', { type: 'date', value: hoyS, min: hoyS });
      let turno = TURNOS[0];
      const chipsT = h('div', { class: 'chips' });
      const pintarT = () => chipsT.replaceChildren(...TURNOS.map(t => h('button', { type: 'button', class: 'chip' + (turno === t ? ' sel' : ''), onclick: () => { turno = t; pintarT(); } }, t)));
      pintarT();
      const btnOk = h('button', { type: 'button', class: 'btn-verde', onclick: async () => {
        const u = tecs.find(x => x.usuario === selT.value);
        if (!u) return toast('Elija el técnico', 'error');
        if (!inpF.value) return toast('Elija la fecha', 'error');
        const id = idParte(inpF.value, u.usuario, turno);
        btnOk.disabled = true;
        try {
          const p = await S.db.leerParte(id) || nuevoParte(inpF.value, turno, u.usuario, u.nombre, 'planificado');
          p.tareas = p.tareas || [];
          if (!o.np && p.tareas.some(t => (t.ot || '').trim().toUpperCase() === o.ot.toUpperCase())) { btnOk.disabled = false; return toast(`${o.ot} ${tr('ya está en ese parte')}`, 'error'); }
          if (o.np) {
            if (p.tareas.some(t => claveTarea(t) === o.np.clave)) { btnOk.disabled = false; return toast(tr('Ya está en ese parte'), 'error'); }
            p.tareas.unshift({ ...tareaContinuar(o.np, true, true), asignadaDesde: `Cierre ${clave}` });
          } else
          p.tareas.push({ id: nuevaId(), origen: 'plan', ot: o.ot, desc: o.desc || '', horaIni: '', horaFin: '', estado: '', parada: '', comentario: '', asignadaDesde: `Cierre ${clave}` });
          p.actualizado = new Date().toISOString(); p.actualizadoPor = S.user.nombre;
          await S.db.guardarParte(id, p);
          toast(`${o.ot} → ${u.nombre} · ${fechaTxt(inpF.value)} · ${tr(turno)}`);
          enrutar();
        } catch (e) { btnOk.disabled = false; toast(mensajeError(e), 'error'); }
      } }, '✔ Asignar');
      zona.append(h('label', {}, 'Técnico'), selT, h('label', {}, 'Fecha del parte'), inpF, h('label', {}, 'Turno'), chipsT,
        h('div', { class: 'acciones-fila' }, btnOk, h('button', { type: 'button', class: 'btn-sec', onclick: () => zona.classList.add('hidden') }, 'Cancelar')),
        h('div', { class: 'muted' }, 'Se añade al parte de ese técnico, día y turno (si no existe, se crea como planificado). El técnico la verá en Parte de turno.'));
      return h('div', {}, h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => zona.classList.toggle('hidden') },
        o.np ? '👷 ' + tr('Asignar a un técnico para continuarla') : o.pa && !o.pa.estado ? '👷 Reasignar / asignar a otro técnico' : (o.tec || '').trim() ? '👷 Cambiar técnico / ponerla en un parte' : '👷 Asignar a un técnico'), zona);
    }
    pintarL();
    const ult = (resumen?.semanas || []).filter(s => s.estado === 'CERRADA').slice(-8);
    return h('div', {}, migasSup('Cierre de semana'), nav,
      h('div', { class: 'card' },
        h('div', { class: 'muted' }, `${doc.desde.split('-').reverse().join('/')} – ${doc.hasta.split('-').reverse().join('/')} · ${tr(doc.estado || '')} · ${tr('Datos de Máximo hasta')} ${doc.datosHasta || '—'} · ${tr('publicado')} ${doc.publicado || '—'}`),
        h('div', { class: 'kpis' },
          h('div', { class: 'kpi' }, h('div', { class: 'v' }, String(comp)), h('div', { class: 'l' }, 'Computables')),
          h('div', { class: 'kpi' }, h('div', { class: 'v' }, pct(cump)), h('div', { class: 'l' }, `${tr('Cumplidas')} (${cump})`)),
          h('div', { class: 'kpi' }, h('div', { class: 'v', style: { color: sinCerrar ? 'var(--rojo)' : '' } }, String(sinCerrar)), h('div', { class: 'l' }, 'F en parte sin cerrar en Máximo')),
          h('div', { class: 'kpi' }, h('div', { class: 'v' }, pct(cump + sinCerrar)), h('div', { class: 'l' }, 'Previsión si se cierran en Máximo'))),
        h('p', { class: 'muted' }, 'El estado en Máximo es el del último export publicado desde la Excel. Cerrar OT, cargar horas y cerrar la semana se hace en Máximo y en la Excel (ordenador).'),
        h('p', { class: 'muted' }, `${tr('Asignadas desde la Excel (1a/1b)')}: ${ots.filter(o => (o.tec || '').trim()).length} · ${tr('sin técnico')}: ${n('sintec')}. ${tr('Las asignadas se ven en verde; el técnico las añade en Parte de turno → Añadir del plan. "👷 Asignar a un técnico" solo hace falta en las que no tienen técnico o para cambiarlo.')}`)),
      chips, lista,
      ult.length ? h('div', { class: 'card' }, h('h3', {}, 'Últimas semanas cerradas'),
        h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Semana'), h('th', {}, 'Cumplidas'), h('th', {}, '%'))),
          h('tbody', {}, ult.map(s => h('tr', {}, h('td', {}, String(s.semana)), h('td', {}, `${s.cumplidas}/${s.computables}`), h('td', {}, s.computables ? `${(s.pct * 100).toFixed(1)}%` : '—')))))) : null);
  }

  // ================================================================ utilidades
  async function pendientesHoy() {
    const hoyS = fISO(new Date());
    return (await S.db.partesUsuario(S.user.usuario)).filter(p => p.fecha === hoyS && p.estado !== 'entregado').length;
  }
  async function borrarAntiguos() {
    const lim = sumarDias(fISO(new Date()), -DIAS_CONSERVAR_PARTES);
    const l = await S.db.partesAnterioresA(lim);
    if (!l.length) { toast(`No hay partes de más de ${DIAS_CONSERVAR_PARTES} días`); return 0; }
    if (!confirmar(`¿Borrar ${l.length} parte(s) anteriores al ${lim.split('-').reverse().join('/')}?`)) return 0;
    for (const p of l) await S.db.borrarParte(p.id);
    toast(`${l.length} parte(s) borrados`);
    return l.length;
  }
  function olvidarUsuarios() { USUARIOS = null; }

  return { vistaTecnico, editor, vistaSupPartes, vistaCierre, pendientesHoy, borrarAntiguos, olvidarUsuarios };
}
