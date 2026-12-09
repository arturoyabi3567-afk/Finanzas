'use strict';
/* ============ Paneles de analítica: cada uno recibe ctx = {rows,M,L,C,T,R,I,V,nd,hoy} ============ */
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const dvz = (a, b) => (b ? a / b : 0);
const PAN = {};

/* ---- Rentabilidad por canal: cascada "de cada $100 vendidos" ---- */
PAN.can = {
  html: ({ C }) => {
    const parts = [['Producto', 'cogs'], ['Comisión', 'com'], ['Envío', 'env'], ['Impuestos', 'imp'], ['Publicidad', 'ads'], ['Empaque/otros', 'emp'], ['Te queda libre', 'un']];
    const p100 = (x, k) => dvz(x[k], x.neto) * 100;
    return `<h2>De cada $100 vendidos, ¿a dónde se va?</h2>
    <div class="grid"><div class="card"><div class="chart" style="height:${90 + C.length * 54}px"><canvas id="c-cas"></canvas></div></div></div>
    <div class="card" style="margin-top:14px">${C.length ? tbl([['Canal', x => x.c], ...parts.map(([n, k]) => [n, x => `<span class="${k === 'un' ? cls(x.un) : ''}">${m2(p100(x, k))}</span>`, 'r'])], C) : '<p class="mu">Sin ventas en el periodo.</p>'}</div>`;
  },
  post: ({ C }) => {
    const parts = [['Producto', 'cogs'], ['Comisión', 'com'], ['Envío', 'env'], ['Impuestos', 'imp'], ['Publicidad', 'ads'], ['Empaque/otros', 'emp'], ['Te queda libre', 'un']];
    ch('c-cas', 'bar', { labels: C.map(x => x.c), datasets: parts.map(([n, k], i) => ({ label: n, data: C.map(x => dvz(x[k], x.neto) * 100), backgroundColor: k === 'un' ? '#7fb8a6' : ['#6b7a9a', '#c9b28a', '#a99cc7', '#8fa98a', '#d98b8b', '#8b8f98'][i], stack: 's' })) }, { axis: 'y', stack: true });
  }
};

/* ---- Tiempo, días y horarios ---- */
const bins = a => [['0-3 d', 0, 3], ['4-7 d', 4, 7], ['8-14 d', 8, 14], ['15-30 d', 15, 30], ['31+ d', 31, 1e9]].map(([n, lo, hi]) => [n, a.filter(d => d >= lo && d <= hi).length]);
PAN.tie = {
  html: ({ rows, T }) => {
    const H = Calc.heat(rows), u = F.hm === 'u', mat = u ? H.util : H.ordenes, mx = Math.max(1, ...mat.flat().map(Math.abs));
    const cel = (v, d, h) => { const a = v ? .15 + .85 * Math.abs(v) / mx : 0; return `<div title="${DIAS[d]} ${String(h).padStart(2, '0')}:00 · ${u ? m2(v) : v + ' órdenes'}" style="height:22px;border-radius:3px;background:${v < 0 ? 'rgba(217,139,139,' + a + ')' : v ? 'rgba(201,178,138,' + a + ')' : 'var(--s2)'}"></div>`; };
    const hr = h => String(h).padStart(2, '0') + ':00';
    const info = H.mejorDia === null ? 'Aún no hay ventas con hora registrada en este periodo.' :
      `Día más rentable: <b>${DIAS[H.mejorDia]}</b> · Día menos rentable: <b>${DIAS[H.peorDia]}</b> · Hora pico: <b>${hr(H.horaPico)} a ${hr((H.horaPico + 1) % 24)}</b> (${pc(H.pctHoraPico)} de las órdenes)`;
    return `<div class="card" style="margin-top:6px"><p>${info}</p></div>
    <div class="bar" style="margin-top:14px"><select id="hm-mode" aria-label="Métrica"><option value="o" ${u ? '' : 'selected'}>Mapa de calor: órdenes</option><option value="u" ${u ? 'selected' : ''}>Mapa de calor: utilidad</option></select></div>
    <div class="card scroll"><div style="display:grid;grid-template-columns:78px repeat(24,minmax(22px,1fr));gap:2px;font-size:10px;min-width:640px;color:var(--mu)">
      <div></div>${Array.from({ length: 24 }, (_, h) => `<div style="text-align:center">${h}</div>`).join('')}
      ${mat.map((r, d) => `<div style="line-height:22px">${DIAS[d]}</div>${r.map((v, h) => cel(v, d, h)).join('')}`).join('')}</div></div>
    <div class="grid g2" style="margin-top:14px">${chartCard('c-dow', 'Por día de la semana')}<div class="card"><h4>Franjas horarias</h4>${tbl([['Franja', x => x.n], ['Órdenes', x => x.ordenes, 'r'], ['Ingreso', x => m2(x.neto), 'r'], ['Utilidad', x => `<span class="${cls(x.util)}">${m2(x.util)}</span>`, 'r']], H.franjas)}</div>
    ${chartCard('c-vit', `Tiempo en vitrina (mediana ${T.vitrina.med.toFixed(0)} d)`)}${chartCard('c-liq', `Ciclo de liquidación (mediana ${T.liquidacion.med.toFixed(0)} d)`)}</div>`;
  },
  post: ({ rows, T }) => {
    const H = Calc.heat(rows), s = $('#hm-mode'); if (s) s.onchange = () => { F.hm = s.value; saveF(); viewEcom(); };
    ch('c-dow', 'bar', { labels: DIAS.map(d => d.slice(0, 3)), datasets: [{ label: 'Órdenes', data: H.ordenes.map(r => r.reduce((a, b) => a + b, 0)), backgroundColor: '#6b7a9a', borderRadius: 3 }, { label: 'Utilidad', type: 'line', data: H.util.map(r => r.reduce((a, b) => a + b, 0)), borderColor: '#c9b28a', backgroundColor: '#c9b28a', yAxisID: 'y' }] });
    [['c-vit', T.vitA], ['c-liq', T.liqA]].forEach(([id, a]) => ch(id, 'bar', { labels: bins(a || []).map(x => x[0]), datasets: [{ data: bins(a || []).map(x => x[1]), backgroundColor: '#8fa98a', borderRadius: 3 }] }, { leg: false }));
  }
};

/* ---- Productos: curva Pareto + calculadora "¿qué pasa si cambio el precio?" ---- */
const WI = { sku: '', canal: '', p: 5, e: 0 };
function whatIf({ rows }) {
  const r = rows.filter(x => (!WI.sku || x.sku === WI.sku) && (!WI.canal || x.plataforma === WI.canal)), b = Calc.m(r), k = 1 + (+WI.p || 0) / 100, u = Math.max(0, 1 + (+WI.e || 0) * (+WI.p || 0) / 100);
  const neto = (b.bruto * k - b.desc) * u, gd = (b.com + b.imp) * k * u + (b.env + b.ads + b.emp) * u, un = neto - b.cogs * u - gd;
  const f = (a, c, pct) => `<tr><td>${a}</td><td class="r">${pct ? pc(c[0]) : m2(c[0])}</td><td class="r">${pct ? pc(c[1]) : m2(c[1])}</td><td class="r ${c[1] >= c[0] ? 'pos' : 'neg'}">${pct ? (c[1] - c[0]).toFixed(1) + ' pts' : m2(c[1] - c[0])}</td></tr>`;
  $('#wi-out').innerHTML = b.ordenes ? `<div class="scroll"><table><tr><th></th><th class="r">Actual</th><th class="r">Escenario</th><th class="r">Cambio</th></tr>${f('Ingreso neto', [b.neto, neto])}${f('Utilidad neta', [b.un, un])}${f('Margen neto', [b.mn, dvz(un, neto) * 100], 1)}</table></div>` : '<p class="mu">No hay ventas con ese filtro.</p>';
}
PAN.pro = {
  html: ({ L, C }) => `<h2>Curva de Pareto (80/20)</h2><div class="grid"><div class="card"><div class="chart"><canvas id="c-par"></canvas></div></div></div>
  <h2>¿Qué pasa si cambio el precio?</h2><div class="card"><div class="bar">
    <select id="wi-sku" aria-label="Producto"><option value="">Todos los productos</option>${L.filter(x => x.ordenes).map(x => `<option value="${esc(x.sku)}" ${WI.sku === x.sku ? 'selected' : ''}>${esc(x.producto)}</option>`).join('')}</select>
    <select id="wi-canal" aria-label="Canal"><option value="">Todos los canales</option>${C.map(x => `<option ${WI.canal === x.c ? 'selected' : ''}>${esc(x.c)}</option>`).join('')}</select>
    <input id="wi-p" type="number" step="any" value="${WI.p}" aria-label="Cambio de precio %" style="min-width:110px"><input id="wi-e" type="number" step="any" value="${WI.e}" aria-label="Elasticidad" style="min-width:110px"></div>
    <small class="mu">Cambio de precio en % (negativo = bajar) · Elasticidad: % que cambian tus ventas por cada 1% de precio (ej. -1.5). Con 0 se asume que vendes lo mismo.</small><div id="wi-out" style="margin-top:12px"></div></div>`,
  post: ctx => {
    const L = [...ctx.L].filter(x => x.ordenes).sort((a, b) => b.un - a.un);
    charts['c-par']?.destroy();
    charts['c-par'] = new Chart($('#c-par'), { type: 'bar', data: { labels: L.map(x => x.producto), datasets: [{ label: 'Utilidad neta', data: L.map(x => x.un), backgroundColor: L.map(x => x.vital ? '#7fb8a6' : '#6b7a9a'), borderRadius: 3, yAxisID: 'y' }, { label: '% acumulado', type: 'line', data: L.map(x => x.acum), borderColor: '#c9b28a', backgroundColor: '#c9b28a', yAxisID: 'y1' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 7 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: C.ln } }, y1: { position: 'right', min: 0, max: 100, grid: { display: false }, ticks: { callback: v => v + '%' } } } } });
    const run = () => { WI.sku = $('#wi-sku').value; WI.canal = $('#wi-canal').value; WI.p = $('#wi-p').value; WI.e = $('#wi-e').value; whatIf(ctx); };
    ['wi-sku', 'wi-canal', 'wi-p', 'wi-e'].forEach(id => $('#' + id).oninput = run); whatIf(ctx);
  }
};

/* ---- Inventario y flujo ---- */
PAN.inv = {
  html: ({ L }) => {
    const cap = L.reduce((t, x) => t + x.capital, 0), est = L.filter(x => x.estancado).reduce((t, x) => t + x.capital, 0), ro = L.filter(x => x.reorden && x.run > 0);
    return `<div class="grid g4" style="margin-top:6px">${kpi('Capital inmovilizado', m2(cap), 'Stock × costo, en bodega')}${kpi('Capital sin rotación (30 d)', m2(est), 'Con stock y cero ventas', est ? 'neg' : '')}${kpi('Reorden urgente', ro.length, ro.map(x => esc(x.sku)).join(', ') || 'Ninguno', ro.length ? 'neg' : '')}</div>
    <div class="grid g2" style="margin-top:14px">${chartCard('c-cap', 'Capital parado por producto')}<div class="card"><h4>Reglas</h4><small class="mu">Días de inventario = stock ÷ ventas diarias del periodo filtrado. Reorden urgente cuando quedan menos días que el tiempo de resurtido + 5 de seguridad. El pedido sugerido cubre además 30 días de ventas.</small></div></div>
    <h2>Reabastecimiento</h2><div class="card">${tbl([['Producto', x => x.producto], ['Stock', x => x.stock, 'r'], ['Ventas/día', x => x.run.toFixed(2), 'r'], ['Días restantes', x => x.doi === null ? 'N/A' : x.doi.toFixed(0), 'r'], ['Resurtido', x => (x.lead || 0) + ' d', 'r'], ['Punto de reorden', x => Math.ceil(x.run * ((x.lead || 0) + 5)), 'r'],
      ['Estado', x => x.reorden && x.run > 0 ? '<span class="chip">Reorden urgente</span>' : x.estancado ? '<span class="mu">Sin rotación</span>' : '<span class="pos">OK</span>'], ['Pedido sugerido', x => x.run ? Math.max(0, Math.ceil(x.run * ((x.lead || 0) + 35) - x.stock)) : 0, 'r'], ['Capital', x => m2(x.capital), 'r']], L)}</div>`;
  },
  post: ({ L }) => ch('c-cap', 'bar', { labels: L.map(x => x.producto), datasets: [{ data: L.map(x => x.capital), backgroundColor: L.map(x => x.estancado ? '#d98b8b' : '#c9b28a'), borderRadius: 3 }] }, { leg: false, axis: 'y' })
};
