// Página pública «en qué se te va el dinero»: lee el extracto con el importador de la app (js/finanzas-pro.js), en este
// navegador y sin guardarlo. La página lleva una CSP con connect-src 'none': no puede mandar nada a ningún sitio.

// Lo que el importador espera de la app y aquí no está cargado.
var financePro = { accounts: { bancos: { name: 'tu banco', balance0: 0 } }, categories: [], transactions: [], rules: [] };
function stripAccents(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`); }
function showToast(texto) { extractoAviso(texto + '.'); }

const EXTRACTO_FUERA_DE_COMPRAS = /bizum|cajero|retirada|\batm\b/i;
const extractoRedondo = n => Math.round(n * 100) / 100;

// El mismo comercio con otro número de tienda o de tarjeta es el mismo comercio.
function extractoComercio(desc) { return financeProNormalizar(desc.replace(/[\d*]{3,}/g, ' ')).replace(/[^a-z0-9]+/g, ' ').trim(); }

function extractoCategoria(desc, delBanco) {
    const texto = apuntarNorm(desc);
    const regla = APUNTAR_CATEGORIAS.find(([re]) => re.test(texto));
    const cat = regla && financeProDefaultCategories().find(c => c.type === 'expense' && regla[1].test(apuntarNorm(c.name)));
    return cat ? cat.name : String(delBanco || '').trim() || 'Sin clasificar';
}

// De un extracto ya leído a lo que se enseña. No toca la página: lo prueba pruebas/extracto.mjs.
function resumirExtracto(imp) {
    const m = imp.mapping, cab = m.hasHeader ? imp.rows[0].map(h => String(h || '').trim().toLowerCase()) : [];
    const datos = m.hasHeader ? imp.rows.slice(1) : imp.rows;
    const iFee = cab.findIndex(h => h === 'fee' || h === 'comisión' || h === 'comision');
    const iMoneda = cab.findIndex(h => /^(currency|divisa|moneda)$/.test(h));
    const monedas = {};
    if (iMoneda >= 0) datos.forEach(r => { const c = String(r[iMoneda] || '').trim().toUpperCase(); if (/^[A-Z]{3}$/.test(c)) monedas[c] = (monedas[c] || 0) + 1; });
    const moneda = Object.keys(monedas).sort((a, b) => monedas[b] - monedas[a])[0] || 'EUR';
    const r = { moneda, gastado: 0, ingresado: 0, movido: 0, compras: 0, fuera: 0, otraMoneda: 0, desde: '', hasta: '', categorias: [], comercios: [], meses: [] };
    const categorias = new Map(), comercios = new Map(), meses = new Map();
    const suma = (mapa, clave, nombre, importe) => { const x = mapa.get(clave) || { nombre, total: 0, veces: 0 }; x.total += importe; x.veces++; mapa.set(clave, x); };
    const mes = f => { const k = f.date.slice(0, 7); if (!meses.has(k)) meses.set(k, { mes: k, gastado: 0, ingresado: 0 }); return meses.get(k); };
    financeProFilasDelExtracto(imp).forEach(f => {
        const fila = datos[f.fila];
        if (f.fuera || !f.date || !Number.isFinite(f.val)) { r.fuera++; return; }
        if (iMoneda >= 0 && String(fila[iMoneda] || '').trim().toUpperCase() !== moneda && fila[iMoneda]) { r.otraMoneda++; return; }
        if (!r.desde || f.date < r.desde) r.desde = f.date;
        if (f.date > r.hasta) r.hasta = f.date;
        const fee = iFee >= 0 && f.estado !== 'pendiente' ? Math.abs(financeProParseEuroAmount(fila[iFee], m.decimal)) || 0 : 0;
        if (fee) { r.gastado += fee; mes(f).gastado += fee; suma(categorias, 'Comisiones e impuestos', 'Comisiones e impuestos', fee); }
        if (!f.val) return;
        const importe = Math.abs(f.val);
        if (TRASPASO_CONCEPTO.test(f.desc) || TRASPASO_RECARGA.test(f.desc) || EXTRACTO_FUERA_DE_COMPRAS.test(f.desc)) { if (f.val < 0) r.movido += importe; else { r.ingresado += importe; mes(f).ingresado += importe; } return; }
        if (f.val > 0) { r.ingresado += importe; mes(f).ingresado += importe; return; }
        r.gastado += importe; r.compras++; mes(f).gastado += importe;
        const cat = extractoCategoria(f.desc, m.category >= 0 ? fila[m.category] : '');
        suma(categorias, cat, cat, importe);
        suma(comercios, extractoComercio(f.desc) || f.desc, f.desc || 'sin concepto', importe);
    });
    const lista = mapa => [...mapa.values()].map(x => ({ ...x, total: extractoRedondo(x.total) })).sort((a, b) => b.total - a.total);
    for (const k of ['gastado', 'ingresado', 'movido']) r[k] = extractoRedondo(r[k]);
    r.categorias = lista(categorias); r.comercios = lista(comercios);
    r.meses = [...meses.values()].map(x => ({ ...x, gastado: extractoRedondo(x.gastado), ingresado: extractoRedondo(x.ingresado) })).sort((a, b) => a.mes.localeCompare(b.mes));
    return r;
}

// Un extracto inventado, para ver la página sin tener el tuyo a mano.
function extractoDeEjemplo() {
    const filas = ['Fecha;Concepto;Importe;Saldo'];
    let saldo = 900;
    const pon = (f, c, v) => { saldo += v; filas.push(`${f};${c};${v.toFixed(2).replace('.', ',')};${saldo.toFixed(2).replace('.', ',')}`); };
    [['09', 0], ['10', 6.4], ['11', -3.2]].forEach(([m, x]) => {
        pon(`01/${m}/2026`, 'Nomina', 1240); pon(`02/${m}/2026`, 'Alquiler piso', -420); pon(`03/${m}/2026`, 'Mercadona', -62.35 - x); pon(`05/${m}/2026`, 'Spotify', -11.99);
        pon(`08/${m}/2026`, 'Gasolina Repsol', -45 - x); pon(`11/${m}/2026`, 'Restaurante La Plaza', -27.5); pon(`14/${m}/2026`, 'Mercadona', -48.1 + x); pon(`17/${m}/2026`, 'Bizum a Marta', -15);
        pon(`20/${m}/2026`, 'Farmacia Centro', -9.8); pon(`23/${m}/2026`, 'Cafe Sol', -3.4); pon(`26/${m}/2026`, 'Zara', -39.95 - x);
    });
    return filas.join('\n');
}

function extractoAviso(texto) { document.getElementById('ex-aviso').textContent = texto; }

function extractoPintar(imp) {
    const $ = id => document.getElementById(id);
    const f = imp.formato || {};
    $('ex-duda').hidden = financeProFormatoListo(imp);
    $('ex-duda-fechas').hidden = !f.dudaFechas; $('ex-duda-decimal').hidden = !f.dudaDecimal;
    $('ex-salida').hidden = true;
    if (!financeProFormatoListo(imp)) { extractoAviso('El archivo no deja claro cómo escribe las fechas o los importes: dilo tú.'); $('ex-duda').querySelector('div:not([hidden]) select').focus(); return; }
    const r = resumirExtracto(imp);
    if (!r.gastado && !r.ingresado && !r.movido) { extractoAviso('No he encontrado movimientos con fecha e importe en ese archivo. Descarga el extracto en CSV o en Excel (.xlsx) desde la web de tu banco.'); return; }
    const dinero = n => n.toLocaleString('es-ES', { style: 'currency', currency: r.moneda, useGrouping: 'always' });
    const dia = d => new Date(d + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
    const veces = n => n === 1 ? '1 vez' : `${n} veces`;
    $('ex-gastado').textContent = dinero(r.gastado);
    $('ex-periodo').textContent = `gastados del ${dia(r.desde)} al ${dia(r.hasta)}, en ${r.compras === 1 ? 'una compra' : `${r.compras} compras`}.`;
    const notas = [`Entraron ${dinero(r.ingresado)}.`];
    if (r.movido) notas.push(`Aparte, ${dinero(r.movido)} salieron en transferencias, bizum o cajero: pueden ser entre tus cuentas y no se cuentan como gasto.`);
    if (r.fuera) notas.push(r.fuera === 1 ? 'Una fila no cuenta: está anulada, es de una hucha o no se entiende.' : `${r.fuera} filas no cuentan: están anuladas, son de una hucha o no se entienden.`);
    if (r.otraMoneda) notas.push(`${r.otraMoneda === 1 ? 'Una fila está' : `${r.otraMoneda} filas están`} en otra moneda y no se ${r.otraMoneda === 1 ? 'suma' : 'suman'}.`);
    $('ex-notas').textContent = notas.join(' ');
    const mayor = r.categorias[0]?.total || 1;
    $('ex-categorias').innerHTML = r.categorias.map(c => `<li><span>${escapeHtml(c.nombre)}</span><b>${dinero(c.total)}</b><i style="width:${Math.max(1, c.total / mayor * 100).toFixed(1)}%"></i><small>${Math.round(c.total / r.gastado * 100)} %, ${veces(c.veces)}</small></li>`).join('');
    $('ex-comercios').innerHTML = r.comercios.slice(0, 12).map(c => `<tr><td>${escapeHtml(c.nombre.slice(0, 60))}</td><td>${veces(c.veces)}</td><td>${dinero(c.total)}</td></tr>`).join('');
    $('ex-meses').innerHTML = r.meses.map(x => `<tr><td>${new Date(x.mes + '-15T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</td><td>${dinero(x.ingresado)}</td><td>${dinero(x.gastado)}</td></tr>`).join('');
    $('ex-salida').hidden = false;
    extractoAviso('Listo.');
    $('ex-gastado').focus({ preventScroll: true });
    $('ex-salida').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// El importador llama aquí con el texto o las filas del archivo: en la app abre su vista previa; en esta página, el resumen.
function financeProCargarTextoImport(texto) {
    const imp = financeProPrepararImport(texto);
    if (!imp) { extractoAviso('Ese archivo no parece un extracto. Descárgalo en CSV o en Excel (.xlsx) desde la web de tu banco.'); return false; }
    window._extracto = imp;
    extractoPintar(imp);
    return true;
}

(function () {
    const $ = id => document.getElementById(id);
    if (!$('ex-archivo')) return;
    const leer = async files => {
        const archivo = files?.[0];
        if (!archivo) return;
        $('ex-salida').hidden = $('ex-duda').hidden = true;
        if (/\.pdf$/i.test(archivo.name)) { extractoAviso('Un PDF no se puede leer aquí: descarga el extracto en CSV o en Excel (.xlsx).'); return; }
        if (archivo.size > 20e6) { extractoAviso('Ese archivo es demasiado grande para ser un extracto.'); return; }
        extractoAviso('Leyendo el archivo.');
        await handleFinanceProImportFile({ target: { files: [archivo] } });
    };
    const olvidar = () => {
        delete window._extracto;
        $('ex-archivo').value = '';
        ['ex-gastado', 'ex-periodo', 'ex-notas', 'ex-categorias', 'ex-comercios', 'ex-meses', 'ex-aviso'].forEach(id => { $(id).textContent = ''; });
        $('ex-salida').hidden = $('ex-duda').hidden = true;
    };
    $('ex-archivo').addEventListener('change', e => leer(e.target.files));
    $('ex-ejemplo').addEventListener('click', () => { financeProCargarTextoImport(extractoDeEjemplo()); extractoAviso('Es un ejemplo inventado.'); });
    $('ex-quitar').addEventListener('click', () => { olvidar(); $('ex-archivo').focus(); });
    ['fechas', 'decimal'].forEach(que => $('ex-duda-' + que).querySelector('select').addEventListener('change', e => {
        const f = window._extracto.formato;
        if (!e.target.value) return;
        f[que] = e.target.value; f[que === 'fechas' ? 'fechasElegidas' : 'decimalElegido'] = true;
        financeProAplicarFormato(window._extracto);
        extractoPintar(window._extracto);
    }));
    const zona = $('ex-zona');
    ['dragover', 'drop', 'dragleave'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); zona.classList.toggle('encima', t === 'dragover'); if (t === 'drop') leer(e.dataTransfer.files); }));
    // Al irse no queda nada, tampoco si se vuelve con «atrás» y el navegador guardaba la página entera.
    addEventListener('pagehide', olvidar);
    $('ex-archivo').disabled = $('ex-ejemplo').disabled = false;
})();
