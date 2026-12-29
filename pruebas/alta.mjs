// Del botón de la portada a la cuenta: el origen llega al alta y el alta sigue creando la cuenta.
//     node --test pruebas/alta.mjs
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const portada = leer('index.html').match(/function goToSignup\(\) \{[\s\S]*?\n {4}\}/)[0];
const irAlAlta = search => {
    const ctx = { location: { search, href: '' }, URLSearchParams, String };
    vm.runInNewContext(portada + '\ngoToSignup();', ctx);
    return ctx.location.href;
};

test('la portada pasa el público y el origen al alta', () => {
    assert.equal(irAlAlta(''), '/app/?alta');
    assert.equal(irAlAlta('?perfil=estudiantes&ref=perfil-estudiantes'), '/app/?alta&perfil=estudiantes&ref=perfil-estudiantes');
    assert.equal(irAlAlta('?utm_source=cartel-lista'), '/app/?alta&ref=cartel-lista');
});

test('nada que no sea un origen corto llega a la dirección', () => {
    assert.equal(irAlAlta('?perfil=otro&ref=alguien@correo.es&amigo=AMIGO-1'), '/app/?alta');
    assert.equal(irAlAlta('?ref=' + 'a'.repeat(41)), '/app/?alta');
});

function bienvenidaCon(search, guardado = {}, apartadosConfig = null) {
    const ctx = {
        location: { search }, URLSearchParams, Object, apartadosConfig, bienvenida: null, entries: [], notes: [], financePro: null, nombrePublico: '', userName: '', showModal() {},
        localStorage: { getItem: k => guardado[k] ?? null, setItem: (k, v) => { guardado[k] = v; }, removeItem: k => { delete guardado[k]; } },
        document: { querySelector: () => null }, configApartados: () => ({ perfil: ctx.apartadosConfig?.perfil || 'ambos', opcionales: {} }),
    };
    vm.createContext(ctx);
    vm.runInContext(leer('js/bienvenida.js') + '\nrenderBienvenidaPaso = () => ""; openBienvenida();', ctx);
    return { perfil: vm.runInContext('bienvenidaBorrador.perfil', ctx), guardado };
}

test('la bienvenida llega con el perfil de la portada, también tras confirmar el correo', () => {
    assert.equal(bienvenidaCon('?alta&perfil=estudiantes').perfil, 'estudiante');
    const { guardado } = bienvenidaCon('?alta&perfil=profes');
    assert.equal(bienvenidaCon('', guardado).perfil, 'trabajador');
});

test('sin portada de público, o con un perfil ya elegido, no cambia nada', () => {
    assert.equal(bienvenidaCon('?alta').perfil, 'ambos');
    assert.equal(bienvenidaCon('?alta&perfil=finanzas').perfil, 'ambos');
    assert.equal(bienvenidaCon('?perfil=estudiantes').perfil, 'ambos');
    assert.equal(bienvenidaCon('?alta&perfil=estudiantes', {}, { perfil: 'trabajador' }).perfil, 'trabajador');
});

async function alta(amigo) {
    const nucleo = leer('js/nucleo.js'), campos = {}, llamadas = [];
    const campo = id => campos[id] ||= { value: '', textContent: '', innerHTML: '' };
    Object.assign(campo('signup-email'), { value: 'demo@ejemplo.es' }); campo('signup-password').value = 'una-clave-inventada'; campo('signup-amigo').value = amigo;
    const html = leer('app/index.html');
    const ctx = { window: {}, document: { getElementById: id => html.includes(`id="${id}"`) ? campo(id) : null }, revisarContrasena: async () => '', startApp: async () => {}, verClaveAlta() {},
        sb: { auth: { signUp: async d => { llamadas.push(d); return { data: { session: null }, error: null }; } } } };
    vm.createContext(ctx);
    await vm.runInContext(nucleo.match(/async function handleSignup\(\) \{[\s\S]*?\n {8}\}/)[0] + '\nhandleSignup();', ctx);
    return { datos: JSON.parse(JSON.stringify(llamadas[0])), campos };
}

test('el alta crea la cuenta sin código y con el de un amigo', async () => {
    const sin = await alta('');
    assert.equal(sin.datos.email, 'demo@ejemplo.es');
    assert.equal(sin.datos.options, undefined);
    assert.match(sin.campos['signup-success'].innerHTML, /Cuenta creada/);
    assert.deepEqual((await alta(' amigo-ab12 ')).datos.options, { data: { codigo_amigo: 'AMIGO-AB12' } });
});

test('el alta pide una sola contraseña y deja verla', () => {
    const html = leer('app/index.html'), alta = html.slice(html.indexOf('id="mode-signup"'), html.indexOf('id="mode-forgot"'));
    assert.equal(alta.match(/type="password"/g).length, 1);
    const campos = { 'signup-ver': { setAttribute(k, v) { this[k] = v; } }, 'signup-password': { type: 'password' } };
    const ctx = vm.createContext({ document: { getElementById: id => campos[id] } });
    vm.runInContext(leer('js/nucleo.js').match(/function verClaveAlta[\s\S]*?\n {8}\}/)[0] + '\nverClaveAlta(true);', ctx);
    assert.equal(campos['signup-password'].type, 'text'); assert.equal(campos['signup-ver'].textContent, 'ocultar.');
    vm.runInContext('verClaveAlta(false);', ctx);
    assert.equal(campos['signup-password'].type, 'password');
});
