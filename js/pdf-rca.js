// =====================================================================
//  PDF del RCA (nivel 2) y RCA+ (nivel 3). A4 vertical, logos Quant / Tgt / Ólvega,
//  fotos insertadas al final de cada apartado.
// =====================================================================
import { C, logos, precargarLogos, nuevoDoc, logo, pies, aArchivo } from './pdf.js?v=1.0.7';
import { fmtDate, fmtDateTime } from './utils.js?v=1.0.7';
import { ISHIKAWA, SEGUIMIENTO_SEMANAS, NIVELES } from './rca-data.js?v=1.0.7';

// Helvetica estándar solo admite WinAnsi: se sustituyen flechas, emojis, etc.
const WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const t = v => String(v ?? '').replace(/→/g, '->').replace(/[★☆]/g, '*').replace(/✔/g, 'OK').replace(/✖/g, 'X')
  .replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/[^\n\r\t\x20-\xFF]/g, ch => WINANSI_EXTRA.includes(ch) ? ch : '');
const fh = x => x === null || x === undefined ? '—' : `${String(Math.round(x * 100) / 100).replace('.', ',')} h`;
const W = 210, H = 297, M = 10, TOP = 33, BOT = 14;

export async function pdfRCA({ R, id, horas, tecnico, raices, acciones, calidad, enunciado, umbrales }) {
  await precargarLogos();
  const L = logos();
  const doc = nuevoDoc('portrait');
  const plus = R.nivel === 3;
  const ot = R.nivel === 1;
  const titulo = ot ? 'ORDEN DE TRABAJO · AVERÍA (NIVEL 1)' : plus ? 'RCA+ · ANÁLISIS DE CAUSA RAÍZ PLUS' : 'ANÁLISIS DE CAUSA RAÍZ (RCA)';
  const conCab = new Set();
  let Y = TOP;

  function cabecera() {
    const p = doc.getCurrentPageInfo().pageNumber;
    if (conCab.has(p)) return; conCab.add(p);
    logo(doc, L.quant, M, 7, 10);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.setTextColor(...C.azul);
    doc.text(t(titulo), M, 24);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...C.gris);
    doc.text(t(`${id} · ${NIVELES[R.nivel].nombre}${R.voluntario ? ' (voluntario)' : ''} · paro ${fh(horas)} · umbrales ${umbrales.n2} h / ${umbrales.n3} h`), M, 29);
    doc.setDrawColor(...C.verde); doc.setLineWidth(0.4); doc.line(M, 30.5, W - M, 30.5);
    doc.setTextColor(...C.negro);
  }
  const salto = (alto) => { if (Y + alto > H - BOT) { doc.addPage(); cabecera(); Y = TOP; } };
  const base = { margin: { left: M, right: M, top: TOP, bottom: BOT }, theme: 'grid', rowPageBreak: 'avoid',
    styles: { fontSize: 8.5, cellPadding: 1.6, lineColor: C.grisM, lineWidth: 0.15, textColor: C.negro, valign: 'top', overflow: 'linebreak' },
    headStyles: { fillColor: C.azul, textColor: 255, fontStyle: 'bold' }, didDrawPage: () => cabecera() };
  const fin = (esp = 3) => { Y = doc.lastAutoTable.finalY + esp; };

  function fase(txt, reserva = 40) {
    salto(9 + reserva);   // la banda de fase no queda sola al pie de página
    doc.setFillColor(...C.verde); doc.rect(M, Y, W - 2 * M, 7, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(t(txt), M + 2, Y + 5);
    doc.setTextColor(...C.negro); doc.setFont('helvetica', 'normal'); Y += 9;
  }
  function kv(tit, pares, dosCol = false) {
    const p = pares.filter(([, v]) => v !== null && v !== undefined);
    const body = [];
    if (dosCol) for (let i = 0; i < p.length; i += 2) body.push([t(p[i][0]), t(p[i][1] || '—'), t(p[i + 1]?.[0] || ''), t(p[i + 1]?.[0] ? (p[i + 1][1] || '—') : '')]);
    else p.forEach(([k, v]) => body.push([t(k), t(v || '—')]));
    doc.autoTable({ ...base, startY: Y, head: tit ? [[{ content: t(tit), colSpan: dosCol ? 4 : 2 }]] : undefined, body,
      columnStyles: dosCol ? { 0: { cellWidth: 34, fontStyle: 'bold', fillColor: [246, 247, 245] }, 1: { cellWidth: 61 }, 2: { cellWidth: 34, fontStyle: 'bold', fillColor: [246, 247, 245] } }
        : { 0: { cellWidth: 55, fontStyle: 'bold', fillColor: [246, 247, 245] } } });
    fin();
  }
  function tabla(tit, head, body, columnStyles = {}) {
    doc.autoTable({ ...base, startY: Y, head: [[{ content: t(tit), colSpan: head.length }], head.map(x => t(x))],
      body: body.length ? body.map(r => r.map(c => typeof c === 'object' && c !== null ? { ...c, content: t(c.content) } : t(c))) : [[{ content: '—', colSpan: head.length }]],
      columnStyles, didParseCell: d => { if (d.section === 'head' && d.row.index === 1) { d.cell.styles.fillColor = C.grisL; d.cell.styles.textColor = C.negro; } } });
    fin();
  }
  function texto(tit, txt, minH = 10) {
    doc.autoTable({ ...base, startY: Y, head: [[t(tit)]], body: [[{ content: t(txt || '—'), styles: { minCellHeight: minH } }]] });
    fin();
  }
  function fotos(lista, tit) {
    if (!lista?.length) return;
    const cw = (W - 2 * M - 6) / 2, chh = 62;
    salto(10 + chh);
    doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.azul); doc.text(t(`${tit} (${lista.length})`), M, Y + 3);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.negro); Y += 5;
    lista.forEach((f, i) => {
      if (i % 2 === 0) salto(chh + 3);
      const x = M + (i % 2) * (cw + 6);
      const r = Math.min(cw / f.w, chh / f.h), w = f.w * r, hh = f.h * r;
      doc.addImage(f.data, 'JPEG', x + (cw - w) / 2, Y + (chh - hh) / 2, w, hh, undefined, 'FAST');
      doc.setDrawColor(...C.grisM); doc.setLineWidth(0.2); doc.rect(x, Y, cw, chh);
      if (i % 2 === 1 || i === lista.length - 1) Y += chh + 3;
    });
    Y += 2;
  }
  const lista = (arr, extra) => [...(arr || []), extra].filter(x => x && String(x).trim()).join(', ');

  // ----------------------------------------------------------- contenido
  cabecera();
  if (ot) {
    kv('Datos de la avería', [
      ['Realizado por', tecnico], ['Supervisor de turno', R.supervisorTurno], ['Inicio del paro', fmtDateTime(R.inicio)], ['Fin del paro', fmtDateTime(R.fin)],
      ['Tiempo de paro', fh(horas)], ['Centro de coste', R.centro], ['Máquina / equipo', R.equipo], ['Área', R.area],
      ['TAG / nº serie', R.tag], ['OT nº', R.ot], ['Componente', R.componente], ['Modo de falla', R.modo],
    ], true);
    texto('Síntomas', lista(R.sintomas, R.sintomaTxt));
    fotos(R.fotos.evidencia, 'Fotos de la avería');
    tabla('Análisis 5 porqués', ['Nº', 'Pregunta', 'Respuesta'],
      R.porques.map((p, i) => [i + 1, i === 0 ? '¿Por qué ocurrió la avería?' : `¿Por qué "${R.porques[i - 1]}"?`, p]).filter(r => String(r[2]).trim()),
      { 0: { cellWidth: 9, halign: 'center' }, 1: { cellWidth: 80 } });
    texto('Causa raíz', R.causaRaiz || [...R.porques].reverse().find(p => p.trim()) || '');
    texto('Acciones ejecutadas', lista(R.accionEjecutada, R.accionEjecutadaTxt), 14);
    fotos(R.fotos.reparacion, 'Reparación / pieza sustituida');
    if (R.comentarios) texto('Observaciones', R.comentarios);
  } else if (!plus) {
    kv('Datos generales', [
      ['RCA preparado por', tecnico], ['Supervisor de turno', R.supervisorTurno], ['Inicio del paro', fmtDateTime(R.inicio)], ['Fin del paro', fmtDateTime(R.fin)],
      ['Pérdida de producción', fh(horas)], ['Área', R.area], ['Equipo', R.equipo], ['TAG / nº serie', R.tag], ['OT', R.ot],
      ['Personal técnico', lista(R.disciplinas)], ['Frecuencia de falla', R.frecuencia], ['', ''],
    ], true);
    kv('Definición del problema (un objeto + un defecto)', [['Componente / subconjunto', R.componente], ['Modo de falla', R.modo], ['Problema', enunciado]]);
    texto('Síntoma', lista(R.sintomas, R.sintomaTxt));
    fotos(R.fotos.evidencia, 'Evidencias');
    tabla('Análisis 5 porqués', ['Nº', 'Pregunta', 'Respuesta'],
      R.porques.map((p, i) => [i + 1, i === 0 ? `¿Por qué ocurrió "${enunciado || 'el problema'}"?` : `¿Por qué "${R.porques[i - 1]}"?`, p]).filter(r => r[2].trim()),
      { 0: { cellWidth: 9, halign: 'center' }, 1: { cellWidth: 80 } });
    kv('Causa raíz', [['Tipo de raíz', lista(R.tipoRaiz)], ['Mecanismo físico', R.mecanismo], ['Causa primaria', R.causaPrimaria], ['Causa raíz', R.causaRaiz]]);
    texto('Acción ejecutada (inmediata)', lista(R.accionEjecutada, R.accionEjecutadaTxt));
    fotos(R.fotos.reparacion, 'Reparación / pieza sustituida');
    tabla('Acción recomendada (evitar la recurrencia)', ['#', 'Tipo', 'Acción', 'Estrategia', 'Responsable', 'Fecha'],
      acciones.map((a, i) => [i + 1, a.tipo, a.desc, a.estrategia, a.resp, fmtDate(a.fecha)]),
      { 0: { cellWidth: 7, halign: 'center' }, 1: { cellWidth: 34 }, 3: { cellWidth: 18 }, 4: { cellWidth: 28 }, 5: { cellWidth: 19 } });
    texto('Otros comentarios', R.comentarios);
  } else {
    fase('1ª FASE · PLANIFICAR');
    kv('Definición del proyecto', [
      ['ID del proyecto', id], ['Líder del equipo', R.proyecto.lider], ['Miembros del equipo', R.proyecto.miembros],
      ['Fecha y hora del evento', `${fmtDateTime(R.inicio)} – ${fmtDateTime(R.fin)}`], ['KPI impactado y resultado', `${fh(horas)} de pérdida de producción`],
      ['Pérdidas financieras (EUR)', [R.proyecto.perdidaEur && `Producción ${R.proyecto.perdidaEur} €`, R.proyecto.materialesEur && `Mantenimiento ${R.proyecto.materialesEur} €`].filter(Boolean).join(' · ')],
      ['Descripción breve del problema', enunciado], ['Ahorros a largo plazo (EUR)', R.ahorroEur], ['Preparado por', tecnico], ['Supervisor de turno', R.supervisorTurno]]);
    kv('Definición técnica', [['Área / equipo', [R.area, R.equipo].filter(Boolean).join(' · ')], ['TAG / nº de serie', R.tag], ['OT', R.ot], ['Tipo de equipo', R.tipoEquipo],
      ['Disciplina', lista(R.disciplinas)], ['Frecuencia en el equipo', R.frecuencia], ['Frecuencia en la planta', R.frecuenciaPlanta], ['Histórico relevante', R.historico]]);
    kv('Descripción funcional', [['Función y parámetros', R.funcional.funcion], ['Operación, componentes, entradas/salidas', R.funcional.componentes],
      ['Manual disponible y revisado', R.funcional.manual], ['Operación real / paradigmas', R.funcional.paradigmas]]);
    fotos(R.fotos.esquema, 'Plano / esquema del equipo');
    kv('Descripción completa del problema y síntomas', [['Componente / modo de falla', `${R.componente} – ${R.modo}`], ['Síntomas', lista(R.sintomas, R.sintomaTxt)],
      ['¿Qué se observó, oyó, olió, sintió?', R.evid.que], ['¿Cuándo?', R.evid.cuando], ['¿Dónde?', R.evid.donde], ['¿Quién estuvo involucrado?', R.evid.quien],
      ['¿Por qué ocurrió (opinión)?', R.evid.porque], ['Otros comentarios', R.evid.otros]]);
    tabla('Acciones inmediatas o de contención', ['Acción', 'Responsable', 'Estado'], R.contencion.filter(c => c.accion.trim()).map(c => [c.accion, c.resp, c.estado]),
      { 1: { cellWidth: 40 }, 2: { cellWidth: 24 } });
    const amb = Object.entries(R.ambiente);
    tabla('Descripción medio ambiental', ['Factor', 'Estado', 'Detalle'],
      ['Humedad', 'Temperatura', 'Presión', 'Nuevos operadores', 'Materia prima', 'Otros materiales', 'Otros'].map(k => { const o = (amb.find(([x]) => x === k) || [])[1] || {};
        return [k, o.anormal ? { content: 'Anormal', styles: { textColor: C.rojo, fontStyle: 'bold' } } : 'Normal', o.nota || '']; }),
      { 0: { cellWidth: 40 }, 1: { cellWidth: 22 } });
    kv('Más evidencias e información de soporte', [['Piezas dañadas guardadas', [R.evid.piezas, R.evid.dondePiezas].filter(Boolean).join(' · ')],
      ['Muestras y resultado', R.evid.muestras], ['Registros PLC / SCADA / otros', R.evid.registros]]);
    fotos(R.fotos.danadas, 'Piezas dañadas');
    fotos(R.fotos.comparacion, 'Comparación (pieza nueva / condición ideal)');

    fase('2ª FASE · HACER', 125);
    dibujarIshikawa();
    const cadenas = ISHIKAWA.flatMap(r => R.ishikawa[r.k].filter(c => c.star).map(c => [`${r.k}: ${c.t}`, ...c.cadena.slice(0, 4),
      { content: `${c.veredicto}${c.evidencia ? ': ' + c.evidencia : ''}`, styles: { textColor: c.veredicto === 'Confirmada' ? [0, 120, 60] : c.veredicto === 'Descartada' ? C.grisM : C.negro, fontStyle: c.veredicto === 'Confirmada' ? 'bold' : 'normal' } }]));
    doc.autoTable({ ...base, startY: Y, styles: { ...base.styles, fontSize: 7 },
      head: [[{ content: t(`Posibles causas raíz (5 ¿por qué?) · Problema: ${enunciado}`), colSpan: 6 }], ['1er ¿por qué? (rama)', '2º', '3º', '4º', '5º', 'Verificación']],
      body: cadenas.length ? cadenas.map(r => r.map(c => typeof c === 'object' ? { ...c, content: t(c.content) } : t(c))) : [[{ content: '—', colSpan: 6 }]],
      columnStyles: { 0: { cellWidth: 34 }, 5: { cellWidth: 36 } },
      didParseCell: d => { if (d.section === 'head' && d.row.index === 1) { d.cell.styles.fillColor = C.grisL; d.cell.styles.textColor = C.negro; } } });
    fin();
    tabla('Causa raíz más probable (ID 1 = mayor contribución)', ['ID', 'Causa raíz', 'Tipo', 'Comentario'],
      raices.map((r, i) => [i + 1, r.texto, r.tipo || '', r.comentario || '']), { 0: { cellWidth: 9, halign: 'center' }, 2: { cellWidth: 26 }, 3: { cellWidth: 50 } });
    tabla('Acciones de largo plazo para prevenir la recurrencia o minimizar consecuencias', ['#', 'ID', 'Acción', 'Responsable', 'Fecha límite', 'Estado', 'Tipo / estrategia'],
      acciones.map((a, i) => [i + 1, a.causa, a.desc, a.resp, fmtDate(a.fecha), 'Abierta', `${a.tipo || '—'} / ${a.estrategia}`]),
      { 0: { cellWidth: 7, halign: 'center' }, 1: { cellWidth: 8, halign: 'center' }, 3: { cellWidth: 26 }, 4: { cellWidth: 19 }, 5: { cellWidth: 15 }, 6: { cellWidth: 38 } });
    texto('Acción ejecutada (inmediata)', lista(R.accionEjecutada, R.accionEjecutadaTxt));
    if (R.docs?.trim()) texto('Documentación previa', R.docs);

    fase('3ª FASE · REVISAR');
    const b = R.fin ? new Date(R.fin) : new Date();
    tabla('Seguimiento de eficacia', ['Volver a visitar', 'Fecha', 'Responsable', 'Resultado'],
      SEGUIMIENTO_SEMANAS.map(w => { const d = new Date(b); d.setDate(d.getDate() + 7 * w); return [`+${w} semana${w > 1 ? 's' : ''}`, fmtDate(d), R.proyecto.lider, { content: '', styles: { minCellHeight: 8 } }]; }),
      { 0: { cellWidth: 30 }, 1: { cellWidth: 24 }, 2: { cellWidth: 40 } });
    fase('4ª FASE · ACTUAR');
    kv('Oportunidades de estandarización', [['¿Dónde más puede usarse?', R.estandar.donde], ['¿Solución compartida con?', R.estandar.compartida], ['Ahorro estimado (EUR)', R.ahorroEur]]);
  }

  // Conclusión, calidad y firma juntas en la misma página si caben (no aplica a la OT de nivel 1)
  if (!ot) {
  doc.setFontSize(8.5);
  const altoConcl = doc.splitTextToSize(t(R.conclusion || '—'), W - 2 * M - 4).length * 3.9 + 12;
  const altoTotal = altoConcl + (calidad.items.length + 2) * 7.2 + 22;
  salto(altoTotal <= H - BOT - TOP ? altoTotal : 30);
  texto('Conclusión', R.conclusion, 18);
  tabla(`Calidad del análisis: ${calidad.pct}%`, ['Criterio', 'Cumple'],
    calidad.items.map(i => [i.t, { content: i.ok ? 'Sí' : 'No', styles: { textColor: i.ok ? [0, 120, 60] : C.rojo, fontStyle: 'bold', halign: 'center' } }]),
    { 1: { cellWidth: 18 } });
  }
  salto(22);
  doc.setFontSize(8); doc.setTextColor(...C.gris);
  doc.text(t(`Elaborado por: ${tecnico}    Fecha de emisión: ${fmtDateTime(new Date())}`), M, Y + 4);
  doc.text('Firma supervisor: ____________________________', W - M, Y + 4, { align: 'right' });
  pies(doc, ot ? id : `${plus ? 'RCA+' : 'RCA'} ${id}`);
  return aArchivo(doc, `${ot ? 'OT_averia' : plus ? 'RCA_plus' : 'RCA'}_${(R.equipo || 'equipo').replace(/[^\w]+/g, '_')}_${R.inicio.slice(0, 10)}.pdf`);

  // ----------------------------------------------------------- Ishikawa
  function dibujarIshikawa() {
    const alto = 108;
    salto(alto + 8);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(...C.azul);
    doc.text('Diagrama de espina de pescado (Ishikawa 6M)', M, Y + 4);
    doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.gris);
    doc.text(t('Negrita verde = confirmada · gris = descartada · * = analizada con 5 porqués'), W - M, Y + 4, { align: 'right' });
    const y0 = Y + 8, ySp = y0 + alto / 2, xIni = M + 2, xHead = 152;
    doc.setDrawColor(...C.azul); doc.setLineWidth(0.8); doc.line(xIni, ySp, xHead, ySp);
    // cabeza
    doc.setFillColor(...C.azul); doc.roundedRect(xHead, ySp - 14, W - M - xHead, 28, 2, 2, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
    doc.text(doc.splitTextToSize(t(enunciado || 'Problema'), W - M - xHead - 4).slice(0, 6), xHead + 2, ySp - 9);
    const ramas = ISHIKAWA.map(r => r.k);
    const xs = [56, 104, 148];
    ramas.forEach((k, i) => {
      const arriba = i < 3, col = i % 3;
      const xEnd = xs[col], xStart = xEnd - 8, yStart = arriba ? y0 + 6 : y0 + alto - 6;
      doc.setDrawColor(...C.gris); doc.setLineWidth(0.4); doc.line(xStart, yStart, xEnd, ySp);
      doc.setFillColor(...C.verde); doc.roundedRect(xStart - 16, arriba ? yStart - 6 : yStart, 32, 6, 1, 1, 'F');
      doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
      doc.text(t(k), xStart, arriba ? yStart - 1.8 : yStart + 4.2, { align: 'center' });
      const causas = R.ishikawa[k].slice(0, 8);
      causas.forEach((c, j) => {
        const fr = (j + 1) / (causas.length + 1);
        const yy = arriba ? yStart + (ySp - yStart) * fr : yStart - (yStart - ySp) * fr;
        const xx = xStart + (xEnd - xStart) * ((yy - yStart) / (ySp - yStart));
        doc.setDrawColor(...C.grisM); doc.setLineWidth(0.2); doc.line(xx - 3, yy, xx, yy);
        doc.setFontSize(6.2);
        doc.setFont('helvetica', c.veredicto === 'Confirmada' && c.star ? 'bold' : 'normal');
        doc.setTextColor(...(c.star && c.veredicto === 'Confirmada' ? [0, 140, 70] : c.star && c.veredicto === 'Descartada' ? C.grisM : C.negro));
        let s = t((c.star ? '* ' : '') + c.t);
        while (doc.getTextWidth(s) > 36 && s.length > 4) s = s.slice(0, -2);
        if (s.length < t((c.star ? '* ' : '') + c.t).length) s = s.slice(0, -1) + '…';
        doc.text(s, xx - 3.5, yy + 0.8, { align: 'right' });
      });
      if (R.ishikawa[k].length > 8) { doc.setFontSize(6); doc.setTextColor(...C.gris); doc.text(`+${R.ishikawa[k].length - 8} más`, xEnd - 2, arriba ? ySp - 2 : ySp + 4, { align: 'right' }); }
    });
    doc.setTextColor(...C.negro); doc.setFont('helvetica', 'normal');
    Y = y0 + alto + 4;
  }
}
