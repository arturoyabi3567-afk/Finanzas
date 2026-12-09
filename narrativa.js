'use strict';
/* ============ Analista Virtual: redacta el resumen y las alertas a partir de los mismos números del dashboard ============ */
const UMBRAL = { comisionEnvio: 30, devolucion: 8, cancelacion: 8, caidaMargen: 5 };   // ajustables
let AN_TXT = '';
const sg = d => (d === null || d === undefined ? '' : (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + '%');
const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
const periodoTxt = f => ({ hoy: 'el día de hoy', '7d': 'los últimos 7 días', '30d': 'los últimos 30 días', mes: 'este mes', pasado: 'el mes pasado', todo: 'todo el historial' })[f.p] || (f.from || f.to ? `el periodo del ${f.from || 'inicio'} al ${f.to || 'hoy'}` : 'el periodo seleccionado');

function analista({ rows, M, P, L, C, F }) {
  const dz = (a, b) => (b ? a / b : 0), B = x => `<b>${esc(x)}</b>`, hr = h => String(h).padStart(2, '0') + ':00';
  const html = [], alertas = [];
  if (!M.ordenes) {
    AN_TXT = 'No hay ventas en este periodo con los filtros actuales.';
    return `<div class="card" style="margin-bottom:14px"><h4>Analista virtual</h4><p>${AN_TXT} Prueba con otro rango de fechas o quita algún filtro.</p></div>`;
  }
  /* 1. Resumen del periodo */
  const prev = P && P.ordenes ? `, ${B(sg(Calc.delta(M.neto, P.neto)))} en ingresos y ${B(sg(Calc.delta(M.un, P.un)))} en utilidad respecto al periodo anterior (que fue de ${m2(P.neto)} y ${m2(P.un)})` : '';
  html.push(`En ${esc(periodoTxt(F))} generaste ${B(m2(M.neto))} en ingresos netos y ${B(m2(M.un))} de utilidad real (${B(pc(M.mn))} de margen)${prev}. Fueron ${M.ordenes} órdenes con un ticket promedio de ${m2(M.aov)}.`);

  /* 2. Producto y canal ganador */
  const con = L.filter(x => x.ordenes > 0), vol = [...con].sort((a, b) => b.unidades - a.unidades)[0], uti = [...con].sort((a, b) => b.un - a.un)[0];
  const cs = C.filter(x => x.ordenes > 0).sort((a, b) => b.mn - a.mn);
  let p2 = '';
  if (vol) p2 += `Tu producto más vendido en volumen fue ${B(vol.producto)} (${vol.unidades} uds)` + (vol.sku === uti.sku ? `, y también el que más dinero neto te dejó (${m2(uti.un)} de utilidad).` : `, pero el que más dinero neto te dejó fue ${B(uti.producto)} (${m2(uti.un)} de utilidad).`);
  if (cs.length) p2 += ` El canal más rentable fue ${B(cs[0].c)} con ${pc(cs[0].mn)} de margen` + (cs.length > 1 ? `; el menos rentable fue ${esc(cs[cs.length - 1].c)} con ${pc(cs[cs.length - 1].mn)}.` : '.');
  if (p2) html.push(p2.trim());

  /* 3. Patrón temporal */
  const H = Calc.heat(rows), nh = rows.filter(x => ['Completada', 'En tránsito'].includes(x.estado) && /^\d\d:\d\d$/.test(x.hora || '')).length;
  html.push(H.mejorDia === null ? 'Aún no hay ventas con hora registrada: captura la hora de venta para descubrir tu horario pico.' :
    `Tu mejor día de la semana es ${B(DIAS[H.mejorDia])} y tu horario pico es de ${B(hr(H.horaPico))} a ${B(hr((H.horaPico + 1) % 24))}, donde ocurre el ${B(pc(H.pctHoraPico))} de tus ventas.` + (nh < 20 ? ' (Hay pocas órdenes con hora; tómalo como referencia.)' : ''));

  /* 4. Diagnóstico de fugas y riesgos */
  const neg = con.filter(x => x.mn < 0);
  if (neg.length) alertas.push(`Pierdes dinero con ${lista(neg.map(x => `${B(x.producto)} (margen ${pc(x.mn)}${x.be ? `; para no perder necesitas venderlo arriba de ${m2(x.be)}` : ''})`))}.`);
  const caros = C.filter(x => x.ordenes && dz(x.com + x.env, x.neto) * 100 > UMBRAL.comisionEnvio);
  if (caros.length) alertas.push(`En ${lista(caros.map(x => `${B(x.c)} (${pc(dz(x.com + x.env, x.neto) * 100)})`))} las comisiones más los envíos se comen más del ${UMBRAL.comisionEnvio}% del ingreso neto.`);
  const ro = L.filter(x => x.reorden && x.run > 0);
  if (ro.length) alertas.push(`Stock por agotarse: ${lista(ro.map(x => `${B(x.producto)} (${x.doi < 1 ? 'se agota hoy' : 'alcanza para ' + x.doi.toFixed(0) + ' días'}, el proveedor tarda ${x.lead || 0})`))}. Conviene resurtir ya.`);
  const es = L.filter(x => x.estancado);
  if (es.length) alertas.push(`Tienes ${B(m2(es.reduce((t, x) => t + x.capital, 0)))} estancados en ${lista(es.map(x => esc(x.producto)))}: hay stock y no se ha vendido nada en 30 días.`);
  if (M.tdev > UMBRAL.devolucion) {
    const g = Object.entries(Calc.grupos(rows.filter(x => x.estado === 'Devuelta'), x => x.motivo_devolucion || 'Sin motivo')).sort((a, b) => b[1].length - a[1].length)[0];
    alertas.push(`Tu tasa de devolución es ${B(pc(M.tdev))}${g ? `; el motivo más común es "${esc(g[0])}" (${g[1].length})` : ''}. La merma suma ${m2(M.merma)}.`);
  }
  if (M.tcan > UMBRAL.cancelacion) alertas.push(`Tu tasa de cancelación es ${B(pc(M.tcan))}, por encima del ${UMBRAL.cancelacion}%.`);
  if (P && P.ordenes >= 5 && M.mn - P.mn <= -UMBRAL.caidaMargen) alertas.push(`Tu margen neto cayó ${B((P.mn - M.mn).toFixed(1) + ' puntos')} contra el periodo anterior (de ${pc(P.mn)} a ${pc(M.mn)}).`);

  const dec = s => s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  AN_TXT = ['Resumen ejecutivo', ...html, alertas.length ? 'Alertas:' : 'Sin alertas.', ...alertas.map(a => '• ' + a)].map(dec).join('\n\n');
  return `<div class="card" style="margin-bottom:14px"><h4>Analista virtual · ${esc(periodoTxt(F))}</h4>
    ${html.map(p => `<p style="margin-top:8px">${p}</p>`).join('')}
    <h4 style="margin:16px 0 4px">Diagnóstico de fugas y riesgos</h4>
    ${alertas.length ? alertas.map(a => `<p class="neg" style="margin-top:6px;color:var(--tx);border-left:3px solid var(--neg);padding-left:10px">${a}</p>`).join('') : '<p class="pos" style="margin-top:6px">Sin alertas: no veo márgenes negativos, comisiones excesivas, stock por agotarse ni capital estancado en este periodo.</p>'}
    <div class="row" style="justify-content:flex-start;margin-top:14px"><button class="ghost sm" id="an-copy">Copiar resumen</button></div></div>`;
}

/* ============ Pronóstico del mes y meta de utilidad (negocio completo, sin filtros) ============ */
const metaActual = () => +(D.Configuracion.find(x => x.tipo === 'meta_utilidad')?.extra) || 0;
function pronosticoHTML() {
  const meta = metaActual(), P = Calc.pronostico(D.Ventas_Ecommerce, today(), meta), B = x => `<b>${x}</b>`;
  const barra = meta ? `<small>Meta ${m2(meta)}: llevas ${pc(P.pctMeta)}</small><div class="meter ${P.reciente < meta * .8 ? 'warn' : ''}"><i style="width:${Math.min(100, Math.max(0, P.pctMeta))}%"></i></div>` : '';
  const txt = meta ? (P.mtd.un >= meta ? ' ¡Ya cumpliste la meta del mes!' : P.rest ? ` Para llegar a la meta necesitas ${B(m2(P.necesario))} de utilidad por día durante los ${P.rest} días que quedan (tu ritmo de los últimos 7 días es ${m2(P.ritmo7)} por día).` : ' El mes terminó sin alcanzar la meta.') : ' Define una meta mensual de utilidad para ver cuánto necesitas por día.';
  return `<div class="card" style="margin-bottom:14px"><h4>Pronóstico del mes</h4>
    <p>Llevas ${B(m2(P.mtd.un))} de utilidad en ${P.dm} de ${P.dim} días. Si mantienes el ritmo del mes cerrarías en ${B(m2(P.linea))}; con el ritmo de los últimos 7 días, en ${B(m2(P.reciente))}. Ingreso neto proyectado: ${m2(P.ingLinea)} a ${m2(P.ingReciente)}.${txt}</p>
    <div style="margin-top:10px">${barra}</div><p class="mu" style="font-size:12px;margin-top:4px">Es una proyección simple, no una garantía. Usa todo tu negocio, sin los filtros de arriba.</p>
    <div class="row" style="justify-content:flex-start;margin-top:10px"><button class="ghost sm" id="meta-btn">${meta ? 'Cambiar' : 'Definir'} meta de utilidad</button></div></div>`;
}
async function setMeta() {
  const v = prompt('Meta de utilidad neta del mes (MXN):', metaActual() || ''); if (v === null) return;
  const n = parseFloat(String(v).replace(/[$,\s]/g, '')); if (!isFinite(n) || n < 0) return alert('Escribe un número válido.');
  const rec = D.Configuracion.find(x => x.tipo === 'meta_utilidad'), row = { tipo: 'meta_utilidad', valor: 'Meta de utilidad mensual', extra: n };
  if (rec) { if (URL_ && !DEMO && !rec._row) return alert('Espera a que termine de sincronizar e inténtalo de nuevo.'); Object.assign(rec, row); render(); await sync({ action: 'update', sheet: 'Configuracion', _row: rec._row, row }); }
  else { D.Configuracion.push(row); render(); await post('Configuracion', row); }
}
