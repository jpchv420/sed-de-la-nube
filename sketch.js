/* =====================================================================
   LA SED DE LA NUBE · Visualización de Datos · Módulo 4 · Entrega 3
   Juan Pablo Chavarría Verástegui (00544170)

   Sketch en p5.js (mismo estilo setup()/draw() de Processing).
   - Lee data/dataset_agua_centros_datos_google_2025.csv (Entrega 1)
   - Altura de cada gota = columna Altura_Barra_PX (ancho fijo = 76 px)
   - Alfabeto visual (Entrega 2): gota-servidor, color por región,
     1 franja = 250 millones de litros, leyenda arriba a la derecha.
   ===================================================================== */

const CSV_FILE = 'data/dataset_agua_centros_datos_google_2025.csv';

// Copia del CSV: solo se usa si el navegador bloquea la lectura del archivo
// (por ejemplo al abrir index.html con doble clic, sin servidor).
const CSV_FALLBACK = `Centro_de_Datos,Región,Consumo_Agua_Millones_L,Altura_Barra_PX,Consumo_Agua_Millones_Gal,Extraido_Agua_Millones_Gal,Devuelto_Porcentaje,Hogares_Equivalentes
Council Bluffs (Iowa),Medio Oeste de EE. UU.,5095,500.0,1346,1746,22.9,12300
Mayes County (Oklahoma),Sur de EE. UU.,4094,401.77,1081.4,1397,22.6,9900
Berkeley County (Carolina del Sur),Sur de EE. UU.,3413,334.94,901.7,989,8.8,8200
New Albany (Ohio),Medio Oeste de EE. UU.,3163,310.4,835.7,1008,17.1,7600
Papillion (Nebraska),Medio Oeste de EE. UU.,2075,203.63,548.2,678,19.1,5000
The Dalles (Oregón),Oeste de EE. UU.,1775,174.19,469,654,28.3,4300
St. Ghislain (Bélgica),Europa,1706,167.42,450.8,714,36.9,4100
Montgomery County (Tennessee),Sur de EE. UU.,1608,157.8,424.7,500,15.0,3900
Eemshaven (Países Bajos),Europa,1536,150.74,405.7,532,23.8,3700
Douglas County (Georgia),Sur de EE. UU.,1390,136.41,367.1,441,16.7,3400`;

// ---------- Alfabeto visual ----------
const DROP_W = 76;          // ancho fijo (px): no codifica datos
const GAP = 34;             // separación entre gotas (px)
const PITCH = DROP_W + GAP;
const UNIT_ML = 250;        // 1 franja = 250 millones de litros
const BG = '#0b1526';
const REGION_COLORS = {
  'Medio Oeste de EE. UU.': '#3b8fd9',
  'Sur de EE. UU.':         '#f0643a',
  'Oeste de EE. UU.':       '#2cc4a0',
  'Europa':                 '#9a72d0'
};
const REGION_SHORT = {
  'Medio Oeste de EE. UU.': 'Medio Oeste',
  'Sur de EE. UU.': 'Sur',
  'Oeste de EE. UU.': 'Oeste',
  'Europa': 'Europa'
};
const FONT = 'Inter, "Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif';

// ---------- Estado ----------
let rows = [];          // una fila por campus
let FACTOR = 0.0981;    // px por millón de litros (se deriva del CSV)
let UNIT_PX = 24.53;    // alto de una franja en px
let scene = 'portada';  // 'portada' | 'viz'
let animStart = 0;
let filter = 'all';
let hovered = -1, selected = -1;
let viewMode = 'ranking';   // 'ranking' | 'nubes'
let cloudsT = 0, groups = [];
let S = 1, X0 = 0, BASEY = 0;     // escala uniforme, origen x, línea base
let rain = [], cloud = [];
const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => Number(n).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });

// ---------- Lectura del CSV ----------
function parseCSV(text) {
  const lines = text.replace(/^﻿/, '').trim().split(/\r?\n/);
  const head = lines[0].split(',').map(s => s.trim());
  return lines.slice(1).filter(l => l.trim()).map(l => {
    const c = l.split(',');
    const o = {};
    head.forEach((h, i) => (o[h] = (c[i] || '').trim()));
    return o;
  });
}

function buildRows(records) {
  rows = records.map((r, i) => {
    const m = r['Centro_de_Datos'].match(/^(.*) \((.*)\)$/);
    return {
      i,
      name: m ? m[1] : r['Centro_de_Datos'],
      place: m ? m[2] : '',
      full: r['Centro_de_Datos'],
      region: r['Región'],
      ml: parseFloat(r['Consumo_Agua_Millones_L']),
      h: parseFloat(r['Altura_Barra_PX']),             // <-- altura calculada (Entrega 1)
      gal: parseFloat(r['Consumo_Agua_Millones_Gal']),
      ext: parseFloat(r['Extraido_Agua_Millones_Gal']),
      dev: parseFloat(r['Devuelto_Porcentaje']),
      hog: parseFloat(r['Hogares_Equivalentes']),
      color: REGION_COLORS[r['Región']] || '#cccccc',
      t: 0, hv: 0, al: 1
    };
  });
  const maxRow = rows.reduce((a, b) => (b.ml > a.ml ? b : a));
  FACTOR = maxRow.h / maxRow.ml;          // 500 / 5095 = 0.0981
  UNIT_PX = UNIT_ML * FACTOR;             // 24.53 px
  $('lgFactor').textContent = FACTOR.toFixed(4);
}

// ---------- p5: setup / draw ----------
function setup() {
  const st = $('stage');
  const cnv = createCanvas(st.clientWidth, st.clientHeight);
  cnv.parent('holder');
  cnv.elt.setAttribute('aria-hidden', 'true');
  textFont(FONT);
  initCloud();

  fetch(CSV_FILE)
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .catch(() => CSV_FALLBACK)
    .then(txt => { buildRows(parseCSV(txt)); buildUI(); });

  new ResizeObserver(() => {
    const w = Math.max(st.clientWidth, 900), h = Math.max(st.clientHeight, 780);   // en pantallas chicas el lienzo se desplaza
    if (w !== width || h !== height) resizeCanvas(w, h);
  }).observe(st);

  bindUI();
}

function draw() {
  background(BG);
  if (!rows.length) return;
  if (scene === 'portada') drawPortada();
  else drawViz();
}

// =====================================================================
//  FORMA: gota-servidor
// =====================================================================
function cubic(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return [
    u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0],
    u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1]
  ];
}

// Contorno de la gota con la base en (0,0) y la punta en (0,-h). Ancho w.
function dropPoly(w, h) {
  const hw = w / 2, sh = Math.min(w * 0.40, h * 0.5);       // hombro (parte más ancha)
  const right = [];
  const seg = (a, b, c, d, n) => { for (let k = 0; k <= n; k++) right.push(cubic(a, b, c, d, k / n)); };
  // punta -> hombro (lados cóncavos, como en el boceto)
  seg([0, -h], [hw * 0.04, -h + (h - sh) * 0.50], [hw, -sh - (h - sh) * 0.30], [hw, -sh], 40);
  // hombro -> base redondeada
  seg([hw, -sh], [hw, -sh * 0.35], [hw * 0.72, 0], [hw * 0.30, 0], 18);
  const pts = right.slice();
  for (let k = right.length - 1; k >= 0; k--) pts.push([-right[k][0], right[k][1]]);
  return pts;
}

function pathPoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
  ctx.closePath();
}

function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixHex(hex, withHex, f) {
  const a = hexToRgb(hex), b = hexToRgb(withHex);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}

// Dibuja una gota con franjas. cx, by = centro de la base. brightness 0..1
function paintDrop(ctx, cx, by, w, h, unit, color, brightness, alpha, glow) {
  const pts = dropPoly(w, h);
  ctx.save();
  ctx.translate(cx, by);
  ctx.globalAlpha = alpha;
  if (glow > 0) { ctx.shadowColor = color; ctx.shadowBlur = 26 * glow; }
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, mixHex(color, '#ffffff', 0.20 + 0.25 * brightness));
  g.addColorStop(0.45, mixHex(color, '#ffffff', 0.05 + 0.25 * brightness));
  g.addColorStop(1, mixHex(color, '#000000', 0.22 - 0.12 * brightness));
  ctx.fillStyle = g;
  pathPoly(ctx, pts);
  ctx.fill();
  ctx.shadowBlur = 0;
  // franjas (unidades de rack): una cada 250 millones de litros
  ctx.clip();
  ctx.strokeStyle = BG;
  ctx.lineWidth = Math.max(1.2, unit * 0.1);
  for (let y = unit; y < h - 2; y += unit) {
    ctx.beginPath(); ctx.moveTo(-w, -y); ctx.lineTo(w, -y); ctx.stroke();
  }
  ctx.restore();
}

// =====================================================================
//  PORTADA: una nube de la que cae lluvia de gotas-servidor
// =====================================================================
function initCloud() {
  // nube plana y tenue (siluetas de círculos superpuestos)
  cloud = [[-200, 22, 56], [-130, -8, 74], [-45, -30, 88], [50, -40, 96], [135, -16, 78], [200, 14, 58],
           [-90, 26, 62], [10, 24, 70], [100, 26, 62]];
  rain = [];
}
// una gota por campus (10), con el color de su región, cayendo despacio
function ensureRain() {
  if (rain.length || !rows.length) return;
  rows.forEach((d, k) => {
    rain.push({ x: -190 + k * 42, y: (k * 0.37) % 1, w: 11, h: 11 * (2.6 + 0.9 * (d.ml / 5095)), v: 0.045 + 0.012 * (k % 3), color: d.color });
  });
}

function drawPortada() {
  ensureRain();
  const ctx = drawingContext;
  const cx = width / 2, cy = height * 0.25;
  const sc = constrain(width / 1000, 0.6, 1.15);

  // nube: un solo tono plano, muy tenue
  ctx.save();
  ctx.fillStyle = 'rgba(180,198,226,0.075)';
  ctx.beginPath();
  for (const c of cloud) { const px = cx + c[0] * sc, py = cy + c[1] * sc, r = c[2] * sc; ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, TWO_PI); }
  ctx.fill();
  ctx.restore();

  // lluvia lenta
  for (const d of rain) {
    d.y += (reduceMotion ? 0 : d.v * deltaTime / 1000);
    if (d.y > 1) d.y = 0;
    const yy = cy + 70 * sc + d.y * (height * 0.55 - cy);
    const a = Math.min(1, d.y * 8) * (1 - Math.pow(d.y, 2)) * 0.55;
    paintDrop(ctx, cx + d.x * sc * 1.4, yy, d.w * sc, d.h * sc, d.h * sc / 4.2, d.color, 0, a, 0);
  }
}

// =====================================================================
//  VISUALIZACIÓN PRINCIPAL
// =====================================================================
const LABEL_H = 196;   // espacio bajo la línea base para rótulos
const TOP_H = 230;     // espacio arriba para título, navegación y cifras

function layout() {
  const totalW = 10 * PITCH - GAP + (viewMode === 'nubes' ? 3 * GROUP_GAP : 0);
  const topEl = $('top');
  const topH = topEl.hidden ? TOP_H : Math.max(TOP_H - 40, topEl.offsetHeight + 20) + 40;
  const extra = viewMode === 'nubes' ? 62 : 0;   // espacio para los rótulos de las nubes   // se adapta si se abre el filtro
  S = Math.min(1, (width - 60) / totalW, (height - LABEL_H - topH - extra) / 500);
  S = Math.max(S, 0.72);   // por debajo de esto los rótulos se encimarían: el lienzo se desplaza
  X0 = (width - totalW * S) / 2 + (DROP_W * S) / 2;
  BASEY = height - LABEL_H;
}
const GROUP_GAP = 86;
// posición objetivo de cada gota según la vista
function targets() {
  if (viewMode === 'ranking') { groups = []; return rows.map((_, i) => X0 + i * PITCH * S); }
  const tot = {};
  rows.forEach(d => (tot[d.region] = (tot[d.region] || 0) + d.ml));
  const regs = Object.keys(tot).sort((a, b) => tot[b] - tot[a]);
  const n = rows.length, totalW = (n * PITCH - GAP + (regs.length - 1) * GROUP_GAP) * S;
  let x = (width - totalW) / 2 + (DROP_W * S) / 2;
  const out = new Array(n);
  groups = [];
  regs.forEach((r, gi) => {
    const idx = rows.filter(d => d.region === r).map(d => d.i);
    const g = { region: r, idx, total: tot[r] };
    idx.forEach(i => { out[i] = x; x += PITCH * S; });
    x += GROUP_GAP * S - 0;
    groups.push(g);
  });
  return out;
}
const dropX = (i) => (rows[i].cx == null ? X0 + i * PITCH * S : rows[i].cx);
const inFilter = (d) => filter === 'all' || d.region === filter;
const ease = (t) => 1 - Math.pow(1 - t, 3);

function drawViz() {
  const ctx = drawingContext;
  layout();
  const elapsed = millis() - animStart;
  const tg = targets();
  rows.forEach((d, i) => { d.cx = d.cx == null ? tg[i] : d.cx + (tg[i] - d.cx) * (reduceMotion ? 1 : 0.14); });
  cloudsT += ((viewMode === 'nubes' ? 1 : 0) - cloudsT) * 0.1;

  // crecimiento animado desde la base
  rows.forEach((d, i) => {
    const t = reduceMotion ? 1 : constrain((elapsed - i * 90) / 1100, 0, 1);
    d.t = ease(t);
  });

  // hover: contra el contorno real de la gota (no el rectángulo)
  hovered = -1;
  if (!$('conclusion').classList.contains('show') && isMouseOnCanvas()) {
    for (let i = rows.length - 1; i >= 0; i--) {
      const d = rows[i];
      if (!inFilter(d) || d.t < 0.95) continue;
      const sc = 1 + 0.05 * d.hv;
      const pts = dropPoly(DROP_W * S, d.h * S);
      if (pointInPoly((mouseX - dropX(i)) / sc, (mouseY - BASEY) / sc, pts)) { hovered = i; break; }
    }
  }
  cursor(hovered >= 0 ? 'pointer' : 'default');

  const active = hovered >= 0 || selected >= 0;
  rows.forEach((d, i) => {
    const on = i === hovered || i === selected;
    d.hv += ((on ? 1 : 0) - d.hv) * 0.2;
    const target = !inFilter(d) ? 0.16 : (active && !on ? 0.5 : 1);
    d.al += (target - d.al) * 0.18;
  });

  // línea base
  stroke(205, 216, 235, 150); strokeWeight(1.2);
  line(40, BASEY, width - 40, BASEY);
  if (cloudsT > 0.02) drawGroupClouds();
  noStroke();

  // gotas (la resaltada se dibuja al final para quedar encima)
  const order = rows.map((_, i) => i).sort((a, b) => rows[a].hv - rows[b].hv);
  for (const i of order) {
    const d = rows[i];
    if (d.t <= 0) continue;
    const hh = d.h * S * d.t;
    const sc = 1 + 0.05 * d.hv;
    if (hh < 3) continue;
    ctx.save();
    ctx.translate(dropX(i), BASEY);
    ctx.scale(sc, sc);
    paintDrop(ctx, 0, 0, DROP_W * S, hh, UNIT_PX * S, d.color, d.hv, d.al, d.hv);
    ctx.restore();
  }

  // rótulos
  rows.forEach((d, i) => drawLabels(d, i));
}

// Vista «por nubes»: cada región es un cúmulo que agrupa sus campus.
// Solo agrupa: la altura de cada gota sigue siendo Altura_Barra_PX × escala.
function drawGroupClouds() {
  const ctx = drawingContext;
  if (!groups.length) return;
  const total = rows.reduce((s, d) => s + d.ml, 0);
  for (const g of groups) {
    const col = REGION_COLORS[g.region];
    const xs = g.idx.map(i => dropX(i));
    const hs = g.idx.map(i => rows[i].h * S * rows[i].t);
    const [r, gg, b] = hexToRgb(col);
    ctx.save();
    ctx.globalAlpha = cloudsT;
    const grad = ctx.createLinearGradient(0, BASEY - Math.max(...hs) - 60, 0, BASEY);
    grad.addColorStop(0, `rgba(${r},${gg},${b},0.04)`);
    grad.addColorStop(1, `rgba(${r},${gg},${b},0.22)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    g.idx.forEach((_, k) => {            // una «colina» redondeada sobre cada gota; juntas forman el cúmulo
      const ax = PITCH * S * 0.95, ah = hs[k] + 34 * S;
      ctx.moveTo(xs[k] + ax, BASEY);
      ctx.ellipse(xs[k], BASEY, ax, ah, 0, 0, Math.PI, true);
    });
    ctx.rect(xs[0] - PITCH * S * 0.95, BASEY - 6, xs[xs.length - 1] - xs[0] + PITCH * S * 1.9, 6);
    ctx.fill();
    ctx.restore();

    // rótulo de la nube
    const cxm = (xs[0] + xs[xs.length - 1]) / 2;
    const top = BASEY - Math.max(...hs) - 34 * S;
    const ly = top - 48;
    label(REGION_SHORT[g.region] === 'Europa' ? 'Europa' : g.region, cxm, ly, 800, 15, rgbaCss(col, 0.3, cloudsT));
    label(`${g.idx.length} campus · ${fmt(g.total)} M L · ${fmt(100 * g.total / total, 1)} %`, cxm, ly + 17, 500, 12, `rgba(169,184,208,${cloudsT})`);
  }
}

function isMouseOnCanvas() {
  return mouseX >= 0 && mouseY >= 0 && mouseX <= width && mouseY <= height && window.__overCanvas;
}

function setFont(weight, size) { drawingContext.font = `${weight} ${size}px ${FONT}`; }
function label(str, x, y, weight, size, css) {
  const ctx = drawingContext;
  setFont(weight, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = css;
  ctx.fillText(str, x, y);
}
function rgbaCss(hex, f, a) {   // color de la región aclarado un poco para leerse sobre fondo oscuro
  const c = hexToRgb(hex);
  return `rgba(${Math.round(c[0] + (255 - c[0]) * f)},${Math.round(c[1] + (255 - c[1]) * f)},${Math.round(c[2] + (255 - c[2]) * f)},${a})`;
}

function drawLabels(d, i) {
  const x = dropX(i), a = d.t * d.al;
  if (a < 0.02) return;
  const sc = 1 + 0.05 * d.hv;
  const fs = constrain(11.5 + 3 * S, 12, 14.5);
  const maxW = PITCH * S * 0.98;

  // cifra (millones de litros) sobre la punta
  label(fmt(d.ml), x, BASEY - d.h * S * d.t * sc - 12, 800, constrain(13 + 7 * S, 16, 20), rgbaCss(d.color, 0.22, a));

  // nombre y lugar
  let y = BASEY + 40;
  for (const ln of wrapText(d.name, maxW, 700, fs)) { label(ln, x, y, 700, fs, `rgba(255,255,255,${a})`); y += fs + 4; }
  y += 4;
  for (const ln of wrapText(d.place, maxW, 400, fs - 1.5)) { label(ln, x, y, 400, fs - 1.5, `rgba(169,184,208,${a})`); y += fs + 2; }

  // hogares equivalentes
  const hy = BASEY + 148;
  label('≈ ' + fmt(d.hog), x, hy, 800, fs + 1, rgbaCss(d.color, 0.22, a));
  label('hogares', x, hy + fs, 500, fs - 2, rgbaCss(d.color, 0.22, a));
}

function wrapText(str, maxW, weight, size) {
  setFont(weight, size);
  const ctx = drawingContext;
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

// =====================================================================
//  INTERACCIÓN
// =====================================================================
function mouseClicked(e) {
  if (scene !== 'viz' || !e || e.target !== drawingContext.canvas) return;
  if (hovered >= 0) openCard(hovered);
}

function keyPressed() {
  if (keyCode === ESCAPE) { closeCard(); closeConclusion(); }
}

function openCard(i) {
  const d = rows[i];
  selected = i;
  const perDay = d.ml / 365;
  const stripes = d.ml / UNIT_ML;
  $('cardInner').innerHTML = `
    <div id="cardDrop">${dropSVG(d.color)}</div>
    <h2>${d.name}</h2>
    <div class="place">${d.place}</div>
    <span class="tag"><i style="background:${d.color}"></i>${d.region}</span>
    <div class="big" style="color:${d.color}">${fmt(d.ml)}<small>millones de litros</small></div>
    <div style="color:var(--muted);font-size:14px">consumidos en 2025</div>
    <div class="rows">
      <div><span>En galones (EE. UU.)</span><span>${fmt(d.gal, 1)} M gal</span></div>
      <div><span>Por día (promedio)</span><span>≈ ${fmt(perDay, 1)} M L</span></div>
      <div><span>Hogares equivalentes</span><span>≈ ${fmt(d.hog)} hogares</span></div>
      <div><span>Extrajo / devolvió</span><span>${fmt(d.ext)} M gal · ${fmt(d.dev, 1)} %</span></div>
      <div><span>Franjas (250 M L)</span><span>${fmt(stripes, 2)}</span></div>
      <div><span>Altura en el gráfico</span><span>${fmt(d.h, 2)} px</span></div>
      <div><span>Lugar en el ranking</span><span>${d.i + 1} de ${rows.length}</span></div>
    </div>
    <div class="def"><b>¿Qué es «consumo»?</b> Es el agua que se evapora para enfriar los servidores y no regresa a su fuente (extraída − devuelta). Los hogares equivalentes son una aproximación: consumo diario ÷ 300 galones por hogar.</div>`;
  $('app').classList.add('open');
  $('card').setAttribute('aria-hidden', 'false');
}
function closeCard() {
  selected = -1;
  $('app').classList.remove('open');
  $('card').setAttribute('aria-hidden', 'true');
}

// Mini gota para la tarjeta (mismo contorno que el lienzo)
function dropSVG(color) {
  const w = 44, h = 124, pts = dropPoly(w, h);
  const d = 'M' + pts.map(p => (p[0] + w / 2 + 2).toFixed(1) + ',' + (p[1] + h + 2).toFixed(1)).join('L') + 'Z';
  let lines = '';
  const u = h / 8;
  for (let y = u; y < h - 2; y += u) lines += `<path d="M0 ${(h + 2 - y).toFixed(1)}H${w + 4}" />`;
  return `<svg width="${w + 4}" height="${h + 4}" viewBox="0 0 ${w + 4} ${h + 4}" aria-hidden="true">
    <defs><clipPath id="cd"><path d="${d}"/></clipPath></defs>
    <path d="${d}" fill="${color}"/><g clip-path="url(#cd)" stroke="#13203a" stroke-width="2">${lines}</g></svg>`;
}

// ---------- UI: filtros, leyenda, conclusión ----------
function buildUI() {
  // chips de filtro
  const chips = $('chips');
  const items = [['all', 'Todas las regiones', null]].concat(Object.keys(REGION_COLORS).map(r => [r, REGION_SHORT[r], REGION_COLORS[r]]));
  chips.innerHTML = '';
  items.forEach(([key, label, col]) => {
    const b = document.createElement('button');
    b.className = 'btn chip';
    b.setAttribute('aria-pressed', key === filter ? 'true' : 'false');
    b.innerHTML = (col ? `<i style="background:${col}"></i>` : '') + label;
    b.addEventListener('click', () => setFilter(key));
    chips.appendChild(b);
  });
  setFilter('all');

  // lista accesible
  $('srData').innerHTML = rows.map(d => `<li>${d.full}, ${d.region}: ${d.ml} millones de litros, aproximadamente ${d.hog} hogares.</li>`).join('');
  buildConclusion();
}

function setFilter(key) {
  filter = key;
  [...$('chips').children].forEach((b, i) => b.setAttribute('aria-pressed', (i === 0 ? key === 'all' : Object.keys(REGION_COLORS)[i - 1] === key) ? 'true' : 'false'));
  const total = rows.reduce((s, d) => s + d.ml, 0);
  if (key === 'all') {
    $('filterInfo').innerHTML = `Mostrando los <b>${rows.length} campus</b> · ${fmt(total)} millones de litros en total.`;
  } else {
    const sub = rows.filter(d => d.region === key);
    const sum = sub.reduce((s, d) => s + d.ml, 0);
    $('filterInfo').innerHTML = `<b>${key}</b>: ${sub.length} campus · ${fmt(sum)} millones de litros (${fmt(100 * sum / total, 1)} % del grupo).`;
  }
  if (selected >= 0 && !inFilter(rows[selected])) closeCard();
}

function buildConclusion() {
  const total = rows.reduce((s, d) => s + d.ml, 0);
  const regs = {};
  rows.forEach(d => (regs[d.region] = (regs[d.region] || 0) + d.ml));
  const sorted = Object.entries(regs).sort((a, b) => b[1] - a[1]);
  const maxR = sorted[0][1];
  const top = rows[0], last = rows[rows.length - 1];
  const share = (sorted[0][1] + sorted[1][1]) / total * 100;
  const bars = sorted.map(([r, v]) => `
    <div><span>${r}</span><span class="track"><span class="fill" style="display:block;width:${100 * v / maxR}%;background:${REGION_COLORS[r]}"></span></span><span>${fmt(v)} M L</span></div>`).join('');

  $('conclusion').innerHTML = `
  <div class="doc">
    <button class="btn close" id="btnCloseConc">Cerrar ✕</button>
    <h2>Conclusión y fuentes</h2>
    <p style="color:var(--muted);margin:0">Respuesta a la pregunta narrativa: ¿en qué campus se concentra el mayor consumo de agua y qué tan desigual es la carga entre regiones?</p>

    <h3>Lo que muestran los datos</h3>
    <ul>
      <li><b>${top.name} (${top.place})</b> es el campus que más agua consume: <b>${fmt(top.ml)} millones de litros</b> en 2025, ${fmt(top.ml / last.ml, 1)} veces más que ${last.name} (${fmt(last.ml)}), el décimo de la lista.</li>
      <li>La carga es desigual entre regiones: <b>${REGION_SHORT[sorted[0][0]]}</b> y <b>${REGION_SHORT[sorted[1][0]]}</b> concentran cerca del <b>${fmt(share, 0)} %</b> del total de los diez campus.</li>
      <li>Los diez campus juntos equivalen a ≈ 65 % del consumo de todos los centros de datos de Google en 2025.</li>
    </ul>
    <div class="bars" aria-label="Consumo por región">${bars}</div>
    <p>Detrás de cada gota hay una cuenca real que se comparte con hogares: el consumo diario de Council Bluffs equivale al de unos ${fmt(top.hog)} hogares estadounidenses.</p>

    <h3>Límites de los datos</h3>
    <ol>
      <li>Las cifras incluyen todos los servicios de Google (buscador, YouTube, nube e IA); no equivalen a «solo el agua de la IA».</li>
      <li>Se mide el agua en el sitio; no incluye el agua usada para generar la electricidad.</li>
      <li>Es un solo año (2025).</li>
      <li>Son datos reportados por la propia empresa, con aseguramiento limitado de un tercero.</li>
      <li>Los diez campus de mayor consumo no representan a todos los sitios: algunos consumen casi nada (Dublín, 0.1 millones de galones).</li>
      <li>La tabla de sitios proviene de la compilación de GreenCalculus, que cita el informe ambiental 2026 de Google.</li>
      <li>Los «hogares equivalentes» son una aproximación (300 galones diarios por hogar).</li>
    </ol>

    <h3>Fuentes</h3>
    <div class="refs">
      <p>Google. (2026). <i>2026 Environmental Report</i> [Tabla «Water use by data center location»]. Google.</p>
      <p>GreenCalculus. (2026). <i>Data center water usage: How much AI and other data centers use</i>. <a href="https://greencalculus.com/data/data-center-water-usage/" target="_blank" rel="noopener">https://greencalculus.com/data/data-center-water-usage/</a></p>
      <p>GreenCalculus. (2026). <i>Data center water benchmarks</i> [Conjunto de datos]. Zenodo. <a href="https://doi.org/10.5281/zenodo.23290085" target="_blank" rel="noopener">https://doi.org/10.5281/zenodo.23290085</a></p>
      <p>D'Efilippo, V. (s. f.). <i>Poppy Field</i>. <a href="https://poppyfield.org" target="_blank" rel="noopener">https://poppyfield.org</a></p>
      <p>Shehabi, A., et al. (2024). <i>2024 United States data center energy usage report</i>. Lawrence Berkeley National Laboratory. <a href="https://escholarship.org/uc/item/32d6m0d1" target="_blank" rel="noopener">https://escholarship.org/uc/item/32d6m0d1</a></p>
    </div>
  </div>`;
  $('btnCloseConc').addEventListener('click', closeConclusion);
}
function openConclusion() { closeCard(); $('conclusion').classList.add('show'); $('conclusion').scrollTop = 0; }
function closeConclusion() { $('conclusion').classList.remove('show'); }

// ---------- Navegación general → particular ----------
function startViz() {
  scene = 'viz';
  $('portada').classList.add('hide');
  ['top', 'legend', 'hint'].forEach(id => ($(id).hidden = false));
  animStart = millis();
  if (window.innerWidth < 1200) setLegendOpen(false);   // pantallas chicas: leyenda plegada (se abre con «Leyendas»)
}
function goHome() {
  closeCard(); closeConclusion();
  scene = 'portada';
  $('portada').classList.remove('hide');
  ['top', 'legend', 'hint'].forEach(id => ($(id).hidden = true));
}

function setLegendOpen(open) {
  $('legend').classList.toggle('collapsed', !open);
  $('legendToggle').setAttribute('aria-expanded', open);
  $('legendToggle').textContent = open ? 'Ocultar ▴' : 'Mostrar ▾';
  $('btnLegend').setAttribute('aria-pressed', open);
}

function bindUI() {
  $('btnStart').addEventListener('click', startViz);
  $('btnHome').addEventListener('click', goHome);
  $('btnReplay').addEventListener('click', () => { closeCard(); animStart = millis(); });
  $('btnConc').addEventListener('click', openConclusion);
  $('btnView').addEventListener('click', () => {
    viewMode = viewMode === 'ranking' ? 'nubes' : 'ranking';
    $('btnView').setAttribute('aria-pressed', viewMode === 'nubes');
    $('btnView').textContent = viewMode === 'nubes' ? '↕ Ver por ranking' : '☁ Ver por nubes';
    $('hint').textContent = viewMode === 'nubes'
      ? 'Cada nube agrupa los campus de una región · Pasa el cursor · Haz clic para el detalle'
      : 'Pasa el cursor sobre una gota · Haz clic para ver el detalle · Esc para cerrar';
  });
  $('btnCloseCard').addEventListener('click', closeCard);

  const setLegend = setLegendOpen;
  $('legendToggle').addEventListener('click', () => setLegend($('legend').classList.contains('collapsed')));
  $('btnLegend').addEventListener('click', () => {
    setLegend(true);
    const l = $('legend'); l.classList.remove('pulse'); void l.offsetWidth; l.classList.add('pulse');
  });
  $('btnFilter').addEventListener('click', () => {
    const f = $('filters'); const show = !f.classList.contains('show');
    f.classList.toggle('show', show);
    $('btnFilter').setAttribute('aria-pressed', show);
    if (!show) setFilter('all');
  });

  // el cursor solo cuenta como "sobre el lienzo" si ningún panel está encima
  const holder = $('holder');
  holder.addEventListener('mousemove', (e) => { window.__overCanvas = e.target === drawingContext.canvas; });
  holder.addEventListener('mouseleave', () => { window.__overCanvas = false; });
  window.__overCanvas = false;
}
