'use strict';
/* ============ Datos: CSV / JSON / simulación ============ */
const N = ['unidades', 'precio_bruto', 'descuento', 'comision', 'envio', 'impuestos', 'ads', 'empaque'];
const SPEC = {
  Ventas_Ecommerce: {
    cols: ['id_orden', 'fecha', 'hora', 'plataforma', 'sku', 'unidades', 'precio_bruto', 'descuento', 'comision', 'envio', 'impuestos', 'ads', 'empaque', 'estado', 'estado_cobro', 'fecha_publicacion', 'fecha_liquidacion', 'motivo_devolucion'],
    req: ['fecha', 'plataforma', 'sku', 'unidades', 'precio_bruto'], num: N, int: ['unidades'],
    date: ['fecha', 'fecha_publicacion', 'fecha_liquidacion'], time: ['hora'],
    en: { estado: ['Completada', 'En tránsito', 'Devuelta', 'Cancelada'], estado_cobro: ['Cobrado', 'En tránsito'] },
    ej: ['ORD-0001', '2026-11-20', '21:35', 'Mercado Libre', 'AUD-01', '2', '918', '0', '156', '60', '46', '30', '10', 'Completada', 'Cobrado', '2026-11-10', '2026-11-27', '']
  },
  Inventario: {
    cols: ['sku', 'producto', 'categoria', 'fecha_ingreso_lote', 'stock_inicial', 'costo_unitario', 'costo_envio_prorrateado', 'precio_sugerido', 'stock_minimo', 'lead_time_dias'],
    req: ['sku', 'producto', 'stock_inicial', 'costo_unitario'],
    num: ['stock_inicial', 'costo_unitario', 'costo_envio_prorrateado', 'precio_sugerido', 'stock_minimo', 'lead_time_dias'],
    int: ['stock_inicial', 'stock_minimo', 'lead_time_dias'], date: ['fecha_ingreso_lote'], time: [], en: {},
    ej: ['AUD-01', 'Audífonos Bluetooth', 'Audio', '2026-09-01', '100', '180', '35', '459', '15', '15']
  },
  Compras_Inventario: {
    cols: ['fecha', 'sku', 'unidades', 'costo_mxn', 'proveedor'], req: ['fecha', 'sku', 'unidades', 'costo_mxn'],
    num: ['unidades', 'costo_mxn'], int: ['unidades'], date: ['fecha'], time: [], en: {},
    ej: ['2026-11-01', 'AUD-01', '50', '11000', 'Proveedor']
  }
};

/* ---- CSV ---- */
function parseCSV(t) {
  t = t.replace(/^\uFEFF/, '');
  const d = (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const out = []; let row = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { row.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(c); c = ''; if (row.some(x => x.trim() !== '')) out.push(row); row = []; }
    else c += ch;
  }
  row.push(c); if (row.some(x => x.trim() !== '')) out.push(row);
  return out;
}
const toCSV = (cols, rows) => [cols, ...rows.map(r => cols.map(c => r[c]))].map(r => r.map(v => { v = v ?? ''; v = String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
function descargar(nombre, txt, mime = 'text/csv') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + txt], { type: mime + ';charset=utf-8' })); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---- Validación estricta: indica fila y columna ---- */
function validar(sheet, matrix) {
  const S = SPEC[sheet], errs = [], rows = [];
  const head = matrix[0].map(h => h.trim());
  S.req.forEach(c => { if (!head.includes(c)) errs.push({ fila: 1, col: c, msg: 'falta la columna obligatoria' }); });
  head.forEach(h => { if (!S.cols.includes(h)) errs.push({ fila: 1, col: h, msg: 'columna desconocida (se ignorará)', warn: true }); });
  if (errs.some(e => !e.warn)) return { rows, errs };
  const skus = new Set(D.Inventario.map(i => i.sku)), nuevos = new Set(), usados = new Set();
  matrix.slice(1).forEach((m, k) => {
    const fila = k + 2, o = {}; head.forEach((h, i) => { if (S.cols.includes(h)) o[h] = (m[i] ?? '').trim(); });
    const bad = (col, msg) => errs.push({ fila, col, msg });
    S.req.forEach(c => { if (o[c] === '' || o[c] === undefined) bad(c, 'dato obligatorio vacío'); });
    S.num.forEach(c => { if (o[c] === undefined || o[c] === '') { if (!S.req.includes(c)) o[c] = 0; return; }
      const v = Number(String(o[c]).replace(/[$,\s]/g, '')); if (!isFinite(v)) bad(c, 'se esperaba un número y llegó "' + o[c] + '"'); else if (v < 0) bad(c, 'no puede ser negativo'); else o[c] = v; });
    S.int.forEach(c => { if (typeof o[c] === 'number' && !Number.isInteger(o[c])) bad(c, 'debe ser entero'); });
    S.date.forEach(c => { if (o[c] && !(/^\d{4}-\d{2}-\d{2}$/.test(o[c]) && !isNaN(new Date(o[c])))) bad(c, 'fecha inválida "' + o[c] + '" (usa AAAA-MM-DD)'); });
    S.time.forEach(c => { if (o[c] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(o[c])) bad(c, 'hora inválida "' + o[c] + '" (usa HH:MM, 24h)'); });
    Object.entries(S.en).forEach(([c, l]) => { if (o[c] && !l.includes(o[c])) bad(c, '"' + o[c] + '" no es válido; opciones: ' + l.join(', ')); });
    if (sheet === 'Inventario') { if (skus.has(o.sku) || nuevos.has(o.sku)) bad('sku', 'SKU duplicado "' + o.sku + '"'); nuevos.add(o.sku); }
    else if (o.sku && !skus.has(o.sku)) bad('sku', 'el SKU "' + o.sku + '" no existe en el catálogo');
    if (sheet === 'Ventas_Ecommerce' && o.id_orden) { if (usados.has(o.id_orden) || D.Ventas_Ecommerce.some(v => v.id_orden === o.id_orden)) bad('id_orden', 'ID de orden repetido "' + o.id_orden + '"'); usados.add(o.id_orden); }
    rows.push(o);
  });
  return { rows, errs };
}
function prepararFilas(sheet, rows) {
  const form = { Ventas_Ecommerce: 'venta', Inventario: 'producto', Compras_Inventario: 'compra' }[sheet];
  return rows.map(r => { r = { ...r }; if (sheet === 'Ventas_Ecommerce') { r.estado ||= 'Completada'; r.estado_cobro ||= 'En tránsito'; r.hora ||= ''; } derive(form, r); return r; });
}
async function aplicar(sheet, rows) {
  if (URL_ && !DEMO) { await sync({ action: 'bulk', sheet, rows }); return; }
  rows.forEach(r => { D[sheet].push(r); stockFx(sheet, r, 1); }); render();
}

function reporteErrores(titulo, errs) {
  const e = errs.filter(x => !x.warn), w = errs.filter(x => x.warn);
  $('#sheet').innerHTML = `<h3>${esc(titulo)}</h3><p class="mu" style="margin:0 0 10px">${e.length ? `${e.length} error(es). No se importó nada; corrige el archivo y vuelve a intentarlo.` : 'Sin errores.'}</p>
  <div class="scroll"><table><tr><th>Fila</th><th>Columna</th><th>Problema</th></tr>${errs.slice(0, 40).map(x => `<tr><td>${x.fila}</td><td>${esc(x.col)}</td><td class="${x.warn ? 'mu' : 'neg'}">${esc(x.msg)}</td></tr>`).join('')}</table></div>
  ${errs.length > 40 ? `<p class="mu">…y ${errs.length - 40} más.</p>` : ''}<div class="row"><button type="button" class="ghost" id="cancel">Cerrar</button></div>`;
  $('#modal').hidden = false; $('#cancel').onclick = () => ($('#modal').hidden = true);
}
async function importarArchivo(file) {
  const sheet = RG.sheet; if (!SPEC[sheet]) return alert('Esta tabla no admite importación CSV. Usa Ventas, Inventario o Compras.');
  const m = parseCSV(await file.text()); if (m.length < 2) return alert('El archivo no tiene filas de datos.');
  const { rows, errs } = validar(sheet, m);
  if (errs.some(x => !x.warn)) return reporteErrores('Errores en ' + file.name, errs);
  if (!confirm(`Importar ${rows.length} filas a "${SHEETNAME[sheet]}"?` + (errs.length ? `\n(${errs.length} columna(s) ignoradas)` : ''))) return;
  try { await aplicar(sheet, prepararFilas(sheet, rows)); alert('Importación completa: ' + rows.length + ' filas.'); } catch (e) { alert('Error al importar: ' + e.message); }
}

/* ---- Botones de la pestaña Registros ---- */
function bindDatos() {
  const S = SPEC[RG.sheet], f = $('#b-file');
  $('#b-tpl').onclick = () => S ? descargar('plantilla_' + RG.sheet + '.csv', toCSV(S.cols, [Object.fromEntries(S.cols.map((c, i) => [c, S.ej[i]]))])) : alert('Esta tabla no tiene plantilla.');
  $('#b-exp').onclick = () => descargar(RG.sheet + '_' + today() + '.csv', toCSV(S ? S.cols : Object.keys(D[RG.sheet][0] || {}).filter(k => k !== '_row'), D[RG.sheet]));
  $('#b-imp').onclick = () => f.click();
  f.onchange = () => { if (f.files[0]) importarArchivo(f.files[0]); f.value = ''; };
  $('#b-json').onclick = () => descargar('respaldo_balance_' + today() + '.json', JSON.stringify(D, null, 1), 'application/json');
  $('#b-demo').onclick = () => { if (confirm('Cargar datos simulados (90 días, 150 órdenes, 8 SKUs, 3 canales)?\nSolo se ven en pantalla: NO se escribe nada en tu hoja.')) simular(); };
}

/* ---- Dataset simulado (solo en memoria) ---- */
function simular() {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(r() * a.length)];
  DEMO = true; const B = mock(); D = B;
  const P = [['Mercado Libre', 17, 25, 60], ['TikTok Shop', 8, 0, 45], ['Facebook Marketplace', 0, 0, 0]];
  B.Configuracion = B.Configuracion.filter(x => x.tipo !== 'plataforma').concat(P.map(p => ({ tipo: 'plataforma', valor: p[0], extra: p[1] })));
  const cat = [['AUD-01', 'Audífonos Bluetooth', 'Audio', 180, 35, 459], ['LMP-02', 'Lámpara LED escritorio', 'Hogar', 95, 28, 289], ['SMW-03', 'Smartwatch deportivo', 'Wearables', 310, 55, 799], ['CAM-04', 'Cámara de seguridad', 'Seguridad', 220, 40, 599], ['CBL-05', 'Cable USB-C trenzado', 'Accesorios', 25, 8, 99], ['BOC-06', 'Bocina portátil', 'Audio', 260, 45, 699], ['CAR-07', 'Cargador rápido 65W', 'Accesorios', 140, 20, 399], ['TEC-08', 'Teclado mecánico', 'Computación', 330, 50, 899]];
  B.Inventario = cat.map(([sku, producto, categoria, c, e, p], i) => ({ sku, producto, categoria, fecha_ingreso_lote: ago(95 - i * 3), stock_inicial: 120, stock_actual: 120, costo_unitario: c, costo_envio_prorrateado: e, precio_sugerido: p, stock_minimo: 15, lead_time_dias: 10 + (i % 4) * 5 }));
  B.Compras_Inventario = []; B.Ventas_Ecommerce = [];
  const horas = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 20, 20, 21, 21, 21, 22, 22, 23, 1, 2], mot = ['Defecto', 'Arrepentimiento', 'Talla/medida', 'Daño en envío'];
  for (let k = 0; k < 150; k++) {
    const d = Math.floor(r() * 90), p = pick(P), inv = pick(B.Inventario.slice(0, 5).concat(B.Inventario.slice(0, 3), B.Inventario)), u = 1 + Math.floor(r() * 3), rn = r();
    const est = rn < .06 ? 'Devuelta' : rn < .1 ? 'Cancelada' : d < 4 ? 'En tránsito' : 'Completada', bruto = inv.precio_sugerido * u, lag = 3 + Math.floor(r() * 12), liq = d - lag;
    const row = { id_orden: 'ORD-' + String(k + 1).padStart(4, '0'), fecha: ago(d), hora: String(pick(horas)).padStart(2, '0') + ':' + String(Math.floor(r() * 60)).padStart(2, '0'), fecha_publicacion: ago(d + 1 + Math.floor(r() * 25)), plataforma: p[0], sku: inv.sku, unidades: u, precio_bruto: bruto, descuento: r() < .25 ? Math.round(bruto * .08) : 0, comision: Math.round(bruto * p[1] / 100 + p[2]), envio: p[3], impuestos: Math.round(bruto * .05), ads: r() < .4 ? Math.round(bruto * .06) : 0, empaque: 10, estado: est, estado_cobro: est === 'Completada' && liq >= 0 ? 'Cobrado' : 'En tránsito', fecha_liquidacion: est === 'Completada' && liq >= 0 ? ago(liq) : '', motivo_devolucion: est === 'Devuelta' ? pick(mot) : '' };
    if (vivo(row) && inv.stock_actual < u) continue;
    derive('venta', row); stockFx('Ventas_Ecommerce', row, 1); B.Ventas_Ecommerce.push(row);
  }
  B.Ventas_Ecommerce.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  $('#banner').innerHTML = 'Modo demostración: datos simulados, no se guarda nada. <button class="ghost sm" id="b-exit">Salir</button>'; $('#banner').hidden = false;
  $('#b-exit').onclick = async () => { DEMO = false; $('#banner').textContent = 'Estás viendo datos de prueba. Conecta tu hoja en Ajustes.'; await enter(false); };
  render();
}
