// ============================================================
//  VERIFICACIÓN EN DOS PASOS (Ajustes → cuenta.)
//  Un código de una app (TOTP de Supabase) además de la contraseña. Pedirlo al entrar está en nucleo.js.
// ============================================================
let dosPasosFactor = null;

const dosPasosCargando = '<div class="modal-title">verificación en dos pasos.</div><div class="finance-empty-line" role="status">Un momento...</div>';
const dosPasosFallo = error => esErrorDeRed(error) ? 'Sin conexión no se puede cambiar esto.' : /not_enabled|disabled/i.test(error?.code || '') ? 'Ahora mismo no se puede activar.' : 'No se ha podido. Prueba otra vez en un rato.';

async function openDosPasos() {
    openSheet({ content: dosPasosCargando });
    const [{ data, error }, exige] = await Promise.all([
        sb.auth.mfa.listFactors().catch(e => ({ error: e })),
        // Existe solo si se ha aplicado supabase/sql/dos_pasos_obligatorio.sql.
        sb.rpc('exige_dos_pasos').then(r => r.data === true, () => false),
    ]);
    if (error) { console.error(error); openSheet({ content: `<div class="modal-title">verificación en dos pasos.</div><div class="finance-empty-line">${dosPasosFallo(error)}</div>` }); return; }
    const activo = (data.totp || []).find(f => f.status === 'verified');
    openSheet({ content: activo ? `
        <div class="modal-title">verificación en dos pasos.</div>
        <div class="condiciones">
            <p><b>Está activada</b> desde el ${new Date(activo.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}. Al entrar se pide, además de la contraseña, el código de tu app.</p>
            <p>Si vas a cambiar de móvil, quítala y vuelve a activarla con el nuevo.</p>
        </div>
        <button class="btn-secondary ajuste-peligro" style="width:100%" onclick="quitarDosPasos('${jsAttr(activo.id)}', this)">quitarla.</button>` : `
        <div class="modal-title">verificación en dos pasos.</div>
        <div class="condiciones">
            <p>Al entrar te pediremos, además de la contraseña, un código de 6 cifras que cambia cada medio minuto. Lo da una app de tu móvil: Contraseñas del iPhone, Google Authenticator, Authy o la que uses.</p>
            <p><b>Antes de activarla:</b></p>
            <ul>
                <li>Se cerrará la sesión en tus demás dispositivos. Ábrelos antes con conexión, para que no quede nada sin subir.</li>
                <li>${exige ? '<b>En la app de iPhone hace falta la versión 3.10.1 o posterior.</b> Las anteriores no saben pedir el código y dejarán de poder entrar.' : 'La app de iPhone pide el código desde la versión 3.10.1. Si tienes una anterior, actualízala.'}</li>
                <li>Si pierdes el móvil, necesitarás la clave que te damos en el paso siguiente. Guárdala fuera de ese móvil.</li>
            </ul>
        </div>
        <button class="btn-modal-primary" onclick="empezarDosPasos(this)">empezar.</button>` });
}

async function empezarDosPasos(boton) {
    boton.disabled = true;
    boton.textContent = 'preparando...';
    // Un intento anterior a medias deja un factor sin verificar con el mismo nombre y no deja crear otro.
    const { data: antes } = await sb.auth.mfa.listFactors().catch(() => ({}));
    for (const f of (antes?.all || []).filter(x => x.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: f.id }).catch(() => {});
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Bitácora', issuer: 'Bitácora' }).catch(e => ({ error: e }));
    if (error) { console.error(error); showToast(dosPasosFallo(error), true); boton.disabled = false; boton.textContent = 'empezar.'; return; }
    dosPasosFactor = data.id;
    const clave = data.totp.secret;
    openSheet({
        onClosed: () => { if (dosPasosFactor) { sb.auth.mfa.unenroll({ factorId: dosPasosFactor }).catch(() => {}); dosPasosFactor = null; } },
        content: `
        <div class="modal-title">verificación en dos pasos.</div>
        <ol class="conector-pasos dos-pasos-lista">
            <li>En tu app de códigos, añade una cuenta y escanea esto:
                <img id="dos-pasos-qr" class="dos-pasos-qr" alt="Código QR. Si no puedes escanearlo, usa la clave de debajo." width="176" height="176">
                <a class="btn-secondary dos-pasos-abrir" href="${escapeHtml(data.totp.uri)}">estoy en ese móvil: abrir mi app de códigos.</a></li>
            <li><b>Guarda esta clave</b> donde no dependas del móvil (en papel o en tu gestor de contraseñas). Es lo que te deja entrar si lo pierdes, y no se vuelve a enseñar:
                <div class="conector-url dos-pasos-clave"><code>${escapeHtml(clave.match(/.{1,4}/g).join(' '))}</code></div>
                <button class="btn-secondary" style="width:auto;margin:8px 0 0" onclick="navigator.clipboard.writeText('${jsAttr(clave)}').then(() => showToast('Clave copiada'))">copiar clave.</button></li>
            <li><label for="dos-pasos-codigo">Escribe el código de 6 cifras que sale en la app:</label>
                <input id="dos-pasos-codigo" class="modal-input codigo-2fa" inputmode="numeric" autocomplete="one-time-code" maxlength="9" placeholder="000000" aria-describedby="dos-pasos-error" onkeydown="if (event.key === 'Enter') activarDosPasos()">
                <div id="dos-pasos-error" class="dos-pasos-error" role="alert"></div></li>
        </ol>
        <button id="dos-pasos-activar" class="btn-modal-primary" onclick="activarDosPasos()">activar.</button>`,
    });
    // El SVG llega sin codificar tras «utf-8,»: se codifica para que un «#» no lo corte.
    const qr = data.totp.qr_code, coma = qr.indexOf(',');
    document.getElementById('dos-pasos-qr').src = qr.startsWith('data:') ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qr.slice(coma + 1)) : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qr);
}

async function activarDosPasos() {
    const boton = document.getElementById('dos-pasos-activar'), errorEl = document.getElementById('dos-pasos-error');
    if (!boton || boton.disabled) return;
    const code = codigoLimpio(document.getElementById('dos-pasos-codigo').value);
    errorEl.textContent = '';
    if (code.length !== 6) { errorEl.textContent = 'Son 6 cifras.'; return; }
    boton.disabled = true;
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: dosPasosFactor, code }).catch(e => ({ error: e }));
    boton.disabled = false;
    if (error) { console.error(error); errorEl.textContent = textoErrorCodigo(error); return; }
    dosPasosFactor = null;
    openSheet({ content: `
        <div class="modal-title">activada.</div>
        <div class="condiciones"><p>La próxima vez que entres te pediremos el código. Tus demás dispositivos tendrán que volver a entrar.</p><p>¿Has guardado la clave? Si no, quita la verificación y vuelve a activarla: no se puede volver a ver.</p></div>
        <button class="btn-modal-primary" onclick="closeModal()">hecho.</button>` });
}

async function quitarDosPasos(id, boton) {
    if (!confirm('Para entrar bastará otra vez con la contraseña. ¿Quitar la verificación en dos pasos?')) return;
    boton.disabled = true;
    const { error } = await sb.auth.mfa.unenroll({ factorId: id }).catch(e => ({ error: e }));
    if (error) { console.error(error); boton.disabled = false; showToast(dosPasosFallo(error), true); return; }
    // La sesión guardada todavía recuerda el factor hasta que se renueva.
    await sb.auth.refreshSession().catch(() => {});
    closeModal();
    showToast('Verificación en dos pasos quitada');
}
