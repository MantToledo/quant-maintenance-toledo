// =====================================================================
//  Módulo RCA (Análisis de Causa Raíz) · Nivel 1 (OT básica), Nivel 2 (RCA) y Nivel 3 (RCA+)
//  Formularios guiados. Igual que el registro diario: el contenido solo
//  existe en el móvil (memoria + borrador local) y en el PDF exportado.
//  En Firebase solo se guarda un registro mínimo (fecha, nivel, horas,
//  área, equipo, componente, modo de falla, técnico) para estadísticas.
// =====================================================================
import { h, toast, confirmar, comprimirFoto, fmtDate, fmtDateTime, pad2 } from './utils.js?v=1.0.9';
import { tr } from './i18n.js?v=1.0.9';
import { NIVELES, RCA_UMBRALES_DEF, AREAS, EQUIPOS, DISCIPLINAS, FRECUENCIAS, MODOS_FALLA, SINTOMAS, CAUSAS_PRIMARIAS,
  ACCIONES_INMEDIATAS, TIPOS_RAIZ, MECANISMOS, ISHIKAWA, TIPOS_ACCION, SEGUIMIENTO_SEMANAS, AYUDA, PREGUNTAS, PREGUNTAS_FASE } from './rca-data.js?v=1.0.9';
import { guardarDiferido, leerBorrador, borrarBorrador, cancelarDiferido } from './borrador.js?v=1.0.9';
import { pdfRCA } from './pdf-rca.js?v=1.0.9';
import { DEF_CENTROS, DEF_EQUIPOS } from './sol-data.js?v=1.0.9';

// Sugerencias "inteligentes" a partir del modo de falla
const MECANISMO_POR_MODO = { 'Rotura': ['Sobrecarga', 'Fatiga'], 'Fisura / fatiga': ['Fatiga'], 'Corrosión': ['Corrosión'], 'Desgaste': ['Desgaste'],
  'Deformación': ['Sobrecarga'], 'Soltura / aflojamiento': ['Fatiga'], 'Desalineación': ['Desgaste', 'Fatiga'] };
const ISHI_POR_MODO = {
  'Corrosión': { 'Máquina': ['Corrosión'], 'Medio ambiente': ['Exceso de humedad', 'Agua / limpieza (CIP, lavado)'] },
  'Desgaste': { 'Máquina': ['Desgaste (lubricación, contaminación, desalineación, carga)'], 'Método': ['Procedimiento incorrecto'] },
  'Rotura': { 'Máquina': ['Fatiga (térmica, mecánica, desequilibrio, resonancia)'], 'Método': ['Sobrecarga de trabajo'] },
  'Fisura / fatiga': { 'Máquina': ['Fatiga (térmica, mecánica, desequilibrio, resonancia)'] },
  'Sobrecalentamiento': { 'Medio ambiente': ['Exceso de calor', 'Polvo / suciedad'], 'Máquina': ['Desgaste (lubricación, contaminación, desalineación, carga)'] },
  'Obstrucción': { 'Material': ['Material externo entró en la máquina'], 'Medio ambiente': ['Polvo / suciedad'] },
  'Fallo de señal / sensor': { 'Medición': ['Instrumento fuera de calibración'], 'Medio ambiente': ['Agua / limpieza (CIP, lavado)'] },
  'Atasco / bloqueo': { 'Material': ['Material externo entró en la máquina', 'Problema de materia prima'] },
};
const ACCION_POR_RAIZ = {
  'Física': ['Modificación del equipo (design-out)', 'Mantenimiento basado en condición', 'Actualizar mantenimiento preventivo (GMAO)'],
  'Humana': ['Poka-yoke', 'Lección de un punto (LUP)', 'Formación'],
  'Organizacional': ['Actualizar procedimiento de operación', 'Actualizar mantenimiento preventivo (GMAO)', 'Revisar nivel de inventario', 'Control de calidad de recepción'],
};

// Normaliza un texto para comparar (sin acentos, minúsculas) y como id de Firestore
const slug = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const unicos = l => { const v = new Set(); return l.filter(x => x && String(x).trim() && !v.has(slug(x)) && v.add(slug(x))); };

const rc = (el, ...c) => el.replaceChildren(...c.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== ''));

export function crearModuloRCA(ctx) {
  const { S, pintar, navegar, vistaCompartir, tabsSup, mensajeError } = ctx;
  const clave = () => `rca:${S.user.usuario}`;
  let R = null;                       // formulario en curso
  let cont = null;                    // nodo contenedor del paso
  let APR = [];                       // modos de falla y síntomas aprendidos (colección rcaAprendido)
  const aprendidos = tipo => APR.filter(a => a.tipo === tipo).map(a => a.texto);
  const modosLista = () => unicos([...MODOS_FALLA, ...aprendidos('modo')]);
  const sintomasLista = () => unicos([...SINTOMAS, ...aprendidos('sintoma'), ...(R?.sintomas || [])]);
  async function cargarAprendido() { try { APR = await S.db.listarAprendido(); } catch { APR = []; } }
  async function cargarListas() {
    if (S._listasRCA) return;
    let r = {}; try { r = await S.db.leerListasSol(); } catch { }
    S._listasRCA = { centros: r.centros?.length ? r.centros : DEF_CENTROS, equipos: unicos([...EQUIPOS, ...(r.equipos?.length ? r.equipos : DEF_EQUIPOS)]) };
  }
  // Aprendizaje: un modo de falla o síntoma que no está en la lista se guarda para todos
  async function aprenderNuevos() {
    const nuevos = [];
    if (R.modo?.trim() && !MODOS_FALLA.concat(aprendidos('modo')).some(x => slug(x) === slug(R.modo))) nuevos.push(['modo', R.modo.trim()]);
    const baseS = SINTOMAS.concat(aprendidos('sintoma')).map(slug);
    (R.sintomas || []).forEach(x => { if (x.trim() && !baseS.includes(slug(x))) nuevos.push(['sintoma', x.trim()]); });
    for (const [tipo, texto] of nuevos) {
      const d = { tipo, texto: texto.slice(0, 80), usuario: S.user.usuario, nombre: S.user.nombre, creado: new Date().toISOString() };
      try { await S.db.aprender(`${tipo}_${slug(texto)}`, d); APR.push({ id: `${tipo}_${slug(texto)}`, ...d }); } catch (e) { console.warn('aprender', e); }
    }
    return nuevos.length;
  }

  const sucio = () => { S.sucioRCA = true; guardarDiferido(clave(), () => R); };
  function limpiar() { if (S.user) { cancelarDiferido(clave()); borrarBorrador(clave()); } R = null; S.sucioRCA = false; }
  async function recuperar() { const b = await leerBorrador(clave()); if (b) { R = b; S.sucioRCA = true; } return !!b; }

  const umbrales = () => ({ n2: Number(S.envio.rcaN2) || RCA_UMBRALES_DEF.n2, n3: Number(S.envio.rcaN3) || RCA_UMBRALES_DEF.n3 });
  const nivelPorHoras = hh => { const u = umbrales(); return hh >= u.n3 ? 3 : hh >= u.n2 ? 2 : 1; };
  const horasParo = () => {
    if (!R.inicio || !R.fin) return null;
    const d = (new Date(R.fin) - new Date(R.inicio)) / 3600e3;
    return Number.isFinite(d) && d >= 0 ? Math.round(d * 100) / 100 : null;
  };
  const ahoraLocal = (offH = 0) => { const d = new Date(Date.now() + offH * 3600e3); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const fmtH = x => x === null || x === undefined ? '—' : `${String(Math.round(x * 100) / 100).replace('.', ',')} h`;

  function nuevo() {
    return {
      v: 1, paso: 0, nivel: null, inicio: '', fin: '', area: '', equipo: '', tag: '', ot: '', supervisorTurno: '',
      disciplinas: [], frecuencia: '', frecuenciaPlanta: '', historico: '', tipoEquipo: '',
      centro: '', componente: '', modo: '', sintomas: [], sintomaTxt: '',
      porques: ['', '', '', '', ''], tipoRaiz: [], mecanismo: '', causaPrimaria: '', causaRaiz: '',
      accionEjecutada: [], accionEjecutadaTxt: '', acciones: [{ causa: 1, tipo: '', desc: '', resp: '', fecha: '', estrategia: 'Eliminar' }],
      comentarios: '', conclusion: '', conclusionEditada: false,
      fotos: {},
      // RCA+
      proyecto: { lider: '', miembros: '', perdidaEur: '', materialesEur: '' },
      funcional: { funcion: '', componentes: '', manual: '', paradigmas: '' },
      evid: { que: '', cuando: '', donde: '', quien: '', porque: '', otros: '', piezas: '', dondePiezas: '', muestras: '', registros: '' },
      contencion: [{ accion: '', resp: '', estado: 'Hecha' }],
      ambiente: {},
      ishikawa: Object.fromEntries(ISHIKAWA.map(r => [r.k, []])),
      raices: [], docs: '', estandar: { donde: '', compartida: '' }, ahorroEur: '',
    };
  }

  // ------------------------------------------------------- componentes UI
  const ayuda = (txt, titulo = 'Ayuda') => h('details', { class: 'ayuda' }, h('summary', {}, '💡 ', titulo), h('div', {}, txt));
  const aviso = (txt, tipo = 'info') => h('div', { class: `aviso aviso-${tipo}` }, txt);

  function campo(label, obj, key, o = {}) {
    const attrs = { value: obj[key] ?? '', placeholder: o.ph || '', oninput: e => { obj[key] = e.target.value; sucio(); o.onchange?.(); } };
    const el = o.rows ? h('textarea', { rows: o.rows, ...attrs })
      : h('input', { type: o.tipo || 'text', list: o.list, inputmode: o.inputmode, ...attrs });
    return h('div', { class: 'campo' }, label ? h('label', {}, label, o.req ? ' *' : '') : null, o.hint ? h('div', { class: 'hint' }, o.hint) : null, el);
  }
  function selector(label, obj, key, opciones, o = {}) {
    return h('div', { class: 'campo' }, h('label', {}, label, o.req ? ' *' : ''),
      h('select', { onchange: e => { obj[key] = e.target.value; sucio(); o.onchange?.(); } },
        h('option', { value: '' }, '— seleccionar —'), opciones.map(x => h('option', { value: x, selected: obj[key] === x }, x))));
  }
  // Chips: multi (array) o simple (string). sugeridos = resaltados
  function chips(obj, key, opciones, { multi = true, sugeridos = [], onchange } = {}) {
    const caja = h('div', { class: 'chips' });
    const pintarChips = () => rc(caja, ...opciones.map(op => {
      const sel = multi ? obj[key].includes(op) : obj[key] === op;
      return h('button', { type: 'button', class: 'chip' + (sel ? ' sel' : '') + (!sel && sugeridos.includes(op) ? ' sug' : ''), onclick: () => {
        if (multi) { const i = obj[key].indexOf(op); i >= 0 ? obj[key].splice(i, 1) : obj[key].push(op); }
        else obj[key] = obj[key] === op ? '' : op;
        sucio(); pintarChips(); onchange?.();
      } }, op);
    }));
    pintarChips();
    return caja;
  }
  // Síntomas: chips (lista base + aprendidos) y campo para añadir uno nuevo
  function chipsSintomas() {
    const caja = h('div', {});
    const inp = h('input', { type: 'text', maxlength: 80, placeholder: 'Otro síntoma (nuevo)…' });
    const anadir = () => {
      const v = inp.value.trim(); if (!v) return;
      const ex = sintomasLista().find(x => slug(x) === slug(v));
      if (!R.sintomas.some(x => slug(x) === slug(v))) R.sintomas.push(ex || v);
      inp.value = ''; sucio(); pintarS();
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); anadir(); } });
    const pintarS = () => rc(caja, chips(R, 'sintomas', sintomasLista()),
      h('div', { class: 'fila' }, h('div', { class: 'grow' }, inp), h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: anadir }, '+ Añadir')),
      h('div', { class: 'hint' }, 'Los síntomas nuevos se añaden a la lista de todos al exportar el PDF.'));
    pintarS();
    return caja;
  }
  function fotos(seccion, titulo = 'Fotos') {
    const lista = (R.fotos[seccion] ||= []);
    const caja = h('div', { class: 'fotos' });
    const input = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'hidden', onchange: async e => {
      for (const f of e.target.files) { try { lista.push(await comprimirFoto(f)); } catch { toast('No se pudo leer la foto', 'error'); } }
      e.target.value = ''; sucio(); pintarF();
    } });
    const pintarF = () => rc(caja, ...lista.map((f, i) => h('div', { class: 'th' }, h('img', { src: f.data }),
      h('button', { class: 'del', onclick: () => { lista.splice(i, 1); sucio(); pintarF(); } }, '×'))));
    pintarF();
    return h('div', { class: 'campo' }, h('label', {}, titulo),
      h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => input.click() }, '📷 Añadir foto'), input, caja);
  }
  // Preguntas de orientación 5W1H (48 cuestiones): selección por fase + lista completa
  function guia(fase) {
    const sel = PREGUNTAS_FASE[fase];
    return h('details', { class: 'ayuda guia' }, h('summary', {}, '🧭 Preguntas de orientación'),
      Object.entries(sel).map(([k, nums]) => h('div', { class: 'guia-b' }, h('b', {}, k), h('ul', {}, nums.map(n => h('li', {}, PREGUNTAS[k][n - 1]))))),
      h('details', { class: 'guia-todas' }, h('summary', {}, 'Ver las 48 preguntas'),
        Object.entries(PREGUNTAS).map(([k, l]) => h('div', { class: 'guia-b' }, h('b', {}, k), h('ol', {}, l.map(q => h('li', {}, q)))))));
  }
  const bloque = (titulo, ...hijos) => h('div', { class: 'card' }, titulo ? h('h3', {}, titulo) : null, ...hijos);

  // ------------------------------------------------------- lógica guiada
  const enunciado = () => {
    const obj = [R.componente, R.equipo && `(${R.equipo}${R.tag ? ' ' + R.tag : ''})`].filter(Boolean).join(' ');
    return obj && R.modo ? `${obj} – ${R.modo.toLowerCase()}` : '';
  };
  const porquesHechos = () => R.porques.filter(p => p.trim()).length;
  const raicesFinal = () => R.nivel === 3 ? R.raices.filter(r => r.texto.trim()) : (R.causaRaiz.trim() ? [{ texto: R.causaRaiz, tipo: R.tipoRaiz.join(' + ') }] : []);
  const accionesValidas = () => R.acciones.filter(a => a.desc.trim());
  const causasIshi = () => ISHIKAWA.flatMap(r => R.ishikawa[r.k].map(c => ({ rama: r.k, ...c })));

  function avisosPorque(txt, i) {
    const t = txt.toLowerCase();
    if (/(^|\s)no s[eé](\s*$|[.,;!])|no lo s[eé]|desconoc|ni idea/.test(t)) return aviso('“No sé” indica falta de datos: vuelva a evidencias (5P) o consulte a operación, OEM o almacén antes de seguir.', 'aviso');
    if (/culpa|operario|operador|fulano|no hizo caso/.test(t)) return aviso('Si la respuesta señala a una persona, pregunte por qué el sistema lo permitió (formación, procedimiento, diseño). El RCA busca sistemas, no culpables.', 'aviso');
    if (/tormenta|lluvia|proveedor|fuera de nuestro/.test(t)) return aviso('Causa fuera de control propio: termine donde tenga influencia (p. ej. control de recepción, protección, stock).', 'info');
    if (i > 0 && R.porques[i - 1] && t && t === R.porques[i - 1].trim().toLowerCase()) return aviso('Misma respuesta que el porqué anterior: profundice un nivel más.', 'aviso');
    return null;
  }

  function generarConclusion() {
    const hh = horasParo();
    const raices = raicesFinal();
    const acc = accionesValidas();
    const partes = [];
    const ot = R.ot ? (/^ot/i.test(R.ot.trim()) ? R.ot.trim() : `OT ${R.ot.trim()}`) : '';
    partes.push(`El ${R.inicio ? fmtDateTime(R.inicio) : '—'} se produjo un paro de ${fmtH(hh)} en ${R.equipo || tr('el equipo')}${R.area && R.area !== R.equipo ? ` (${R.area})` : ''}${ot ? `, ${ot}` : ''}.`);
    if (enunciado()) partes.push(`Problema: ${enunciado()}.`);
    if (R.sintomas.length || R.sintomaTxt) partes.push(`Síntomas observados: ${[...R.sintomas.map(tr), R.sintomaTxt].filter(Boolean).join(', ').toLowerCase()}.`);
    if (R.mecanismo && R.mecanismo !== 'No aplica / desconocido') partes.push(`Mecanismo físico de falla: ${tr(R.mecanismo).toLowerCase()}.`);
    if (R.nivel === 3) {
      const n = causasIshi().length, an = causasIshi().filter(c => c.star).length, conf = causasIshi().filter(c => c.veredicto === 'Confirmada').length;
      partes.push(`Se identificaron ${n} causas posibles (Ishikawa 6M); ${an} se analizaron con 5 porqués y ${conf} quedaron confirmadas por evidencias.`);
    } else if (porquesHechos()) partes.push(`Análisis de 5 porqués: ${R.porques.filter(p => p.trim()).join(' → ')}.`);
    if (raices.length) partes.push(`Causa${raices.length > 1 ? 's' : ''} raíz más probable${raices.length > 1 ? 's' : ''}: ${raices.map((r, i) => `${raices.length > 1 ? `(${i + 1}) ` : ''}${r.texto}${r.tipo ? ` [${tr(r.tipo)}]` : ''}`).join('; ')}.`);
    if (R.accionEjecutada.length || R.accionEjecutadaTxt) partes.push(`Acción inmediata: ${[...R.accionEjecutada.map(tr), R.accionEjecutadaTxt].filter(Boolean).join(', ').toLowerCase()}.`);
    if (acc.length) partes.push(`Acciones para evitar la recurrencia: ${acc.map(a => `${a.desc}${a.resp ? ` (${a.resp}${a.fecha ? ', ' + fmtDate(a.fecha) : ''})` : ''}`).join('; ')}.`);
    if (R.nivel === 3) partes.push(`Seguimiento de eficacia a +${SEGUIMIENTO_SEMANAS.join(', +')} semanas.`);
    return partes.map(tr).join(' ');
  }

  // Lista de comprobación de calidad (criterios de la formación PPI)
  function calidad() {
    const raices = raicesFinal(), acc = accionesValidas();
    const tipos = R.nivel === 3 ? raices.map(r => r.tipo) : R.tipoRaiz;
    const fotosN = Object.values(R.fotos).reduce((n, l) => n + l.length, 0);
    const items = [
      { ok: !!enunciado(), t: 'Problema definido como un objeto + un defecto' },
      { ok: R.sintomas.length > 0 || !!R.sintomaTxt.trim(), t: 'Síntomas registrados (5 sentidos)' },
      { ok: fotosN > 0, t: 'Evidencia fotográfica' },
      R.nivel === 3
        ? { ok: causasIshi().length >= 6, t: 'Ishikawa con al menos 6 causas posibles' }
        : { ok: porquesHechos() >= 3, t: 'Al menos 3 niveles de “¿por qué?”' },
      R.nivel === 3 ? { ok: causasIshi().some(c => c.star && c.cadena.filter(x => x.trim()).length >= 2), t: 'Causas analizadas con 5 porqués' } : null,
      { ok: raices.length > 0, t: 'Causa raíz identificada' },
      { ok: tipos.some(t => /Organizacional|Humana/.test(t || '')), t: 'Raíz humana u organizacional considerada (no solo física)' },
      { ok: acc.length > 0, t: 'Acción para evitar la recurrencia' },
      { ok: acc.length > 0 && acc.every(a => a.resp.trim() && a.fecha), t: 'Cada acción con responsable y fecha' },
      R.nivel === 3 ? { ok: raices.length > 0 && raices.every((_, i) => acc.some(a => Number(a.causa) === i + 1)), t: 'Cada causa raíz tiene al menos una acción' } : null,
    ].filter(Boolean);
    return { items, pct: Math.round(100 * items.filter(i => i.ok).length / items.length) };
  }

  function faltanObligatorios() {
    const f = [];
    if (!R.inicio || !R.fin || horasParo() === null) f.push('Inicio y fin del paro (fin posterior al inicio)');
    if (R.nivel === 1) {
      if (!(R.centro || '').trim()) f.push('Centro de coste');
      if (!R.equipo.trim()) f.push('Máquina / equipo');
      if (!R.sintomas.length && !R.sintomaTxt.trim()) f.push('Síntomas');
      R.porques.forEach((p, i) => { if (!p.trim()) f.push(`${i + 1}º ¿por qué?`); });
      if (!R.accionEjecutada.length && !R.accionEjecutadaTxt.trim()) f.push('Acciones ejecutadas');
      return f;
    }
    if (!R.equipo.trim()) f.push('Equipo');
    if (!R.componente.trim()) f.push('Componente / subconjunto');
    if (!R.modo.trim()) f.push('Modo de falla');
    if (R.nivel === 2) { if (!R.porques[0].trim()) f.push('Primer ¿por qué?'); if (!R.causaRaiz.trim()) f.push('Causa raíz'); }
    if (R.nivel === 3) {
      if (!R.proyecto.lider.trim()) f.push('Líder del RCA+');
      if (causasIshi().length < 3) f.push('Ishikawa: al menos 3 causas posibles');
      if (!raicesFinal().length) f.push('Al menos una causa raíz más probable');
    }
    if (!accionesValidas().length) f.push('Al menos una acción para evitar la recurrencia');
    return f;
  }

  // ------------------------------------------------------- pasos
  const PASOS = {
    1: [['Formulario OT', pasoOT]],
    2: [['Paro y datos', pasoDatos], ['Problema', pasoProblema], ['5 porqués', pasoPorques], ['Acciones', pasoAcciones], ['Conclusión', pasoConclusion]],
    3: [['Planificar · Proyecto', pasoDatos], ['Planificar · Problema y función', pasoProblema], ['Planificar · Evidencias (5P)', pasoEvidencias],
      ['Hacer · Ishikawa 6M', pasoIshikawa], ['Hacer · 5 porqués y verificación', pasoVerificar], ['Hacer · Causas raíz y acciones', pasoRaices],
      ['Revisar · Actuar', pasoRevisar], ['Conclusión', pasoConclusion]],
  };

  // Nivel 1: formulario básico de OT de avería (una sola pantalla)
  function pasoOT() {
    R.centro ??= '';
    const L = S._listasRCA || { centros: DEF_CENTROS, equipos: EQUIPOS };
    const faltaBox = h('div', {});
    const btn = h('button', { class: 'btn-verde btn-bloque', onclick: () => exportar(btn) }, '📄 Generar PDF y enviar al supervisor');
    const chkFaltan = () => { const f = faltanObligatorios(); btn.disabled = f.length > 0; rc(faltaBox, f.length ? aviso(`Para generar el PDF falta: ${f.join(' · ')}`, 'error') : null); };
    const cajaP = h('div', {});
    const pintarP = () => rc(cajaP, R.porques.map((p, i) => h('div', { class: 'porque' },
      h('div', { class: 'porque-n' }, `${i + 1}`),
      h('div', { class: 'grow' },
        h('label', {}, i === 0 ? '¿Por qué ocurrió la avería? *' : `¿Por qué “${R.porques[i - 1] || '…'}”? *`),
        h('textarea', { rows: 2, value: p, onchange: () => pintarP(), oninput: e => { R.porques[i] = e.target.value; sucio(); chkFaltan(); } }),
        avisosPorque(p, i)))));
    pintarP();
    const hh = horasParo();
    const vista = [
      bloque('Paro',
        h('div', { class: 'grid2' },
          campo('Inicio del paro', R, 'inicio', { tipo: 'datetime-local', req: true, onchange: () => { rHoras.textContent = fmtH(horasParo()); chkNivel(); chkFaltan(); } }),
          campo('Fin del paro', R, 'fin', { tipo: 'datetime-local', req: true, onchange: () => { rHoras.textContent = fmtH(horasParo()); chkNivel(); chkFaltan(); } })),
        h('div', { class: 'muted' }, 'Tiempo de paro: ', (rHoras = h('b', {}, fmtH(hh)))),
        (cajaNivel = h('div', {})),
        h('div', { class: 'grid2' }, selector('Centro de coste', R, 'centro', L.centros, { req: true, onchange: chkFaltan }),
          campo('Máquina / equipo', R, 'equipo', { list: 'dl-equipos-ot', req: true, onchange: chkFaltan })),
        h('datalist', { id: 'dl-equipos-ot' }, L.equipos.map(e => h('option', { value: e }))),
        h('div', { class: 'grid2' }, selector('Área', R, 'area', AREAS), campo('OT nº (si existe)', R, 'ot')),
        h('div', { class: 'grid2' }, campo('Componente', R, 'componente', { ph: 'ej. rodamiento motor' }), campo('TAG / nº de serie', R, 'tag')),
        h('div', { class: 'muted' }, `Realizado por: ${S.user.nombre}`),
        campo('Supervisor de turno', R, 'supervisorTurno', { list: 'dl-sup' })),
      bloque('Síntomas *', h('div', { class: 'cambio-chk' }, chipsSintomas()),
        campo('Detalle del síntoma', R, 'sintomaTxt', { rows: 2, ph: 'ej. ruido metálico al arrancar, alarma de térmico…', onchange: chkFaltan })),
      bloque('Modo de falla (opcional)',
        chips(R, 'modo', modosLista(), { multi: false }),
        campo('', R, 'modo', { ph: 'u otro modo de falla (nuevo)…' })),
      bloque('5 porqués (obligatorios)', h('p', { class: 'muted' }, 'Cada pregunta se construye con la respuesta anterior. Pulse fuera del cuadro para actualizar la siguiente pregunta.'), cajaP,
        campo('Causa raíz', R, 'causaRaiz', { rows: 2, ph: 'Si se deja vacío, se usa el 5º porqué' })),
      bloque('Acciones ejecutadas *',
        chips(R, 'accionEjecutada', ACCIONES_INMEDIATAS, { onchange: chkFaltan }),
        campo('Descripción de lo realizado', R, 'accionEjecutadaTxt', { rows: 3, ph: 'Qué se hizo, repuestos usados, pruebas…', onchange: chkFaltan }),
        campo('Observaciones', R, 'comentarios', { rows: 2 })),
      bloque('Fotos', fotos('evidencia', 'Fotos de la avería'), fotos('reparacion', 'Reparación / pieza sustituida')),
      faltaBox, btn,
      h('p', { class: 'muted', style: { textAlign: 'center' } }, 'Se genera el PDF, se registra la OT en las estadísticas del supervisor y, al pulsar Finalizar, se borra el contenido del móvil.'),
    ];
    chkFaltan();
    // los chips de síntomas no avisan: se revisa al tocar la sección
    vista[1].addEventListener('click', () => setTimeout(chkFaltan, 0));
    return vista;
  }

  function pasoDatos() {
    const hh = horasParo();
    return [
      bloque('Paro',
        h('div', { class: 'grid2' },
          campo('Inicio del paro', R, 'inicio', { tipo: 'datetime-local', req: true, onchange: () => { rHoras.textContent = fmtH(horasParo()); chkNivel(); } }),
          campo('Fin del paro', R, 'fin', { tipo: 'datetime-local', req: true, onchange: () => { rHoras.textContent = fmtH(horasParo()); chkNivel(); } })),
        h('div', { class: 'muted' }, 'Tiempo de paro: ', (rHoras = h('b', {}, fmtH(hh)))),
        (cajaNivel = h('div', {})),
        h('div', { class: 'grid2' }, selector('Área', R, 'area', AREAS), campo('Equipo', R, 'equipo', { list: 'dl-equipos', req: true })),
        h('div', { class: 'grid2' }, campo('TAG / nº de serie', R, 'tag'), campo('OT (orden de trabajo)', R, 'ot'))),
      bloque(R.nivel === 3 ? 'Definición técnica y equipo RCA+' : 'Datos del RCA',
        h('div', { class: 'muted' }, `Preparado por: ${S.user.nombre}`),
        campo('Supervisor de turno', R, 'supervisorTurno', { list: 'dl-sup' }),
        h('label', {}, 'Personal técnico / disciplina'), chips(R, 'disciplinas', DISCIPLINAS),
        h('label', {}, 'Frecuencia de esta falla en el equipo'), chips(R, 'frecuencia', FRECUENCIAS, { multi: false }),
        R.nivel === 3 ? [
          h('label', {}, 'Frecuencia de esta falla en la planta'), chips(R, 'frecuenciaPlanta', FRECUENCIAS, { multi: false }),
          campo('Tipo de equipo', R, 'tipoEquipo', { ph: 'ej. bomba centrífuga, reductor, PLC…' }),
          campo('Histórico relevante de la falla', R, 'historico', { rows: 2, ph: 'Fallos previos, fechas, OT anteriores…' }),
          h('h3', {}, 'Proyecto RCA+'),
          campo('Líder del RCA+', R.proyecto, 'lider', { req: true, list: 'dl-usuarios' }),
          campo('Miembros del equipo', R.proyecto, 'miembros', { rows: 2, hint: 'Ideal 5-10 personas de distintas áreas: producción, mecánica, electricidad, compras, fabricante (OEM)…' }),
          h('div', { class: 'grid2' },
            campo('Pérdida producción (€)', R.proyecto, 'perdidaEur', { inputmode: 'decimal', hint: S.envio.rcaCosteH ? `Sugerido: ${fmtH(hh)} × ${S.envio.rcaCosteH} €/h = ${hh !== null ? Math.round(hh * Number(S.envio.rcaCosteH)) : '—'} €` : 'Horas × coste de parada' }),
            campo('Coste mantenimiento (€)', R.proyecto, 'materialesEur', { inputmode: 'decimal', hint: 'Repuestos, mano de obra, subcontratas' })),
        ] : null),
    ];
  }
  let rHoras, cajaNivel;
  // Si se corrige el tiempo de paro y supera el umbral del nivel actual, se propone subir de nivel
  function chkNivel() {
    if (!cajaNivel) return;
    const hh = horasParo(), nv = hh === null ? null : nivelPorHoras(hh);
    rc(cajaNivel, nv && nv > R.nivel ? [aviso(`Con ${fmtH(hh)} de paro corresponde ${NIVELES[nv].corto} (umbral ${umbrales().n3} h).`, 'aviso'),
      h('button', { type: 'button', class: 'btn-peq', onclick: () => { R.nivel = nv; R.voluntario = false; R.paso = 0; sucio(); navegar('#/rca'); } }, `Pasar a ${NIVELES[nv].corto} (se conservan los datos)`)] : null);
  }

  function pasoProblema() {
    const prev = h('div', { class: 'enunciado' });
    const upd = () => { const e = enunciado(); rc(prev, e ? h('span', {}, h('b', {}, 'Definición del problema: '), e) : h('span', { class: 'muted' }, 'Complete equipo, componente y modo de falla para generar la definición.')); };
    upd();
    return [
      ayuda(AYUDA.definicion, 'Cómo definir el problema'),
      guia('investigar'),
      bloque('Un objeto + un defecto',
        campo('Componente / subconjunto (el objeto)', R, 'componente', { req: true, ph: 'ej. rodamiento lado acople del reductor', onchange: upd }),
        h('label', {}, 'Modo de falla (el defecto) *'),
        chips(R, 'modo', modosLista(), { multi: false, onchange: () => { upd(); } }),
        campo('', R, 'modo', { ph: 'u otro modo de falla (nuevo)…', onchange: upd }),
        prev),
      bloque('Síntomas (¿qué se vio, oyó, olió, sintió?)',
        chipsSintomas(),
        campo('Detalle del síntoma', R, 'sintomaTxt', { rows: 2, ph: 'ej. vibración creciente desde el lunes, olor a quemado al parar…' })),
      R.nivel === 3 ? bloque('Descripción funcional',
        h('p', { class: 'muted' }, 'Objetivo: que todo el equipo del RCA entienda la máquina al mismo nivel.'),
        campo('¿Qué función cumple y con qué parámetros?', R.funcional, 'funcion', { rows: 2, ph: 'presión, temperatura, velocidad, holguras…' }),
        campo('¿Cómo opera? Componentes principales, entradas y salidas', R.funcional, 'componentes', { rows: 2 }),
        h('label', {}, '¿Manual de operación y mantenimiento disponible y revisado?'), chips(R.funcional, 'manual', ['Sí', 'Parcial', 'No'], { multi: false }),
        campo('¿Cómo se opera realmente? Paradigmas y diferencias entre turnos', R.funcional, 'paradigmas', { rows: 2, hint: 'Lo que la gente está acostumbrada a hacer: anular alarmas, "siempre se ha hecho así"…' }),
        fotos('esquema', 'Plano, esquema o foto del equipo')) : null,
      R.nivel === 2 ? bloque('Evidencias', h('p', { class: 'muted' }, AYUDA.inicio), fotos('evidencia', 'Fotos de la falla (antes de desmontar si es posible)')) : null,
    ];
  }

  function pasoPorques() {
    const caja = h('div', {});
    const pintarP = () => {
      const filas = [];
      for (let i = 0; i < 5; i++) {
        const previo = i === 0 ? (enunciado() || 'el problema') : R.porques[i - 1];
        if (i > 0 && !R.porques[i - 1].trim()) break;
        const av = avisosPorque(R.porques[i], i);
        filas.push(h('div', { class: 'porque' },
          h('div', { class: 'porque-n' }, `${i + 1}`),
          h('div', { class: 'grow' },
            h('label', {}, `¿Por qué ${i === 0 ? 'ocurrió' : 'ocurrió que'} “${previo}”?`),
            h('textarea', { rows: 2, value: R.porques[i], onchange: () => pintarP(), oninput: e => { R.porques[i] = e.target.value; sucio(); } }),
            av)));
      }
      const n = porquesHechos();
      if (n > 0 && n < 3) filas.push(aviso('Con menos de 3 porqués es frecuente quedarse en el síntoma. Continúe si puede.', 'aviso'));
      rc(caja, ...filas);
    };
    pintarP();
    const sugMec = MECANISMO_POR_MODO[R.modo] || [];
    const tipoInfo = h('div', {});
    const pintarTipo = () => rc(tipoInfo, ...TIPOS_RAIZ.filter(t => R.tipoRaiz.includes(t.k)).map(t => h('div', { class: 'hint' }, `${t.k}: ${t.d}`)),
      R.tipoRaiz.length === 1 && R.tipoRaiz[0] === 'Física' ? aviso('Solo raíz física: si únicamente se cambia la pieza, volverá a fallar. ¿Qué lo permitió (humano / organizacional)?', 'aviso') : '');
    pintarTipo();
    return [
      ayuda(AYUDA.porques, 'Cómo aplicar los 5 porqués'),
      guia('causas'),
      bloque('5 porqués', h('p', { class: 'muted' }, 'Cada pregunta se construye con su respuesta anterior. Pulse fuera del cuadro para pasar al siguiente.'), caja),
      bloque('Clasificación de la causa',
        ayuda(AYUDA.raiz, 'Tres tipos de raíces'),
        h('label', {}, 'Tipo de raíz (puede marcar varias)'), chips(R, 'tipoRaiz', TIPOS_RAIZ.map(t => t.k), { onchange: pintarTipo }), tipoInfo,
        h('label', {}, 'Mecanismo físico de la falla'),
        chips(R, 'mecanismo', MECANISMOS.map(m => m.k), { multi: false, sugeridos: sugMec }),
        sugMec.length ? h('div', { class: 'hint' }, `Sugerido por el modo “${R.modo}”: ${sugMec.join(' / ')}`) : null,
        selector('Causa primaria (categoría)', R, 'causaPrimaria', CAUSAS_PRIMARIAS),
        campo('Causa raíz', R, 'causaRaiz', { rows: 2, req: true, ph: 'Normalmente la respuesta al último porqué' }),
        h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => {
          const ult = [...R.porques].reverse().find(p => p.trim());
          if (!ult) return toast('Primero responda los porqués', 'error');
          R.causaRaiz = ult; sucio(); render();
        } }, '↧ Usar el último porqué como causa raíz')),
    ];
  }

  function tablaAcciones(conCausa) {
    const caja = h('div', {});
    const raices = raicesFinal();
    const sugeridas = [...new Set((R.nivel === 3 ? raices.map(r => r.tipo) : R.tipoRaiz).flatMap(t => ACCION_POR_RAIZ[t] || []))];
    const pintarA = () => rc(caja, ...R.acciones.map((a, i) => h('div', { class: 'accion-rca' },
      h('div', { class: 'fila-tit' }, h('b', {}, `Acción ${i + 1}`),
        R.acciones.length > 1 ? h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { R.acciones.splice(i, 1); sucio(); pintarA(); } }, 'Quitar') : null),
      conCausa ? h('div', { class: 'campo' }, h('label', {}, 'Causa raíz que ataca'),
        h('select', { onchange: e => { a.causa = Number(e.target.value); sucio(); } },
          raices.length ? raices.map((r, k) => h('option', { value: k + 1, selected: Number(a.causa) === k + 1 }, `${k + 1}. ${r.texto.slice(0, 60)}`)) : h('option', { value: 1 }, '1'))) : null,
      h('div', { class: 'campo' }, h('label', {}, 'Tipo de acción'),
        h('select', { onchange: e => { a.tipo = e.target.value; sucio(); } }, h('option', { value: '' }, '— seleccionar —'),
          TIPOS_ACCION.map(t => h('option', { value: t, selected: a.tipo === t }, (sugeridas.includes(t) ? '★ ' : '') + t)))),
      h('div', { class: 'campo' }, h('label', {}, 'Estrategia'), chips(a, 'estrategia', ['Eliminar', 'Mitigar'], { multi: false })),
      campo('Descripción de la acción', a, 'desc', { rows: 2, req: i === 0 }),
      h('div', { class: 'grid2' }, campo('Responsable', a, 'resp', { list: 'dl-usuarios' }), campo('Fecha límite', a, 'fecha', { tipo: 'date' })))));
    pintarA();
    const resp = R.acciones.map(a => a.resp.trim()).filter(Boolean);
    const sobrecarga = resp.length >= 3 && new Set(resp).size === 1;
    return [
      sugeridas.length ? h('div', { class: 'hint' }, `★ = tipos sugeridos según la raíz ${R.nivel === 3 ? 'identificada' : 'marcada'} (${[...new Set(R.nivel === 3 ? raices.map(r => r.tipo) : R.tipoRaiz)].join(', ')}).`) : null,
      caja,
      sobrecarga ? aviso('Todas las acciones recaen en la misma persona: repártalas para que se ejecuten.', 'aviso') : null,
      h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { R.acciones.push({ causa: 1, tipo: '', desc: '', resp: '', fecha: '', estrategia: 'Eliminar' }); sucio(); render(); } }, '+ Añadir acción'),
    ];
  }

  function pasoAcciones() {
    return [
      bloque('Acción ejecutada (inmediata)',
        h('p', { class: 'muted' }, 'Lo que se hizo para volver a producir.'),
        chips(R, 'accionEjecutada', ACCIONES_INMEDIATAS),
        campo('Detalle', R, 'accionEjecutadaTxt', { rows: 2 }),
        fotos('reparacion', 'Fotos de la reparación / pieza sustituida')),
      bloque('Acción recomendada (evitar la recurrencia)', ayuda(AYUDA.acciones, 'Eliminar o mitigar'), guia('solucion'), ...tablaAcciones(false)),
      bloque('Otros comentarios', campo('', R, 'comentarios', { rows: 3, ph: 'Momento exacto de la falla, otras circunstancias…' })),
    ];
  }

  function pasoEvidencias() {
    const amb = ['Humedad', 'Temperatura', 'Presión', 'Nuevos operadores', 'Materia prima', 'Otros materiales', 'Otros'];
    const contCaja = h('div', {});
    const pintarCont = () => rc(contCaja, ...R.contencion.map((c, i) => h('div', { class: 'grid3' },
      campo(i === 0 ? 'Acción' : '', c, 'accion'), campo(i === 0 ? 'Responsable' : '', c, 'resp'),
      h('div', { class: 'campo' }, i === 0 ? h('label', {}, 'Estado') : null, h('select', { onchange: e => { c.estado = e.target.value; sucio(); } },
        ['Hecha', 'En curso', 'Pendiente'].map(s => h('option', { selected: c.estado === s }, s)))))));
    pintarCont();
    return [
      ayuda(AYUDA.evidencias, 'Las 5P y prioridad de recogida'),
      guia('investigar'),
      bloque('Personas y posición (entrevistas)',
        campo('¿Qué se observó, escuchó, olió, sintió?', R.evid, 'que', { rows: 2 }),
        campo('¿Cuándo?', R.evid, 'cuando', { rows: 1 }),
        campo('¿Dónde? (posición de válvulas, piezas, derrames, personas)', R.evid, 'donde', { rows: 2 }),
        campo('¿Quién estuvo involucrado / quién lo observó?', R.evid, 'quien', { rows: 1 }),
        campo('¿Por qué ocurrió, en opinión de los testigos?', R.evid, 'porque', { rows: 2 }),
        campo('Otros comentarios', R.evid, 'otros', { rows: 1 })),
      bloque('Acciones inmediatas o de contención', contCaja,
        h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { R.contencion.push({ accion: '', resp: '', estado: 'Hecha' }); sucio(); pintarCont(); } }, '+ Añadir')),
      bloque('Medio ambiente',
        h('p', { class: 'muted' }, 'Marque solo lo que estaba fuera de lo normal.'),
        amb.map(k => { const o = (R.ambiente[k] ||= { anormal: false, nota: '' });
          const nota = campo('', o, 'nota', { ph: `Detalle ${k.toLowerCase()}` });
          nota.classList.toggle('hidden', !o.anormal);
          return h('div', { class: 'amb' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: o.anormal, onchange: e => { o.anormal = e.target.checked; nota.classList.toggle('hidden', !o.anormal); sucio(); } }), k), nota); })),
      bloque('Piezas y papel',
        h('label', {}, '¿Se guardan las piezas dañadas para análisis?'), chips(R.evid, 'piezas', ['Sí', 'No'], { multi: false }),
        campo('¿Dónde están guardadas?', R.evid, 'dondePiezas'),
        campo('Muestras tomadas (aceite, producto, agua…) y resultado', R.evid, 'muestras', { rows: 2 }),
        campo('Registros PLC / SCADA, alarmas, otros documentos', R.evid, 'registros', { rows: 2 }),
        fotos('danadas', 'Fotos de las piezas dañadas'),
        fotos('comparacion', 'Fotos de comparación (pieza nueva / condición ideal)')),
    ];
  }

  function pasoIshikawa() {
    const sug = ISHI_POR_MODO[R.modo] || {};
    return [
      ayuda(AYUDA.ishikawa, 'Reglas de la lluvia de ideas'),
      h('div', { class: 'muted', style: { margin: '0 0 8px' } }, `Problema: ${enunciado() || '—'}. Toque una causa para añadirla; ★ = analizar con 5 porqués. Resaltadas = sugeridas por el modo de falla.`),
      ISHIKAWA.map(rama => {
        const lista = R.ishikawa[rama.k];
        const caja = h('div', {});
        const cnt = h('span', { class: 'cnt-rama' }, ` (${lista.length})`);
        const pintarR = () => {
          cnt.textContent = ` (${lista.length})`;
          const disponibles = rama.causas.filter(c => !lista.some(x => x.t === c));
          const nueva = h('input', { placeholder: 'Otra causa…', onkeydown: e => { if (e.key === 'Enter') add(); } });
          const add = () => { const t = nueva.value.trim(); if (!t) return; lista.push({ t, star: false, cadena: ['', '', '', ''], veredicto: 'Posible', evidencia: '' }); sucio(); pintarR(); };
          rc(caja, 
            ...lista.map((c, i) => h('div', { class: 'causa' + (c.star ? ' star' : '') },
              h('button', { type: 'button', class: 'estrella', title: 'Analizar con 5 porqués', onclick: () => { c.star = !c.star; sucio(); pintarR(); } }, c.star ? '★' : '☆'),
              h('span', { class: 'grow' }, c.t),
              h('button', { type: 'button', class: 'quitar', onclick: () => { lista.splice(i, 1); sucio(); pintarR(); } }, '×'))),
            disponibles.length ? h('div', { class: 'chips' }, disponibles.map(c => h('button', { type: 'button', class: 'chip' + ((sug[rama.k] || []).includes(c) ? ' sug' : ''),
              onclick: () => { lista.push({ t: c, star: false, cadena: ['', '', '', ''], veredicto: 'Posible', evidencia: '' }); sucio(); pintarR(); } }, '+ ' + c))) : null,
            h('div', { class: 'fila-add' }, nueva, h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: add }, 'Añadir')));
        };
        pintarR();
        return h('div', { class: 'card rama' }, h('h3', {}, rama.k, cnt), caja);
      }),
    ];
  }

  function pasoVerificar() {
    const marcadas = causasIshi().filter(c => c.star);
    if (!marcadas.length) return [aviso('No hay causas marcadas con ★ en el Ishikawa. Vuelva al paso anterior y marque las más relevantes.', 'aviso')];
    return [
      ayuda(AYUDA.verificar, 'Verificar las causas'),
      guia('causas'),
      ...ISHIKAWA.flatMap(rama => R.ishikawa[rama.k].filter(c => c.star).map(c => {
        const caja = h('div', {});
        const pintarC = () => {
          const filas = [h('div', { class: 'porque' }, h('div', { class: 'porque-n' }, '1'), h('div', { class: 'grow' }, h('label', {}, '1er ¿por qué? (rama)'), h('div', {}, h('b', {}, `${rama.k}: ${c.t}`))))];
          for (let i = 0; i < 4; i++) {
            const previo = i === 0 ? c.t : c.cadena[i - 1];
            if (i > 0 && !c.cadena[i - 1].trim()) break;
            filas.push(h('div', { class: 'porque' }, h('div', { class: 'porque-n' }, `${i + 2}`),
              h('div', { class: 'grow' }, h('label', {}, `¿Por qué “${previo}”?`),
                h('textarea', { rows: 2, value: c.cadena[i], onchange: () => pintarC(), oninput: e => { c.cadena[i] = e.target.value; sucio(); } }))));
          }
          rc(caja, ...filas);
        };
        pintarC();
        return h('div', { class: 'card' }, caja,
          h('label', {}, 'Resultado de la verificación'), chips(c, 'veredicto', ['Confirmada', 'Posible', 'Descartada'], { multi: false }),
          campo('Evidencia / comentario', c, 'evidencia', { rows: 2, ph: '¿Qué dato lo confirma o lo descarta?' }));
      })),
    ];
  }

  function pasoRaices() {
    const candidatas = causasIshi().filter(c => c.star && c.veredicto !== 'Descartada')
      .sort((a, b) => (a.veredicto === 'Confirmada' ? 0 : 1) - (b.veredicto === 'Confirmada' ? 0 : 1));
    const textoCand = c => { const ult = [...c.cadena].reverse().find(x => x.trim()); return ult || c.t; };
    const tipoSug = rama => ({ 'Método': 'Organizacional', 'Mano de obra': 'Humana', 'Máquina': 'Física', 'Material': 'Física', 'Medición': 'Organizacional', 'Medio ambiente': 'Física' }[rama]);
    const lista = h('div', {});
    const pintarL = () => rc(lista, ...R.raices.map((r, i) => h('div', { class: 'accion-rca' },
      h('div', { class: 'fila-tit' }, h('b', {}, `ID ${i + 1}`), h('span', { class: 'grow' }),
        i > 0 ? h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { [R.raices[i - 1], R.raices[i]] = [R.raices[i], R.raices[i - 1]]; sucio(); render(); } }, '↑') : null,
        h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { R.raices.splice(i, 1); sucio(); render(); } }, 'Quitar')),
      campo('Causa raíz', r, 'texto', { rows: 2 }),
      h('label', {}, 'Tipo'), chips(r, 'tipo', TIPOS_RAIZ.map(t => t.k), { multi: false }),
      campo('Comentario', r, 'comentario'))));
    pintarL();
    return [
      ayuda(AYUDA.raiz, 'La raíz es un sistema'),
      bloque('Causas raíz más probables (ID 1 = mayor contribución)',
        candidatas.length ? [h('p', { class: 'muted' }, 'Propuestas a partir de las causas verificadas (pulse para añadir):'),
          h('div', { class: 'chips' }, candidatas.filter(c => !R.raices.some(r => r.origen === `${c.rama}|${c.t}`)).map(c =>
            h('button', { type: 'button', class: 'chip' + (c.veredicto === 'Confirmada' ? ' sug' : ''), onclick: () => {
              if (R.raices.length >= 3) return toast('Máximo 3 causas raíz más probables', 'error');
              R.raices.push({ texto: textoCand(c), tipo: tipoSug(c.rama), comentario: c.evidencia || '', origen: `${c.rama}|${c.t}` }); sucio(); render();
            } }, `${c.veredicto === 'Confirmada' ? '✔ ' : ''}${c.rama}: ${textoCand(c).slice(0, 50)}`)))] : aviso('No hay causas verificadas como Confirmada o Posible. Puede escribirlas directamente.', 'info'),
        lista,
        R.raices.length < 3 ? h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { R.raices.push({ texto: '', tipo: '', comentario: '' }); sucio(); render(); } }, '+ Añadir causa raíz') : null),
      bloque('Acciones a largo plazo', ayuda(AYUDA.acciones, 'Eliminar o mitigar'), guia('solucion'), ...tablaAcciones(true),
        (() => { const sin = raicesFinal().map((_, i) => i + 1).filter(id => !accionesValidas().some(a => Number(a.causa) === id));
          return sin.length ? aviso(`Causa raíz sin acción: ID ${sin.join(', ')}.`, 'aviso') : null; })()),
      bloque('Acción ejecutada (inmediata)', chips(R, 'accionEjecutada', ACCIONES_INMEDIATAS), campo('Detalle', R, 'accionEjecutadaTxt', { rows: 2 })),
      bloque('Documentación previa (opcional)', campo('', R, 'docs', { rows: 2, ph: 'Documentos creados o actualizados: manual de mantenimiento, operación, LUP…' })),
    ];
  }

  function pasoRevisar() {
    const base = R.fin ? new Date(R.fin) : new Date();
    return [
      ayuda(AYUDA.revisar, 'Seguimiento'),
      guia('seguimiento'),
      bloque('3ª fase · Revisar (seguimiento planificado)',
        h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Revisión'), h('th', {}, 'Fecha'), h('th', {}, 'Responsable'))),
          h('tbody', {}, SEGUIMIENTO_SEMANAS.map(w => { const d = new Date(base); d.setDate(d.getDate() + 7 * w);
            return h('tr', {}, h('td', {}, `+${w} semana${w > 1 ? 's' : ''}`), h('td', {}, fmtDate(d)), h('td', {}, R.proyecto.lider || '—')); }))),
        h('p', { class: 'muted' }, 'Las fechas se calculan desde el fin del paro y salen en el PDF para el tablero.')),
      bloque('4ª fase · Actuar · Estandarización', ayuda(AYUDA.estandarizar, '¿Dónde más?'),
        campo('¿Dónde más puede ocurrir esta falla o aplicarse la solución? (áreas / equipos similares)', R.estandar, 'donde', { rows: 2 }),
        campo('¿Con quién se comparte la solución?', R.estandar, 'compartida'),
        campo('Ahorro estimado a largo plazo (€)', R, 'ahorroEur', { inputmode: 'decimal', hint: 'Opcional; normalmente se calcula al cerrar el seguimiento.' })),
    ];
  }

  function pasoConclusion() {
    if (!R.conclusionEditada) R.conclusion = generarConclusion();
    const q = calidad();
    const faltan = faltanObligatorios();
    const ta = h('textarea', { rows: 9, value: R.conclusion, oninput: e => { R.conclusion = e.target.value; R.conclusionEditada = true; sucio(); } });
    const btn = h('button', { class: 'btn-verde btn-bloque', disabled: faltan.length > 0, onclick: () => exportar(btn) }, '📄 Exportar PDF y enviar');
    return [
      bloque('Conclusión',
        h('p', { class: 'muted' }, 'Redactada automáticamente con los datos introducidos. Puede editarla.'),
        ta,
        h('button', { type: 'button', class: 'btn-sec btn-peq', onclick: () => { R.conclusionEditada = false; R.conclusion = generarConclusion(); ta.value = R.conclusion; sucio(); } }, '↻ Regenerar')),
      bloque(`Calidad del análisis: ${q.pct}%`,
        h('div', { class: 'progreso' }, h('div', { style: { width: q.pct + '%', background: q.pct >= 80 ? 'var(--verde)' : q.pct >= 50 ? 'var(--amarillo)' : 'var(--rojo)' } })),
        h('ul', { class: 'calidad' }, q.items.map(i => h('li', { class: i.ok ? 'ok' : 'no' }, i.ok ? '✔ ' : '✖ ', i.t)))),
      faltan.length ? aviso(`Para exportar falta: ${faltan.join(' · ')}`, 'error') : null,
      btn,
      h('p', { class: 'muted', style: { textAlign: 'center' } }, 'Al exportar se genera el PDF con las fotos, se registra el RCA en las estadísticas del supervisor y, al pulsar Finalizar, se borra el contenido del móvil.'),
    ];
  }

  async function exportar(btn) {
    btn.disabled = true; btn.textContent = 'Generando PDF…';
    let archivo;
    const hh = horasParo();
    const ot = R.nivel === 1;
    const id = `${ot ? 'OT' : R.nivel === 3 ? 'RCA+' : 'RCA'}-${R.inicio.slice(0, 10).replace(/-/g, '')}-${R.inicio.slice(11, 16).replace(':', '')}`;
    try {
      archivo = await pdfRCA({ R, id, horas: hh, tecnico: S.user.nombre, raices: ot ? [] : raicesFinal(), acciones: ot ? [] : accionesValidas(), calidad: ot ? null : calidad(), enunciado: enunciado(), umbrales: umbrales() });
    } catch (e) { console.error(e); toast('Error al generar el PDF: ' + e.message, 'error', 6000); btn.disabled = false; btn.textContent = ot ? '📄 Generar PDF y enviar al supervisor' : '📄 Exportar PDF y enviar'; return; }
    const nAp = await aprenderNuevos();
    if (nAp) toast(`${nAp} término(s) nuevo(s) añadido(s) a las listas`);
    try {
      await S.db.registrarRCA({ rid: id, nivel: R.nivel, voluntario: !!R.voluntario, fecha: R.inicio.slice(0, 10), horas: hh, area: R.area, equipo: R.equipo, centro: R.centro || '',
        componente: R.componente, modo: R.modo, tecnico: S.user.nombre, usuario: S.user.usuario, creado: new Date().toISOString() });
    } catch (e) { toast('PDF generado, pero no se pudo registrar en estadísticas: ' + mensajeError(e), 'error', 6000); }
    cancelarDiferido(clave()); S.sucioRCA = false;
    const sup = R.nivel === 3 ? 'RCA+' : 'RCA';
    if (ot) {
      const ult = R.causaRaiz.trim() || [...R.porques].reverse().find(p => p.trim()) || '';
      const lst = (a, x) => [...(a || []), x].filter(v => v && String(v).trim()).join(', ');
      return pintar(vistaCompartir(archivo, {
        asunto: `OT avería ${R.equipo} – ${fmtDate(R.inicio)} – ${S.user.nombre}`,
        texto: `${id} · ${R.equipo} (${R.centro}). Paro de ${fmtH(hh)}. Síntomas: ${lst(R.sintomas, R.sintomaTxt)}. Causa: ${ult}. Acciones: ${lst(R.accionEjecutada, R.accionEjecutadaTxt)}. Realizado por ${S.user.nombre}.`,
        alFinalizar: () => { limpiar(); navegar('#/rca'); },
        textoFin: 'Finalizar (se borra el contenido de la OT)',
      }));
    }
    pintar(vistaCompartir(archivo, {
      asunto: `${sup} ${R.equipo} – ${fmtDate(R.inicio)} – ${S.user.nombre}`,
      texto: `${sup} ${id}: ${enunciado()}. Paro de ${fmtH(hh)}. Causa raíz: ${raicesFinal().map(r => r.texto).join('; ')}. Realizado por ${S.user.nombre}.`,
      alFinalizar: () => { limpiar(); navegar('#/rca'); },
      textoFin: 'Finalizar (se borra el contenido del RCA)',
    }));
  }

  // ------------------------------------------------------- vistas
  function render() {
    if (!cont) return;
    const pasos = PASOS[R.nivel];
    R.paso = Math.min(R.paso, pasos.length - 1);
    const [titulo, fn] = pasos[R.paso];
    cajaNivel = null;
    const y = window.scrollY;
    rc(cont, 
      pasos.length < 2 ? null : h('div', { class: 'stepper' }, pasos.map(([t], i) => h('button', { type: 'button', class: 'paso' + (i === R.paso ? ' act' : i < R.paso ? ' hecho' : ''), title: t,
        onclick: () => { R.paso = i; sucio(); render(); window.scrollTo(0, 0); } }, String(i + 1)))),
      pasos.length < 2 ? null : h('h2', {}, `${R.paso + 1}. ${titulo}`),
      ...[fn()].flat(Infinity).filter(Boolean),
      h('datalist', { id: 'dl-equipos' }, EQUIPOS.map(e => h('option', { value: e }))),
      h('datalist', { id: 'dl-sup' }, (S._usuarios || []).filter(u => u.rol === 'supervisor').map(u => h('option', { value: u.nombre }))),
      h('datalist', { id: 'dl-usuarios' }, (S._usuarios || []).map(u => h('option', { value: u.nombre }))),
      (chkNivel(), null),
      pasos.length < 2 ? null : h('div', { class: 'nav-pasos' },
        h('button', { type: 'button', class: 'btn-sec', disabled: R.paso === 0, onclick: () => { R.paso--; sucio(); render(); window.scrollTo(0, 0); } }, '◀ Anterior'),
        R.paso < pasos.length - 1 ? h('button', { type: 'button', onclick: () => { R.paso++; sucio(); render(); window.scrollTo(0, 0); } }, 'Siguiente ▶') : h('span'),
      ));
    if (R._mantenerScroll) window.scrollTo(0, y);
  }

  async function vistaRCA() {
    if (!R) await recuperar();
    if (!S._usuarios) { try { S._usuarios = (await S.db.listarUsuarios()).filter(u => u.activo !== false); } catch { S._usuarios = []; } }
    if (R && R.nivel) {
      await Promise.all([cargarAprendido(), cargarListas()]);
      const N = NIVELES[R.nivel];
      cont = h('div', {});
      const vista = h('div', {},
        h('div', { class: 'card cab-rca', style: { borderLeftColor: N.color } },
          h('div', { class: 'fila' }, h('div', { class: 'grow' }, h('h1', {}, N.corto === 'RCA+' ? 'RCA+ · Análisis de causa raíz plus' : N.corto === 'OT' ? 'OT · Formulario básico de avería' : 'RCA · Análisis de causa raíz'),
            h('div', { class: 'muted' }, `${N.nombre} · paro ${fmtH(horasParo())}${R.voluntario ? ' · voluntario' : ''}${R.equipo ? ' · ' + R.equipo : ''}`)),
            h('button', { class: 'btn-sec btn-peq', onclick: () => { if (!confirmar(R.nivel === 1 ? '¿Descartar esta OT? Se borrará todo su contenido.' : '¿Descartar este RCA? Se borrará todo su contenido.')) return; limpiar(); navegar('#/rca'); } }, 'Descartar'))),
        cont);
      render();
      return vista;
    }
    return vistaInicio();
  }
  
  function vistaInicio() {
    const tmp = { inicio: ahoraLocal(-3), fin: ahoraLocal(0), nivelElegido: null };
    const u = umbrales();
    const res = h('div', {});
    const calc = () => {
      const d = (new Date(tmp.fin) - new Date(tmp.inicio)) / 3600e3;
      if (!Number.isFinite(d) || d < 0) { rc(res, aviso('El fin del paro debe ser posterior al inicio.', 'error')); return; }
      const nv = nivelPorHoras(d);
      const elegido = Math.max(nv, tmp.nivelElegido || nv);
      const tarjeta = n => {
        const N = NIVELES[n];
        const bloqueado = n < nv;
        return h('button', { type: 'button', class: 'nivel' + (n === elegido ? ' sel' : ''), disabled: bloqueado, style: { borderColor: N.color },
          onclick: () => { tmp.nivelElegido = n; calc(); } },
          h('b', {}, N.nombre), h('div', { class: 'muted' }, N.txt),
          n === nv ? h('span', { class: 'etq info' }, 'Corresponde por tiempo de paro') : null,
          bloqueado ? h('span', { class: 'etq' }, 'No permitido: el paro supera el umbral') : null);
      };
      rc(res, 
        h('div', { class: 'card' }, h('div', {}, 'Tiempo de paro: ', h('b', {}, fmtH(Math.round(d * 100) / 100))),
          h('div', { class: 'muted' }, `Umbrales de la planta: RCA desde ${u.n2} h · RCA+ desde ${u.n3} h`)),
        tarjeta(1), tarjeta(2), tarjeta(3),
        nv === 1 && tmp.nivelElegido !== 2 && tmp.nivelElegido !== 3 ? h('div', { class: 'acciones-fila' },
          h('button', { class: 'btn-sec', onclick: () => { tmp.nivelElegido = 2; calc(); } }, 'Hacer RCA voluntario')) : null,
        h('button', { class: 'btn-verde btn-bloque', onclick: () => {
          R = nuevo(); R.inicio = tmp.inicio; R.fin = tmp.fin; R.nivel = elegido; R.voluntario = elegido > nv; sucio(); navegar('#/rca');
        } }, elegido === 1 ? 'Comenzar formulario OT' : `Comenzar ${NIVELES[elegido].corto}`));
    };
    const inp = k => h('input', { type: 'datetime-local', value: tmp[k], oninput: e => { tmp[k] = e.target.value; tmp.nivelElegido = null; calc(); } });
    calc();
    const vista = h('div', {},
      h('h1', {}, 'Análisis de causa raíz'),
      h('p', { class: 'sub' }, 'Indique el paro: la app propone el nivel de análisis según los umbrales de la planta.'),
      ayuda(AYUDA.inicio, 'Antes de empezar: regla del triple 5'),
      h('div', { class: 'card' }, h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'Inicio del paro'), inp('inicio')), h('div', {}, h('label', {}, 'Fin del paro'), inp('fin')))),
      res);
    return vista;
  }

  // ---------------------------------------------- supervisor: parámetros y registro
  async function vistaSupRCA(param) {
    const year = Number(param) || new Date().getFullYear();
    const lista = (await S.db.listarRCA(year)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    await cargarAprendido();
    const u = umbrales();
    const f = { n2: h('input', { type: 'number', step: '0.5', min: '0', value: u.n2 }), n3: h('input', { type: 'number', step: '0.5', min: '0', value: u.n3 }),
      coste: h('input', { type: 'number', step: '1', min: '0', value: S.envio.rcaCosteH || '' }) };
    const err = h('div', { class: 'error' });
    const porNivel = n => lista.filter(r => r.nivel === n);
    const horasTot = l => l.reduce((s, r) => s + (Number(r.horas) || 0), 0);
    const pareto = Object.entries(lista.reduce((m, r) => { const k = r.equipo || '—'; m[k] = m[k] || { n: 0, h: 0 }; m[k].n++; m[k].h += Number(r.horas) || 0; return m; }, {}))
      .sort((a, b) => b[1].h - a[1].h);
    const total = horasTot(lista);
    let acum = 0;
    return h('div', {},
      h('div', { class: 'nav-semana' },
        h('button', { class: 'btn-sec', onclick: () => location.hash = `#/sup/rca/${year - 1}` }, '◀'),
        h('div', { class: 'grow' }, h('b', {}, `RCA ${year}`)),
        h('button', { class: 'btn-sec', onclick: () => location.hash = `#/sup/rca/${year + 1}` }, '▶')),
      h('div', { class: 'card' },
        h('h3', {}, 'Parámetros (umbrales de disparo)'),
        h('p', { class: 'muted' }, 'Recomendación Quant: 2 h (RCA) y 8 h (RCA+). Ajustar a la capacidad del equipo de mantenimiento y revisar cada trimestre con el histórico de paros.'),
        h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'RCA (nivel 2) desde (h)'), f.n2), h('div', {}, h('label', {}, 'RCA+ (nivel 3) desde (h)'), f.n3)),
        h('label', {}, 'Coste de parada (€/h, opcional)'), f.coste,
        h('button', { class: 'btn-bloque', onclick: async () => {
          err.textContent = '';
          const n2 = Number(f.n2.value), n3 = Number(f.n3.value);
          if (!(n2 > 0) || !(n3 > n2)) return err.textContent = 'El umbral de RCA+ debe ser mayor que el de RCA, y ambos mayores que 0.';
          const d = { rcaN2: n2, rcaN3: n3, rcaCosteH: f.coste.value ? Number(f.coste.value) : '' };
          try { await S.db.guardarConfig(d); Object.assign(S.envio, d); toast('Parámetros guardados'); } catch (x) { err.textContent = mensajeError(x); }
        } }, 'Guardar parámetros'), err),
      h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, porNivel(1).length), h('div', { class: 'l' }, `OT nivel 1 · ${fmtH(horasTot(porNivel(1)))}`)),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, porNivel(2).length), h('div', { class: 'l' }, `RCA · ${fmtH(horasTot(porNivel(2)))}`)),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, porNivel(3).length), h('div', { class: 'l' }, `RCA+ · ${fmtH(horasTot(porNivel(3)))}`)),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, lista.filter(r => r.voluntario).length), h('div', { class: 'l' }, 'Voluntarios (bajo umbral)'))),
      pareto.length ? [h('h2', {}, 'Pareto de horas de paro por equipo'),
        h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Equipo', 'Nº RCA', 'Horas', '% acum.'].map(t => h('th', {}, t)))),
          h('tbody', {}, pareto.map(([k, v]) => { acum += v.h; return h('tr', {}, h('td', {}, k), h('td', {}, v.n), h('td', {}, fmtH(v.h)), h('td', {}, total ? `${Math.round(100 * acum / total)}%` : '—')); }))))] : null,
      h('h2', {}, 'Registro'),
      h('p', { class: 'muted' }, 'Solo se guardan los datos de identificación. El contenido completo está en el PDF enviado.'),
      lista.length ? h('div', { class: 'scroll-x' }, h('table', { class: 't' },
        h('thead', {}, h('tr', {}, ['Fecha', 'ID', 'Nivel', 'Horas', 'Equipo', 'Componente / modo', 'Técnico'].map(t => h('th', {}, t)))),
        h('tbody', {}, lista.map(r => h('tr', {}, h('td', {}, fmtDate(r.fecha)), h('td', {}, r.rid || ''), h('td', {}, NIVELES[r.nivel]?.corto || r.nivel, r.voluntario ? ' (vol.)' : ''),
          h('td', {}, fmtH(r.horas)), h('td', {}, r.equipo, r.area ? h('div', { class: 'muted' }, r.area) : null), h('td', {}, [r.componente, r.modo].filter(Boolean).join(' – ') || '—', r.centro ? h('div', { class: 'muted' }, r.centro) : null), h('td', {}, r.tecnico))))))
        : h('div', { class: 'card muted' }, 'Sin RCA registrados este año.'),
      listaAprendida());
  }
  // Modos de falla y síntomas añadidos por los técnicos (el supervisor puede quitar los erróneos)
  function listaAprendida() {
    const caja = h('div', {});
    const pintarA = () => rc(caja, h('h2', {}, 'Listas aprendidas (modos de falla y síntomas nuevos)'),
      h('p', { class: 'muted' }, 'Se añaden automáticamente cuando un técnico exporta un RCA u OT con un término que no estaba en la lista. Pulse × para quitar uno erróneo o duplicado.'),
      APR.length ? [['modo', 'Modos de falla'], ['sintoma', 'Síntomas']].map(([k, tit]) => h('div', { class: 'card' }, h('b', {}, tit),
        h('div', { class: 'chips' }, APR.filter(a => a.tipo === k).sort((a, b) => a.texto.localeCompare(b.texto)).map(a => h('span', { class: 'chip', title: `${a.nombre || a.usuario || ''} · ${fmtDate(a.creado)}` }, a.texto, ' ',
          h('button', { type: 'button', class: 'chip-x', onclick: async () => {
            if (!confirmar(`¿Quitar “${a.texto}” de la lista?`)) return;
            try { await S.db.borrarAprendido(a.id); APR = APR.filter(x => x.id !== a.id); pintarA(); } catch (x) { toast(mensajeError(x), 'error'); }
          } }, '×')))))) : h('div', { class: 'card muted' }, 'Todavía no hay términos aprendidos.'));
    pintarA();
    return caja;
  }

  return {
    vistaRCA, vistaSupRCA,
    limpiar, recuperar,
    hayBorrador: () => !!R,
  };
}
