'use strict';
/* ============ Filtros globales + vista E-commerce (usa Calc) ============ */
const m2 = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(isFinite(n) ? n : 0);
const pc = n => (isFinite(n) ? n : 0).toFixed(1) + '%';
const F = Object.assign({ p: '30d', from: '', to: '', canal: '', cat: '', sku: '', estado: '', g: 'dia', sub: 'vis' }, (() => { try { return JSON.parse(localStorage.getItem('bi_f')) || {}; } catch { return {}; } })());
const saveF = () => { try { localStorage.setItem('bi_f', JSON.stringify(F)); } catch { } };
const PRE = [['hoy', 'Hoy'], ['7d', '7 días'], ['30d', '30 días'], ['mes', 'Este mes'], ['pasado', 'Mes pasado'], ['todo', 'Todo']];
const BADGE = { 'Estrella': 'pos', 'Vaca lechera': 'mu', 'Oportunidad': 'mu', 'Lastre': 'chip', 'Sin ventas': 'mu' };

function viewEcom() {
  const hoy = today(), V = D.Ventas_Ecommerce, I = D.Inventario;
  if (F.p !== 'custom') Object.assign(F, Calc.rango(F.p, hoy));
  const rows = Calc.filtrar(V, I, F), M = Calc.m(rows), pv = Calc.previo(F), P = pv ? Calc.m(Calc.filtrar(V, I, { ...F, ...pv })) : null;
  const ini = F.from || rows.map(x => x.fecha).sort()[0] || hoy, nd = Math.max(1, Calc.dias(ini, F.to || hoy) + 1);
  const dl = (a, b, inv) => { const d = P ? Calc.delta(a, b) : null; if (d === null) return '<span class="mu">vs. periodo anterior: N/A</span>'; const ok = inv ? d <= 0 : d >= 0; return `<span class="${ok ? 'pos' : 'neg'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}% vs. periodo anterior</span>`; };
  const opt = (list, v, all) => `<option value="">${all}</option>` + list.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const cats = [...new Set(I.map(i => i.categoria).filter(Boolean))], sel = (k, list, all) => `<select data-f="${k}" aria-label="${all}">${opt(list, F[k], all)}</select>`;
  const L = Calc.skus(rows, I.filter(i => (!F.cat || i.categoria === F.cat) && (!F.sku || i.sku === F.sku)), nd, V, hoy);
  const C = Object.entries(Calc.grupos(rows, x => x.plataforma)).map(([c, r]) => ({ c, ...Calc.m(r) })).sort((a, b) => b.un - a.un);
  const T = Calc.tiempos(rows, I), R = Calc.racha(rows, F.from, F.to);

  const H = {};
  H.top = `<div class="tabs" style="margin-top:6px">${PRE.map(([k, n]) => `<button data-pp="${k}" class="${F.p === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div class="bar"><input type="date" data-f="from" value="${esc(F.from)}" aria-label="Desde"><input type="date" data-f="to" value="${esc(F.to)}" aria-label="Hasta">
    ${sel('canal', cfg('plataforma'), 'Todos los canales')}${sel('cat', cats, 'Todas las categorías')}${sel('sku', I.map(i => i.sku), 'Todos los SKU')}
    <select data-f="estado" aria-label="Estado">${opt(['Completada', 'En tránsito', 'Devuelta', 'Cancelada'], F.estado, 'Todos los estados')}</select></div>`;
  H.vis = `<div class="grid g4">
    ${kpi('Ingreso neto', m2(M.neto), dl(M.neto, P?.neto), '', 'hero')}${kpi('Utilidad neta real', m2(M.un), dl(M.un, P?.un), cls(M.un))}
    ${kpi('Margen neto real', pc(M.mn), dl(M.mn, P?.mn), cls(M.mn))}${kpi('Órdenes', M.ordenes, dl(M.ordenes, P?.ordenes))}
    ${kpi('Ticket promedio', m2(M.aov), `Mediana ${m2(M.mediana)} · ${dl(M.aov, P?.aov)}`)}${kpi('Unidades por orden', M.upt.toFixed(2), `${M.unidades} unidades`)}
    ${kpi('Devoluciones', pc(M.tdev), `Cancelaciones ${pc(M.tcan)}`, M.tdev > 8 ? 'neg' : '')}${kpi('Merma por devolución/cancelación', m2(M.merma), 'Envío, empaque y publicidad no recuperados')}
    ${kpi('Utilidad bruta', m2(M.ub), `Margen bruto ${pc(M.mb)}`)}${kpi('ROI sobre costo', pc(M.roi), `COGS ${m2(M.cogs)}`)}
    ${kpi('Comisiones / envíos', `${pc(M.pcom)} / ${pc(M.penv)}`, 'Peso sobre el ingreso neto')}${kpi('Ritmo de ventas', `${R.ventasPorDiaActivo.toFixed(1)} /día activo`, `${R.diasMuertos} días sin ventas · ${R.diasActivos} activos`)}
    ${kpi('Tiempo en vitrina', `${T.vitrina.med.toFixed(0)} d`, `Promedio ${T.vitrina.avg.toFixed(1)} d (n=${T.vitrina.n})`)}${kpi('Ciclo de liquidación', `${T.liquidacion.med.toFixed(0)} d`, `Promedio ${T.liquidacion.avg.toFixed(1)} d (n=${T.liquidacion.n})`)}</div>
  <div class="bar" style="margin-top:18px"><select data-f="g" aria-label="Agrupar">${[['dia', 'Por día'], ['semana', 'Por semana'], ['mes', 'Por mes'], ['trim', 'Por trimestre']].map(([k, n]) => `<option value="${k}" ${F.g === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  <div class="grid"><div class="card"><h4>Ingreso neto vs. utilidad neta</h4><div class="chart"><canvas id="c-ts"></canvas></div></div></div>`;
  H.can = `<h2>Rentabilidad por canal</h2><div class="card">${tbl([['Canal', x => x.c], ['Órdenes', x => x.ordenes, 'r'], ['Ingreso neto', x => m2(x.neto), 'r'], ['Utilidad', x => `<span class="${cls(x.un)}">${m2(x.un)}</span>`, 'r'], ['Margen', x => pc(x.mn), 'r'], ['Comisión', x => pc(x.pcom), 'r'], ['Envío', x => pc(x.penv), 'r'], ['Devol.', x => pc(x.tdev), 'r']], C)}</div>`;
  H.pro = `<h2>Productos: rentabilidad y clasificación</h2><div class="card">${tbl([['Producto', x => x.producto], ['Uds', x => x.unidades, 'r'], ['Ingreso neto', x => m2(x.neto), 'r'], ['Utilidad', x => `<span class="${cls(x.un)}">${m2(x.un)}</span>`, 'r'], ['Margen', x => pc(x.mn), 'r'], ['ROI', x => pc(x.roi), 'r'], ['Precio equilibrio', x => x.be === null ? 'N/A' : m2(x.be), 'r'],
    ['Pareto', x => x.un > 0 ? `<span class="${x.vital ? 'pos' : 'mu'}">${x.vital ? 'Vital' : 'Trivial'}</span>` : '–'], ['Clasificación', x => `<span class="${BADGE[x.bcg]}">${x.bcg}${x.pocaMuestra ? ' *' : ''}</span>`],
    ['Días de inventario', x => x.doi === null ? 'N/A' : x.doi.toFixed(0), 'r'], ['Stock', x => x.reorden ? `<span class="chip">${x.stock} · reorden</span>` : x.stock, 'r'], ['Capital parado', x => m2(x.capital) + (x.estancado ? ' ⚠' : ''), 'r']], L.sort((a, b) => b.un - a.un))}
    <p class="mu" style="font-size:12px;margin-top:8px">* Menos de 5 órdenes: clasificación poco confiable. ⚠ Con stock y sin ventas en 30 días. Precio de equilibrio = utilidad neta real cero con la estructura actual de comisión, envío y costos.</p></div>`;
  H.inv = `<h2>Catálogo de productos</h2><div class="card">${tbl([['SKU', i => i.sku], ['Producto', i => i.producto], ['Stock', i => i.stock_actual <= i.stock_minimo ? `<span class="chip">${i.stock_actual} · bajo</span>` : i.stock_actual, 'r'], ['Valor en bodega', i => mxn(i.stock_actual * (+i.costo_unitario + +i.costo_envio_prorrateado)), 'r'], ['', i => acts('Inventario', i), 'r']], I)}</div>`;
  H.rec = `<h2>Ventas recientes</h2><div class="card">${tbl([['Fecha', x => x.fecha + ' ' + (x.hora || '')], ['Orden', x => x.id_orden || ''], ['Canal', x => x.plataforma], ['SKU', x => x.sku], ['Estado', x => x.estado], ['Unid.', x => x.unidades, 'r'], ['Bruto', x => mxn(x.precio_bruto), 'r'], ['Neta', x => mxn(x.utilidad_neta), 'r'], ['', x => acts('Ventas_Ecommerce', x), 'r']], [...rows].reverse().slice(0, 15))}</div>`;
  const ctx = { rows, M, L, C, T, R, I, V, nd, hoy }, sub = ['vis', 'can', 'pro', 'tie', 'inv'].includes(F.sub) ? F.sub : 'vis';
  const body = sub === 'vis' ? analista({ rows, M, P, L, C, F }) + pronosticoHTML() + H.vis + H.rec : (H[sub] || ''), ext = PAN[sub] ? PAN[sub].html(ctx) : '';
  const SUBS = [['vis', 'Visión general'], ['can', 'Canales'], ['pro', 'Productos'], ['tie', 'Tiempo y horarios'], ['inv', 'Inventario']];
  $('#t-ecommerce').innerHTML = H.top + `<div class="tabs">${SUBS.map(([k, n]) => `<button data-sub="${k}" class="${sub === k ? 'on' : ''}">${n}</button>`).join('')}</div>` + (sub === 'can' || sub === 'tie' ? ext + body : body + ext);
  if (PAN[sub]) PAN[sub].post(ctx);
  const mb = $('#meta-btn'); if (mb) mb.onclick = setMeta;
  const cp = $('#an-copy'); if (cp) cp.onclick = () => navigator.clipboard.writeText(AN_TXT).then(() => { cp.textContent = 'Copiado ✓'; }, () => alert(AN_TXT));
  $$('[data-sub]', $('#t-ecommerce')).forEach(b => b.onclick = () => { F.sub = b.dataset.sub; saveF(); viewEcom(); });

  const S = Calc.serie(rows, F.g);
  ch('c-ts', 'bar', { labels: S.map(x => x.k), datasets: [{ label: 'Ingreso neto', data: S.map(x => x.neto), backgroundColor: C_.slate, borderRadius: 3 }, { label: 'Utilidad neta', type: 'line', data: S.map(x => x.un), borderColor: C_.sand, backgroundColor: C_.sand, pointRadius: S.length > 40 ? 0 : 3, tension: .25 }] });
  $$('[data-pp]', $('#t-ecommerce')).forEach(b => b.onclick = () => { F.p = b.dataset.pp; saveF(); viewEcom(); });
  $$('[data-f]', $('#t-ecommerce')).forEach(el => el.onchange = () => { F[el.dataset.f] = el.value; if (el.dataset.f === 'from' || el.dataset.f === 'to') F.p = 'custom'; saveF(); viewEcom(); });
}
const C_ = { slate: '#6b7a9a', sand: '#c9b28a' };
