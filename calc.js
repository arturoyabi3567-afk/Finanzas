'use strict';
/* ============ Motor de cálculo puro (sin DOM). Divisiones por cero => 0 o null, nunca NaN/Infinity ============ */
const Calc = (() => {
  const dv = (a, b) => (b ? a / b : 0), S = (a, f) => a.reduce((t, x) => t + (+f(x) || 0), 0);
  const VIVO = ['Completada', 'En tránsito'], vivas = v => v.filter(x => VIVO.includes(x.estado));
  const dias = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);
  const add = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const med = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const avg = a => dv(S(a, x => x), a.length);
  const dow = f => (new Date(f + 'T00:00:00Z').getUTCDay() + 6) % 7;      // Lunes = 0

  const rango = (p, h) => {
    if (p === 'hoy') return { from: h, to: h };
    if (p === '7d') return { from: add(h, -6), to: h };
    if (p === '30d') return { from: add(h, -29), to: h };
    if (p === 'mes') return { from: h.slice(0, 8) + '01', to: h };
    if (p === 'pasado') { const f = add(h.slice(0, 8) + '01', -1); return { from: f.slice(0, 8) + '01', to: f }; }
    return { from: '', to: '' };
  };
  const previo = f => { if (!f.from || !f.to) return null; const n = dias(f.from, f.to) + 1; return { from: add(f.from, -n), to: add(f.from, -1) }; };
  const filtrar = (V, I, f) => {
    const cat = Object.fromEntries(I.map(i => [i.sku, i.categoria || '']));
    return V.filter(x => (!f.from || x.fecha >= f.from) && (!f.to || x.fecha <= f.to) && (!f.canal || x.plataforma === f.canal) &&
      (!f.sku || x.sku === f.sku) && (!f.cat || cat[x.sku] === f.cat) && (!f.estado || x.estado === f.estado));
  };

  /* A+B. Finanzas, unit economics, volumen y calidad. Ingreso/utilidad usan solo Completada + En tránsito. */
  const m = rows => {
    const v = vivas(rows), ord = {};
    v.forEach((x, i) => (ord[x.id_orden || 'r' + i] ||= []).push(x));
    const O = Object.values(ord), n = O.length, uds = S(v, x => x.unidades);
    const bruto = S(v, x => x.precio_bruto), desc = S(v, x => x.descuento), neto = bruto - desc, cogs = S(v, x => x.costo_producto);
    const com = S(v, x => x.comision), env = S(v, x => x.envio), imp = S(v, x => x.impuestos), ads = S(v, x => x.ads), emp = S(v, x => x.empaque);
    const gd = com + env + imp + ads + emp, ub = neto - cogs, un = ub - gd;
    const nDev = rows.filter(x => x.estado === 'Devuelta').length, nCan = rows.filter(x => x.estado === 'Cancelada').length;
    return {
      bruto, desc, neto, cogs, com, env, imp, ads, emp, gd, ub, un, ordenes: n, unidades: uds,
      mb: dv(ub, neto) * 100, mn: dv(un, neto) * 100, roi: dv(un, cogs) * 100, pcom: dv(com, neto) * 100, penv: dv(env, neto) * 100,
      aov: dv(neto, n), mediana: med(O.map(o => S(o, x => x.precio_bruto - (x.descuento || 0)))), upt: dv(uds, n),
      tdev: dv(nDev, rows.length) * 100, tcan: dv(nCan, rows.length) * 100,
      merma: S(rows.filter(x => !VIVO.includes(x.estado)), x => (+x.envio || 0) + (+x.empaque || 0) + (+x.ads || 0))
    };
  };
  const grupos = (rows, key) => rows.reduce((o, x) => ((o[key(x)] ||= []).push(x), o), {});
  const delta = (a, b) => (b ? (a - b) / Math.abs(b) * 100 : null);

  /* Punto de equilibrio unitario: precio con el que Utilidad Neta Real = 0 con la estructura actual de costos */
  const breakeven = rows => {
    const v = vivas(rows), u = S(v, x => x.unidades), b = S(v, x => x.precio_bruto);
    if (!u || !b) return null;
    const r = S(v, x => (+x.comision || 0) + (+x.impuestos || 0) + (+x.ads || 0)) / b;
    const fijo = (S(v, x => x.envio) + S(v, x => x.empaque)) / u, c0 = S(v, x => x.costo_producto) / u;
    return r < 1 ? (c0 + fijo) / (1 - r) : null;
  };

  /* C. Temporal */
  const keyG = g => x => g === 'dia' ? x.fecha : g === 'semana' ? add(x.fecha, -dow(x.fecha)) : g === 'mes' ? x.fecha.slice(0, 7) : x.fecha.slice(0, 4) + '-T' + (Math.floor((+x.fecha.slice(5, 7) - 1) / 3) + 1);
  const serie = (rows, g) => { const G = grupos(rows, keyG(g)); return Object.keys(G).sort().map(k => ({ k, ...m(G[k]) })); };
  const heat = rows => {
    const v = vivas(rows).filter(x => /^\d\d:\d\d$/.test(x.hora || '')), o = Array.from({ length: 7 }, () => Array(24).fill(0)), u = Array.from({ length: 7 }, () => Array(24).fill(0));
    v.forEach(x => { const d = dow(x.fecha), h = +x.hora.slice(0, 2); o[d][h]++; u[d][h] += (+x.utilidad_neta || 0); });
    const fr = [['Madrugada', 0, 5], ['Mañana', 6, 11], ['Tarde', 12, 17], ['Noche', 18, 23]].map(([n, a, b]) => {
      const q = v.filter(x => +x.hora.slice(0, 2) >= a && +x.hora.slice(0, 2) <= b); return { n, ordenes: q.length, neto: S(q, x => x.precio_bruto - x.descuento), util: S(q, x => x.utilidad_neta) };
    });
    const porDia = u.map(r => S(r, x => x)), porHora = Array.from({ length: 24 }, (_, h) => S(o, r => r[h]));
    const dMax = porDia.indexOf(Math.max(...porDia)), hMax = porHora.indexOf(Math.max(...porHora));
    return { ordenes: o, util: u, franjas: fr, mejorDia: v.length ? dMax : null, peorDia: v.length ? porDia.indexOf(Math.min(...porDia)) : null, horaPico: v.length ? hMax : null, pctHoraPico: dv(porHora[hMax], v.length) * 100 };
  };
  const racha = (rows, from, to) => {
    const v = vivas(rows), D = grupos(v, x => x.fecha), act = Object.keys(D);
    const a = from || (act.length ? act.sort()[0] : ''), b = to || (act.length ? act.sort().pop() : ''), n = a && b ? dias(a, b) + 1 : 0;
    const best = Object.entries(D).map(([k, r]) => [k, S(r, x => x.precio_bruto - x.descuento)]).sort((p, q) => q[1] - p[1])[0];
    return { diasActivos: act.length, diasMuertos: Math.max(0, n - act.length), ventasPorDiaActivo: dv(v.length, act.length), mejorDia: best ? { fecha: best[0], neto: best[1] } : null };
  };

  /* D. Tiempos */
  const stat = a => ({ med: med(a), avg: avg(a), n: a.length });
  const tiempos = (rows, I) => {
    const lote = Object.fromEntries(I.map(i => [i.sku, i.fecha_ingreso_lote]));
    const vit = rows.map(x => { const o = x.fecha_publicacion || lote[x.sku]; return o ? dias(o, x.fecha) : null; }).filter(d => d !== null && d >= 0);
    const liq = rows.filter(x => x.fecha_liquidacion).map(x => dias(x.fecha, x.fecha_liquidacion)).filter(d => d >= 0);
    return { vitrina: stat(vit), liquidacion: stat(liq), vitA: vit, liqA: liq };
  };

  /* D+E. Por SKU: rentabilidad, inventario (run rate, DOI, reorden, capital), Pareto 80/20 y matriz BCG */
  const skus = (rows, I, nd, allV, hoy) => {
    const lim = add(hoy, -30), vend = new Set(vivas(allV).filter(x => x.fecha >= lim).map(x => x.sku));
    const L = I.map(i => {
      const r = rows.filter(x => x.sku === i.sku), k = m(r), run = dv(k.unidades, nd), stock = +i.stock_actual || 0, doi = run ? stock / run : null;
      const costo = (+i.costo_unitario || 0) + (+i.costo_envio_prorrateado || 0);
      const be = Object.fromEntries(Object.entries(grupos(r, x => x.plataforma)).map(([c, q]) => [c, breakeven(q)]));
      return { sku: i.sku, producto: i.producto, categoria: i.categoria || '', lead: +i.lead_time_dias || 0, ...k, run, stock, doi, be: breakeven(r), beCanal: be, capital: stock * costo,
        reorden: doi !== null && doi <= (+i.lead_time_dias || 0) + 5, estancado: stock > 0 && !vend.has(i.sku), precio: +i.precio_sugerido || 0 };
    });
    const con = L.filter(x => x.ordenes > 0), mU = med(con.map(x => x.unidades)), mM = med(con.map(x => x.mn)), tot = S(L, x => Math.max(0, x.un));
    let cum = 0;
    [...L].sort((a, b) => b.un - a.un).forEach(x => { const antes = dv(cum, tot) * 100; cum += Math.max(0, x.un); x.acum = dv(cum, tot) * 100; x.vital = x.un > 0 && antes < 80; });
    L.forEach(x => {
      const rot = x.unidades >= mU, mar = x.mn >= mM && x.mn > 0;
      x.bcg = !x.ordenes ? 'Sin ventas' : rot && mar ? 'Estrella' : rot ? 'Vaca lechera' : mar ? 'Oportunidad' : 'Lastre';
      x.pocaMuestra = x.ordenes > 0 && x.ordenes < 5;
    });
    return L;
  };
  /* Pronóstico del mes: ritmo del mes vs. ritmo de los últimos 7 días */
  const pronostico = (V, hoy, meta) => {
    const ini = hoy.slice(0, 8) + '01', dm = +hoy.slice(8), dim = new Date(+hoy.slice(0, 4), +hoy.slice(5, 7), 0).getDate(), rest = dim - dm;
    const mtd = m(V.filter(x => x.fecha >= ini && x.fecha <= hoy)), r7 = m(V.filter(x => x.fecha >= add(hoy, -6) && x.fecha <= hoy));
    return { mtd, dm, dim, rest, ritmo7: r7.un / 7, linea: dv(mtd.un, dm) * dim, reciente: mtd.un + (r7.un / 7) * rest, ingLinea: dv(mtd.neto, dm) * dim, ingReciente: mtd.neto + (r7.neto / 7) * rest,
      pctMeta: meta ? dv(mtd.un, meta) * 100 : null, necesario: meta ? Math.max(0, meta - mtd.un) / Math.max(1, rest) : null };
  };
  return { pronostico, rango, previo, filtrar, m, grupos, delta, breakeven, serie, heat, racha, tiempos, skus, dias, add, med, avg };
})();
