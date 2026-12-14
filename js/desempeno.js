// =====================================================================
//  Desempeño de los técnicos (supervisores) · v1.8.0
//  Fuente: partes de turno (se conservan 90 días) + plan publicado desde la Excel
//  (estado en Máximo de las OT del plan). Cuenta REGISTROS de trabajo: una OT
//  continuada en varios partes cuenta una vez en cada parte.
// =====================================================================
import { h, toast, pad2, isoWeek } from './utils.js?v=1.2.0';
import { tr } from './i18n.js?v=1.2.0';
import { escribirXLSX, ESTILO } from './xlsx-mini.js?v=1.2.0';

const FIJAS = ['PREVENTIVOS', 'DEPURADORA + REGISTRO DIARIO', 'TRABAJOS TURNO'];
const TURNOS = ['Mañana', 'Tarde', 'Noche', 'Partido'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const fISO = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const aFecha = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const sumarDias = (s, n) => { const d = aFecha(s); d.setDate(d.getDate() + n); return fISO(d); };
const lunesDe = s => { const d = aFecha(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return fISO(d); };
const fTxt = s => { const d = aFecha(s); return `${tr(DIAS[d.getDay()])} ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`; };
const claveSemana = s => { const { year, week } = isoWeek(aFecha(s)); return `${year}-${pad2(week)}`; };
function minutos(t) {
  if (!t.horaIni || !t.horaFin) return 0;
  const [a, b] = t.horaIni.split(':').map(Number), [c, d] = t.horaFin.split(':').map(Number);
  let m = (c * 60 + d) - (a * 60 + b); if (m < 0) m += 1440; return m;
}
const hm = m => `${Math.floor(m / 60)}:${pad2(Math.round(m % 60))}`;
const pct = (a, b) => b ? `${Math.round(a / b * 100)}%` : '—';
const esFija = t => t.origen === 'fija' || t.fija || (!(t.ot || '').trim() && FIJAS.includes((t.desc || '').trim().toUpperCase()));
const esNoPlan = (t, enPlan) => !enPlan && (t.noPlan || t.raiz || t.origen === 'libre' || (t.origen === 'tecnico' && !t.deplan && !t.fija));

export function crearModuloDesempeno({ S, navegar, pintar, vistaCompartir, mensajeError }) {
  let filtroDet = 'todas';
  async function vista(rango) {
    const hoyS = fISO(new Date()), L = lunesDe(hoyS);
    let [desde, hasta] = /^\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}$/.test(rango || '') ? rango.split('_') : [L, hoyS];
    if (desde > hasta) [desde, hasta] = [hasta, desde];
    const ir = (a, b, tec) => navegar(`#/sup/desempeno/${a}_${b}${tec ? '/' + tec : ''}`);
    const tecSel = (location.hash.split('/')[4] || '');
    const RAP = [['Esta semana', L, hoyS], ['Semana anterior', sumarDias(L, -7), sumarDias(L, -1)], ['Últimas 4 semanas', sumarDias(L, -21), hoyS],
      ['Este mes', hoyS.slice(0, 8) + '01', hoyS], ['Últimos 90 días', sumarDias(hoyS, -89), hoyS]];
    const inD = h('input', { type: 'date', value: desde, max: hoyS }), inH = h('input', { type: 'date', value: hasta, max: hoyS });
    const cab = h('div', {},
      h('div', { class: 'migas' }, h('a', { class: 'btn btn-sec btn-peq', href: '#/sup' }, '◀ Supervisor'), h('span', { class: 'migas-t' }, 'Desempeño de los técnicos')),
      h('div', { class: 'card' },
        h('div', { class: 'chips' }, RAP.map(([t, a, b]) => h('button', { type: 'button', class: 'chip' + (a === desde && b === hasta ? ' sel' : ''), onclick: () => ir(a, b) }, tr(t)))),
        h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'Desde'), inD), h('div', {}, h('label', {}, 'Hasta'), inH)),
        h('button', { class: 'btn-sec', onclick: () => ir(inD.value, inH.value) }, 'Aplicar'),
        h('div', { class: 'muted' }, tr('Datos de los partes de turno (la app los conserva 90 días) y del plan publicado desde la Excel. Se cuentan registros de trabajo: una OT continuada en varios partes cuenta en cada uno.'))));
    let partes, us;
    try { [partes, us] = await Promise.all([S.db.partesRango(desde, hasta), S.db.listarUsuarios()]); }
    catch (e) { return h('div', {}, cab, h('div', { class: 'card error' }, mensajeError(e))); }
    // estado en Máximo de las OT del plan de cada semana del periodo
    const sem = []; for (let d = lunesDe(desde); d <= hasta; d = sumarDias(d, 7)) sem.push(claveSemana(d));
    const plan = {};
    await Promise.all(sem.map(async k => { try { const d = await S.db.leerProgramacion(k); plan[k] = {}; (d?.ots || []).forEach(o => { plan[k][(o.ot || '').trim().toUpperCase()] = o; }); } catch { plan[k] = {}; } }));
    // agregados por técnico
    const st = {};
    us.filter(u => u.rol === 'tecnico' && u.activo !== false).forEach(u => { st[u.usuario] = nuevo(u.usuario, u.nombre); });
    function nuevo(usuario, nombre) { return { usuario, nombre, partes: 0, entregados: 0, trab: 0, F: 0, S: 0, P: 0, N: 0, sin: 0, mx: 0, plan: 0, noplan: 0, pasadas: 0, recibidas: 0, min: 0, det: [] }; }
    partes.forEach(p => {
      const s = st[p.usuario] ||= nuevo(p.usuario, p.tecnico || p.usuario);
      s.partes++; if (p.estado === 'entregado') s.entregados++;
      (p.tareas || []).forEach(t => {
        s.min += minutos(t);
        if (esFija(t)) return;
        const ot = (t.ot || '').trim().toUpperCase(), op = ot ? plan[claveSemana(p.fecha)]?.[ot] : null;
        const mxCerrada = !!op && ['CLOSE', 'COMP'].includes((op.estado || '').toUpperCase());
        const np = esNoPlan(t, !!op);
        const pasada = !!t.pasarA && t.estado !== 'F', recibida = !!t.pasadaPor;
        s.trab++; s[t.estado || 'sin'] = (s[t.estado || 'sin'] || 0) + 1;
        if (mxCerrada) s.mx++;
        if (np) s.noplan++; else if (op || t.origen === 'plan' || t.deplan) s.plan++;
        if (pasada) s.pasadas++; if (recibida) s.recibidas++;
        s.det.push({ fecha: p.fecha, turno: p.turno, ot, desc: t.desc || '', estado: t.estado || '', comentario: t.comentario || '', min: minutos(t),
          mx: op ? (op.estado || '') : '', mxCerrada, np, pasada, pasarA: t.pasarANombre || '', notaPase: t.notaPase || t.notaRecibida || '', recibida, pasadaPor: t.pasadaPor || '', continuaDe: t.continuaDe || '' });
      });
    });
    const lista = Object.values(st).sort((a, b) => b.trab - a.trab || a.nombre.localeCompare(b.nombre));
    const T = lista.reduce((a, s) => { ['partes', 'entregados', 'trab', 'F', 'S', 'P', 'N', 'sin', 'mx', 'plan', 'noplan', 'pasadas', 'recibidas', 'min'].forEach(k => a[k] = (a[k] || 0) + s[k]); return a; }, {});
    const kpi = (v, l, color) => h('div', { class: 'kpi' }, h('div', { class: 'v', style: color ? { color } : {} }, String(v)), h('div', { class: 'l' }, tr(l)));
    const barra = s => h('div', { class: 'barra-est' }, [['F', '#00C46B'], ['S', '#2494A2'], ['P', '#FFDC41'], ['N', '#F53F5B'], ['sin', '#ADAFAF']]
      .map(([k, c]) => s[k] ? h('span', { title: `${k === 'sin' ? tr('Sin estado') : k}: ${s[k]}`, style: { width: `${s[k] / s.trab * 100}%`, background: c } }) : null));
    const filaT = s => h('tr', { class: s.usuario === tecSel ? 'sel' : '', onclick: () => ir(desde, hasta, s.usuario === tecSel ? '' : s.usuario) },
      h('td', {}, h('b', {}, s.nombre), s.trab ? barra(s) : null), h('td', {}, `${s.entregados}/${s.partes}`), h('td', {}, String(s.trab)),
      h('td', { class: 'n-ok' }, String(s.F)), h('td', {}, pct(s.F, s.trab)), h('td', {}, String(s.mx)), h('td', { class: 'n-info' }, String(s.S)),
      h('td', {}, String(s.P)), h('td', { class: 'n-mal' }, String(s.N)), h('td', {}, String(s.sin)), h('td', {}, String(s.pasadas)), h('td', {}, String(s.recibidas)),
      h('td', {}, String(s.noplan)), h('td', {}, hm(s.min)));
    const tabla = h('div', { class: 'tabla-scroll' }, h('table', { class: 't t-desemp' },
      h('thead', {}, h('tr', {}, ['Técnico', 'Partes entregados', 'Trabajos', 'F · Finalizadas', '% F', 'Completadas en Máximo', 'S · Seguimiento', 'P · Pendientes', 'N · No realizadas', 'Sin estado', 'Pasadas a otros', 'Recibidas', 'No planificadas', 'Horas'].map(x => h('th', {}, tr(x))))),
      h('tbody', {}, lista.map(filaT), h('tr', { class: 'total' }, h('td', {}, h('b', {}, tr('Equipo'))), h('td', {}, `${T.entregados || 0}/${T.partes || 0}`), h('td', {}, String(T.trab || 0)),
        h('td', {}, String(T.F || 0)), h('td', {}, pct(T.F || 0, T.trab || 0)), h('td', {}, String(T.mx || 0)), h('td', {}, String(T.S || 0)), h('td', {}, String(T.P || 0)),
        h('td', {}, String(T.N || 0)), h('td', {}, String(T.sin || 0)), h('td', {}, String(T.pasadas || 0)), h('td', {}, String(T.recibidas || 0)), h('td', {}, String(T.noplan || 0)), h('td', {}, hm(T.min || 0))))));
    // detalle del técnico seleccionado
    let det = null;
    const s = st[tecSel];
    if (s) {
      const FIL = [['todas', 'Todas', () => true], ['F', 'F · Finalizadas', x => x.estado === 'F'], ['mx', 'Completadas en Máximo', x => x.mxCerrada], ['S', 'S · Seguimiento', x => x.estado === 'S'],
        ['P', 'P · Pendientes', x => x.estado === 'P'], ['N', 'N · No realizadas', x => x.estado === 'N'], ['pasadas', 'Pasadas a otros', x => x.pasada], ['recibidas', 'Recibidas', x => x.recibida], ['np', 'No planificadas', x => x.np]];
      const chips = h('div', { class: 'chips filtros' }), cuerpo = h('div', {});
      const pintarD = () => {
        chips.replaceChildren(...FIL.map(([k, t, f]) => h('button', { type: 'button', class: 'chip' + (filtroDet === k ? ' sel' : ''), onclick: () => { filtroDet = k; pintarD(); } }, `${tr(t)} (${s.det.filter(f).length})`)));
        const f = (FIL.find(x => x[0] === filtroDet) || FIL[0])[2];
        const l = s.det.filter(f).sort((a, b) => b.fecha.localeCompare(a.fecha) || TURNOS.indexOf(a.turno) - TURNOS.indexOf(b.turno));
        cuerpo.replaceChildren(...(l.length ? l.map(x => h('div', { class: 'fila item-plan' }, h('div', { class: 'grow' },
          h('span', { class: 'etq ' + ({ F: 'ok', S: 'info', P: 'aviso', N: 'mal' }[x.estado] || '') }, x.estado || tr('Sin estado')), ' ',
          x.ot ? h('b', {}, x.ot + ' · ') : null, x.desc,
          h('div', { class: 'muted' }, `${fTxt(x.fecha)} · ${tr(x.turno)} · ${hm(x.min)} h${x.mx ? ' · Máximo: ' + x.mx : ''}`),
          h('div', {}, x.np ? h('span', { class: 'etq aviso' }, tr('No planificada')) : null, x.mxCerrada ? h('span', { class: 'etq ok' }, tr('Completada en Máximo')) : null,
            x.pasada ? h('span', { class: 'etq info' }, `👉 ${tr('Pasada a')} ${x.pasarA}`) : null, x.recibida ? h('span', { class: 'etq mal' }, `🔴 ${tr('Recibida de')} ${x.pasadaPor}`) : null),
          x.notaPase ? h('div', { class: 'muted' }, `📝 ${x.notaPase}`) : null,
          x.comentario ? h('div', { class: 'muted' }, `💬 ${x.comentario}`) : null)))
          : [h('div', { class: 'muted' }, tr('Ningún trabajo en este filtro.'))]));
      };
      pintarD();
      det = h('div', { class: 'card' }, h('h2', {}, `${s.nombre} · ${fTxt(desde)} – ${fTxt(hasta)}`),
        h('div', { class: 'kpis' }, kpi(s.trab, 'Trabajos'), kpi(pct(s.F, s.trab), 'Finalizadas (F)', '#00A35A'), kpi(s.S, 'En seguimiento (S)', '#2494A2'), kpi(s.pasadas, 'Pasadas a otros')),
        chips, cuerpo);
    }
    // exportar
    const exportar = () => {
      const C = x => ({ v: x, s: ESTILO.cabecera });
      const cabR = ['Técnico', 'Partes', 'Entregados', 'Trabajos', 'F Finalizadas', '% F', 'Completadas en Máximo', 'S Seguimiento', 'P Pendientes', 'N No realizadas', 'Sin estado', 'Pasadas a otros', 'Recibidas', 'No planificadas', 'Horas'];
      const res = [cabR.map(C), ...lista.map(s => [s.nombre, s.partes, s.entregados, s.trab, s.F, s.trab ? Math.round(s.F / s.trab * 1000) / 10 : '', s.mx, s.S, s.P, s.N, s.sin, s.pasadas, s.recibidas, s.noplan, Math.round(s.min / 6) / 10])];
      const cabD = ['Técnico', 'Fecha', 'Turno', 'OT', 'Descripción', 'Estado parte', 'Estado Máximo', 'Completada en Máximo', 'No planificada', 'Pasada a', 'Recibida de', 'Continúa de', 'Nota del pase', 'Horas', 'Comentario'];
      const detF = [cabD.map(C)];
      lista.forEach(s => s.det.forEach(x => detF.push([s.nombre, x.fecha, x.turno, x.ot, x.desc, x.estado, x.mx, x.mxCerrada ? 'Sí' : '', x.np ? 'Sí' : '', x.pasada ? x.pasarA : '', x.pasadaPor, x.continuaDe, x.notaPase, Math.round(x.min / 6) / 10, x.comentario])));
      const f = new File([escribirXLSX([{ nombre: 'Resumen', filas: res, anchos: [24, 8, 10, 10, 12, 8, 14, 13, 12, 14, 10, 13, 10, 13, 8] },
        { nombre: 'Detalle', filas: detF, anchos: [22, 11, 9, 12, 45, 10, 12, 12, 11, 18, 18, 30, 35, 7, 40] }])],
        `Desempeno_tecnicos_${desde}_${hasta}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      pintar(vistaCompartir(f, { asunto: `Desempeño de los técnicos ${desde} – ${hasta}`, texto: `Desempeño de los técnicos del ${desde} al ${hasta}.`, alFinalizar: () => ir(desde, hasta, tecSel), textoFin: tr('Volver') }));
    };
    return h('div', {}, cab,
      h('div', { class: 'card' }, h('h2', {}, `${tr('Equipo')} · ${fTxt(desde)} – ${fTxt(hasta)}`),
        h('div', { class: 'kpis' }, kpi(T.trab || 0, 'Trabajos registrados'), kpi(pct(T.F || 0, T.trab || 0), 'Finalizadas (F)', '#00A35A'),
          kpi(T.mx || 0, 'Completadas en Máximo'), kpi(T.S || 0, 'En seguimiento (S)', '#2494A2'), kpi(T.pasadas || 0, 'Pasadas a otros'), kpi(T.noplan || 0, 'No planificadas')),
        h('div', { class: 'leyenda-est' }, [['F', '#00C46B'], ['S', '#2494A2'], ['P', '#FFDC41'], ['N', '#F53F5B'], ['Sin estado', '#ADAFAF']].map(([k, c]) => h('span', {}, h('i', { style: { background: c } }), tr(k)))),
        tabla, h('div', { class: 'muted' }, tr('Toque un técnico para ver sus trabajos. Completadas en Máximo = OT del plan con estado CLOSE/COMP en el último export publicado. Pasadas a otros = trabajos sin finalizar que el técnico pasó a un compañero.')),
        h('button', { class: 'btn-sec', onclick: exportar }, '⬇ Excel (resumen y detalle)')),
      det);
  }
  return { vista };
}
