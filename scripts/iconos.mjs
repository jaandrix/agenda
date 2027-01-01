// Los iconos de Bitácora: aquí se dibujan y «node scripts/iconos.mjs» los convierte en trazados lisos (js/iconos.js).
// No se edita js/iconos.js a mano.
// Receta «inflada»: lados que se abomban hacia fuera (b) y esquinas muy redondas (q = radio). Nada acaba en pico ni en ángulo recto.
const r = n => +n.toFixed(1);
export function B(pts, q = 12, b = .05) {
  const P = pts.map(p => ({ x: p[0], y: p[1], q: p[2] ?? q })), n = P.length; let a = 0;
  P.forEach((p, i) => { const s = P[(i + 1) % n]; a += p.x * s.y - s.x * p.y; }); const o = a > 0 ? 1 : -1;
  const E = P.map((p, i) => { const s = P[(i + 1) % n], dx = s.x - p.x, dy = s.y - p.y, L = Math.hypot(dx, dy), u = [dx / L, dy / L];
    const esc = Math.min(1, L * .98 / (p.q + s.q)), A = [p.x + u[0] * p.q * esc, p.y + u[1] * p.q * esc], Z = [s.x - u[0] * s.q * esc, s.y - u[1] * s.q * esc], k = Math.hypot(Z[0] - A[0], Z[1] - A[1]) * b * 2;
    const M = [(A[0] + Z[0]) / 2 + u[1] * k * o, (A[1] + Z[1]) / 2 - u[0] * k * o]; return { A, Z, M }; });
  const cruce = (e, f, v) => { const d1 = [e.Z[0] - e.M[0], e.Z[1] - e.M[1]], d2 = [f.A[0] - f.M[0], f.A[1] - f.M[1]], D = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(D) < 1e-3) return [v.x, v.y];
    const t = ((f.A[0] - e.Z[0]) * d2[1] - (f.A[1] - e.Z[1]) * d2[0]) / D; if (t < 0 || Math.hypot(d1[0] * t, d1[1] * t) > v.q * 1.6) return [v.x, v.y]; if (t < 0) return [(e.Z[0] + f.A[0]) / 2, (e.Z[1] + f.A[1]) / 2]; return [e.Z[0] + d1[0] * t, e.Z[1] + d1[1] * t]; };
  let d = `M${r(E[0].A[0])} ${r(E[0].A[1])}`;
  E.forEach((e, i) => { const f = E[(i + 1) % n], v = P[(i + 1) % n], c = cruce(e, f, v); d += `Q${r(e.M[0])} ${r(e.M[1])} ${r(e.Z[0])} ${r(e.Z[1])}Q${r(c[0])} ${r(c[1])} ${r(f.A[0])} ${r(f.A[1])}`; });
  return d + 'Z';
}
const C = (x, y, q) => `M${r(x - q)} ${y}a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0Z`;
const R = (x, y, w, h, q = 12, b = .03) => B([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], q, b);
const K = (x, y, w, h) => `M${r(x + h / 2)} ${y}h${w - h}a${h / 2} ${h / 2} 0 0 1 0 ${h}h${h - w}a${h / 2} ${h / 2} 0 0 1 0 ${-h}Z`; // cápsula
const KV = (x, y, w, h) => `M${x} ${r(y + w / 2)}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h - w}a${w / 2} ${w / 2} 0 0 1 ${-w} 0Z`;
const rot = (pts, g, cx = 50, cy = 50) => pts.map(([x, y, q]) => { const t = g * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c, q]; });
const est = (n, R1, R2, g, q1, q2, cx = 50, cy = 50) => Array.from({ length: n * 2 }, (_, i) => { const t = (g + i * 180 / n - 90) * Math.PI / 180, q = i % 2 ? R2 : R1; return [cx + q * Math.cos(t), cy + q * Math.sin(t), i % 2 ? q2 : q1]; });
// Cada icono: [[trazado, 's'|'c', grosor?]...]. 's' suma en tinta, 'c' recorta. Así las piezas se montan sin anularse.
const s = d => [d, 's'], c = d => [d, 'c'], t = (d, w = 11) => [d, 't', w], tc = (d, w = 8) => [d, 'tc', w];
const casa = B([[50, 5, 20], [96, 46, 13], [84, 56, 6], [84, 92, 20], [16, 92, 20], [16, 56, 6], [4, 46, 13]], 12, .02);
const cesta = B([[7, 40, 12], [93, 40, 12], [80, 92, 20], [20, 92, 20]], 12, .03);
export const ICO = {
  inicio: [s(casa), c(C(50, 62, 11))],
  calendario: [s(R(9, 16, 82, 76, 22, .03)), s(KV(25, 5, 13, 24)), s(KV(62, 5, 13, 24)), c(K(24, 37, 52, 7)), c(C(66, 66, 9))],
  panorama: [s(R(8, 8, 38, 48, 15, .03)), s(R(54, 8, 38, 30, 14, .03)), s(R(54, 46, 38, 46, 15, .03)), s(R(8, 64, 38, 28, 13, .03))],
  plan: [s('M5 20C5 9 24 7 52 7S95 10 95 20 78 33 52 33 5 31 5 20Z'), s('M5 50C5 40 18 37 38 37S74 41 74 50 60 63 38 63 5 60 5 50Z'), s('M5 80C5 70 20 67 46 67S87 71 87 80 70 93 46 93 5 90 5 80Z')],
  rutinas: [t('M71 23A34 34 0 1 0 84 50', 16), s(C(84, 50, 8)), s(C(73, 24, 14))],
  notas: [s(B([[95, 5, 9], [80, 56, 34], [38, 84, 14], [16, 62, 14], [44, 20, 34]], 12, .04)), t('M10 91 36 65', 10), tc('M37 64 66 35', 6)],
  eventos: [s(B(est(5, 48, 27, -8, 13, 9, 50, 53), 12, .03))],
  finanzas: [s(B([[18, 50, 17], [34, 93, 9], [3, 93, 9]], 9, .02)), s(B([[50, 22, 24], [67, 93, 9], [33, 93, 9]], 9, .015)), s(B([[82, -8, 30], [98, 93, 9], [66, 93, 9]], 9, .015))],
  empleo: [t('M35 30V23a9 9 0 0 1 9-9h12a9 9 0 0 1 9 9v7', 10), s(R(7, 28, 86, 62, 20, .03)), tc('M8 54Q50 68 92 54', 6), c(C(50, 61, 7))],
  estudios: [s(B([[5, 17, 14], [45, 27, 8], [45, 92, 8], [5, 81, 14]], 12, .035)), s(B([[95, 17, 14], [55, 27, 8], [55, 92, 8], [95, 81, 14]], 12, .035))],
  documentos: [s(B([[16, 6, 17], [58, 6, 12], [84, 32, 12], [84, 94, 17], [16, 94, 17]], 12, .02)), c(K(32, 48, 36, 8)), c(K(32, 66, 24, 8))],
  objetivos: [s(C(50, 50, 44)), c(C(50, 50, 30)), s(C(50, 50, 16))],
  proyectos: [s(B([[46, 6, 9], [46, 64, 9], [10, 64, 12]], 9, .07)), s(B([[57, 22, 9], [90, 64, 12], [57, 64, 9]], 9, .07)), s(B([[6, 72, 9], [94, 72, 9], [76, 94, 16], [24, 94, 16]], 9, .03))],
  despensa: [t('M30 42 42 14M70 42 58 14', 11), s(cesta), c(KV(34, 54, 8, 22)), c(KV(58, 54, 8, 22))],
  ocio: [s(B([[14, 6, 13], [86, 6, 13], [60, 50, 14], [86, 94, 13], [14, 94, 13], [40, 50, 14]], 12, .05)), c(K(36, 21, 28, 7))],
  social: [s(C(36, 27, 19)), s('M36 52C57 52 69 66 69 82Q69 92 59 92H13Q3 92 3 82C3 66 15 52 36 52Z'), s(C(76, 37, 13)), s('M77 56C90 58 98 69 98 81Q98 91 89 91H78C79 76 76 66 68 58Q72 55 77 56Z')],
  viajes: [s(B([[7, 22, 9], [31, 11, 9], [31, 79, 9], [7, 90, 9]], 9, .04)), s(B([[38, 11, 9], [62, 22, 9], [62, 90, 9], [38, 79, 9]], 9, .04)), s(B([[69, 22, 9], [93, 11, 9], [93, 79, 9], [69, 90, 9]], 9, .04))],
  envios: [s(B([[50, 4, 18], [92, 26, 17], [92, 74, 17], [50, 96, 18], [8, 74, 17], [8, 26, 17]], 15, .015)), tc('M5 27 50 50 95 27M50 50V100', 7)],
  transporte: [s(R(12, 8, 76, 74, 22, .03)), c(R(25, 21, 50, 26, 10, .02)), c(C(31, 64, 6)), c(C(69, 64, 6)), s(KV(20, 74, 15, 20)), s(KV(65, 74, 15, 20))],
  coleccionables: [s(B([[28, 10, 14], [72, 10, 14], [95, 38, 12], [50, 94, 14], [5, 38, 12]], 12, .02)), tc('M14 39H86', 7)],
  etiquetas: [s(B([[8, 10, 16], [50, 7, 14], [94, 52, 15], [54, 93, 15], [8, 48, 14]], 14, .02)), c(C(31, 31, 8))],
  conexiones: [t('M22 24 78 34 48 78Z', 9), s(C(22, 24, 16)), s(C(79, 34, 14)), s(C(48, 78, 18))],
  enlaces: [t('M43 57 57 43', 12), t('M46 34 57 23a17 17 0 0 1 24 24L70 58', 13), t('M54 66 43 77a17 17 0 0 1-24-24L30 42', 13)],
  avisos: [s('M50 4C29 4 20 19 20 36C20 55 15 60 9 67C4 73 8 79 15 79H85C92 79 96 73 91 67C85 60 80 55 80 36C80 19 71 4 50 4Z'), s(K(35, 84, 30, 12))],
  bandeja: [t('M50 10V40M36 29 50 43 64 29', 12), s(B([[6, 50, 11], [30, 50, 9], [39, 65, 9], [61, 65, 9], [70, 50, 9], [94, 50, 11], [92, 93, 19], [8, 93, 19]], 10, .01))],
  sugerencias: [s('M26 10H74A21 21 0 0 1 95 31V52A21 21 0 0 1 74 73H52L31 92Q23 98 23 88V73A20 20 0 0 1 5 52V31A21 21 0 0 1 26 10Z'), c(C(30, 42, 6.5)), c(C(50, 42, 6.5)), c(C(70, 42, 6.5))],
  ajustes: [s(B(est(6, 49, 37, 0, 13, 12), 12, .02)), c(C(50, 50, 14))],
  profesorado: [t('M37 68 30 90M63 68 70 90', 11), s(R(6, 8, 88, 62, 19, .03)), c(K(24, 26, 32, 8)), c(K(24, 44, 50, 8))],
  menu: [s(K(8, 14, 84, 18)), s(K(8, 41, 84, 18)), s(K(8, 68, 84, 18))],
  gasto: [s(C(50, 50, 44)), c(K(30, 34, 40, 9)), c(K(30, 53, 40, 9))],
  tarjeta: [s(R(6, 16, 88, 68, 20, .02)), tc('M0 39H100', 9), c(K(21, 58, 24, 8))],
  sube: [t('M12 78 38 50 56 62 86 26M62 22H88V48', 14)],
  comida: [t('M16 12V30a12 12 0 0 0 24 0V12M28 12V88', 9), s(B([[62, 6, 8], [86, 26, 22], [84, 58, 14], [62, 60, 7]], 12, .03)), t('M68 52V88', 12)],
  coche: [s(B([[30, 18, 16], [70, 18, 16], [82, 44, 10], [96, 52, 13], [94, 78, 12], [6, 78, 12], [4, 52, 13], [18, 44, 10]], 12, .01)), c(B([[36, 29, 7], [64, 29, 7], [70, 44, 6], [30, 44, 6]], 6, .01)), c(C(27, 77, 15)), c(C(73, 77, 15)), s(C(27, 77, 10)), s(C(73, 77, 10))],
  salud: [s('M50 94C20 74 4 56 4 35a24 24 0 0 1 46-11a24 24 0 0 1 46 11C96 56 80 74 50 94Z'), tc('M50 36V64M36 50H64', 8)],
  deporte: [s(B([[22, 6, 9], [78, 6, 9], [74, 50, 26], [26, 50, 26]], 9, .03)), t('M22 17H12a14 14 0 0 0 16 22M78 17H88a14 14 0 0 1-16 22', 8), t('M50 50V78', 12), s(K(28, 78, 44, 16))],
  musica: [t('M40 74V22L84 12V64', 11), s(C(28, 76, 17)), s(C(72, 66, 17))],
  cumple: [s(B([[50, 3, 6], [60, 20, 10], [50, 29, 9], [40, 20, 10]], 8, .05)), s(KV(45, 31, 10, 20)), s(R(8, 44, 84, 49, 18, .01)), tc('M4 67q11.500-10 23 0t23 0t23 0t23 0', 7)],
  casa: [s(casa), c('M39 100V69a11 11 0 0 1 22 0V100Z')],
  vault: [t('M30 46V32a20 20 0 0 1 40 0v14', 12), s(R(11, 42, 78, 52, 20, .02)), c(C(50, 64, 8)), c(KV(46, 66, 8, 15))],
  listas: [...[20, 50, 80].map(y => s(C(16, y, 9))), s(K(33, 11, 59, 18)), s(K(33, 41, 46, 18)), s(K(33, 71, 54, 18))],
  sincronizar: [t('M18 44A33 33 0 0 1 77 31M82 56A33 33 0 0 1 23 69', 13), t('M78 10V32H56M22 90V68H44', 12)],
  conector: [s(C(22, 50, 18)), s(C(78, 50, 18)), t('M22 50H78', 13)],
  apariencia: [s(C(50, 50, 44)), c('M50 17A33 33 0 0 1 50 83Z')],
  info: [s(C(50, 50, 44)), c(KV(44, 43, 12, 33)), c(C(50, 28, 7))],
  consola: [t('M14 24 40 50 14 76M56 78H88', 14)],
  llave: [t('M22 78 56 44', 20), s(C(64, 36, 28)), tc('M68 32 96 4', 18)],
  codigo: [t('M34 22 10 50 34 78M66 22 90 50 66 78', 13)],
  sesiones: [s(R(4, 12, 74, 56, 15, .02)), s(K(20, 77, 34, 12)), c(R(55, 30, 46, 72, 16, 0)), s(R(63, 37, 32, 57, 11, .02))],
  riesgo: [s(B([[50, 3, 20], [98, 90, 20], [2, 90, 20]], 18, .01)), c(KV(44, 32, 12, 29)), c(C(50, 73, 7))],
  examen: [s(R(12, 6, 76, 88, 19, .02)), tc('M31 52 45 66 70 37', 9)],
  tarea: [s(C(50, 50, 44)), tc('M30 52 44 66 71 36', 10)],
  qr: [s(R(7, 7, 38, 38, 12, .02)), c(R(19, 19, 14, 14, 4, 0)), s(R(55, 7, 38, 38, 12, .02)), c(R(67, 19, 14, 14, 4, 0)), s(R(7, 55, 38, 38, 12, .02)), c(R(19, 67, 14, 14, 4, 0)), s(C(63, 63, 8.5)), s(C(85, 63, 8.5)), s(C(74, 85, 8.5))],
  persona: [s(C(50, 28, 21)), s('M50 54C76 54 92 70 92 84Q92 93 82 93H18Q8 93 8 84C8 70 24 54 50 54Z')],
  invitar: [s(C(38, 28, 19)), s('M38 52C60 52 72 66 72 82Q72 92 62 92H14Q4 92 4 82C4 66 16 52 38 52Z'), t('M82 30V56M69 43H95', 10)],
  ticket: [s('M32 5H68A14 14 0 0 1 82 19V88Q82 96 75 92L67 87L59 92L50 87L41 92L33 87L25 92Q18 96 18 88V19A14 14 0 0 1 32 5Z'), c(K(32, 26, 36, 8)), c(K(32, 45, 36, 8)), c(K(32, 64, 22, 8))],
  lugar: [s('M50 4C71 4 87 20 87 40C87 62 66 82 55 93Q50 98 45 93C34 82 13 62 13 40C13 20 29 4 50 4Z'), c(C(50, 40, 14))],
  iphone: [s(R(23, 3, 54, 94, 18, .01)), c(K(39, 80, 22, 7))],
  rayo: [s(B([[62, 3, 9], [55, 40, 5], [86, 42, 11], [38, 97, 9], [45, 60, 5], [14, 58, 11]], 9, .01))],
  mas: [t('M50 16V84M16 50H84', 19)],
};
let n = 0;
export const svg = (k, tam = 24, col = 'currentColor') => { const m = 'i' + (++n); let out = '', defs = '';
  // Se pinta por orden con máscaras acumuladas: lo que se suma después de un recorte vuelve a verse.
  const P = ICO[k]; const pinta = (p, tinta) => p[1][0] === 't' ? `<path d="${p[0]}" fill="none" stroke="${tinta}" stroke-width="${p[2]}" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${p[0]}" fill="${tinta}"/>`;
  return `<svg viewBox="0 0 100 100" width="${tam}" height="${tam}" style="color:${col};flex:none" aria-hidden="true"><mask id="${m}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">${P.map(p => pinta(p, p[1] === 'c' || p[1] === 'tc' ? '#000' : '#fff')).join('')}</mask><rect width="100" height="100" fill="currentColor" mask="url(#${m})"/></svg>`; };

// ---- a trazados lisos ----
// Cada icono se pinta grande en Chrome, se sigue su contorno y se simplifica: así no hacen falta máscaras (con sus ids
// repetidos) y el mismo trazado vale para la web, el iPhone y Android.
if (process.argv[1]?.endsWith('iconos.mjs') && !process.env.SOLO_DIBUJO) {
  const { default: fs } = await import('node:fs'); const { abrirChrome, servir } = await import('../pruebas/navegador.mjs');
  const srv = await servir(), ch = await abrirChrome(), ev = await ch.pagina(`http://127.0.0.1:${srv.address().port}/app/`, 800, 600, false);
  const N = 808, M = 4, E = 8; // 8 píxeles por unidad y 4 de margen, dos pasadas de suavizado del navegador
  const todo = {};
  await Promise.all(Object.keys(ICO).map(async k => {
    const b64 = await ev(async (svg, N) => { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.drawImage(i, 4, 4, 800, 800); const d = x.getImageData(0, 0, N, N).data; let s = ''; for (let q = 3; q < d.length; q += 4) s += String.fromCharCode(d[q]); return btoa(s); }, svg(k, 800, '#000').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), N);
    todo[k] = contorno(Buffer.from(b64, 'base64'), N, M, E);
  }));
  fs.writeFileSync(new URL('../js/iconos.js', import.meta.url), `// Hecho por scripts/iconos.mjs: no editar a mano.\nconst ICONOS = {\n${Object.keys(ICO).map(k => [k, todo[k]]).map(([k, d]) => `    ${k}: '${d}',`).join('\n')}\n};\nfunction icono(nombre, clase = '') {\n    return \`<svg\${clase ? \` class="\${clase}"\` : ''} viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="\${ICONOS[nombre] || ''}"/></svg>\`;\n}\n`);
  console.log(Object.keys(todo).length, 'iconos'); process.exit();
}
function contorno(a, N, M, E) {
  const v = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? 0 : a[y * N + x], sig = new Map(), L = 127.5, pt = {};
  const cruce = (x1, y1, x2, y2) => { const p = v(x1, y1), q = v(x2, y2), f = (L - p) / (q - p), k = x1 === x2 ? `v${x1},${y1}` : `h${x1},${y1}`; pt[k] = [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f]; return k; };
  for (let y = -1; y < N; y++) for (let x = -1; x < N; x++) {
    const t = [v(x, y), v(x + 1, y), v(x + 1, y + 1), v(x, y + 1)].map(q => q > L), c = t[0] * 8 + t[1] * 4 + t[2] * 2 + t[3] * 1; if (!c || c === 15) continue;
    const T = () => cruce(x, y, x + 1, y), D = () => cruce(x + 1, y, x + 1, y + 1), B = () => cruce(x, y + 1, x + 1, y + 1), I = () => cruce(x, y, x, y + 1);
    // Siempre con la tinta a la derecha del sentido de la marcha.
    ({ 1: [[B, I]], 2: [[D, B]], 3: [[D, I]], 4: [[T, D]], 5: [[T, I], [B, D]], 6: [[T, B]], 7: [[T, I]], 8: [[I, T]], 9: [[B, T]], 10: [[I, B], [D, T]], 11: [[D, T]], 12: [[I, D]], 13: [[B, D]], 14: [[I, B]] })[c].forEach(([p, q]) => sig.set(p(), q()));
  }
  const lazos = []; while (sig.size) { const ini = sig.keys().next().value; let k = ini; const l = []; while (sig.has(k)) { l.push(pt[k]); const s = sig.get(k); sig.delete(k); k = s; } if (l.length > 30) lazos.push(l.map(([x, y]) => [(x + .5 - M) / E, (y + .5 - M) / E])); }
  const f = n => String(+n.toFixed(1)).replace(/^(-?)0\./, '$1.');
  const res = (a, b) => [a[0] - b[0], a[1] - b[1]], sum = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], esc = (a, b) => a[0] * b[0] + a[1] * b[1], uni = a => { const h = Math.hypot(...a) || 1; return [a[0] / h, a[1] / h]; };
  // Ajuste de Schneider: cada tramo entre dos esquinas se cubre con las menos cúbicas posibles (error de 0,13 sobre 100).
  const bez = (c, u) => { const v = 1 - u; return [0, 1].map(i => v * v * v * c[0][i] + 3 * v * v * u * c[1][i] + 3 * v * u * u * c[2][i] + u * u * u * c[3][i]); };
  const ajusta = (p, t1, t2, sal) => {
    const n = p.length, A = p[0], Z = p[n - 1], largo = Math.hypot(...res(Z, A));
    if (n < 4) { sal.push([A, sum(A, t1, largo / 3), sum(Z, t2, largo / 3), Z]); return; }
    let u = [0]; for (let i = 1; i < n; i++) u.push(u[i - 1] + Math.hypot(...res(p[i], p[i - 1]))); u = u.map(x => x / u[n - 1]);
    let c, peor = 0, j = n >> 1;
    for (let v = 0; v < 6; v++) {
      let a = 0, b = 0, d = 0, x = 0, y = 0;
      p.forEach((q, i) => { const s = u[i], r = 1 - s, B1 = 3 * s * r * r, B2 = 3 * s * s * r, B0 = r * r * r + B1, B3 = s * s * s + B2, a1 = [t1[0] * B1, t1[1] * B1], a2 = [t2[0] * B2, t2[1] * B2], m = [q[0] - A[0] * B0 - Z[0] * B3, q[1] - A[1] * B0 - Z[1] * B3]; a += esc(a1, a1); b += esc(a1, a2); d += esc(a2, a2); x += esc(a1, m); y += esc(a2, m); });
      const det = a * d - b * b; let k1 = (x * d - y * b) / det, k2 = (a * y - b * x) / det; if (!(k1 > largo * .01) || !(k2 > largo * .01)) k1 = k2 = largo / 3;
      c = [A, sum(A, t1, k1), sum(Z, t2, k2), Z]; peor = 0;
      p.forEach((q, i) => { const e = Math.hypot(...res(bez(c, u[i]), q)); if (e > peor) { peor = e; j = i; } });
      if (peor < .13) { sal.push(c); return; }
      u = u.map((s, i) => { if (!i || i === n - 1) return s; const r = 1 - s, q = res(bez(c, s), p[i]), d1 = [0, 1].map(z => 3 * (r * r * (c[1][z] - c[0][z]) + 2 * r * s * (c[2][z] - c[1][z]) + s * s * (c[3][z] - c[2][z]))), d2 = [0, 1].map(z => 6 * (r * (c[2][z] - 2 * c[1][z] + c[0][z]) + s * (c[3][z] - 2 * c[2][z] + c[1][z]))), den = esc(d1, d1) + esc(q, d2); return den ? Math.min(1, Math.max(0, s - esc(q, d1) / den)) : s; });
    }
    j = Math.min(n - 2, Math.max(1, j)); const w = Math.min(4, j, n - 1 - j), tm = uni(res(p[j - w], p[j + w]));
    ajusta(p.slice(0, j + 1), t1, tm, sal); ajusta(p.slice(j), [-tm[0], -tm[1]], t2, sal);
  };
  return lazos.map(l => { const n = l.length, W = 7, q = i => l[((i % n) + n) % n], giro = i => Math.acos(Math.max(-1, Math.min(1, esc(uni(res(q(i), q(i - W))), uni(res(q(i + W), q(i)))))));
    const g = l.map((_, i) => giro(i)); let cor = g.map((v, i) => v > .75 && Array.from({ length: 2 * W + 1 }, (_, k) => g[(i + k - W + n) % n]).every(x => x <= v) ? i : -1).filter(i => i >= 0); cor = cor.filter((i, k) => !k || i - cor[k - 1] > W);
    const suave = !cor.length; if (suave) cor = [0, n >> 1]; const sal = [];
    cor.forEach((a, k) => { const b = cor[(k + 1) % cor.length] + (k + 1 >= cor.length ? n : 0), p = []; for (let i = a; i <= b; i++) p.push(q(i)); const h = Math.min(5, p.length - 1), ta = i => uni(res(q(i + 5), q(i - 5)));
      ajusta(p, suave ? ta(a) : uni(res(p[h], p[0])), suave ? ta(b).map(x => -x) : uni(res(p[p.length - 1 - h], p[p.length - 1])), sal); });
    return `M${f(sal[0][0][0])} ${f(sal[0][0][1])}` + sal.map(s => 'C' + s.slice(1).map(x => `${f(x[0])} ${f(x[1])}`).join(' ')).join('') + 'Z'; }).join('');
}
