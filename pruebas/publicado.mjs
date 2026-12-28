// Qué publica GitHub Pages: nada interno (los .md salían convertidos en páginas) y todo lo que la web necesita.
//     node --test pruebas/publicado.mjs
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const raiz = new URL('..', import.meta.url);
const leer = f => readFileSync(new URL(f, raiz), 'utf8');
// Solo lo que está en git: lo suelto en la carpeta no se sube ni se publica.
const archivos = execFileSync('git', ['-C', fileURLToPath(raiz), 'ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const excluir = [...leer('_config.yml').matchAll(/^ {2}- "?([^"\r\n]+)"?\r?$/gm)].map(m => m[1]);

// Las reglas de Jekyll 3.10 (EntryFilter): fuera lo que empieza por punto, guion bajo, # o ~, y lo de «exclude», que
// vale como comodín (el * también cruza carpetas) o como principio de la ruta.
const comodin = p => new RegExp('^' + p.split('*').map(t => t.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
const fuera = f => f.split('/').some(t => /^[._#~]/.test(t) || t.endsWith('~')) || excluir.some(p => f.startsWith(p) || comodin(p).test(f));
const publicados = new Set(archivos.filter(f => !fuera(f)));

test('la lista de exclusiones se lee y lleva la de serie de Jekyll', () => {
    for (const p of ['*.md', 'ios/', 'CNAME', 'Gemfile', 'node_modules', 'vendor/bundle/']) assert.ok(excluir.includes(p), p);
});

test('no se publica nada interno', () => {
    const internos = [...publicados].filter(f => /\.(md|markdown|ya?ml|sql|tsx?|swift|kts?|gradle|py|mjs|ps1|sh|toml|plist)$/i.test(f));
    assert.deepEqual(internos, []);
    // Lo nuevo en la raíz hay que decidirlo: aquí si es de la web, en _config.yml si no.
    const web = ['404.html', 'app', 'apple-touch-icon.png', 'apuntes', 'apuntes-window.js', 'borrar-cuenta.html', 'c', 'css', 'editorial', 'ejemplos', 'estudiantes', 'estudios-apuntes.html',
        'favicon-32.png', 'favicon.ico', 'finanzas', 'fuentes', 'glosario', 'guia', 'herramientas', 'icon-192.png', 'icon-512-maskable.png', 'icon-512.png', 'img', 'index.html', 'js', 'legal.html', 'manifest.json', 'novedades', 'og-image.png', 'p', 'profes',
        'promo.mp4', 'pwa-install.js', 'robots.txt', 'service-worker.js', 'sitemap.xml', 'soporte.html', 'styles.css', 'trabajo', 'v23.js'];
    assert.deepEqual([...new Set([...publicados].map(f => f.split('/')[0]))].filter(x => !web.includes(x)), [], 'sin decidir si se publica');
    assert.deepEqual(web.filter(x => ![...publicados].some(f => f === x || f.startsWith(x + '/'))), [], 'de la web y no se publica');
});

test('todo archivo del repo que nombra la web se publica', () => {
    const todos = new Set(archivos), perdidos = [];
    let vistos = 0;
    for (const f of publicados) {
        if (!/\.(html|js|css|json)$/.test(f)) continue;
        const carpeta = f.includes('/') ? f.replace(/[^/]+$/, '') : '';
        for (const [ruta] of leer(f).slice(0, 2e6).matchAll(/[\w./-]+\.(?:html|js|css|json|png|jpe?g|webp|svg|ico|mp4|pdf|txt|woff2|ics)\b/g)) {
            for (const base of ['', carpeta]) {
                const destino = new URL(ruta, 'https://x/' + base).pathname.slice(1);
                if (!todos.has(destino)) continue;
                vistos++;
                if (!publicados.has(destino)) perdidos.push(`${f} -> ${destino}`);
            }
        }
    }
    assert.ok(vistos > 200, `solo ${vistos} referencias encontradas`);
    assert.deepEqual([...new Set(perdidos)], []);
});

test('lo que no debe salir en Google lleva noindex y robots.txt deja leerlo', () => {
    const noindex = f => /<meta name="robots" content="noindex/.test(leer(f));
    for (const f of ['app/index.html', '404.html', 'c/index.html', 'editorial/index.html', ...[...publicados].filter(x => /^(clase|p)\/.*\.html$/.test(x))]) assert.ok(noindex(f), f);
    assert.ok(!/^Disallow:\s*\S/m.test(leer('robots.txt')), 'un Disallow impide leer el noindex y los 404');
    for (const [, u] of leer('sitemap.xml').matchAll(/<loc>https:\/\/appbitacora\.es\/([^<]*)<\/loc>/g)) {
        const f = u.replace(/^$|\/$/, '$&index.html');
        assert.ok(publicados.has(f) && !noindex(f), `sitemap: ${f}`);
        assert.ok(leer(f).includes(`<link rel="canonical" href="https://appbitacora.es/${u}">`) || /^(soporte|legal)\.html$/.test(f), `sin canonical: ${f}`);
    }
});

test('la 404 sirve desde cualquier carpeta: todas sus rutas salen de la raíz', () => {
    const rutas = [...leer('404.html').matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1]);
    assert.ok(rutas.includes('/') && rutas.includes('/app/'));
    assert.deepEqual(rutas.filter(r => !/^(\/|https:\/\/)/.test(r)), []);
});

test('datos estructurados y la imagen de compartir', () => {
    const html = leer('index.html');
    const grafo = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
    const de = t => grafo.find(x => x['@type'] === t);
    assert.equal(de('WebSite').name, 'Bitácora');
    assert.ok(de('WebSite').alternateName.length);
    // Las preguntas marcadas son las que se ven, con su misma respuesta y en su orden.
    const vistas = [...html.matchAll(/l3-pregunta-q">([^<]+)<[\s\S]*?<p>([^<]+)<\/p><\/details>/g)].map(m => [m[1], m[2]]);
    assert.deepEqual(de('FAQPage').mainEntity.map(q => [q.name, q.acceptedAnswer.text]), vistas);
    // Las categorías que admite Google: https://developers.google.com/search/docs/appearance/structured-data/software-app
    assert.ok(['UtilitiesApplication', 'LifestyleApplication'].includes(de('SoftwareApplication').applicationCategory));
    assert.ok(!/aggregateRating|"review"/.test(html), 'nada de valoraciones que no existen');
    const png = readFileSync(new URL('og-image.png', raiz));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    assert.ok(png.length < 300000, 'pesa demasiado para una vista previa');
});

// Con un tamaño declarado que no es el del archivo, Chrome y PWABuilder descartan la captura o el icono.
test('manifest: iconos y capturas del tamaño que dicen', () => {
    const m = JSON.parse(leer('manifest.json'));
    const mide = src => {
        const b = readFileSync(new URL('../' + src.split('?')[0], import.meta.url));
        if (b.toString('latin1', 1, 4) === 'PNG') return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
        const tipo = b.toString('latin1', 12, 16);
        if (tipo === 'VP8X') return `${b.readUIntLE(24, 3) + 1}x${b.readUIntLE(27, 3) + 1}`;
        if (tipo === 'VP8L') { const n = b.readUInt32LE(21); return `${(n & 0x3fff) + 1}x${((n >> 14) & 0x3fff) + 1}`; }
        return `${b.readUInt16LE(26) & 0x3fff}x${b.readUInt16LE(28) & 0x3fff}`;
    };
    for (const i of [...m.icons, ...m.screenshots]) assert.equal(mide(i.src), i.sizes, i.src);
    assert.equal(m.id, '/index.html', 'cambiar el id deja huérfanas las instalaciones');
    for (const f of ['wide', 'narrow']) assert.ok(m.screenshots.some(s => s.form_factor === f), f);
});
