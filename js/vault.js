        // ============================================================
        //  VAULT: CONTRASEÑAS EN SUPABASE
        // ============================================================

        // Antes era un SHA-256 sin sal: si alguien llegaba a ver el hash, se
        // rompía en segundos con tablas precalculadas. Ahora PBKDF2 con sal
        // propia («pbkdf2$iteraciones$sal$hash»); los hashes viejos siguen
        // valiendo y se cambian al formato nuevo al acertar la contraseña.
        const hexDe = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        async function sha256Antiguo(password) {
            return hexDe(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password)));
        }
        async function pbkdf2(password, salHex, iteraciones) {
            const sal = new Uint8Array(salHex.match(/../g).map(h => parseInt(h, 16)));
            const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
            return hexDe(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: sal, iterations: iteraciones, hash: 'SHA-256' }, clave, 256));
        }
        async function hashPassword(password) {
            const sal = hexDe(crypto.getRandomValues(new Uint8Array(16)));
            return `pbkdf2$310000$${sal}$${await pbkdf2(password, sal, 310000)}`;
        }
        // Devuelve true si la contraseña coincide con el hash guardado.
        async function comprobarClave(password, guardado) {
            if (!guardado) return false;
            if (guardado.startsWith('pbkdf2$')) {
                const [, it, sal, hash] = guardado.split('$');
                return (await pbkdf2(password, sal, Number(it))) === hash;
            }
            return (await sha256Antiguo(password)) === guardado;
        }

        async function getSecret(type) {
            const { data: { user } } = await sb.auth.getUser();
            if (!user) throw new Error('No hay sesión activa');
            const { data, error } = await sb
                .from('bitacora_secrets')
                .select(`${type}_password_hash`)
                .eq('user_id', user.id)
                .maybeSingle();
            if (error) throw error;
            return data ? data[`${type}_password_hash`] : null;
        }

        async function setSecret(type, hash) {
            const { data: { user } } = await sb.auth.getUser();
            if (!user) throw new Error('No hay sesión activa');
            const column = `${type}_password_hash`;
            const { error } = await sb
                .from('bitacora_secrets')
                .upsert({
                    user_id: user.id,
                    [column]: hash
                }, { onConflict: 'user_id' });
            if (error) throw error;
        }

        async function getGlobalDevPasswordHash() {
            const { data, error } = await sb
                .from('global_settings')
                .select('dev_password_hash')
                .eq('id', 1)
                .maybeSingle();
            if (error) throw error;
            return data ? data.dev_password_hash : null;
        }

        async function setGlobalDevPasswordHash(hash) {
            const { error } = await sb
                .from('global_settings')
                .upsert({
                    id: 1,
                    dev_password_hash: hash,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'id' });
            if (error) throw error;
        }

        let modalAbridor = null;

        // Todas las hojas con la misma cabecera (29-12): el título y la X en la esquina, aunque quien la abre no
        // la haya puesto. Las que no se cierran tocando fuera (los pasos de la bienvenida, «una cosa») siguen a su manera.
        function ordenarHoja(sheet, titulo) {
            if (!titulo || sheet.querySelector('.bienvenida')) return;
            if (sheet.querySelector('.modal-close, button[onclick*="closeModal"] .ico-x') || !sheet.parentElement?.hasAttribute('onclick')) return;
            titulo.insertAdjacentHTML('beforeend', `<button type="button" class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>`);
        }

        function prepararModalAccesible(container) {
            const sheet = container.querySelector('.modal-sheet');
            if (!sheet) return;
            sheet.setAttribute('role', 'dialog');
            sheet.setAttribute('aria-modal', 'true');
            const titulo = sheet.querySelector('.modal-title');
            ordenarHoja(sheet, titulo);
            if (titulo) {
                titulo.id ||= 'modal-titulo-activo';
                const copiaTitulo = titulo.cloneNode(true);
                copiaTitulo.querySelectorAll('button').forEach(b => b.remove());
                titulo.setAttribute('aria-label', copiaTitulo.textContent.trim());
                sheet.setAttribute('aria-labelledby', titulo.id);
            }
            sheet.querySelectorAll('.modal-close').forEach(b => b.setAttribute('aria-label', 'cerrar'));
            nombrarCampos(sheet);
            barraHoja(sheet);
            hojaVelos(sheet);
            sheet.querySelectorAll('.guia-contenido').forEach(barraHoja);
        }

        // Dice si queda algo de la hoja por encima o por debajo de lo que se ve: con eso se ponen los velos del título y del
        // botón pegado (css/capas.css). Se mira en el fotograma siguiente, con el diseño ya hecho, para no forzarlo al abrir.
        function hojaVelos(el) {
            if (el._velos) return el._velos();
            let pedida = 0;
            const mirar = () => {
                pedida = 0;
                const arriba = el.scrollTop > 2, abajo = el.scrollHeight - el.clientHeight - el.scrollTop > 2;
                if (el.classList.contains('hoja-pasa-arriba') !== arriba) el.classList.toggle('hoja-pasa-arriba', arriba);
                if (el.classList.contains('hoja-pasa-abajo') !== abajo) el.classList.toggle('hoja-pasa-abajo', abajo);
            };
            const pedir = () => { pedida ||= requestAnimationFrame(mirar); };
            el._velos = pedir;
            el.addEventListener('scroll', pedir, { passive: true });
            el.addEventListener('toggle', pedir, true);
            new ResizeObserver(pedir).observe(el);
            new MutationObserver(pedir).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'style'] });
        }

        // La barra de deslizar de las hojas, en el ordenador. Va encima (no quita sitio), aparece cuando la hoja ya ha llegado,
        // se marca al deslizar y se puede arrastrar. Se coloca con offsetTop, que no nota la animación de entrada.
        const HOJA_BARRA = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 601px)');
        function barraHoja(el) {
            const velo = el.closest('.modal-overlay');
            if (!velo || !HOJA_BARRA.matches || mobileStandaloneActive || el.classList.contains('con-barra')) return;
            el.classList.add('con-barra');
            const b = document.createElement('div'), t = document.createElement('i');
            b.className = 'hoja-barra';
            b.setAttribute('aria-hidden', 'true');
            b.append(t);
            velo.append(b);
            let pedida = 0, reposo = 0, recorrido = 0, margen = 0;
            const colocar = () => {
                pedida = 0;
                let x = 0, y = 0;
                for (let n = el; n && n !== velo; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
                margen = Math.min(26, parseFloat(getComputedStyle(el).borderTopRightRadius) + 2 || 8);
                const alto = el.offsetHeight - margen * 2, largo = Math.max(36, alto * el.clientHeight / el.scrollHeight);
                b.classList.toggle('sobra', el.scrollHeight - el.clientHeight < 2);
                recorrido = alto - largo;
                b.style.cssText = `left:${x + el.offsetWidth - 15}px;top:${y + margen}px;height:${alto}px`;
                t.style.height = largo + 'px';
                mover();
            };
            const mover = () => { t.style.transform = `translateY(${recorrido * Math.min(1, Math.max(0, el.scrollTop / (el.scrollHeight - el.clientHeight || 1)))}px)`; };
            const pedir = () => { pedida ||= requestAnimationFrame(colocar); };
            el.addEventListener('scroll', () => {
                mover();
                b.classList.add('viva');
                clearTimeout(reposo);
                reposo = setTimeout(() => b.classList.remove('viva'), 700);
            }, { passive: true });
            b.addEventListener('wheel', e => { el.scrollTop += e.deltaY; }, { passive: true });
            b.addEventListener('pointerdown', e => {
                e.preventDefault();
                b.setPointerCapture(e.pointerId);
                b.classList.add('cogida');
                const caja = t.getBoundingClientRect(), dentro = e.clientY >= caja.top && e.clientY <= caja.bottom;
                const agarre = dentro ? e.clientY - caja.top : caja.height / 2;
                const ir = y => { el.scrollTop = (y - agarre - b.getBoundingClientRect().top) / (recorrido || 1) * (el.scrollHeight - el.clientHeight); };
                if (!dentro) ir(e.clientY);
                b.onpointermove = m => ir(m.clientY);
                b.onpointerup = b.onpointercancel = () => { b.onpointermove = null; b.classList.remove('cogida'); };
            });
            // Los dos observadores se van con la hoja: nadie más los guarda.
            new ResizeObserver(pedir).observe(el);
            new MutationObserver(pedir).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'style', 'class'] });
            pedir();
            setTimeout(() => b.classList.add('lista'), vtReducido() ? 0 : 240);
        }
        // Al pasar de una hoja a otra, el alto va del que tenía al nuevo en vez de saltar.
        function hojaCambiaAlto(hoja, antes) {
            const ahora = hoja?.offsetHeight;
            if (!antes || !ahora || Math.abs(antes - ahora) < 8 || !HOJA_BARRA.matches || vtReducido()) return;
            hoja.animate([{ height: antes + 'px', overflow: 'hidden' }, { height: ahora + 'px', overflow: 'hidden' }], { duration: 240, easing: 'cubic-bezier(.22, 1, .36, 1)' });
        }

        // Secciones de los editores (12-12): en el escritorio, un bloque con su etiqueta (css/apartados/modales.css);
        // en el móvil la envoltura no cuenta (display: contents) y la etiqueta no sale.
        function edSec(titulo, html) {
            return html && html.trim() ? `<div class="ed-sec"><div class="ed-sec-titulo">${titulo}</div>${html}</div>` : '';
        }

        // Hojas (fase 3 del plan de sensación nativa, 05-11): una sola entrada para abrir una capa con su modo y saber
        // cuándo se ha cerrado del todo. Por debajo siguen showModal / ponerModal / modoCapa, con su historial (atrás
        // cierra), su teclado y su arrastre. mode: 'compacta' | 'detalle' | 'editor' (en el móvil) o 'apuntar'.
        // propia: el contenido trae su propio .modal-overlay (va por ponerModal). dismissible: false no cierra al tocar fuera.
        // volver: la hoja se abrió desde otra (un movimiento desde la lista) y cerrarla, como sea, lleva de vuelta a esa.
        let hojaAlCerrar = null, hojaVolver = null;
        function openSheet({ content, mode, propia = false, clase, dismissible = true, onClosed, volver } = {}) {
            if (propia) ponerModal(content); else showModal(content);
            const velo = document.querySelector('#modal-container .modal-overlay');
            const hoja = velo?.querySelector('.modal-sheet');
            if (mode === 'apuntar') hoja?.classList.add('hoja-apuntar');
            else if (mode) modoCapa(mode);
            if (clase) hoja?.classList.add(clase);
            if (!dismissible) velo?.removeAttribute('onclick');
            hojaAlCerrar = onClosed || null;
            hojaVolver = volver || null;
            return hoja;
        }
        function closeSheet() { closeModal(); }

        function showModal(htmlContent) {
            vtCortar();
            vtFichaOrigen = null;
            hojaAlCerrar = hojaVolver = null;
            const container = document.getElementById('modal-container');
            // Con un modal ya en pantalla (o cerrándose porque se pasa de uno
            // a otro), se cambia su contenido sin volver a animarlo: tirarlo y
            // crearlo de nuevo hacía que se cerrara y se abriera otra vez.
            const previo = container.querySelector('.modal-overlay');
            if (previo) {
                delete previo.dataset.cerrando;
                // Lo nuevo vuelve a ser una capa normal (si lo de antes era un editor, cerraba distinto).
                previo.classList.remove('modal-m-compacta', 'modal-m-detalle', 'modal-m-editor');
                previo.setAttribute('onclick', 'if(event.target===this) closeModal()');
                quitarSalidaVelo(previo);
                previo.style.animation = 'none';
                const antes = previo.querySelector('.modal-sheet')?.offsetHeight;
                const hoja = document.createElement('div');
                hoja.className = 'modal-sheet modal-sheet-cambio';
                hoja.innerHTML = htmlContent;
                previo.replaceChildren(hoja);
                prepararModalAccesible(container);
                hojaCambiaAlto(hoja, antes);
                enfocarPrimerCampo(container);
                return;
            }
            modalAbridor = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            medirModal();
            container.innerHTML = `
                <div class="modal-overlay" onclick="if(event.target===this) closeModal()">
                    <div class="modal-sheet">
                        ${htmlContent}
                    </div>
                </div>
            `;
            prepararModalAccesible(container);
            abrirCapa();
            // El modal nace del punto que se pulsó (un botón, un día del
            // calendario...) en vez de aparecer siempre en el centro. Se
            // usan offsetLeft/Top porque no les afecta la escala con la que
            // arranca la animación; abierto con teclado, sale del centro.
            // En el móvil la hoja sube desde abajo: medir el punto obligaba a calcular la página antes del primer fotograma.
            const punto = !ES_TACTIL && innerWidth > 600 && vtPunteroReciente();
            const sheet = container.querySelector('.modal-sheet');
            if (punto && sheet && !vtReducido()) {
                sheet.style.transformOrigin = `${Math.round(punto.x - sheet.offsetLeft)}px ${Math.round(punto.y - sheet.offsetTop)}px`;
                sheet.classList.add('modal-sheet-desde-punto');
            }
            // Deja el cursor listo en el primer campo de escritura del modal,
            // para no tener que coger el ratón antes de poder escribir. Un
            // setTimeout(0) en vez de requestAnimationFrame: el foco tiene
            // que "ganar" a cualquier auto-focus que el propio contenido del
            // modal dispare (algunos modales ya llaman a su focus() propio).
            enfocarPrimerCampo(container);
        }

        // Para los modales que traen su propio overlay (la ficha de un
        // evento, el formulario...): si ya había uno abierto, el nuevo no
        // vuelve a fundir el fondo desde cero, que se veía como un parpadeo.
        function ponerModal(html) {
            vtCortar();
            hojaAlCerrar = hojaVolver = null;
            const container = document.getElementById('modal-container');
            const habia = !!container.querySelector('.modal-overlay');
            if (!habia) { modalAbridor = document.activeElement instanceof HTMLElement ? document.activeElement : null; medirModal(); }
            container.innerHTML = html;
            const overlay = habia && container.querySelector('.modal-overlay');
            if (overlay) {
                quitarSalidaVelo(overlay);
                overlay.style.animation = 'none';
                overlay.querySelector('.modal-sheet')?.classList.add('modal-sheet-cambio');
            }
            prepararModalAccesible(container);
            if (!habia) abrirCapa();
            enfocarPrimerCampo(container);
        }

        // Capas del móvil (PWA): «compacta» (confirmar, elegir), «detalle» (consultar una ficha) o «editor» (un formulario
        // a pantalla completa, con «cancelar.» arriba y la acción principal abajo). En el escritorio no cambian nada.
        // El editor no se cierra tocando fuera, y si se ha escrito algo pregunta antes de descartarlo.
        function modoCapa(modo) {
            const overlay = document.querySelector('#modal-container .modal-overlay');
            if (!overlay) return;
            overlay.classList.remove('modal-m-compacta', 'modal-m-detalle', 'modal-m-editor');
            overlay.classList.add('modal-m-' + modo);
            pintarFranjaModo(modo, overlay.querySelector('.modal-sheet'));
            if (modo !== 'editor' || !mobileStandaloneActive) return;
            overlay.removeAttribute('onclick');
            const hoja = overlay.querySelector('.modal-sheet');
            if (!hoja || hoja.querySelector('.m-editor-barra')) return;
            hoja.insertAdjacentHTML('afterbegin', '<div class="m-editor-barra"><button type="button" class="m-editor-cancelar" onclick="cancelarEditor()">cancelar.</button></div>');
            const sucio = e => { if (e.isTrusted) hoja.dataset.sucio = '1'; };
            hoja.addEventListener('input', sucio);
            hoja.addEventListener('change', sucio);
            // «guardar.» va pegado abajo, encima de los campos. En el iPhone, el toque podía ir al campo de debajo (se abría el
            // teclado de «nota» y había que volver a pulsar) o el teclado al irse movía el botón. Lo que manda es dónde empieza el
            // toque: si empieza sobre el botón y el dedo no se mueve, es pulsar el botón.
            let toqueBoton = null;
            hoja.addEventListener('touchstart', e => {
                toqueBoton = null;
                if (e.touches.length !== 1) return;
                const { clientX: x, clientY: y } = e.touches[0];
                const boton = [...hoja.querySelectorAll('.btn-modal-primary')].reverse().find(b => {
                    const r = b.getBoundingClientRect();
                    return !b.disabled && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
                });
                if (boton) toqueBoton = { boton, x, y };
            }, { passive: true });
            hoja.addEventListener('touchmove', e => {
                if (toqueBoton && Math.hypot(e.touches[0].clientX - toqueBoton.x, e.touches[0].clientY - toqueBoton.y) > 10) toqueBoton = null;
            }, { passive: true });
            hoja.addEventListener('touchend', e => {
                if (!toqueBoton) return;
                const { boton } = toqueBoton;
                toqueBoton = null;
                if (!e.cancelable) return;
                e.preventDefault();
                boton.click();
            });
        }
        function cancelarEditor() {
            const hoja = document.querySelector('#modal-container .modal-sheet');
            if (hoja?.dataset.sucio && !confirm('¿Descartar los cambios?')) return;
            closeModal();
        }

        // Arrastrar la hoja hacia abajo desde su parte de arriba la cierra, como una hoja nativa: sigue al dedo y, al soltar,
        // baja desde donde esté o vuelve a su sitio. Solo con la hoja arriba del todo, para no pelear con su scroll, y nunca
        // en un editor, que se cierra con «cancelar.» para no perder lo escrito.
        let arrastreHoja = null;
        const modalContenedor = document.getElementById('modal-container');
        modalContenedor?.addEventListener('touchstart', e => {
            arrastreHoja = null;
            const hoja = e.target.closest?.('.modal-sheet');
            if (!hoja || !capaSinInert() || e.touches.length !== 1 || hoja.scrollTop > 0 || e.target.closest('input, textarea, select')) return;
            const velo = hoja.parentElement;
            if (velo.dataset.cerrando || velo.classList.contains('modal-m-editor') || hoja.getAnimations().some(a => a.playState === 'running')) return;
            const r = hoja.getBoundingClientRect(), y = e.touches[0].clientY;
            if (y - r.top > 72) return;
            arrastreHoja = { hoja, y0: y, y, t: e.timeStamp, v: 0, dy: 0, activo: false, alto: r.height, escala: r.height / (hoja.offsetHeight || 1) || 1 };
        }, { passive: true });
        modalContenedor?.addEventListener('touchmove', e => {
            const a = arrastreHoja;
            if (!a) return;
            const y = e.touches[0].clientY;
            a.dy = y - a.y0;
            // Desde el primer movimiento hacia abajo: si iOS empieza su rebote, ya no deja cancelarlo.
            if (a.dy >= 0 && e.cancelable) e.preventDefault();
            if (!a.activo) {
                if (a.dy < -8) { arrastreHoja = null; return; }
                if (a.dy < 8) return;
                a.activo = true;
                a.hoja.style.animation = 'none';
                a.hoja.style.transition = 'none';
            }
            a.v =(y - a.y) / Math.max(1, e.timeStamp - a.t);
            a.y = y;
            a.t = e.timeStamp;
            a.hoja.style.transform = `translateY(${Math.max(0, a.dy) / a.escala}px)`;
        }, { passive: false });
        const soltarHoja = () => {
            const a = arrastreHoja;
            arrastreHoja = null;
            if (!a?.activo) return;
            if (a.dy > a.alto * 0.28 || a.v > 0.6) { a.hoja.style.removeProperty('transition'); closeModal(); return; }
            a.hoja.style.transition = 'transform .2s var(--ease-out)';
            a.hoja.style.transform = '';
            setTimeout(() => { if (!a.hoja.style.transform) a.hoja.style.removeProperty('transition'); }, 220);
        };
        modalContenedor?.addEventListener('touchend', soltarHoja, { passive: true });
        modalContenedor?.addEventListener('touchcancel', soltarHoja, { passive: true });

        // El + del móvil abre al apoyar el dedo, sin esperar a levantarlo (no está sobre nada que se desplace). El clic de ese
        // mismo toque llega después, con la hoja ya debajo del dedo: se ignora para que no la cierre ni pulse lo que haya ahí.
        let clicDelToque = false;
        function apuntarAlToque(e) {
            if (e.button) return;
            clicDelToque = true;
            const soltar = () => setTimeout(() => { clicDelToque = false; }, 350);
            window.addEventListener('pointerup', soltar, { once: true });
            window.addEventListener('pointercancel', soltar, { once: true });
            openApuntar();
        }
        // Un doble toque en la acción principal de una hoja («guardar.», «apuntar.») creaba dos cosas: el segundo toque
        // que llega antes de 600 ms sobre el mismo botón no hace nada.
        modalContenedor?.addEventListener('click', e => {
            const boton = e.target.closest?.('.btn-modal-primary');
            if (!boton) return;
            const ahora = performance.now();
            if (ahora - (Number(boton.dataset.pulsado) || -1e9) < 600) { e.stopPropagation(); e.preventDefault(); return; }
            boton.dataset.pulsado = String(ahora);
        }, true);
        modalContenedor?.addEventListener('click', e => {
            if (!clicDelToque) return;
            clicDelToque = false;
            e.stopPropagation();
            e.preventDefault();
        }, true);

        // Para lo que puede esperar a que la hoja termine de entrar.
        function trasAbrirModal(fn) {
            const sheet = document.querySelector('#modal-container .modal-sheet');
            let hecho = false;
            const una = () => { if (!hecho) { hecho = true; fn(); } };
            if (!sheet || vtReducido()) { una(); return; }
            // Sin once: la animación de un hijo de la hoja también llega aquí y se llevaba el escuchador.
            sheet.addEventListener('animationend', e => { if (e.target === sheet) una(); });
            setTimeout(una, 400);
        }

        // Si se abre otro modal mientras el velo se aclaraba, el overlay que se reutiliza no puede quedarse transparente.
        function quitarSalidaVelo(overlay) {
            if (!overlay.classList.contains('modal-overlay-saliendo')) return;
            overlay.style.transition = 'none';
            overlay.classList.remove('modal-overlay-saliendo');
            requestAnimationFrame(() => { if (overlay.isConnected) overlay.style.removeProperty('transition'); });
        }

        // Con un modal abierto, lo de detrás no se alcanza con el teclado ni con el lector de pantalla, y el botón atrás
        // (Android, el gesto de la PWA) cierra el modal o el menú en vez de salir de la app.
        let capaEnHistorial = false;
        // Sin viewport-fit=cover (dio problemas en iOS), el velo no llega a la franja de la hora: allí manda theme-color
        // y el fondo de html. Al abrir un modal en la PWA se ponen del color del fondo con el velo encima.
        let fondoTemaCapa = null, veladoPorTema = null;
        function pintarFranjaConCapa(abierta) {
            if (!mobileStandaloneActive || franjaEstable()) return;
            const meta = document.querySelector('meta[name="theme-color"]');
            if (abierta) {
                if (fondoTemaCapa) return;
                fondoTemaCapa = { meta: meta?.content || '', html: document.documentElement.style.backgroundColor };
                // Leer el color obligaba a resolver los estilos justo antes del primer fotograma: se lee una vez por tema.
                const tema = document.body.className;
                if (veladoPorTema?.tema !== tema) {
                    const m = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g);
                    if (!m) return;
                    veladoPorTema = { tema, color: `rgb(${m.slice(0, 3).map(v => Math.round(Number(v) * 0.45)).join(', ')})` };
                }
                const velado = veladoPorTema.color;
                document.documentElement.style.backgroundColor = velado;
                if (meta) meta.content = velado;
            } else if (fondoTemaCapa) {
                document.documentElement.style.backgroundColor = fondoTemaCapa.html;
                if (meta) meta.content = fondoTemaCapa.meta;
                fondoTemaCapa = null;
            }
        }
        // Un editor ocupa toda la pantalla con el fondo del modal: la franja de la hora sigue ese color, no el del velo
        // (quedaba una banda de otro tono arriba). Las hojas que dejan ver el fondo vuelven al velado.
        let editorPorTema = null;
        function pintarFranjaModo(modo, hoja) {
            if (!mobileStandaloneActive || !fondoTemaCapa || !veladoPorTema || franjaEstable()) return;
            let color = veladoPorTema.color;
            if (modo === 'editor' && hoja) {
                const tema = document.body.className;
                if (editorPorTema?.tema !== tema) editorPorTema = { tema, color: getComputedStyle(hoja).backgroundColor };
                if (!/^rgba?\(0, 0, 0, 0\)$|transparent/.test(editorPorTema.color)) color = editorPorTema.color;
            }
            document.documentElement.style.backgroundColor = color;
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta) meta.content = color;
        }
        function abrirCapa() {
            pintarFranjaConCapa(true);
            const raiz = raizInteractiva();
            // inert obliga a recalcular los estilos de toda la app, al abrir y al cerrar: medido, el peor fotograma pasaba de
            // 67 a 150 ms al abrir y de 17 a 117 al cerrar (CPU 4x). En táctil no hay tabulador y el velo ya impide tocar lo
            // de detrás: con aria-hidden basta para el lector de pantalla y no recalcula nada.
            if (raiz) { if (capaSinInert()) raiz.setAttribute('aria-hidden', 'true'); else if (!raiz.inert) raiz.inert = true; }
            anotarCapa();
        }
        // Solo una de las dos está a la vista: marcar también la oculta era recorrer otro árbol entero para nada.
        // Prueba en el iPhone: si no se toca el color de la franja al abrir un modal, ¿desaparece el destello de arriba?
        function franjaEstable() {
            try { return localStorage.getItem('bitacora-franja-estable') === '1'; } catch (_) { return false; }
        }
        function alternarFranjaEstable() {
            try {
                if (franjaEstable()) localStorage.removeItem('bitacora-franja-estable');
                else localStorage.setItem('bitacora-franja-estable', '1');
            } catch (_) { return; }
            showToast(franjaEstable() ? 'Franja estable: encendida.' : 'Franja estable: apagada.');
            repintarTrasModal();
        }
        function capaSinInert() { return mobileStandaloneActive || ES_TACTIL; }
        function raizInteractiva() {
            return document.getElementById(mobileStandaloneActive ? 'mobile-shell' : 'app');
        }
        function anotarCapa() {
            if (capaEnHistorial || mobileSinHistorial) return;
            capaEnHistorial = true;
            mobileEstadoBajoCapa = history.state;
            try { history.pushState({ bitacoraCapa: 1 }, '', location.href); } catch (_) { /* sin historial */ }
        }
        // history.back() no es inmediato: si mientras tanto se navega a otra pantalla, esa entrada se anota al llegar el
        // popstate (si no, el back pendiente se comía la pantalla recién anotada).
        let capaAtrasPendiente = false;
        let vistaTrasAtras = null;
        function soltarCapa() {
            if (!capaEnHistorial) return;
            capaEnHistorial = false;
            try { if (history.state?.bitacoraCapa) { capaAtrasPendiente = true; history.back(); } } catch (_) { /* sin historial */ }
        }
        function cerrarCapa() {
            pintarFranjaConCapa(false);
            const raiz = raizInteractiva();
            if (raiz) { raiz.removeAttribute('aria-hidden'); if (raiz.inert) raiz.inert = false; }
            if (!mobileMenuAbierto) soltarCapa();
        }
        window.addEventListener('popstate', e => {
            if (capaAtrasPendiente) {
                capaAtrasPendiente = false;
                const v = vistaTrasAtras;
                vistaTrasAtras = null;
                if (v) mobileAnotarVista(v);
                return;
            }
            if (capaEnHistorial) {
                capaEnHistorial = false;
                // Atrás (o el gesto del borde de la envoltura) en un editor con cambios pregunta, como «cancelar.»: antes
                // los tiraba sin avisar. Si no se descarta, la capa vuelve a tener su entrada en el historial.
                const hoja = document.querySelector('#modal-container .modal-overlay:not([data-cerrando]) .modal-sheet');
                if (hoja?.dataset.sucio && !confirm('¿Descartar los cambios?')) { anotarCapa(); return; }
                if (modalEnPantalla()) { closeModal(); if (modalEnPantalla()) anotarCapa(); }
                else if (mobileMenuAbierto) toggleMenuMovil();
                return;
            }
            mobileAtrasDelSistema = e.hasUAVisualTransition === true;
            mobileVolverA(e.state);
            mobileAtrasDelSistema = false;
        });

        // Lo que tarda un modal, solo en este dispositivo (window.metricasModal; no se envía a ningún sitio). «preparar»
        // es lo que tardó en construirse antes de llegar aquí (desde el último toque), «pintado» hasta el primer
        // fotograma y «estable» hasta que la hoja termina de entrar. window.tiemposModal sigue con el pintado.
        let ultimoToque = 0;
        document.addEventListener('pointerdown', () => { ultimoToque = performance.now(); }, { capture: true, passive: true });
        function vigilarFotogramas(ms, fin) {
            const pasos = [];
            let antes = performance.now();
            const t0 = antes;
            const paso = ahora => {
                pasos.push(ahora - antes);
                antes = ahora;
                if (ahora - t0 < ms) requestAnimationFrame(paso);
                else fin({ perdidos: pasos.filter(p => p > 25).length, peor: Math.round(Math.max(0, ...pasos)) });
            };
            requestAnimationFrame(paso);
        }
        function openMedidasModales() {
            const filas = (window.metricasModal || []).slice(-12).reverse();
            showModal(`
                <div class="modal-title">medidas de los modales.</div>
                <div class="finance-modal-note">En este dispositivo, desde esta apertura de la app. Tiempos en milisegundos: abrir hasta verse, y peor fotograma y fotogramas perdidos al abrir y al cerrar. Un fotograma perdido es uno de más de 25 ms.</div>
                ${filas.length ? filas.map(m => `<div class="medida-modal"><b>${escapeHtml(m.nombre)}</b><span>abrir ${m.pintado}, peor ${m.peor ?? '?'}, perdidos ${m.perdidos ?? '?'}</span><span>cerrar ${m.cierre ?? '?'}, peor ${m.peorCierre ?? '?'}, perdidos ${m.perdidosCierre ?? '?'}</span></div>`).join('') : '<div class="finance-modal-note">Abre y cierra algunos modales y vuelve aquí.</div>'}
            `);
        }
        function medirModal() {
            const t0 = performance.now();
            const desdeToque = ultimoToque && t0 - ultimoToque < 600 ? ultimoToque : t0;
            requestAnimationFrame(() => requestAnimationFrame(() => {
                const pintado = performance.now();
                (window.tiemposModal ||= []).push(Math.round(pintado - t0));
                if (window.tiemposModal.length > 30) window.tiemposModal.shift();
                const container = document.getElementById('modal-container');
                const nombre = (container.querySelector('.modal-title')?.textContent || '').trim().slice(0, 40) || 'modal';
                const nodos = container.getElementsByTagName('*').length;
                if (devModeActive) vigilarFotogramas(300, r => { const u = window.metricasModal?.at(-1); if (u?.nombre === nombre) Object.assign(u, r); });
                trasAbrirModal(() => {
                    const m = { nombre, preparar: Math.round(t0 - desdeToque), pintado: Math.round(pintado - desdeToque), estable: Math.round(performance.now() - desdeToque), nodos };
                    (window.metricasModal ||= []).push(m);
                    if (window.metricasModal.length > 50) window.metricasModal.shift();
                });
            }));
        }

        // En pantallas táctiles no se enfocan campos: el iPhone los dejaba enfocados sin teclado y después no lo abría.
        // Además, el teclado que salía solo cambiaba la altura de la pantalla mientras la hoja aún subía (tirones). Es la
        // única política de foco: los apartados piden el foco con enfocarSiTeclado y en el móvil el teclado sale al tocar.
        const ES_TACTIL = window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;
        // Con el teclado abierto, lo visible encoge pero la página no: la hoja, pegada abajo, dejaba guardar detrás
        // del teclado. --teclado es lo que tapa; la hoja se levanta eso. Y el campo que se toca se deja a la vista.
        // Mientras sale el teclado llegan muchos eventos: se escribe como mucho una vez por fotograma y solo si cambia.
        if (window.visualViewport) {
            let frameTeclado = 0, ultimoTeclado = -1;
            const ajustarTeclado = () => {
                if (frameTeclado) return;
                frameTeclado = requestAnimationFrame(() => {
                    frameTeclado = 0;
                    // Ampliado con los dedos (en el navegador se puede), lo visible también encoge: eso no es el teclado.
                    const zoom = visualViewport.scale || 1;
                    const tapa = Math.max(0, innerHeight - visualViewport.height * zoom - (zoom > 1.01 ? 0 : visualViewport.offsetTop));
                    const px = tapa > 80 ? Math.round(tapa) : 0;
                    if (px === ultimoTeclado) return;
                    ultimoTeclado = px;
                    // En el contenedor, no en la raíz: una variable en la raíz invalida los estilos de toda la página.
                    document.getElementById('modal-container')?.style.setProperty('--teclado', px + 'px');
                });
            };
            visualViewport.addEventListener('resize', ajustarTeclado, { passive: true });
            visualViewport.addEventListener('scroll', ajustarTeclado, { passive: true });
        }
        // Antes se desplazaba siempre 350 ms después (un segundo salto cuando el teclado ya había colocado el campo):
        // ahora solo si, cuando el teclado ha terminado de moverse, el campo sigue tapado.
        function asegurarCampoVisible(campo) {
            if (!campo.isConnected) return;
            const vv = window.visualViewport, r = campo.getBoundingClientRect();
            const arriba = vv?.offsetTop || 0, abajo = arriba + (vv?.height || innerHeight);
            if (r.top < arriba + 12 || r.bottom > abajo - 12) campo.scrollIntoView({ block: 'nearest' });
        }
        document.addEventListener('focusin', e => {
            const campo = e.target;
            if (!ES_TACTIL || !campo.matches?.('input, textarea') || !campo.closest('.modal-sheet')) return;
            const vv = window.visualViewport;
            if (vv && 'onscrollend' in vv) vv.addEventListener('scrollend', () => asegurarCampoVisible(campo), { once: true });
            setTimeout(() => requestAnimationFrame(() => asegurarCampoVisible(campo)), 400);
        });
        function enfocarSiTeclado(buscar) {
            if (ES_TACTIL) return;
            setTimeout(() => buscar()?.focus({ preventScroll: true }), 0);
        }
        function enfocarPrimerCampo(container) {
            setTimeout(() => {
                const sheet = container.querySelector('.modal-sheet');
                const field = !ES_TACTIL && sheet?.querySelector(
                    'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]):not([type=range]):not([type=date]):not([type=time]):not([type=month]):not([disabled]):not([readonly]), textarea:not([disabled])'
                );
                if (!sheet || sheet.contains(document.activeElement)) return;
                // Solo se entra en un campo si la hoja es para escribir. En una de consulta (o si el campo queda abajo o en un
                // plegable) el foco va a la propia hoja: antes salía marcado un botón o el primer ajuste nada más abrir.
                const escribir = field && !field.closest('.inv-ficha, details:not([open])') && field.getBoundingClientRect().top - sheet.getBoundingClientRect().top < 340;
                if (!escribir) sheet.tabIndex = -1;
                (escribir ? field : sheet).focus({ preventScroll: true });
                if (escribir && field.tagName === 'INPUT' && (field.type === 'text' || field.type === '')) field.select?.();
            }, 0);
        }

        document.addEventListener('keydown', e => {
            const sheet = document.querySelector('#modal-container .modal-overlay:not([data-cerrando]) .modal-sheet');
            if (!sheet) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                if (sheet.dataset.sucio && !confirm('¿Descartar los cambios?')) return;
                closeModal();
            } else if (e.key === 'Tab') {
                const enfocables = [...sheet.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]):not([type=hidden]), textarea:not([disabled]), select:not([disabled]):not(.selector-nativo), [tabindex]:not([tabindex="-1"])')].filter(el => el.offsetParent || el === document.activeElement);
                if (!enfocables.length) return;
                const primero = enfocables[0], ultimo = enfocables[enfocables.length - 1];
                if (!sheet.contains(document.activeElement)) { e.preventDefault(); primero.focus(); }
                else if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
                else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
            }
        });

        // ============================================================
        //  PASSWORD ACCESS SYSTEM (para Vault) - CORREGIDO
        // ============================================================

        async function requestPasswordAccess(type, onSuccess) {
            try {
                const storedHash = await getSecret(type);
                
                if (!storedHash) {
                    // No hay contraseña guardada → crear por primera vez
                    window._passwordSuccessCallback = onSuccess;
                    window._passwordType = type;
                    
                    showModal(`
                        <div class="modal-title" style="color:var(--vault-accent)">
                            Configurar acceso a Vault
                        </div>
                        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">
                            Establece una contraseña para proteger Vault.
                        </div>
                        <div class="form-row">
                            <label class="modal-label">Nueva contraseña</label>
                            <input type="password" id="pw-new" class="modal-input" placeholder="Mínimo 6 caracteres" onkeydown="if(event.key==='Enter')createPassword('${type}')">
                        </div>
                        <div class="form-row">
                            <label class="modal-label">Repetir contraseña</label>
                            <input type="password" id="pw-new2" class="modal-input" placeholder="Repite la contraseña" onkeydown="if(event.key==='Enter')createPassword('${type}')">
                        </div>
                        <div id="pw-create-error" style="color:var(--c-dc2626);font-size:12px;margin-bottom:8px;min-height:16px"></div>
                        <button class="btn-modal-primary" onclick="createPassword('${type}')" style="background:var(--vault-accent)">
                            🔐 Crear contraseña
                        </button>
                    `);
                    return;
                }

                // Ya hay contraseña guardada → verificar acceso
                window._passwordSuccessCallback = onSuccess;
                window._passwordType = type;

                showModal(`
                    <div class="modal-title" style="color:var(--vault-accent)">
                        Acceso a Vault
                    </div>
                    <div style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">
                        Introduce tu contraseña para acceder.
                    </div>
                    <div class="form-row">
                        <label class="modal-label">Contraseña</label>
                        <input type="password" id="pw-input" class="modal-input" placeholder="Tu contraseña" onkeydown="if(event.key==='Enter')verifyPassword('${type}')">
                    </div>
                    <div id="pw-error" style="color:var(--c-dc2626);font-size:12px;margin-bottom:8px;min-height:16px"></div>
                    <button class="btn-modal-primary" onclick="verifyPassword('${type}')" style="background:var(--vault-accent)">
                        Verificar
                    </button>
                `);

                // Enfocar el input después de renderizar
                setTimeout(() => {
                    const input = document.getElementById('pw-input');
                    if (input) input.focus();
                }, 100);
                
            } catch (e) {
                console.error('Error al acceder a la contraseña:', e);
                showToast('Error de conexión, intenta de nuevo', true);
            }
        }

        async function createPassword(type) {
            const pw1 = document.getElementById('pw-new').value;
            const pw2 = document.getElementById('pw-new2').value;
            const errorEl = document.getElementById('pw-create-error');
            
            if (!pw1 || pw1.length < 6) {
                errorEl.textContent = '❌ La contraseña debe tener al menos 6 caracteres';
                return;
            }
            if (pw1 !== pw2) {
                errorEl.textContent = '❌ Las contraseñas no coinciden';
                return;
            }
            
            try {
                const hash = await hashPassword(pw1);
                await setSecret(type, hash);
                closeModal();
                if (window._passwordSuccessCallback) {
                    window._passwordSuccessCallback();
                }
                showToast('🔑 Contraseña creada correctamente');
            } catch (e) {
                console.error('Error al crear contraseña:', e);
                errorEl.textContent = 'Error al guardar la contraseña. Intenta de nuevo.';
            }
        }

        async function verifyPassword(type) {
            const input = document.getElementById('pw-input');
            if (!input) return;
            const password = input.value;
            const errorEl = document.getElementById('pw-error');
            
            if (!password) {
                errorEl.textContent = 'Introduce tu contraseña';
                return;
            }
            
            try {
                const storedHash = await getSecret(type);
                if (!storedHash) {
                    errorEl.textContent = 'No hay contraseña guardada. Contacta con el administrador.';
                    return;
                }
                
                if (await comprobarClave(password, storedHash)) {
                    if (!storedHash.startsWith('pbkdf2$')) setSecret(type, await hashPassword(password)).catch(e => console.error(e));
                    closeModal();
                    if (window._passwordSuccessCallback) {
                        window._passwordSuccessCallback();
                    }
                } else {
                    errorEl.textContent = '❌ Contraseña incorrecta';
                }
            } catch (e) {
                console.error('Error al verificar contraseña:', e);
                errorEl.textContent = 'Error de conexión, intenta de nuevo';
            }
        }

        // ============================================================
        //  DESARROLLADOR - CREAR CONTRASEÑA GLOBAL
        // ============================================================

        async function createDevPassword() {
            showModal(`
                <div class="modal-title" style="color:var(--accent-purple)">⚙ Configurar Modo Desarrollador</div>
                <div style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">
                    Esta es la contraseña global que se usará para activar el Modo Desarrollador.
                    <br><strong>Guárdala bien</strong>: no hay forma de recuperarla si la pierdes.
                </div>
                <div class="form-row">
                    <label class="modal-label">Nueva contraseña</label>
                    <input type="password" id="dev-pw-new" class="modal-input" placeholder="Mínimo 6 caracteres" onkeydown="if(event.key==='Enter')confirmCreateDevPassword()">
                </div>
                <div class="form-row">
                    <label class="modal-label">Repetir contraseña</label>
                    <input type="password" id="dev-pw-new2" class="modal-input" placeholder="Repite la contraseña" onkeydown="if(event.key==='Enter')confirmCreateDevPassword()">
                </div>
                <div id="dev-pw-create-error" style="color:var(--c-dc2626);font-size:12px;margin-bottom:8px;min-height:16px"></div>
                <button class="btn-modal-primary" onclick="confirmCreateDevPassword()" style="background:var(--accent-purple)">
                    🔐 Establecer contraseña
                </button>
            `);
        }

        async function confirmCreateDevPassword() {
            const pw1 = document.getElementById('dev-pw-new').value;
            const pw2 = document.getElementById('dev-pw-new2').value;
            const errorEl = document.getElementById('dev-pw-create-error');

            if (!pw1 || pw1.length < 6) {
                errorEl.textContent = '❌ La contraseña debe tener al menos 6 caracteres';
                return;
            }
            if (pw1 !== pw2) {
                errorEl.textContent = '❌ Las contraseñas no coinciden';
                return;
            }

            try {
                const hash = await hashPassword(pw1);
                await setGlobalDevPasswordHash(hash);
                closeModal();
                devModeActive = true;
                document.body.classList.add('dev-mode');
                try { localStorage.setItem('bitacora-uso-no-contar', '1'); } catch (e) {}
                marcarCuentaDesarrollador(true);
                render();
                showCenteredMessage('Modo desarrollador activado');
            } catch (e) {
                console.error('Error al guardar la contraseña global:', e);
                errorEl.textContent = 'Error al guardar la contraseña. Asegúrate de que la tabla global_settings existe en Supabase.';
            }
        }

        // ============================================================
        //  MODE DEVELOPER GLOBAL - CONTRASEÑA EN SUPABASE - CORREGIDO
        // ============================================================
        async function marcarCuentaDesarrollador(si) {
            cuentaDesarrollador = si;
            try { await sb.auth.updateUser({ data: { desarrollador: si } }); } catch (e) { console.error(e); }
        }

        async function toggleDeveloperMode() {
            if (devModeActive) {
                // Desactivar (también en la cuenta: para volver hará falta la contraseña otra vez)
                devModeActive = false;
                document.body.classList.remove('dev-mode');
                marcarCuentaDesarrollador(false);
                render();
                showToast('Modo desarrollador desactivado');
                return;
            }

            try {
                const storedHash = await getGlobalDevPasswordHash();

                if (!storedHash) {
                    // No hay contraseña global → ofrecer crearla
                    createDevPassword();
                    return;
                }

                // Pedir la contraseña
                showModal(`
                    <div class="modal-title" style="color:var(--accent-purple)">⚙ Modo Desarrollador</div>
                    <div style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">Introduce la contraseña global del Modo Desarrollador para activarlo.</div>
                    <div class="form-row">
                        <label class="modal-label">Contraseña</label>
                        <input type="password" id="pw-dev-input" class="modal-input" placeholder="Contraseña global" onkeydown="if(event.key==='Enter')verifyDevPassword()">
                    </div>
                    <div id="pw-dev-error" style="color:var(--c-dc2626);font-size:12px;margin-bottom:8px;min-height:16px"></div>
                    <button class="btn-modal-primary" onclick="verifyDevPassword()" style="background:var(--accent-purple)">🔓 Activar</button>
                `);

                setTimeout(() => {
                    const input = document.getElementById('pw-dev-input');
                    if (input) input.focus();
                }, 100);

            } catch (e) {
                console.error('Error al obtener la contraseña global:', e);
                showToast('Error al conectar con el servidor. Asegúrate de que la tabla global_settings existe.', true);
            }
        }

        async function verifyDevPassword() {
            const input = document.getElementById('pw-dev-input').value;
            const errorEl = document.getElementById('pw-dev-error');

            if (!input) {
                errorEl.textContent = 'Introduce la contraseña';
                return;
            }

            try {
                const storedHash = await getGlobalDevPasswordHash();
                if (!storedHash) {
                    errorEl.textContent = 'No hay contraseña global configurada';
                    return;
                }

                if (!(await comprobarClave(input, storedHash))) {
                    errorEl.textContent = '❌ Contraseña incorrecta';
                    return;
                }

                closeModal();
                devModeActive = true;
                document.body.classList.add('dev-mode');
                try { localStorage.setItem('bitacora-uso-no-contar', '1'); } catch (e) {}
                marcarCuentaDesarrollador(true);
                render();
                showCenteredMessage('Modo desarrollador activado');
            } catch (e) {
                console.error('Error verificando contraseña:', e);
                errorEl.textContent = 'Error de conexión, intenta de nuevo';
            }
        }

        // ============================================================
        //  PROMPTS (Punto 5)
        // ============================================================
        function openNewPrompt() {
            window._editPromptId = null;
            showModal(renderPromptModalContent());
        }

        function openPromptDetail(id) {
            window._editPromptId = id;
            showModal(renderPromptModalContent());
        }

        function renderPromptModalContent() {
            const p = window._editPromptId ? prompts.find(x => x.id === window._editPromptId) : null;
            const title = p ? p.title : '';
            const content = p ? p.content : '';

            return `
                <div class="modal-title" style="font-family:'JetBrains Mono',monospace;color:var(--accent-purple)">&gt; ${p ? 'Editar prompt' : 'Nuevo prompt'}</div>
                <div class="modal-label">Título</div>
                <input id="prompt-title-input" class="modal-input console-font" value="${escapeHtml(title)}" placeholder="Nombre del prompt...">
                <div class="modal-label">Contenido</div>
                <textarea id="prompt-content-input" class="modal-input console-font console-textarea" rows="8" placeholder="Escribe tu prompt aquí...">${escapeHtml(content)}</textarea>
                <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
                    <button class="btn-modal-primary" style="width:auto;background:var(--accent-purple)" onclick="savePrompt()">💾 Guardar</button>
                    <button class="btn-secondary" style="width:auto" onclick="copyPromptToClipboard()">📋 Copiar</button>
                    ${p ? `<button class="btn-secondary" style="width:auto;color:var(--c-dc2626)" onclick="deletePrompt('${p.id}')">🗑 Eliminar</button>` : ''}
                </div>
            `;
        }

        async function savePrompt() {
            const title = document.getElementById('prompt-title-input').value.trim();
            const content = document.getElementById('prompt-content-input').value;
            if (!title) { showToast('Escribe un título', true); return; }

            if (window._editPromptId) {
                const p = prompts.find(x => x.id === window._editPromptId);
                if (p) {
                    p.title = title;
                    p.content = content;
                    p.updatedAt = new Date().toISOString();
                }
            } else {
                prompts.push({ id: 'prompt_' + Date.now(), title, content, updatedAt: new Date().toISOString() });
            }
            closeModal();
            render();
            try { await saveData();
                showToast('Prompt guardado'); } catch (e) { console.error(e);
                showToast('No se pudo guardar en la nube', true); }
        }

        async function deletePrompt(id) {
            prompts = prompts.filter(p => p.id !== id);
            closeModal();
            render();
            try { await saveData(); } catch (e) { console.error(e);
                showToast('No se pudo guardar en la nube', true); }
        }

        function copyPromptToClipboard() {
            const content = document.getElementById('prompt-content-input').value;
            navigator.clipboard.writeText(content)
                .then(() => showToast('📋 Copiado al portapapeles'))
                .catch(() => showToast('No se pudo copiar', true));
        }
