// =====================================================================
//  Generación de PDF (jsPDF + AutoTable, en el propio móvil).
// =====================================================================
import { cargarImagen, fmtDate, fmtDateTime, rangoSemana, pad2, weeksInYear } from './utils.js?v=1.2.1';
import { ZONAS, REGISTRO, ESCALA, MESES } from './data.js?v=1.2.1';
import { APP_NOMBRE } from './config.js?v=1.2.1';
import { envolverPDF } from './i18n.js?v=1.2.1';

export const C = {
  azul: [0, 44, 95], verde: [0, 196, 107], rojo: [245, 63, 91], amarillo: [255, 220, 65],
  gris: [77, 79, 83], grisM: [173, 175, 175], grisL: [224, 225, 221], negro: [38, 39, 41],
  verdeSuave: [214, 245, 229], rojoSuave: [253, 222, 227], amarilloSuave: [255, 245, 200],
};
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));

let LOGOS = null;
export const logos = () => LOGOS;
// jsPDF (≈400 KB) se descarga al generar el primer PDF, no al abrir la app.
let LIBS = null;
function cargarScript(src) {
  return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar ' + src)); document.head.append(s); });
}
export function cargarLibsPDF() {
  if (window.jspdf?.jsPDF?.API?.autoTable) return Promise.resolve();
  if (!LIBS) LIBS = cargarScript('lib/jspdf.umd.min.js').then(() => cargarScript('lib/jspdf.plugin.autotable.min.js')).catch(e => { LIBS = null; throw e; });
  return LIBS;
}

export async function precargarLogos() {
  await cargarLibsPDF();
  if (LOGOS) return LOGOS;
  const quant = await cargarImagen('img/quant-logo-hd.png');
  LOGOS = { quant };   // Toledo: solo logo Quant
  return LOGOS;
}

export function nuevoDoc(orientacion) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: orientacion, unit: 'mm', format: 'a4', compress: true });
  doc.setFont('helvetica', 'normal');
  return envolverPDF(doc);
}

export function logo(doc, img, x, y, alto) {
  const ancho = alto * img.w / img.h;
  doc.addImage(img.data, 'PNG', x, y, ancho, alto, undefined, 'FAST');
  return ancho;
}

function cabecera(doc, titulo, subtitulo) {
  const W = doc.internal.pageSize.getWidth();
  logo(doc, LOGOS.quant, 10, 7, 11);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...C.azul);
  doc.text(titulo, W - 10, 13, { align: 'right' });
  if (subtitulo) { doc.setFontSize(11); doc.setTextColor(...C.verde); doc.text(subtitulo, W - 10, 19, { align: 'right' }); }
  doc.setTextColor(...C.negro); doc.setFont('helvetica', 'normal');
}

export function pies(doc, texto) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...C.verde); doc.setLineWidth(0.3); doc.line(10, H - 9, W - 10, H - 9);
    doc.setFontSize(7); doc.setTextColor(...C.gris);
    doc.text(`${APP_NOMBRE} · ${texto}`, 10, H - 5);
    doc.text('Your maintenance partner.', W / 2, H - 5, { align: 'center' });
    doc.text(`Página ${i} de ${n}`, W - 10, H - 5, { align: 'right' });
  }
}

export const aArchivo = (doc, nombre) => new File([doc.output('blob')], nombre, { type: 'application/pdf' });

// --------------------------------------------------------------- CHECKLIST 5S
export async function pdfChecklist({ zonaId, year, week, tecnico, fecha, respuestas, comentarios, fotosComentario, score }) {
  await precargarLogos();
  const zona = ZONAS.find(z => z.id === zonaId);
  const doc = nuevoDoc('landscape');
  const W = 297, H = 210;
  cabecera(doc, 'Checklist', '5s standard');

  doc.setFontSize(9); doc.setFont('helvetica', 'bold');
  doc.text('Realizado:', 24, 25); doc.text('Fecha:', 24, 30); doc.text('Semana:', 120, 25); doc.text('Zona:', 120, 30);
  doc.setFont('helvetica', 'normal');
  doc.text(tecnico, 44, 25); doc.text(fmtDateTime(fecha), 44, 30);
  doc.text(`W${pad2(week)} / ${year}  (${rangoSemana(year, week)})`, 136, 25);
  doc.text(`Zona ${zona.id} – ${zona.nombre}`, 136, 30);

  // Filas
  const fotos = [];
  const body = [];
  let qi = 0;
  zona.secciones.forEach((s, si) => {
    body.push([{ content: s.titulo, colSpan: 6, styles: { fillColor: C.verde, textColor: 255, fontStyle: 'bold' } }]);
    s.items.forEach((q, ii) => {
      const r = respuestas[`${si}-${ii}`] || {};
      let refFoto = '';
      if (r.fotos?.length) {
        refFoto = r.fotos.map(f => { fotos.push({ ...f, titulo: `${s.titulo} · ${q}` }); return fotos.length; }).join(', ');
      }
      body.push([
        q,
        { content: r.estado === 'OK' ? 'X' : '', styles: r.estado === 'OK' ? { fillColor: C.verdeSuave, fontStyle: 'bold' } : {} },
        { content: r.estado === 'NOK' ? 'X' : '', styles: r.estado === 'NOK' ? { fillColor: C.rojoSuave, fontStyle: 'bold' } : {} },
        r.accion || '',
        r.estado === 'NOK' ? { content: r.st ? 'Cerrada' : 'Abierta', styles: { textColor: r.st ? [0, 120, 60] : C.rojo, fontStyle: 'bold' } } : '',
        refFoto,
      ]);
      qi++;
    });
  });

  const barra = () => {
    // Banda vertical con el nombre de la zona (como en la hoja impresa)
    doc.setFillColor(...hex(zona.color)); doc.rect(10, 34, 9, H - 46, 'F');
    doc.setTextColor(...hex(zona.texto)); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
    doc.text(`ZONA ${zona.id} ${zona.nombre}`, 16, H - 16, { angle: 90 });
    doc.setTextColor(...C.negro); doc.setFont('helvetica', 'normal');
  };

  doc.autoTable({
    startY: 34, margin: { left: 22, right: 10, top: 26, bottom: 14 },
    head: [['Punto de inspección', 'OK', 'NOK', 'Acción correctora', 'ST', 'Foto']],
    body,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 1.4, lineColor: C.grisM, lineWidth: 0.2, textColor: C.negro, valign: 'middle' },
    headStyles: { fillColor: C.azul, textColor: 255, fontStyle: 'bold', halign: 'center' },
    columnStyles: { 0: { cellWidth: 105 }, 1: { cellWidth: 11, halign: 'center' }, 2: { cellWidth: 11, halign: 'center' }, 3: { cellWidth: 'auto' }, 4: { cellWidth: 16, halign: 'center' }, 5: { cellWidth: 13, halign: 'center' } },
    didDrawPage: (d) => { barra(); if (d.pageNumber > 1) cabecera(doc, 'Checklist', '5s standard'); },
  });

  let y = doc.lastAutoTable.finalY + 4;
  const comentarioTxt = comentarios?.trim() || '—';
  doc.autoTable({
    startY: y, margin: { left: 22, right: 10, top: 26, bottom: 14 },
    head: [['COMENTARIOS, RED TAGS Y OPORTUNIDADES DE MEJORA']],
    body: [[{ content: comentarioTxt + (fotosComentario?.length ? `\n\nFotos adjuntas: ${fotosComentario.map((_, i) => fotos.length + i + 1).join(', ')}` : ''), styles: { minCellHeight: 18 } }]],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2, lineColor: C.grisM, lineWidth: 0.2, textColor: C.negro },
    headStyles: { fillColor: C.verde, textColor: 255, fontStyle: 'bold' },
    didDrawPage: (d) => { barra(); if (d.pageNumber > 1) cabecera(doc, 'Checklist', '5s standard'); },
  });
  (fotosComentario || []).forEach(f => fotos.push({ ...f, titulo: 'Comentarios / Red tags' }));

  // Resumen
  y = doc.lastAutoTable.finalY + 5;
  if (y > H - 22) { doc.addPage(); cabecera(doc, 'Checklist', '5s standard'); barra(); y = 30; }
  const esc = ESCALA.find(e => e.v === score.valor);
  doc.setFontSize(8.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.azul);
  doc.text(`Resultado: ${score.ok} OK · ${score.nok} NOK (${score.nokAbiertos} abiertos) · Puntuación ${score.valor} – ${esc.t}`, 22, y);
  doc.setTextColor(...C.negro); doc.setFont('helvetica', 'normal');

  // Anexo fotográfico: 4 fotos por página
  if (fotos.length) {
    const cajaW = 128, cajaH = 72, pos = [[22, 30], [157, 30], [22, 118], [157, 118]];
    fotos.forEach((f, i) => {
      if (i % 4 === 0) {
        doc.addPage(); cabecera(doc, 'Anexo fotográfico', `Zona ${zona.id} · W${pad2(week)}/${year}`); barra();
      }
      const [x, yy] = pos[i % 4];
      const r = Math.min(cajaW / f.w, cajaH / f.h);
      const w = f.w * r, hh = f.h * r;
      doc.addImage(f.data, 'JPEG', x + (cajaW - w) / 2, yy, w, hh, undefined, 'FAST');
      doc.setDrawColor(...C.grisM); doc.rect(x, yy, cajaW, cajaH);
      doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.text(`Foto ${i + 1}`, x, yy + cajaH + 4);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize(f.titulo, cajaW - 14).slice(0, 2), x + 13, yy + cajaH + 4);
    });
  }
  pies(doc, `Checklist 5S Zona ${zona.id} · W${pad2(week)}/${year}`);
  return aArchivo(doc, `5S_Zona${zona.id}_W${pad2(week)}_${year}.pdf`);
}

// --------------------------------------------------------- REGISTRO DIARIO
export async function pdfRegistro({ fecha, tecnico, produccion, respuestas, obsGenerales }) {
  await precargarLogos();
  // Se reduce la letra hasta que el contenido ocupe exactamente 2 páginas.
  for (let fs = 8; fs >= 5; fs -= 0.5) {
    const doc = construirRegistro({ fecha, tecnico, produccion, respuestas, obsGenerales, fs });
    if (doc.getNumberOfPages() <= 2) {
      pies(doc, `Registro diario ${fmtDate(fecha)}`);
      return aArchivo(doc, `Registro_diario_${fecha.slice(0, 10)}.pdf`);
    }
  }
  const doc = construirRegistro({ fecha, tecnico, produccion, respuestas, obsGenerales, fs: 5 });
  pies(doc, `Registro diario ${fmtDate(fecha)}`);
  return aArchivo(doc, `Registro_diario_${fecha.slice(0, 10)}.pdf`);
}

function cabRegistro(doc, fecha, tecnico) {
  const W = 210;
  logo(doc, LOGOS.quant, 10, 7, 10);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...C.azul);
  doc.text('REGISTRO DIARIO MANTENIMIENTO', 10, 25);
  doc.setFontSize(8.5); doc.setTextColor(...C.negro);
  doc.text('FECHA:', 100, 13); doc.text('TÉCNICO:', 100, 19);
  doc.setFont('helvetica', 'normal');
  doc.text(fmtDate(fecha), 117, 13); doc.text(tecnico, 117, 19);
  doc.setDrawColor(...C.verde); doc.setLineWidth(0.4); doc.line(10, 27.5, W - 10, 27.5);
}

function construirRegistro({ fecha, tecnico, produccion, respuestas, obsGenerales, fs }) {
  const doc = nuevoDoc('portrait');
  const filas = (pagina) => {
    const body = [];
    REGISTRO.forEach((a, ai) => {
      if (a.pagina !== pagina) return;
      const na = a.prod && !produccion;
      body.push([{ content: a.area.toUpperCase() + (a.prod ? '  (DÍAS DE PRODUCCIÓN)' : ''), colSpan: 5, styles: { fillColor: C.azul, textColor: 255, fontStyle: 'bold' } }]);
      a.grupos.forEach((g, gi) => {
        body.push([{ content: g.titulo, colSpan: 2, styles: { fillColor: C.grisL, fontStyle: 'bold' } },
          { content: 'C', styles: { fillColor: C.grisL, fontStyle: 'bold', halign: 'center' } },
          { content: 'NC', styles: { fillColor: C.grisL, fontStyle: 'bold', halign: 'center' } },
          { content: 'OBSERVACIONES / VALORES', styles: { fillColor: C.grisL, fontStyle: 'bold' } }]);
        g.items.forEach((it, ii) => {
          const r = respuestas[`${ai}-${gi}-${ii}`] || {};
          const vals = (it.valores || []).map(v => `${v.l}: ${r[v.k] ?? '—'} ${v.u}`).join(' · ');
          const obs = [vals, r.obs].filter(Boolean).join(vals && r.obs ? '\n' : '');
          body.push([
            it.n, it.d,
            na ? { content: 'NA', colSpan: 2, styles: { halign: 'center', textColor: C.grisM } }
              : { content: r.estado === 'C' ? 'X' : '', styles: r.estado === 'C' ? { fillColor: C.verdeSuave, fontStyle: 'bold', halign: 'center' } : { halign: 'center' } },
            ...(na ? [] : [{ content: r.estado === 'NC' ? 'X' : '', styles: r.estado === 'NC' ? { fillColor: C.rojoSuave, fontStyle: 'bold', halign: 'center' } : { halign: 'center' } }]),
            na ? 'No aplica (día sin producción)' : obs,
          ]);
        });
      });
    });
    return body;
  };
  const opciones = (body) => ({
    margin: { left: 10, right: 10, top: 30, bottom: 12 },
    body, theme: 'grid',
    styles: { fontSize: fs, cellPadding: fs * 0.13, lineColor: C.grisM, lineWidth: 0.15, textColor: C.negro, valign: 'middle', overflow: 'linebreak' },
    columnStyles: { 0: { cellWidth: 48, fontStyle: 'bold' }, 1: { cellWidth: 62 }, 2: { cellWidth: 9 }, 3: { cellWidth: 9 }, 4: { cellWidth: 'auto' } },
    didDrawPage: () => cabRegistro(doc, fecha, tecnico),
  });
  doc.autoTable({ ...opciones(filas(1)), startY: 30 });
  doc.addPage();
  doc.autoTable({ ...opciones(filas(2)), startY: 30 });
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 3, margin: { left: 10, right: 10, top: 30, bottom: 12 },
    head: [['OBSERVACIONES GENERALES']], body: [[{ content: obsGenerales?.trim() || '—', styles: { minCellHeight: 14 } }]],
    theme: 'grid', styles: { fontSize: fs, lineColor: C.grisM, lineWidth: 0.15, textColor: C.negro },
    headStyles: { fillColor: C.verde, textColor: 255, fontStyle: 'bold' },
    didDrawPage: () => cabRegistro(doc, fecha, tecnico),
  });
  return doc;
}

// ------------------------------------------------------------ CUMPLIMIENTO
// celdas[zona][semana] = 0|1|2|'P'(pendiente)|null
export async function pdfCumplimiento({ year, celdas, totalSemana, mensual, porTecnico }) {
  await precargarLogos();
  const doc = nuevoDoc('landscape');
  cabecera(doc, 'Cumplimiento', '5s standard');
  doc.setFontSize(10); doc.setFont('helvetica', 'bold'); doc.text(`Año ${year}`, 10, 26);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...C.gris);
  doc.text(`Generado: ${fmtDateTime(new Date())}`, 30, 26); doc.setTextColor(...C.negro);

  const nW = weeksInYear(year);
  const x0 = 10, y0 = 30, labW = 16, cw = (277 - labW) / nW, ch = 7;
  const colorVal = v => v === 2 ? C.verde : v === 1 ? C.amarillo : v === 0 ? C.rojo : v === 'P' ? C.grisL : null;
  doc.setLineWidth(0.1); doc.setDrawColor(...C.grisM);
  ZONAS.forEach((z, zi) => {
    const y = y0 + zi * ch;
    doc.setFillColor(...hex(z.color)); doc.rect(x0, y, labW, ch, 'FD');
    doc.setFontSize(7); doc.setTextColor(...hex(z.texto)); doc.text(`Zona ${z.id}`, x0 + 1.5, y + 4.6);
    doc.setTextColor(...C.negro);
    for (let w = 1; w <= nW; w++) {
      const v = celdas[z.id]?.[w];
      const c = colorVal(v);
      const x = x0 + labW + (w - 1) * cw;
      if (c) { doc.setFillColor(...c); doc.rect(x, y, cw, ch, 'FD'); } else doc.rect(x, y, cw, ch);
      if (v !== null && v !== undefined) { doc.setFontSize(6); doc.setTextColor(...(v === 0 ? [255, 255, 255] : C.negro)); doc.text(String(v), x + cw / 2, y + 4.6, { align: 'center' }); doc.setTextColor(...C.negro); }
    }
  });
  // Total score
  let y = y0 + ZONAS.length * ch;
  doc.rect(x0, y, labW, ch + 2); doc.setFontSize(6.5); doc.text('Total score', x0 + 1.5, y + 5.5);
  for (let w = 1; w <= nW; w++) {
    const x = x0 + labW + (w - 1) * cw; doc.rect(x, y, cw, ch + 2);
    const t = totalSemana[w];
    if (t !== null && t !== undefined) { doc.setFontSize(4.6); doc.text(`${Math.round(t)}`, x + cw / 2, y + 5.3, { align: 'center' }); }
  }
  y += ch + 2;
  doc.rect(x0, y, labW, 9); doc.setFontSize(6.5); doc.text('Semana', x0 + 1.5, y + 5.5);
  for (let w = 1; w <= nW; w++) {
    const x = x0 + labW + (w - 1) * cw; doc.rect(x, y, cw, 9);
    doc.setFontSize(5.5); doc.text(`W${w}`, x + cw / 2 + 1, y + 8, { angle: 90 });
  }
  doc.setFontSize(5.5); doc.setTextColor(...C.gris);
  doc.text('Total score = suma de puntuaciones / (2 × zonas planificadas) en %. Gris = pendiente (semana en curso). Vacío = sin planificar o futura.', x0, y + 13);
  doc.setTextColor(...C.negro);

  // Gráfico mensual
  const gy = y + 20, gx = 22, gw = 120, gh = 55;
  doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.text('Cumplimiento mensual (%)', 10, gy - 3); doc.setFont('helvetica', 'normal');
  doc.setDrawColor(...C.grisM);
  [0, 20, 40, 60, 80, 100].forEach(p => {
    const yy = gy + gh - gh * p / 100;
    doc.setLineDashPattern([0.5, 0.5], 0); doc.line(gx, yy, gx + gw, yy); doc.setLineDashPattern([], 0);
    doc.setFontSize(6); doc.text(`${p}%`, gx - 2, yy + 1, { align: 'right' });
  });
  const bw = gw / 12;
  mensual.forEach((m, i) => {
    const bx = gx + i * bw + bw * 0.18;
    if (m !== null) {
      const bh = gh * m / 100;
      doc.setFillColor(...C.azul); doc.rect(bx, gy + gh - bh, bw * 0.64, bh, 'F');
      doc.setFontSize(5.5); doc.text(`${Math.round(m)}`, bx + bw * 0.32, gy + gh - bh - 1, { align: 'center' });
    }
    doc.setFontSize(6.5); doc.text(MESES[i].slice(0, 3), bx + bw * 0.32, gy + gh + 4, { align: 'center' });
  });
  doc.setDrawColor(...C.negro); doc.line(gx, gy + gh, gx + gw, gy + gh);

  // Escala
  doc.autoTable({
    startY: gy - 2, margin: { left: 160 }, tableWidth: 127,
    head: [[{ content: 'Scoring', colSpan: 2 }]],
    body: [...ESCALA.map(e => [{ content: String(e.v), styles: { fillColor: colorVal(e.v), textColor: e.v === 0 ? 255 : C.negro, halign: 'center', fontStyle: 'bold' } }, e.t]),
      [{ content: 'P', styles: { fillColor: C.grisL, halign: 'center' } }, 'Pendiente (semana en curso)']],
    theme: 'grid', styles: { fontSize: 7, cellPadding: 1, lineColor: C.grisM, lineWidth: 0.1 },
    headStyles: { fillColor: C.azul, textColor: 255 }, columnStyles: { 0: { cellWidth: 10 } },
  });
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 3, margin: { left: 160 }, tableWidth: 127,
    head: [['Técnico', 'Planificadas', 'Realizadas', '% realizado', 'Score %']],
    body: porTecnico.map(t => [t.nombre, t.plan, t.hechas, t.plan ? `${Math.round(100 * t.hechas / t.plan)}%` : '—', t.plan ? `${Math.round(t.scorePct)}%` : '—']),
    theme: 'grid', styles: { fontSize: 7, cellPadding: 1, lineColor: C.grisM, lineWidth: 0.1 },
    headStyles: { fillColor: C.azul, textColor: 255 }, alternateRowStyles: { fillColor: C.grisL },
    columnStyles: { 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' }, 4: { halign: 'center' } },
  });
  pies(doc, `Cumplimiento 5S ${year}`);
  return aArchivo(doc, `Cumplimiento_5S_${year}.pdf`);
}

// ---------------------------------------------------------- PLAN DE ACCIONES
export async function pdfPlanAcciones({ acciones, filtro }) {
  await precargarLogos();
  const doc = nuevoDoc('landscape');
  const colorST = s => s === 'Cerrada' ? C.verdeSuave : s === 'En curso' ? C.amarilloSuave : C.rojoSuave;
  doc.autoTable({
    startY: 28, margin: { left: 10, right: 10, top: 28, bottom: 14 },
    head: [['ITEM', 'Fecha de apertura', 'Zona', 'Problema', 'Solución', 'Quién', 'Fecha objetivo', 'ST']],
    body: acciones.map(a => [a.item, fmtDate(a.fechaApertura), a.zona ? `Z${a.zona}` : '', a.problema, a.solucion, a.quien, fmtDate(a.fechaObjetivo),
      { content: a.st, styles: { fillColor: colorST(a.st), fontStyle: 'bold' } }]),
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2, lineColor: C.grisM, lineWidth: 0.2, textColor: C.negro, valign: 'middle', minCellHeight: 12 },
    headStyles: { fillColor: C.verde, textColor: 255, fontStyle: 'bold', halign: 'center', minCellHeight: 8 },
    columnStyles: { 0: { cellWidth: 13, halign: 'center' }, 1: { cellWidth: 22, halign: 'center' }, 2: { cellWidth: 12, halign: 'center' }, 3: { cellWidth: 75 }, 4: { cellWidth: 'auto' }, 5: { cellWidth: 30 }, 6: { cellWidth: 22, halign: 'center' }, 7: { cellWidth: 18, halign: 'center' } },
    didDrawPage: () => {
      cabecera(doc, 'Plan de acciones', '5s standard');
      doc.setFontSize(7.5); doc.setTextColor(...C.gris);
      doc.text(`Emitido: ${fmtDate(new Date())} · ${filtro}`, 10, 24); doc.setTextColor(...C.negro);
    },
  });
  pies(doc, 'Plan de acciones 5S');
  return aArchivo(doc, `Plan_acciones_5S_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// --------------------------------------------------------------- SOLICITUD DE MATERIAL (supervisor → enviar)
const EST_SOL = { pendiente: 'Pendiente de validar', validada: 'Validada · pendiente de importar', importada: 'Registrada en la Excel', rechazada: 'Rechazada', anulada: 'Anulada' };
export async function pdfSolicitud(s) {
  await precargarLogos();
  const doc = nuevoDoc('portrait');
  const W = 210;
  cabecera(doc, 'Solicitud de material', s.codigo || '');
  const filas = [['Técnico', s.tecnico || ''], ['Fecha', fmtDateTime(s.creado)], ['Estado', EST_SOL[s.estado] || s.estado || ''],
    ['Tipo de solicitud', s.tipoSol || ''], ['OT/ID', s.otPendiente && !/^ES\d{7}$/.test(s.ot || '') ? 'Pendiente' : (s.ot || '')], ['Tipo de compra', s.tipoCompra || ''],
    ['Prioridad', s.prioridad || ''], ['Centro de coste', s.cc || '—'], ['Equipo', s.equipo || ''], ['Observaciones', s.obs || '—']];
  if (s.validadoPor) filas.push([s.estado === 'rechazada' ? 'Rechazada por' : 'Validada por', `${s.validadoPor} · ${fmtDateTime(s.validadoEn)}`]);
  if (s.motivo) filas.push(['Motivo del rechazo', s.motivo]);
  if (s.importado?.sol?.length) filas.push(['Registro Excel', `${s.importado.sol.join(', ')}${s.statusExcel ? ' · ' + s.statusExcel : ''}${s.plazo ? ' · plazo ' + s.plazo : ''}${s.entregaReal ? ' · entregado ' + s.entregaReal : ''}`]);
  if (s.reSolicitudDe) filas.push(['Re-solicitud de', s.reSolicitudDe]);
  doc.autoTable({
    startY: 26, theme: 'grid', margin: { left: 10, right: 10, bottom: 14 }, body: filas,
    styles: { fontSize: 9.5, cellPadding: 1.8, lineColor: C.grisM, lineWidth: 0.2, textColor: C.negro },
    columnStyles: { 0: { cellWidth: 42, fontStyle: 'bold', fillColor: C.grisL } },
  });
  const lin = s.lineas || [];
  doc.autoTable({
    startY: doc.lastAutoTable.finalY + 6, theme: 'grid', margin: { left: 10, right: 10, bottom: 14 },
    head: [['#', 'Descripción', 'Referencia', 'Proveedor', 'Cant.', 'Unidad', 'Almacén', 'Fotos']],
    body: lin.map((l, i) => [i + 1, l.descripcion || '', l.referencia || '', l.proveedor || '', String(l.cantidad ?? ''), l.unidad || '', String(l.cantAlm ?? ''), String((l.fotos || []).length || l.nFotos || '')]),
    styles: { fontSize: 9, cellPadding: 1.8, lineColor: C.grisM, lineWidth: 0.2, textColor: C.negro, valign: 'middle' },
    headStyles: { fillColor: C.azul, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 8, halign: 'center' }, 4: { cellWidth: 14, halign: 'center' }, 5: { cellWidth: 16 }, 6: { cellWidth: 19, halign: 'center' }, 7: { cellWidth: 14, halign: 'center' } },
  });
  // Fotos (3 por fila)
  let y = doc.lastAutoTable.finalY + 6;
  const H = 297, ancho = (W - 20 - 8) / 3, alto = 55;
  lin.forEach((l, i) => {
    const fotos = l.fotos || [];
    if (!fotos.length) return;
    if (y + 8 + alto > H - 14) { doc.addPage(); y = 26; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...C.azul);
    doc.text(`Fotos · ${i + 1}. ${String(l.descripcion || '').slice(0, 80)}`, 10, y + 4); y += 7;
    fotos.forEach((f, k) => {
      if (k && k % 3 === 0) y += alto + 4;
      if (y + alto > H - 14) { doc.addPage(); y = 26; }
      const x = 10 + (k % 3) * (ancho + 4);
      const r = Math.min(ancho / (f.w || 4), alto / (f.h || 3));
      const w = (f.w || 4) * r, hh = (f.h || 3) * r;
      try { doc.addImage(f.data, 'JPEG', x + (ancho - w) / 2, y + (alto - hh) / 2, w, hh, undefined, 'FAST'); } catch { }
      doc.setDrawColor(...C.grisM); doc.setLineWidth(0.2); doc.rect(x, y, ancho, alto);
    });
    y += alto + 6;
  });
  const n = doc.getNumberOfPages();
  for (let p = 2; p <= n; p++) { doc.setPage(p); cabecera(doc, 'Solicitud de material', s.codigo || ''); }
  pies(doc, `Solicitud ${s.codigo || ''}`);
  return aArchivo(doc, `Solicitud_${(s.codigo || 'material').replace(/[^\w-]+/g, '_')}.pdf`);
}

// --------------------------------------------------------------- PARTE DE TURNO (para firmar en papel)
export const SEGURIDAD_PARTE = ['Analizar los riesgos.', 'Bloquear fuentes de energía.', 'Revisar aislamiento de la zona.',
  'Revisar estado de herramientas y equipos.', 'En caso de condición insegura no realizar la tarea.'];
const DIAS_SEMANA = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];
export async function pdfParte(p) {
  await precargarLogos();
  const doc = nuevoDoc('landscape');
  const W = 297;
  const [yy, mm, dd] = p.fecha.split('-').map(Number);
  const fecha = new Date(yy, mm - 1, dd);
  logo(doc, LOGOS.quant, 10, 7, 10);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...C.azul);
  doc.text('INFORME DE TURNO', 75, 12);
  doc.setFontSize(9.5); doc.setTextColor(...C.negro);
  doc.text(`${DIAS_SEMANA[fecha.getDay()]} ${pad2(dd)}/${pad2(mm)}/${yy}`, 75, 18);
  doc.text(`TURNO: ${String(p.turno || '').toUpperCase()}`, 140, 18);
  doc.text(`TÉCNICO: ${p.tecnico || ''}`, 185, 18);
  doc.setDrawColor(...C.verde); doc.setLineWidth(0.4); doc.line(10, 21.5, W - 10, 21.5);
  doc.setFont('helvetica', 'italic'); doc.setFontSize(7.5); doc.setTextColor(...C.gris);
  doc.text('LA JORNADA ACABA CUANDO EL PARTE ESTÁ HECHO · Evalúa tu estado físico constantemente. Cuídate y cuida a los demás.', 10, 25.5);
  const dur = t => {
    if (!t.horaIni || !t.horaFin) return '';
    const [a, b] = t.horaIni.split(':').map(Number), [c, d] = t.horaFin.split(':').map(Number);
    let m = (c * 60 + d) - (a * 60 + b); if (m < 0) m += 1440;
    return `${Math.floor(m / 60)}:${pad2(m % 60)}`;
  };
  const body = (p.tareas || []).map(t => [t.ot || '', (t.prioritaria ? '[PRIORITARIA] ' : '') + (t.noPlan ? '[NO PLANIFICADA] ' : '') + (t.desc || '') + (t.continuaDe ? `\n(continúa de ${t.continuaDe})` : '') + (t.pasarA && t.estado !== 'F' ? `\n(pasada a ${t.pasarANombre}${t.notaPase ? ': ' + t.notaPase : ''})` : '') + (t.notaRecibida ? `\n(nota de ${t.pasadaPor}: ${t.notaRecibida})` : ''), t.horaIni || t.horaFin ? `${t.horaIni || '—'} / ${t.horaFin || '—'}` : '',
    dur(t), t.estado || '', t.parada ? `${t.parada} min` : '', '', t.comentario || '']);
  while (body.length < 8) body.push(['', '', '', '', '', '', '', '']);
  doc.autoTable({
    startY: 28, theme: 'grid', margin: { left: 10, right: 10 },
    head: [['OT', 'Descripción', 'Hora inicio / fin (1)', 'Tiempo total (2)', 'Estado OT (3)', 'Tiempo de parada (4)', 'Firma responsable zona', 'Comentarios']],
    body,
    styles: { fontSize: 8, cellPadding: 1.6, valign: 'middle', lineColor: C.grisM, lineWidth: 0.2, minCellHeight: 11 },
    headStyles: { fillColor: C.azul, textColor: 255, fontStyle: 'bold', halign: 'center', minCellHeight: 8 },
    columnStyles: { 0: { cellWidth: 22 }, 1: { cellWidth: 70 }, 2: { cellWidth: 24, halign: 'center' }, 3: { cellWidth: 17, halign: 'center' },
      4: { cellWidth: 15, halign: 'center', fontStyle: 'bold' }, 5: { cellWidth: 18, halign: 'center' }, 6: { cellWidth: 42 }, 7: { cellWidth: 69 } },
  });
  let y = doc.lastAutoTable.finalY + 4;
  if (y > 160) { doc.addPage(); y = 15; }
  // Cambio de turno
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...C.azul);
  doc.text('COMENTARIOS / CAMBIO DE TURNO', 10, y);
  doc.setDrawColor(...C.grisM); doc.setLineWidth(0.2); doc.rect(10, y + 1.5, 180, 16);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...C.negro);
  doc.text(doc.splitTextToSize(p.cambioTurno || '', 176), 12, y + 5.5);
  // Seguridad
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...C.azul);
  doc.text('SEGURIDAD ANTES DE INICIAR TAREA', 196, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...C.negro);
  SEGURIDAD_PARTE.forEach((s, i) => doc.text(`${p.seguridad?.ok ? '[X]' : '[  ]'} ${i + 1}- ${s}`, 196, y + 4.5 + i * 3.4));
  y += 21;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...C.verde);
  doc.text('ASEGURAR LIMPIEZA ANTES Y DESPUÉS DE CADA INTERVENCIÓN PARA GARANTIZAR LA SEGURIDAD ALIMENTARIA DEL PRODUCTO.', 10, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...C.gris);
  ['Las tareas están asignadas a cada técnico y ordenadas por prioridades para cada uno, salvo que se indique lo contrario.',
    '(1) Hora inicio = en averías en producción, desde que se produce el aviso. Hora fin = hora de cambiar de trabajo.',
    '(2) Tiempo total = desde la hora del aviso, incluyendo comprobar la reparación, recoger, limpiar, firmar la OT y rellenar el parte.',
    '(3) Estado de la OT: F = finalizado · N = no realizado · P = pendiente · S = en seguimiento.',
    '(4) Tiempo total de parada en producción = desde el aviso hasta que la máquina vuelve a funcionar (solo en paros durante producción/limpiezas).']
    .forEach((t, i) => doc.text(t, 10, y + 4 + i * 3.2));
  doc.setDrawColor(...C.negro); doc.setLineWidth(0.2);
  doc.line(200, y + 15, 245, y + 15); doc.line(250, y + 15, 287, y + 15);
  doc.setFontSize(7.5); doc.setTextColor(...C.negro);
  doc.text('Firma técnico', 222.5, y + 18.5, { align: 'center' }); doc.text('Recibido supervisor', 268.5, y + 18.5, { align: 'center' });
  pies(doc, `Parte de turno ${pad2(dd)}/${pad2(mm)}/${yy} · ${p.tecnico || ''}`);
  return aArchivo(doc, `Parte_${p.fecha}_${(p.usuario || '')}_${String(p.turno || '').replace(/ñ/g, 'n')}.pdf`);
}

// --------------------------------------------------------------- ALMACÉN: inventario valorado y etiquetas QR
const eur = n => (Number(n) || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
export async function pdfInventario({ filas, planta, filtro, conValor = true }) {
  await precargarLogos();
  const doc = nuevoDoc('landscape');
  const total = filas.reduce((s, f) => s + (Number(f.valor) || 0), 0);
  const head = ['Ubicación', 'Código', 'Descripción', 'Referencia', 'Ud.', 'Cantidad', 'Stock mín.', ...(conValor ? ['Precio unit.', 'Valor'] : [])];
  doc.autoTable({
    startY: 30, margin: { left: 10, right: 10, top: 30, bottom: 14 }, theme: 'grid',
    head: [head],
    body: filas.map(f => [f.ubicacion, f.codigo, f.descripcion, f.referencia || '', f.unidad || 'ud',
      { content: String(f.cantidad), styles: { halign: 'right', fontStyle: f.bajo ? 'bold' : 'normal', textColor: f.bajo ? C.rojo : C.negro } },
      { content: f.stockMin ? String(f.stockMin) : '', styles: { halign: 'right' } },
      ...(conValor ? [{ content: f.precio ? eur(f.precio) : '—', styles: { halign: 'right' } }, { content: f.precio ? eur(f.valor) : '—', styles: { halign: 'right' } }] : [])]),
    foot: conValor ? [[{ content: `TOTAL (${filas.length} artículos · ${filas.filter(f => !f.precio).length} sin precio)`, colSpan: head.length - 1, styles: { halign: 'right' } }, { content: eur(total), styles: { halign: 'right' } }]] : undefined,
    styles: { fontSize: 8.5, cellPadding: 1.5, lineColor: C.grisM, lineWidth: 0.2, textColor: C.negro, valign: 'middle' },
    headStyles: { fillColor: C.azul, textColor: 255, fontStyle: 'bold' }, footStyles: { fillColor: C.grisL, textColor: C.azul, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [247, 247, 245] },
    columnStyles: { 0: { cellWidth: 20 }, 1: { cellWidth: 24 }, 3: { cellWidth: 38 }, 4: { cellWidth: 12 }, 5: { cellWidth: 18 }, 6: { cellWidth: 18 }, ...(conValor ? { 7: { cellWidth: 24 }, 8: { cellWidth: 26 } } : {}) },
    didDrawPage: () => {
      cabecera(doc, conValor ? 'Inventario valorado' : 'Inventario', `Almacén de repuestos · ${planta}`);
      doc.setFontSize(7.5); doc.setTextColor(...C.gris);
      doc.text(`Emitido: ${fmtDateTime(new Date())} · ${filtro}${conValor ? ' · Valor total: ' + eur(total) : ''}`, 10, 25); doc.setTextColor(...C.negro);
    },
  });
  pies(doc, conValor ? 'Inventario valorado · CONFIDENCIAL' : 'Inventario');
  return aArchivo(doc, `Inventario${conValor ? '_valorado' : ''}_${planta}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
// Hoja A4 de etiquetas 70 × 37 mm (3 × 8): imágenes PNG ya generadas
export async function pdfEtiquetas(imagenes, nombre) {
  await cargarLibsPDF();
  const doc = nuevoDoc('portrait');
  imagenes.forEach((img, i) => {
    const k = i % 24; if (i && !k) doc.addPage();
    const x = (k % 3) * 70, y = 0.5 + Math.floor(k / 3) * 37;
    doc.addImage(img, 'PNG', x + 1, y + 0.5, 68, 68 * 444 / 840, undefined, 'FAST');
  });
  return aArchivo(doc, nombre);
}
