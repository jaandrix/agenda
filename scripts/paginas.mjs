// Las páginas de /guia/ y /novedades/ y sus líneas del sitemap, sacadas de GUIA (js/bajo-demanda/guia.js) y NOVEDADES
// (js/landing.js): el texto se cambia allí y aquí se regeneran con «node scripts/paginas.mjs». Lo vigila pruebas/paginas.mjs.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = new URL('..', import.meta.url);
const leer = f => readFileSync(new URL(f, raiz), 'utf8').replace(/\r\n/g, '\n');
const WEB = 'https://appbitacora.es/';

const js = leer('js/bajo-demanda/guia.js');
const { GUIA, GUIA_GRUPOS } = new Function(js.slice(0, js.indexOf('let guiaSeccion')) + 'return { GUIA, GUIA_GRUPOS };')();
const NOVEDADES = new Function(leer('js/landing.js').match(/const NOVEDADES = \[[\s\S]*?\n\];/)[0] + 'return NOVEDADES;')();

// Lo que solo sirve para quien hace la app no va en la guía pública.
const NO_PUBLICO = /modo desarrollador|solucionador de errores/;
const plano = t => t.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const atributo = t => plano(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
export const slug = t => plano(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const mayus = t => t[0].toUpperCase() + t.slice(1).replace(/\.$/, '');
// La descripción de Google: frases enteras del principio mientras quepan.
function corta(t, max = 158) {
    const p = plano(t);
    if (p.length <= max) return p;
    const frases = p.match(/[^.!?]+[.!?]+/g) || [];
    let s = '';
    for (const f of frases) { if ((s + f).length > max) break; s += f; }
    return s.length > 70 ? s.trim() : p.slice(0, max - 3).replace(/[\s,;:]+\S*$/, '') + '...';
}

const pagina = ({ ruta, titulo, descripcion, cuerpo }) => `<!DOCTYPE html>
<!-- Generada con scripts/paginas.mjs: el texto no se cambia aquí. -->
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="#F2F1EC">
<title>${atributo(titulo)}</title>
<meta name="description" content="${atributo(descripcion)}">
<link rel="canonical" href="${WEB}${ruta}">
<meta property="og:type" content="website">
<meta property="og:url" content="${WEB}${ruta}">
<meta property="og:site_name" content="Bitácora">
<meta property="og:locale" content="es_ES">
<meta property="og:title" content="${atributo(titulo)}">
<meta property="og:description" content="${atributo(descripcion)}">
<meta property="og:image" content="${WEB}og-image.png?v=2">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=4">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3">
<link rel="stylesheet" href="/herramientas/paginas.css?v=1">
<script data-goatcounter="https://appbitacora.goatcounter.com/count" async src="https://gc.zgo.at/count.v4.js" integrity="sha384-nRw6qfbWyJha9LhsOtSb2YJDyZdKvvCFh0fJYlkquSFjUxp9FVNugbfy8q1jdxI+" crossorigin="anonymous"></script>
</head>
<body>
<header class="cab">
    <a class="cab-marca" href="/" aria-label="bitácora, ir a la portada">bitácora<i></i></a>
    <nav aria-label="principal"><a href="/guia/">guía.</a><a href="/novedades/">novedades.</a></nav>
</header>
<main>
${cuerpo}
</main>
<footer><nav aria-label="pie"><a href="/">portada.</a><a href="/guia/">guía.</a><a href="/novedades/">novedades.</a><a href="/glosario/">glosario.</a><a href="/legal.html#privacidad">privacidad.</a><a href="/soporte.html">soporte.</a></nav></footer>
</body>
</html>
`;

const enlace = s => `/guia/${slug(s.titulo)}/`;
const indice = actual => GUIA_GRUPOS.map(g => `<h3>${g.titulo}</h3><ul>${GUIA.filter(s => s.grupo === g.id).map(s => `<li><a href="${enlace(s)}"${s === actual ? ' aria-current="page"' : ''}>${s.titulo}</a></li>`).join('')}</ul>`).join('\n');

function paginaGuia(s, i) {
    const botones = (s.botones || []).filter(([n]) => !NO_PUBLICO.test(n));
    const ant = GUIA[i - 1], sig = GUIA[i + 1];
    const cuerpo = `<div class="guia">
<details class="guia-lado"><summary>todos los apartados.</summary><nav aria-label="apartados de la guía">${indice(s)}</nav></details>
<article>
<h1>${s.titulo}</h1>
<p class="entrada"><b>${s.lema}</b> ${s.intro}</p>
${s.pasos?.length ? `<h2>cómo se usa.</h2>\n<ol class="guia-pasos">${s.pasos.map(p => `<li>${p}</li>`).join('\n')}</ol>` : ''}
${botones.length ? `<h2>cada botón.</h2>\n<dl class="guia-botones">${botones.map(([n, q]) => `<div><dt>${n}</dt><dd>${q}</dd></div>`).join('\n')}</dl>` : ''}
${s.trucos?.length ? `<h2>trucos.</h2>\n<ul class="guia-trucos">${s.trucos.map(t => `<li>${t}</li>`).join('\n')}</ul>` : ''}
<nav class="guia-pasa" aria-label="seguir leyendo">${ant ? `<a href="${enlace(ant)}"><span>anterior.</span>${ant.titulo}</a>` : '<span></span>'}${sig ? `<a href="${enlace(sig)}"><span>siguiente.</span>${sig.titulo}</a>` : ''}</nav>
<p class="vuelta">¿Aún no la tienes? <a href="/?ref=guia">Bitácora</a> es gratis en el navegador.</p>
</article>
</div>`.replace(/\n{2,}/g, '\n');
    return { ruta: enlace(s).slice(1), titulo: `${mayus(plano(s.titulo))}: guía de Bitácora`, descripcion: corta(`${s.lema} ${s.intro}`), cuerpo };
}

function indiceGuia() {
    const grupos = GUIA_GRUPOS.map(g => `<section class="guia-grupo" aria-labelledby="g-${g.id}"><h2 id="g-${g.id}">${g.titulo}</h2><ul>${GUIA.filter(s => s.grupo === g.id).map(s => `<li><a href="${enlace(s)}"><b>${s.titulo}</b><span>${s.lema}</span></a></li>`).join('\n')}</ul></section>`).join('\n');
    return { ruta: 'guia/', titulo: 'Guía de Bitácora: cada apartado, paso a paso', descripcion: 'Cómo se usa Bitácora: calendario, planificador, finanzas, estudios, rutinas, despensa y el resto de apartados, con sus pasos, cada botón y trucos.',
        cuerpo: `<h1>guía <em>de bitácora.</em></h1>\n<p class="entrada">Para qué sirve cada apartado, cómo se usa paso a paso y qué hace cada botón. Es la misma guía que hay dentro de la app.</p>\n${grupos}` };
}

function novedades() {
    const mes = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    const meses = [...new Set(NOVEDADES.map(n => mes(n.fecha)))];
    const cuerpo = `<h1>lo último <em>en bitácora.</em></h1>\n<p class="entrada">Todo lo que ha ido llegando a la app, lo último primero: qué es y para quién.</p>\n` + meses.map(m =>
        `<section class="nov-mes"><h2>${m}.</h2><div>${NOVEDADES.filter(n => mes(n.fecha) === m).map(n => `<article class="tarjeta"><h3>${n.nombre}.</h3><p>${n.texto}</p><p class="nota-pie">para ${n.para}</p></article>`).join('\n')}</div></section>`).join('\n');
    return { ruta: 'novedades/', titulo: 'Novedades de Bitácora: lo último que ha llegado a la app', descripcion: 'Lo que ha ido llegando a Bitácora, mes a mes: apartados nuevos, mejoras y para quién es cada una.', cuerpo };
}

export function paginas() {
    const todas = [indiceGuia(), ...GUIA.map(paginaGuia), novedades()];
    const rutas = todas.map(p => p.ruta);
    if (new Set(rutas).size !== rutas.length) throw new Error('dos apartados de la guía con la misma dirección');
    // Las líneas del sitemap van seguidas, delante de la del soporte.
    const resto = leer('sitemap.xml').replace(/  <url><loc>[^<]*\/(guia|novedades)\/[^\n]*\n/g, '');
    const mapa = resto.replace(/(?=  <url><loc>[^<]*\/soporte\.html)/, rutas.map(r => `  <url><loc>${WEB}${r}</loc></url>\n`).join(''));
    return [...todas.map(p => [p.ruta + 'index.html', pagina(p)]), ['sitemap.xml', mapa]];
}

export const sobran = () => {
    const van = new Set(paginas().map(([f]) => f));
    const dir = new URL('guia/', raiz);
    return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && !van.has(`guia/${d.name}/index.html`)).map(d => `guia/${d.name}`) : [];
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const lista = paginas();
    for (const d of sobran()) { rmSync(new URL(d, raiz), { recursive: true }); console.log('fuera', d); }
    for (const [f, t] of lista) { mkdirSync(new URL('./', new URL(f, raiz)), { recursive: true }); writeFileSync(new URL(f, raiz), t); }
    console.log(lista.length, 'archivos');
}
