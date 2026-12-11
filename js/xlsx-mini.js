// =====================================================================
//  Lectura y escritura de Excel (.xlsx) sin librerías externas.
//  - escribirXLSX: hojas con texto, números, fórmulas y estilos básicos.
//  - leerXLSX: primera hoja (o la indicada) como matriz de valores.
//  Usa DecompressionStream del navegador para leer archivos comprimidos.
// =====================================================================

// ---------------------------------------------------------------- ZIP
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const enc = new TextEncoder();

function zipStore(archivos) {   // [{nombre, datos: string|Uint8Array}] → Uint8Array (sin compresión)
  const partes = [], central = []; let off = 0;
  const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const a of archivos) {
    const nom = enc.encode(a.nombre), d = typeof a.datos === 'string' ? enc.encode(a.datos) : a.datos, c = crc32(d);
    const loc = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(nom.length), ...u16(0)]);
    partes.push(loc, nom, d);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(nom.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nom);
    off += loc.length + nom.length + d.length;
  }
  const tamC = central.reduce((s, x) => s + x.length, 0);
  const fin = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(archivos.length), ...u16(archivos.length), ...u32(tamC), ...u32(off), 0, 0]);
  const todo = [...partes, ...central, fin], out = new Uint8Array(todo.reduce((s, x) => s + x.length, 0));
  let p = 0; for (const x of todo) { out.set(x, p); p += x.length; }
  return out;
}

async function unzip(buf) {   // → Map(nombre → Uint8Array)
  const b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('El archivo no es un Excel (.xlsx) válido');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const out = new Map(), dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true), ln = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const nombre = dec.decode(b.subarray(p + 46, p + 46 + ln));
    const ini = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const datos = b.subarray(ini, ini + tam);
    out.set(nombre, metodo === 0 ? datos : metodo === 8 ? await inflar(datos) : null);
    p += 46 + ln + lx + lc;
  }
  return out;
}
async function inflar(datos) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador no puede leer Excel comprimidos. Use Chrome o Edge actualizados.');
  const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// ---------------------------------------------------------------- ESCRITURA
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
export const colLetra = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
// Estilos: 0 normal · 1 cabecera (blanco sobre azul Quant) · 2 importe 0,00 € · 3 número entero/decimal · 4 total importe en negrita · 5 texto negrita · 6 título
const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="165" formatCode="#,##0.##"/></numFmts>
<fonts count="4"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF002C5F"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF002C5F"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFADAFAF"/></left><right style="thin"><color rgb="FFADAFAF"/></right><top style="thin"><color rgb="FFADAFAF"/></top><bottom style="thin"><color rgb="FFADAFAF"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
export const ESTILO = { normal: 0, cabecera: 1, importe: 2, numero: 3, totalImporte: 4, negrita: 5, titulo: 6 };

// hojas: [{ nombre, anchos: [n…], filas: [[valor | {v, f, s}]], filaCabecera: índice (0-based) para inmovilizar y autofiltro }]
export function escribirXLSX(hojas) {
  const ws = hojas.map((h, ih) => {
    const filas = h.filas.map((fila, r) => `<row r="${r + 1}">` + fila.map((cel, c) => {
      if (cel === null || cel === undefined || cel === '') return '';
      const o = typeof cel === 'object' ? cel : { v: cel };
      const ref = colLetra(c) + (r + 1), s = o.s !== undefined ? ` s="${o.s}"` : (typeof o.v === 'number' ? ` s="${ESTILO.numero}"` : '');
      if (o.f) return `<c r="${ref}"${s}><f>${esc(o.f)}</f>${typeof o.v === 'number' ? `<v>${o.v}</v>` : ''}</c>`;
      if (typeof o.v === 'number' && Number.isFinite(o.v)) return `<c r="${ref}"${s}><v>${o.v}</v></c>`;
      if (o.v === undefined || o.v === null || o.v === '') return `<c r="${ref}"${s}/>`;
      return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`;
    }).join('') + '</row>').join('');
    const fc = h.filaCabecera ?? 0, ncol = Math.max(1, ...h.filas.map(f => f.length));
    const pane = `<sheetViews><sheetView workbookViewId="0"${ih === 0 ? ' tabSelected="1"' : ''}><pane ySplit="${fc + 1}" topLeftCell="A${fc + 2}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
    const cols = h.anchos ? `<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const filtro = h.sinFiltro ? '' : `<autoFilter ref="A${fc + 1}:${colLetra(ncol - 1)}${Math.max(fc + 1, h.filtroHasta || h.filas.length)}"/>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${pane}${cols}<sheetData>${filas}</sheetData>${filtro}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
  });
  const nombres = hojas.map(h => esc(String(h.nombre).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)));
  const archivos = [
    { nombre: '[Content_Types].xml', datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ws.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { nombre: '_rels/.rels', datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nombre: 'xl/workbook.xml', datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nombres.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${hojas.map((h, i) => h.sinFiltro ? '' : `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${nombres[i]}'!$A$${(h.filaCabecera ?? 0) + 1}:$${colLetra(Math.max(1, ...h.filas.map(f => f.length)) - 1)}$${Math.max((h.filaCabecera ?? 0) + 1, h.filtroHasta || h.filas.length)}</definedName></definedNames>`).join('').replace(/<\/definedNames><definedNames>/g, '')}</workbook>` },
    { nombre: 'xl/_rels/workbook.xml.rels', datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ws.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${ws.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { nombre: 'xl/styles.xml', datos: ESTILOS },
    ...ws.map((x, i) => ({ nombre: `xl/worksheets/sheet${i + 1}.xml`, datos: x })),
  ];
  return zipStore(archivos);
}

// ---------------------------------------------------------------- LECTURA
const colNum = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export async function leerXLSX(buf, hoja = 0) {
  const z = await unzip(buf), dec = new TextDecoder(), xml = n => z.get(n) ? new DOMParser().parseFromString(dec.decode(z.get(n)), 'application/xml') : null;
  const wb = xml('xl/workbook.xml'); if (!wb) throw new Error('El archivo no es un Excel (.xlsx) válido');
  const hojas = [...wb.getElementsByTagName('sheet')];
  const h = typeof hoja === 'string' ? hojas.find(s => s.getAttribute('name').trim().toUpperCase() === hoja.toUpperCase()) || hojas[0] : hojas[hoja] || hojas[0];
  const rid = h.getAttribute('r:id') || h.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  const rels = xml('xl/_rels/workbook.xml.rels');
  let destino = [...rels.getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === rid)?.getAttribute('Target') || 'worksheets/sheet1.xml';
  destino = destino.startsWith('/') ? destino.slice(1) : 'xl/' + destino.replace(/^\.\//, '');
  const ss = xml('xl/sharedStrings.xml');
  const compartidas = ss ? [...ss.getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const doc = xml(destino); if (!doc) throw new Error('No se encontró la hoja ' + h.getAttribute('name'));
  const filas = [];
  for (const row of doc.getElementsByTagName('row')) {
    const r = Number(row.getAttribute('r')) - 1, fila = [];
    for (const c of row.getElementsByTagName('c')) {
      const t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0];
      let v = vEl ? vEl.textContent : null;
      if (t === 's') v = compartidas[Number(v)] ?? '';
      else if (t === 'inlineStr') v = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
      else if (t === 'b') v = v === '1';
      else if (t !== 'str' && t !== 'e' && v !== null && v !== '' && !isNaN(Number(v))) v = Number(v);
      fila[colNum(c.getAttribute('r'))] = v;
    }
    filas[r] = fila;
  }
  return { hoja: h.getAttribute('name'), filas: Array.from(filas, f => f || []) };
}
