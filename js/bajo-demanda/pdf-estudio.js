        // ============================================================
        //  VISOR DE PDF (pdf.js bajo demanda)
        //  Inspirado funcionalmente en Cota PDF (licencia MIT).
        //  Miniaturas laterales, zoom, salto de página y búsqueda de texto.
        // ============================================================
        let pdfEstudio = null;

        async function asegurarPdfJs() {
            if (typeof pdfjsLib === 'undefined') {
                await cargarScript(PDFJS_URL);
            }
            if (typeof pdfjsLib === 'undefined') throw new Error('No se pudo cargar pdf.js');
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }

        async function openPdfViewer(name, opts = {}) {
            const nombreVisible = String(name || 'documento.pdf').replace(/^\d{10,}_/, '');
            showModal(`
                <div class="pdf-studio" id="pdf-studio">
                    <div class="pdf-studio-cab">
                        <div class="pdf-studio-titulo" title="${escapeHtml(nombreVisible)}">${escapeHtml(nombreVisible)}</div>
                        <div class="pdf-studio-controles">
                            <button type="button" class="pdf-btn" onclick="pdfEstudioCambiarPagina(-1)" title="Página anterior">anterior.</button>
                            <label class="pdf-pag-ir">
                                <input type="number" id="pdf-pag-num" min="1" value="1" onchange="pdfEstudioIrPagina(this.value)" aria-label="Número de página">
                                <span id="pdf-pag-total">de 1</span>
                            </label>
                            <button type="button" class="pdf-btn" onclick="pdfEstudioCambiarPagina(1)" title="Página siguiente">siguiente.</button>
                            <span class="pdf-sep" aria-hidden="true"></span>
                            <button type="button" class="pdf-btn pdf-con-dedos" onclick="pdfEstudioZoom(-0.2)" aria-label="Alejar">menos.</button>
                            <span class="pdf-zoom-txt pdf-con-dedos" id="pdf-zoom-txt">100 %</span>
                            <button type="button" class="pdf-btn pdf-con-dedos" onclick="pdfEstudioZoom(0.2)" aria-label="Acercar">más.</button>
                            <button type="button" class="pdf-btn pdf-con-dedos" onclick="pdfEstudioAjustar()">ajustar.</button>
                            <span class="pdf-sep" aria-hidden="true"></span>
                            <div class="pdf-buscar-wrap">
                                <input type="search" id="pdf-buscar-input" class="modal-input pdf-buscar-input" placeholder="buscar texto..." oninput="pdfEstudioBuscar(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();pdfEstudioSiguienteCoincidencia(1);}">
                                <span class="pdf-buscar-cuenta" id="pdf-buscar-cuenta"></span>
                                <button type="button" class="pdf-btn" id="pdf-buscar-sig" style="display:none" onclick="pdfEstudioSiguienteCoincidencia(1)">sig.</button>
                            </div>
                        </div>
                        <div class="pdf-studio-der">
                            <button type="button" class="pdf-btn" id="pdf-btn-anotar" onclick="pdfEstudioAlternarAnotar()">anotar.</button>
                            <button type="button" class="pdf-btn" id="pdf-btn-editar" onclick="pdfEstudioAlternarEdicion()">editar.</button>
                            ${opts.bytes ? '' : `<button type="button" class="pdf-btn" onclick="downloadDocument('${jsAttr(name)}')">descargar.</button>`}
                            <button type="button" class="pdf-btn" onclick="cerrarPdfEstudio()">cerrar.</button>
                        </div>
                    </div>
                    <div class="pdf-studio-barra-edicion" id="pdf-barra-anotar" style="display:none">
                        <button type="button" class="pdf-btn activo" id="pdf-tool-resaltar" onclick="pdfAnotarModo('resaltar')">resaltar.</button>
                        <button type="button" class="pdf-btn" id="pdf-tool-lapiz" onclick="pdfAnotarModo('lapiz')">lápiz.</button>
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfAnotarDeshacer()">deshacer.</button>
                        <button type="button" class="pdf-btn" onclick="pdfAnotarLimpiarPagina()">limpiar pág.</button>
                        <span class="pdf-edicion-guardar">
                            <button type="button" class="pdf-btn" onclick="pdfAnotarGuardar()">guardar notas.</button>
                            <button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfAnotarExportar()">exportar con anotaciones.</button>
                        </span>
                    </div>
                    <div class="pdf-studio-barra-edicion" id="pdf-barra-edicion" style="display:none">
                        <button type="button" class="pdf-btn" onclick="pdfEditarMover(-1)">subir pág.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarMover(1)">bajar pág.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarGirar()">girar 90.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarBorrarPagina()">borrar pág.</button>
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfEditarExtraer()">extraer.</button>
                        <button type="button" class="pdf-btn" onclick="document.getElementById('pdf-unir-input').click()">unir pdf.</button>
                        <input type="file" id="pdf-unir-input" accept="application/pdf" style="display:none" onchange="pdfEditarUnir(event)">
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfEditarTexto()">añadir texto.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarAbrirFirma()">firmar.</button>
                        <span class="pdf-edicion-guardar" id="pdf-edicion-guardar" style="display:none">
                            <button type="button" class="pdf-btn" onclick="pdfEditarGuardar(false)">guardar copia.</button>
                            ${opts.bytes ? '' : `<button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfEditarGuardar(true)">sustituir original.</button>`}
                        </span>
                    </div>
                    <div class="pdf-firma-panel" id="pdf-firma-panel" style="display:none">
                        <div class="pdf-firma-cab">
                            <span>dibuja tu firma.</span>
                            <div class="pdf-studio-der">
                                <button type="button" class="pdf-btn" onclick="pdfFirmaLimpiar()">borrar.</button>
                                <button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfFirmaEstampar()">poner en esta página.</button>
                                <button type="button" class="pdf-btn" onclick="pdfFirmaCerrar()">cancelar.</button>
                            </div>
                        </div>
                        <canvas id="pdf-firma-canvas" width="420" height="140"></canvas>
                    </div>
                    <div class="pdf-studio-cuerpo">
                        <div class="pdf-seleccion" id="pdf-seleccion" hidden><button type="button" class="pdf-btn pdf-btn-principal" onpointerdown="event.preventDefault()" onclick="pdfHacerTarjeta()">hacer tarjeta de repaso.</button></div>
                        <aside class="pdf-studio-thumbs" id="pdf-studio-thumbs" aria-label="Miniaturas de páginas"></aside>
                        <div class="pdf-studio-stage" id="pdf-studio-stage">
                            <div class="pdf-studio-cargando" id="pdf-studio-estado">cargando documento...</div>
                            <div class="pdf-canvas-wrap" id="pdf-canvas-wrap" style="display:none">
                                <div class="pdf-hoja" id="pdf-hoja"></div>
                                <div class="pdf-texto-capa" id="pdf-texto-capa"></div>
                                <canvas id="pdf-anotar-canvas" class="pdf-anotar-canvas"></canvas>
                                <div class="pdf-buscar-capa" id="pdf-buscar-capa" aria-hidden="true"></div>
                            </div>
                        </div>
                    </div>
                </div>
            `);
            document.querySelector('#modal-container .modal-sheet')?.classList.add('modal-sheet-pdf');
            try {
                await asegurarPdfJs();
                let bytes = opts.bytes;
                if (!bytes) {
                    const { data: { user } } = await sb.auth.getUser();
                    if (!user) throw new Error('Sesión no iniciada');
                    const { data, error } = await sb.storage.from('documents').download(`${user.id}/${name}`);
                    if (error) throw error;
                    bytes = new Uint8Array(await data.arrayBuffer());
                } else if (!(bytes instanceof Uint8Array)) {
                    bytes = new Uint8Array(bytes);
                }
                const copia = new Uint8Array(bytes);
                const pdfDoc = await pdfjsLib.getDocument({ data: copia, isEvalSupported: false }).promise;
                pdfEstudio = {
                    name,
                    nombreVisible,
                    bytes,
                    pdfDoc,
                    pagina: 1,
                    total: pdfDoc.numPages,
                    escala: 1.15,
                    textos: {},
                    coincidencias: [],
                    indiceCoincidencia: -1,
                    query: '',
                    anotando: false,
                    modoAnotar: 'resaltar',
                    anotaciones: {},
                    listas: new Map(),
                    pase: 0,
                    onKey: (ev) => {
                        if (!document.getElementById('pdf-studio')) return;
                        if (ev.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
                        if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); pdfEstudioCambiarPagina(1); }
                        else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); pdfEstudioCambiarPagina(-1); }
                        else if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); pdfEstudioZoom(0.2); }
                        else if (ev.key === '-') { ev.preventDefault(); pdfEstudioZoom(-0.2); }
                    }
                };
                window.addEventListener('keydown', pdfEstudio.onKey);
                const est = document.getElementById('pdf-studio-estado');
                const wrap = document.getElementById('pdf-canvas-wrap');
                if (est) est.style.display = 'none';
                if (wrap) wrap.style.display = 'inline-block';
                pdfEstudioActualizarCab();
                await pdfAnotarCargar();
                if (!pdfEstudio) return;
                pdfGestos();
                pdfEstudio.escala = Math.min(1.15, await pdfEscalaAncho(1));
                const guardada = opts.pagina || pdfPaginaGuardada(name);
                await pdfEstudioPintarPagina(guardada);
                if (guardada > 1 && !opts.pagina && pdfEstudio) showToast(`Sigues en la página ${pdfEstudio.pagina}.`);
                pdfEstudioPintarMiniaturas();
            } catch (e) {
                console.error('Error abriendo PDF:', e);
                const est = document.getElementById('pdf-studio-estado');
                if (est) est.textContent = 'no se pudo abrir el pdf: ' + (e?.message || 'error desconocido');
            }
        }

        function cerrarPdfEstudio() {
            if (pdfEstudio?.onKey) window.removeEventListener('keydown', pdfEstudio.onKey);
            document.removeEventListener('selectionchange', pdfAlSeleccionar);
            clearTimeout(pdfSeleccionTimer);
            pdfSoltarListas();
            if (pdfEstudio?.pdfDoc) { try { pdfEstudio.pdfDoc.destroy(); } catch (_) {} }
            pdfEstudio = null;
            closeModal();
        }

        function pdfEstudioActualizarCab() {
            if (!pdfEstudio) return;
            const inp = document.getElementById('pdf-pag-num');
            const tot = document.getElementById('pdf-pag-total');
            const zt = document.getElementById('pdf-zoom-txt');
            if (inp) { inp.max = String(pdfEstudio.total); inp.value = String(pdfEstudio.pagina); }
            if (tot) tot.textContent = `de ${pdfEstudio.total}`;
            if (zt) zt.textContent = `${Math.round(pdfEstudio.escala * 100)} %`;
            document.querySelectorAll('.pdf-thumb-item').forEach(el => {
                el.classList.toggle('activo', Number(el.dataset.pag) === pdfEstudio.pagina);
            });
        }

        // iOS deja en blanco un lienzo de más de 16,7 millones de píxeles y se queda sin memoria antes: con un tope, a mucho
        // zoom la página pierde algo de nitidez en vez de desaparecer.
        const PDF_MAX_PIXELES = 5_000_000, PDF_ZOOM_MIN = 0.3, PDF_ZOOM_MAX = 4;
        const pdfAcotarEscala = v => Math.max(PDF_ZOOM_MIN, Math.min(PDF_ZOOM_MAX, v));
        function pdfDensidad(ancho, alto, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
            return Math.min(dpr, Math.sqrt(PDF_MAX_PIXELES / Math.max(1, ancho * alto)));
        }

        // Una página ya pintada en su propio lienzo. Se guardan tres: la que se ve, la siguiente y la anterior.
        function pdfPaginaLista(p, escala) {
            const e = pdfEstudio, clave = `${p}@${escala}`;
            if (e.listas.has(clave)) return e.listas.get(clave);
            const doc = e.pdfDoc;
            const promesa = (async () => {
                const page = await doc.getPage(p);
                const vp = page.getViewport({ scale: escala });
                const d = pdfDensidad(vp.width, vp.height);
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.floor(vp.width * d));
                canvas.height = Math.max(1, Math.floor(vp.height * d));
                canvas.style.width = Math.round(vp.width) + 'px';
                canvas.style.height = Math.round(vp.height) + 'px';
                await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, transform: d === 1 ? null : [d, 0, 0, d, 0, 0] }).promise;
                return { page, vp, canvas };
            })();
            e.listas.set(clave, promesa);
            promesa.catch(() => e.listas.delete(clave));
            return promesa;
        }
        function pdfSoltarListas(menos = []) {
            for (const [clave, promesa] of pdfEstudio?.listas || []) {
                if (menos.includes(clave)) continue;
                pdfEstudio.listas.delete(clave);
                // Safari no devuelve la memoria de un lienzo suelto hasta mucho después: a cero, la suelta ya.
                promesa.then(l => { if (!l.canvas.isConnected) l.canvas.width = l.canvas.height = 0; }, () => {});
            }
        }

        // La página de antes se queda a la vista hasta que la nueva está entera: así no parpadea en blanco.
        async function pdfEstudioPintarPagina(num) {
            if (!pdfEstudio) return;
            const e = pdfEstudio;
            const p = Math.max(1, Math.min(e.total, Math.round(Number(num)) || 1));
            const cambia = p !== e.pintada;
            e.pagina = p;
            const pase = ++e.pase, escala = e.escala;
            pdfEstudioActualizarCab();
            pdfRecordarPagina(e.name, p, e.total);
            let lista;
            try { lista = await pdfPaginaLista(p, escala); }
            catch (err) {
                if (pdfEstudio !== e || pase !== e.pase) return;
                throw err;
            }
            const hoja = document.getElementById('pdf-hoja');
            if (pdfEstudio !== e || pase !== e.pase || !hoja) return;
            hoja.replaceChildren(lista.canvas);
            e.pintada = p;
            if (cambia) { const st = document.getElementById('pdf-studio-stage'); if (st) st.scrollTop = 0; }
            pdfEstudioPintarResaltadoBusqueda(lista.page, lista.vp);
            pdfAnotarSincronizarCanvas(lista.vp);
            pdfPintarTexto(lista.page, lista.vp, pase);
            const vecinas = [p + 1, p - 1].filter(x => x >= 1 && x <= e.total);
            pdfSoltarListas([p, ...vecinas].map(x => `${x}@${escala}`));
            (async () => {
                for (const v of vecinas) {
                    if (pdfEstudio !== e || pase !== e.pase) return;
                    try { await pdfPaginaLista(v, escala); } catch (_) { return; }
                }
            })();
        }

        // Dónde se quedó la lectura, en este dispositivo.
        const PDF_PAGINAS_CLAVE = 'bitacora-pdf-paginas';
        function pdfPaginasLeidas() {
            try { return JSON.parse(localStorage.getItem(PDF_PAGINAS_CLAVE) || '{}') || {}; } catch (_) { return {}; }
        }
        const pdfPaginaGuardada = name => Number(pdfPaginasLeidas()[name]?.p) || 1;
        function pdfRecordarPagina(name, p, total) {
            if (!name) return;
            const m = pdfPaginasLeidas();
            if (p > 1 && p < total) m[name] = { p, t: Date.now() }; else delete m[name];
            const viejas = Object.keys(m).sort((a, b) => m[b].t - m[a].t).slice(60);
            viejas.forEach(k => delete m[k]);
            try { localStorage.setItem(PDF_PAGINAS_CLAVE, JSON.stringify(m)); } catch (_) {}
        }

        // El texto de la página, transparente y encima del dibujo, para poder seleccionarlo.
        async function pdfPintarTexto(page, vp, pase) {
            const capa = document.getElementById('pdf-texto-capa');
            if (!capa || !pdfjsLib.renderTextLayer) return;
            pdfOcultarSeleccion();
            const nueva = document.createElement('div');
            nueva.className = 'pdf-texto-capa';
            nueva.id = 'pdf-texto-capa';
            nueva.style.setProperty('--scale-factor', vp.scale);
            nueva.style.width = Math.round(vp.width) + 'px';
            nueva.style.height = Math.round(vp.height) + 'px';
            try {
                await pdfjsLib.renderTextLayer({ textContentSource: await page.getTextContent(), container: nueva, viewport: vp }).promise;
            } catch (_) { return; }
            if (pdfEstudio?.pase === pase) document.getElementById('pdf-texto-capa')?.replaceWith(nueva);
        }

        // ---- gestos: pellizco y doble toque sobre el punto que se señala, y deslizar para pasar página ----
        async function pdfEscalaAncho(p) {
            const stage = document.getElementById('pdf-studio-stage');
            const page = await pdfEstudio.pdfDoc.getPage(p);
            const margen = parseFloat(getComputedStyle(stage).paddingLeft) * 2 + 2;
            return pdfAcotarEscala(Math.floor((stage.clientWidth - margen) / page.getViewport({ scale: 1 }).width * 100) / 100);
        }
        const pdfZoomCss = el => el.getBoundingClientRect().width / el.offsetWidth || 1;
        async function pdfZoomEn(nueva, x, y) {
            const stage = document.getElementById('pdf-studio-stage'), hoja = document.getElementById('pdf-canvas-wrap');
            if (!stage || !hoja || !pdfEstudio) return;
            const antes = hoja.getBoundingClientRect();
            // El punto señalado, en tanto por uno de la hoja: es lo que no se tiene que mover.
            const fx = (x - antes.left) / antes.width, fy = (y - antes.top) / antes.height;
            pdfEstudio.escala = pdfAcotarEscala(Math.round(nueva * 100) / 100);
            const pase = pdfEstudio.pase + 1;
            await pdfEstudioPintarPagina(pdfEstudio.pagina);
            if (pdfEstudio?.pase !== pase) return;
            hoja.style.transform = '';
            const h = hoja.getBoundingClientRect();
            // Las hojas del móvil llevan zoom (tamaño de letra): la pantalla y el scroll no miden igual.
            const z = pdfZoomCss(stage);
            stage.scrollLeft += (h.left + fx * h.width - x) / z;
            stage.scrollTop += (h.top + fy * h.height - y) / z;
        }
        function pdfGestos() {
            const stage = document.getElementById('pdf-studio-stage'), hoja = document.getElementById('pdf-canvas-wrap');
            if (!stage || stage.dataset.gestos) return;
            stage.dataset.gestos = '1';
            let pellizco = null, dedo = null, ultimo = null;
            const libre = () => pdfEstudio && !pdfEstudio.anotando;
            const dos = t => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
            const alternar = async (x, y) => {
                const ancho = await pdfEscalaAncho(pdfEstudio.pagina);
                pdfZoomEn(pdfEstudio.escala > ancho * 1.15 ? ancho : ancho * 2.2, x, y);
            };
            stage.addEventListener('touchstart', ev => {
                if (!libre()) return;
                if (ev.touches.length === 2) {
                    ev.preventDefault();
                    const m = dos(ev.touches), h = hoja.getBoundingClientRect(), z = pdfZoomCss(stage);
                    pellizco = { ...m, k: 1 };
                    dedo = null;
                    hoja.style.transformOrigin = `${(m.x - h.left) / z}px ${(m.y - h.top) / z}px`;
                } else if (ev.touches.length === 1) {
                    const t = ev.touches[0];
                    dedo = { x: t.clientX, y: t.clientY, izq: stage.scrollLeft, cuando: ev.timeStamp };
                }
            }, { passive: false });
            stage.addEventListener('touchmove', ev => {
                // Sin esto, el navegador toma el gesto a la derecha por suyo y vuelve atrás: se salía de la app.
                if (dedo && ev.cancelable && ev.touches.length === 1 && stage.scrollWidth <= stage.clientWidth + 4) {
                    const dx = Math.abs(ev.touches[0].clientX - dedo.x), dy = Math.abs(ev.touches[0].clientY - dedo.y);
                    if (dx > 6 && dx > dy) ev.preventDefault();
                }
                if (!pellizco || ev.touches.length !== 2 || !pdfEstudio) return;
                ev.preventDefault();
                pellizco.k = pdfAcotarEscala(pdfEstudio.escala * dos(ev.touches).d / pellizco.d) / pdfEstudio.escala;
                hoja.style.transform = `scale(${pellizco.k})`;
            }, { passive: false });
            const soltar = ev => {
                if (pellizco) {
                    if (ev.touches.length) return;
                    const { k, x, y } = pellizco;
                    pellizco = null;
                    // Se queda como lo ha dejado el dedo hasta que la página nítida está lista (pdfZoomEn quita el transform).
                    if (pdfEstudio && Math.abs(k - 1) > 0.03) pdfZoomEn(pdfEstudio.escala * k, x, y);
                    else hoja.style.transform = '';
                    return;
                }
                if (!dedo || !libre() || ev.type === 'touchcancel') { dedo = null; return; }
                const t = ev.changedTouches[0], dx = t.clientX - dedo.x, dy = t.clientY - dedo.y, de = dedo;
                dedo = null;
                if (String(window.getSelection?.() || '')) return;
                if (Math.hypot(dx, dy) < 12 && ev.timeStamp - de.cuando < 260) {
                    if (ultimo && ev.timeStamp - ultimo.cuando < 320 && Math.hypot(t.clientX - ultimo.x, t.clientY - ultimo.y) < 40) {
                        ev.preventDefault();
                        ultimo = null;
                        alternar(t.clientX, t.clientY);
                    } else ultimo = { x: t.clientX, y: t.clientY, cuando: ev.timeStamp };
                    return;
                }
                ultimo = null;
                // Ampliada, deslizar mueve la hoja: solo pasa página cuando ya cabe entera a lo ancho.
                if (stage.scrollWidth <= stage.clientWidth + 4 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.6 && ev.timeStamp - de.cuando < 700) pdfEstudioCambiarPagina(dx < 0 ? 1 : -1);
            };
            stage.addEventListener('touchend', soltar, { passive: false });
            stage.addEventListener('touchcancel', soltar);
            stage.addEventListener('wheel', ev => {
                if (!(ev.ctrlKey || ev.metaKey) || !pdfEstudio) return;
                ev.preventDefault();
                pdfZoomEn(pdfEstudio.escala * Math.exp(-Math.max(-60, Math.min(60, ev.deltaY)) / 240), ev.clientX, ev.clientY);
            }, { passive: false });
            document.addEventListener('selectionchange', pdfAlSeleccionar);
        }

        // ---- subrayar una frase y hacerla tarjeta de repaso ----
        let pdfSeleccionTimer = 0;
        function pdfAlSeleccionar() {
            clearTimeout(pdfSeleccionTimer);
            pdfSeleccionTimer = setTimeout(() => {
                const sel = window.getSelection?.(), capa = document.getElementById('pdf-texto-capa');
                const texto = String(sel || '').replace(/\s+/g, ' ').trim();
                const barra = document.getElementById('pdf-seleccion');
                if (!barra || !pdfEstudio) return;
                const dentro = texto.length > 2 && capa && sel.anchorNode && capa.contains(sel.anchorNode);
                if (dentro) pdfEstudio.seleccion = texto.slice(0, 1200);
                barra.hidden = !dentro || !apartadoVisible('estudiar');
            }, 180);
        }
        function pdfOcultarSeleccion() {
            const barra = document.getElementById('pdf-seleccion');
            if (barra) barra.hidden = true;
        }
        async function pdfHacerTarjeta() {
            const e = pdfEstudio;
            if (!e?.seleccion) return;
            const texto = e.seleccion, fuente = e.name ? { doc: e.name, pagina: e.pagina } : null;
            try { await cargarBajoDemanda('repaso'); } catch (_) { showToast('No se pudo abrir Repaso. Inténtalo otra vez.', true); return; }
            cerrarPdfEstudio();
            openEstTarjetaDePdf(texto, fuente);
        }

        function pdfEstudioCambiarPagina(delta) {
            if (!pdfEstudio) return;
            pdfEstudioPintarPagina(pdfEstudio.pagina + delta);
        }

        function pdfEstudioIrPagina(val) {
            if (!pdfEstudio) return;
            pdfEstudioPintarPagina(Number(val));
        }

        function pdfEstudioZoom(delta) {
            if (!pdfEstudio) return;
            pdfEstudio.escala = pdfAcotarEscala(Math.round((pdfEstudio.escala + delta) * 10) / 10);
            pdfEstudioPintarPagina(pdfEstudio.pagina);
        }

        async function pdfEstudioAjustar() {
            if (!pdfEstudio) return;
            pdfEstudio.escala = await pdfEscalaAncho(pdfEstudio.pagina);
            pdfEstudioPintarPagina(pdfEstudio.pagina);
        }

        async function pdfEstudioPintarMiniaturas() {
            if (!pdfEstudio) return;
            const cont = document.getElementById('pdf-studio-thumbs');
            if (!cont) return;
            const total = pdfEstudio.total;
            cont.innerHTML = Array.from({ length: total }, (_, i) => `
                <button type="button" class="pdf-thumb-item ${i + 1 === pdfEstudio.pagina ? 'activo' : ''}" data-pag="${i + 1}" onclick="pdfEstudioIrPagina(${i + 1})">
                    <canvas id="pdf-thumb-c-${i + 1}"></canvas>
                    <span>${i + 1}</span>
                </button>
            `).join('');
            const docActual = pdfEstudio.pdfDoc;
            for (let i = 1; i <= total; i++) {
                if (!pdfEstudio || pdfEstudio.pdfDoc !== docActual) return;
                const c = document.getElementById(`pdf-thumb-c-${i}`);
                if (!c) return;
                const page = await docActual.getPage(i);
                const vp0 = page.getViewport({ scale: 1 });
                const escala = 110 / vp0.width;
                const vp = page.getViewport({ scale: escala });
                c.width = Math.round(vp.width);
                c.height = Math.round(vp.height);
                await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
            }
        }

        async function pdfEstudioBuscar(q) {
            if (!pdfEstudio) return;
            const query = stripAccents(String(q || '').trim().toLowerCase());
            pdfEstudio.query = query;
            pdfEstudio.coincidencias = [];
            pdfEstudio.indiceCoincidencia = -1;
            const cuentaEl = document.getElementById('pdf-buscar-cuenta');
            const sigBtn = document.getElementById('pdf-buscar-sig');
            if (!query) {
                if (cuentaEl) cuentaEl.textContent = '';
                if (sigBtn) sigBtn.style.display = 'none';
                const capa = document.getElementById('pdf-buscar-capa');
                if (capa) capa.innerHTML = '';
                return;
            }
            const docActual = pdfEstudio.pdfDoc;
            for (let i = 1; i <= pdfEstudio.total; i++) {
                if (!pdfEstudio || pdfEstudio.pdfDoc !== docActual) return;
                if (!pdfEstudio.textos[i]) {
                    const page = await docActual.getPage(i);
                    const tc = await page.getTextContent();
                    pdfEstudio.textos[i] = tc.items.map(it => it.str || '').join(' ');
                }
                const norm = stripAccents(pdfEstudio.textos[i].toLowerCase());
                if (norm.includes(query)) pdfEstudio.coincidencias.push(i);
            }
            if (!pdfEstudio || pdfEstudio.query !== query) return;
            if (!pdfEstudio.coincidencias.length) {
                if (cuentaEl) cuentaEl.textContent = '0';
                if (sigBtn) sigBtn.style.display = 'none';
                const capa = document.getElementById('pdf-buscar-capa');
                if (capa) capa.innerHTML = '';
                return;
            }
            pdfEstudio.indiceCoincidencia = 0;
            if (cuentaEl) cuentaEl.textContent = `1 / ${pdfEstudio.coincidencias.length}`;
            if (sigBtn) sigBtn.style.display = pdfEstudio.coincidencias.length > 1 ? '' : 'none';
            await pdfEstudioPintarPagina(pdfEstudio.coincidencias[0]);
        }

        async function pdfEstudioSiguienteCoincidencia(delta) {
            if (!pdfEstudio || !pdfEstudio.coincidencias.length) return;
            const n = pdfEstudio.coincidencias.length;
            pdfEstudio.indiceCoincidencia = (pdfEstudio.indiceCoincidencia + delta + n) % n;
            const cuentaEl = document.getElementById('pdf-buscar-cuenta');
            if (cuentaEl) cuentaEl.textContent = `${pdfEstudio.indiceCoincidencia + 1} / ${n}`;
            await pdfEstudioPintarPagina(pdfEstudio.coincidencias[pdfEstudio.indiceCoincidencia]);
        }

        async function pdfEstudioPintarResaltadoBusqueda(page, vp) {
            const capa = document.getElementById('pdf-buscar-capa');
            if (!capa) return;
            capa.innerHTML = '';
            if (!pdfEstudio?.query) return;
            const tc = await page.getTextContent();
            const q = pdfEstudio.query;
            const boxes = [];
            for (const it of tc.items) {
                const txt = stripAccents(String(it.str || '').toLowerCase());
                if (!txt || !txt.includes(q)) continue;
                const tx = pdfjsLib.Util.transform(vp.transform, it.transform);
                const h = Math.max(10, Math.hypot(tx[2], tx[3]));
                const w = Math.max(12, (it.width || 0) * vp.scale);
                const left = tx[4];
                const top = tx[5] - h;
                boxes.push(`<span class="pdf-buscar-marca" style="left:${left}px;top:${top}px;width:${w}px;height:${h + 2}px"></span>`);
            }
            capa.innerHTML = boxes.join('');
        }

        // ============================================================
        //  EDITOR DE PDF (pdf-lib bajo demanda)
        //  Reordenar, girar, borrar, extraer, unir, añadir texto y firmar.
        // ============================================================
        function pdfEstudioAlternarEdicion() {
            if (!pdfEstudio) return;
            pdfEstudio.editando = !pdfEstudio.editando;
            const barra = document.getElementById('pdf-barra-edicion');
            const btn = document.getElementById('pdf-btn-editar');
            if (barra) barra.style.display = pdfEstudio.editando ? 'flex' : 'none';
            if (btn) btn.classList.toggle('activo', !!pdfEstudio.editando);
            if (!pdfEstudio.editando) pdfFirmaCerrar();
        }

        async function asegurarPdfLib() {
            if (typeof PDFLib === 'undefined') await cargarPdfLib();
            if (typeof PDFLib === 'undefined') throw new Error('No se pudo cargar pdf-lib');
        }

        async function pdfEstudioRecargarBytes(nuevosBytes, irAPagina) {
            if (!pdfEstudio) return;
            const anterior = pdfEstudio.pdfDoc;
            pdfEstudio.bytes = nuevosBytes instanceof Uint8Array ? nuevosBytes : new Uint8Array(nuevosBytes);
            pdfEstudio.modificado = true;
            pdfEstudio.textos = {};
            pdfSoltarListas();
            const copia = new Uint8Array(pdfEstudio.bytes);
            pdfEstudio.pdfDoc = await pdfjsLib.getDocument({ data: copia, isEvalSupported: false }).promise;
            pdfEstudio.total = pdfEstudio.pdfDoc.numPages;
            const destino = Math.max(1, Math.min(pdfEstudio.total, irAPagina || pdfEstudio.pagina));
            if (anterior) { try { anterior.destroy(); } catch (_) {} }
            const g = document.getElementById('pdf-edicion-guardar');
            if (g) g.style.display = 'inline-flex';
            await pdfEstudioPintarPagina(destino);
            pdfEstudioPintarMiniaturas();
        }

        async function pdfEditarMover(delta) {
            if (!pdfEstudio) return;
            const idx = pdfEstudio.pagina - 1;
            const destino = idx + delta;
            if (destino < 0 || destino >= pdfEstudio.total) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const orden = doc.getPageIndices();
                const [movida] = orden.splice(idx, 1);
                orden.splice(destino, 0, movida);
                const nuevo = await PDFLib.PDFDocument.create();
                const copiadas = await nuevo.copyPages(doc, orden);
                copiadas.forEach(p => nuevo.addPage(p));
                await pdfEstudioRecargarBytes(await nuevo.save(), destino + 1);
                showToast('Página movida');
            } catch (e) { console.error(e); showToast('No se pudo mover la página', true); }
        }

        async function pdfEditarGirar() {
            if (!pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const actual = page.getRotation().angle || 0;
                page.setRotation(PDFLib.degrees((actual + 90) % 360));
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast('Página girada');
            } catch (e) { console.error(e); showToast('No se pudo girar la página', true); }
        }

        async function pdfEditarBorrarPagina() {
            if (!pdfEstudio) return;
            if (pdfEstudio.total <= 1) { showToast('El PDF solo tiene una página', true); return; }
            if (!confirm(`¿Quitar la página ${pdfEstudio.pagina}?`)) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                doc.removePage(pdfEstudio.pagina - 1);
                await pdfEstudioRecargarBytes(await doc.save(), Math.min(pdfEstudio.pagina, pdfEstudio.total - 1));
                showToast('Página quitada');
            } catch (e) { console.error(e); showToast('No se pudo quitar la página', true); }
        }

        async function pdfEditarExtraer() {
            if (!pdfEstudio) return;
            const entrada = prompt(`Páginas a extraer (de 1 a ${pdfEstudio.total}, por ejemplo 1-2, 4):`, String(pdfEstudio.pagina));
            if (!entrada) return;
            const indices = [];
            entrada.split(',').forEach(trozo => {
                const m = trozo.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
                if (!m) return;
                const a = Math.max(1, Number(m[1]));
                const b = Math.min(pdfEstudio.total, Number(m[2] || m[1]));
                for (let k = a; k <= b; k++) if (!indices.includes(k - 1)) indices.push(k - 1);
            });
            if (!indices.length) { showToast('No se entendió el rango de páginas', true); return; }
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const nuevo = await PDFLib.PDFDocument.create();
                const copiadas = await nuevo.copyPages(doc, indices);
                copiadas.forEach(p => nuevo.addPage(p));
                const bytes = await nuevo.save();
                pdfDescargarBytes(bytes, `extracto-${pdfEstudio.nombreVisible}`);
                showToast(`Extraídas ${indices.length} ${indices.length === 1 ? 'página' : 'páginas'}`);
            } catch (e) { console.error(e); showToast('No se pudieron extraer páginas', true); }
        }

        async function pdfEditarUnir(event) {
            const file = event.target?.files?.[0];
            if (event.target) event.target.value = '';
            if (!file || !pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const extraBytes = new Uint8Array(await file.arrayBuffer());
                const extra = await PDFLib.PDFDocument.load(extraBytes);
                const copiadas = await doc.copyPages(extra, extra.getPageIndices());
                copiadas.forEach(p => doc.addPage(p));
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast(`PDF unido (${copiadas.length} páginas añadidas)`);
            } catch (e) { console.error(e); showToast('No se pudo unir ese PDF', true); }
        }

        async function pdfEditarTexto() {
            if (!pdfEstudio) return;
            const texto = prompt('Texto a escribir en esta página:');
            if (!texto || !texto.trim()) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const { height } = page.getSize();
                page.drawText(texto.trim(), { x: 48, y: Math.max(36, height - 56), size: 12, font, color: PDFLib.rgb(0.1, 0.1, 0.1) });
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast('Texto añadido a la página');
            } catch (e) { console.error(e); showToast('No se pudo añadir el texto', true); }
        }

        let pdfFirmaDibujando = false;
        function pdfEditarAbrirFirma() {
            const panel = document.getElementById('pdf-firma-panel');
            const c = document.getElementById('pdf-firma-canvas');
            if (!panel || !c) return;
            panel.style.display = 'block';
            if (!c.dataset.listo) {
                c.dataset.listo = '1';
                const ctx = c.getContext('2d');
                ctx.lineWidth = 2.4;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.strokeStyle = '#161616';
                const pt = ev => {
                    const r = c.getBoundingClientRect();
                    return [(ev.clientX - r.left) * (c.width / r.width), (ev.clientY - r.top) * (c.height / r.height)];
                };
                c.addEventListener('pointerdown', ev => {
                    pdfFirmaDibujando = true;
                    c.setPointerCapture(ev.pointerId);
                    const [x, y] = pt(ev);
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                });
                c.addEventListener('pointermove', ev => {
                    if (!pdfFirmaDibujando) return;
                    const [x, y] = pt(ev);
                    ctx.lineTo(x, y);
                    ctx.stroke();
                });
                const fin = () => { pdfFirmaDibujando = false; };
                c.addEventListener('pointerup', fin);
                c.addEventListener('pointercancel', fin);
            }
        }
        function pdfFirmaLimpiar() {
            const c = document.getElementById('pdf-firma-canvas');
            if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
        }
        function pdfFirmaCerrar() {
            const panel = document.getElementById('pdf-firma-panel');
            if (panel) panel.style.display = 'none';
        }
        async function pdfFirmaEstampar() {
            if (!pdfEstudio) return;
            const c = document.getElementById('pdf-firma-canvas');
            if (!c) return;
            try {
                await asegurarPdfLib();
                const pngData = c.toDataURL('image/png');
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const img = await doc.embedPng(pngData);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const { width } = page.getSize();
                const w = 150;
                const h = (c.height / c.width) * w;
                page.drawImage(img, { x: Math.max(36, width - w - 42), y: 42, width: w, height: h });
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                pdfFirmaCerrar();
                showToast('Firma añadida a la página');
            } catch (e) { console.error(e); showToast('No se pudo añadir la firma', true); }
        }

        function pdfDescargarBytes(bytes, nombre) {
            const blob = new Blob([bytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = nombre.endsWith('.pdf') ? nombre : nombre + '.pdf';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        async function pdfEditarGuardar(sustituir) {
            if (!pdfEstudio) return;
            if (sustituir && !confirm('¿Sustituir el PDF original por esta versión editada?')) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { pdfDescargarBytes(pdfEstudio.bytes, pdfEstudio.nombreVisible); showToast('PDF descargado'); return; }
                const blob = new Blob([pdfEstudio.bytes], { type: 'application/pdf' });
                const path = sustituir
                    ? `${user.id}/${pdfEstudio.name}`
                    : `${user.id}/${Date.now()}_${sanitizeStorageFilename('editado_' + pdfEstudio.nombreVisible)}`;
                const { error } = await sb.storage.from('documents').upload(path, blob, { upsert: !!sustituir, contentType: 'application/pdf' });
                if (error) throw error;
                pdfEstudio.modificado = false;
                const g = document.getElementById('pdf-edicion-guardar');
                if (g) g.style.display = 'none';
                await loadDocuments();
                showToast(sustituir ? 'PDF original actualizado' : 'Copia guardada en Documentos');
            } catch (e) {
                console.error(e);
                showToast('Error al guardar el PDF: ' + (e?.message || 'desconocido'), true);
            }
        }

        // ============================================================
        //  CAPA DE ANOTACIONES DE PDF (guardadas aparte del original)
        //  Resaltador y lápiz a mano alzada en coordenadas normalizadas [0..1].
        //  Se guardan en Storage (<user>/anotaciones/<name>.json) o localStorage,
        //  sin tocar el PDF original hasta pulsar «exportar con anotaciones.».
        // ============================================================
        function pdfEstudioAlternarAnotar() {
            if (!pdfEstudio) return;
            pdfEstudio.anotando = !pdfEstudio.anotando;
            const barra = document.getElementById('pdf-barra-anotar');
            const btn = document.getElementById('pdf-btn-anotar');
            const canvas = document.getElementById('pdf-anotar-canvas');
            if (barra) barra.style.display = pdfEstudio.anotando ? 'flex' : 'none';
            if (btn) btn.classList.toggle('activo', !!pdfEstudio.anotando);
            if (canvas) canvas.classList.toggle('activa', !!pdfEstudio.anotando);
        }

        function pdfAnotarModo(modo) {
            if (!pdfEstudio) return;
            pdfEstudio.modoAnotar = modo;
            document.getElementById('pdf-tool-resaltar')?.classList.toggle('activo', modo === 'resaltar');
            document.getElementById('pdf-tool-lapiz')?.classList.toggle('activo', modo === 'lapiz');
        }

        function pdfAnotarClaveLocal(name) {
            return 'bitacora_pdf_anot_' + String(name || 'doc');
        }

        async function pdfAnotarCargar() {
            if (!pdfEstudio) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (user && pdfEstudio.name) {
                    const { data, error } = await sb.storage.from('documents').download(`${user.id}/anotaciones/${pdfEstudio.name}.json`);
                    if (!error && data) {
                        const obj = JSON.parse(await data.text());
                        if (obj && typeof obj === 'object') { pdfEstudio.anotaciones = obj; return; }
                    }
                }
            } catch (_) {}
            try {
                const raw = localStorage.getItem(pdfAnotarClaveLocal(pdfEstudio.name));
                if (raw) {
                    const obj = JSON.parse(raw);
                    if (obj && typeof obj === 'object') pdfEstudio.anotaciones = obj;
                }
            } catch (_) {}
        }

        async function pdfAnotarGuardar() {
            if (!pdfEstudio) return;
            const json = JSON.stringify(pdfEstudio.anotaciones || {});
            try { localStorage.setItem(pdfAnotarClaveLocal(pdfEstudio.name), json); } catch (_) {}
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (user && pdfEstudio.name) {
                    const blob = new Blob([json], { type: 'application/json' });
                    const { error } = await sb.storage.from('documents').upload(`${user.id}/anotaciones/${pdfEstudio.name}.json`, blob, { upsert: true, contentType: 'application/json' });
                    if (error) throw error;
                }
                showToast('Anotaciones guardadas (el PDF original sigue intacto)');
            } catch (e) {
                console.error(e);
                showToast('Anotaciones guardadas en este dispositivo');
            }
        }

        let pdfAnotarTrazoActual = null;
        function pdfAnotarSincronizarCanvas(vp) {
            const c = document.getElementById('pdf-anotar-canvas');
            if (!c || !pdfEstudio) return;
            const dpr = pdfDensidad(vp.width, vp.height);
            c.width = Math.round(vp.width * dpr);
            c.height = Math.round(vp.height * dpr);
            c.style.width = Math.round(vp.width) + 'px';
            c.style.height = Math.round(vp.height) + 'px';
            c.classList.toggle('activa', !!pdfEstudio.anotando);
            if (!c.dataset.listo) {
                c.dataset.listo = '1';
                const normPt = ev => {
                    const r = c.getBoundingClientRect();
                    return [Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))];
                };
                c.addEventListener('pointerdown', ev => {
                    if (!pdfEstudio?.anotando) return;
                    c.setPointerCapture(ev.pointerId);
                    const p = pdfEstudio.pagina;
                    if (!Array.isArray(pdfEstudio.anotaciones[p])) pdfEstudio.anotaciones[p] = [];
                    pdfAnotarTrazoActual = { tipo: pdfEstudio.modoAnotar || 'resaltar', puntos: [normPt(ev)] };
                    pdfEstudio.anotaciones[p].push(pdfAnotarTrazoActual);
                    pdfAnotarRedibujar();
                });
                c.addEventListener('pointermove', ev => {
                    if (!pdfAnotarTrazoActual) return;
                    pdfAnotarTrazoActual.puntos.push(normPt(ev));
                    pdfAnotarRedibujar();
                });
                const fin = () => { pdfAnotarTrazoActual = null; };
                c.addEventListener('pointerup', fin);
                c.addEventListener('pointercancel', fin);
            }
            pdfAnotarRedibujar();
        }

        function pdfAnotarPintarTrazos(ctx, w, h, trazos) {
            ctx.clearRect(0, 0, w, h);
            if (!Array.isArray(trazos) || !trazos.length) return;
            for (const tr of trazos) {
                const pts = tr.puntos || [];
                if (pts.length < 2) continue;
                ctx.save();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                if (tr.tipo === 'resaltar') {
                    ctx.strokeStyle = 'rgba(245, 208, 72, 0.42)';
                    ctx.lineWidth = Math.max(12, w * 0.024);
                } else {
                    ctx.strokeStyle = 'rgba(34, 68, 128, 0.92)';
                    ctx.lineWidth = Math.max(2, w * 0.004);
                }
                ctx.beginPath();
                ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
                for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
                ctx.stroke();
                ctx.restore();
            }
        }

        function pdfAnotarRedibujar() {
            const c = document.getElementById('pdf-anotar-canvas');
            if (!c || !pdfEstudio) return;
            const ctx = c.getContext('2d');
            pdfAnotarPintarTrazos(ctx, c.width, c.height, pdfEstudio.anotaciones[pdfEstudio.pagina] || []);
        }

        function pdfAnotarDeshacer() {
            if (!pdfEstudio) return;
            const lista = pdfEstudio.anotaciones[pdfEstudio.pagina];
            if (Array.isArray(lista) && lista.length) {
                lista.pop();
                pdfAnotarRedibujar();
            }
        }

        function pdfAnotarLimpiarPagina() {
            if (!pdfEstudio) return;
            delete pdfEstudio.anotaciones[pdfEstudio.pagina];
            pdfAnotarRedibujar();
        }

        async function pdfAnotarExportar() {
            if (!pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const paginasConNotas = Object.entries(pdfEstudio.anotaciones || {}).filter(([, v]) => Array.isArray(v) && v.length);
                for (const [pagStr, trazos] of paginasConNotas) {
                    const idx = Number(pagStr) - 1;
                    if (idx < 0 || idx >= doc.getPageCount()) continue;
                    const page = doc.getPage(idx);
                    const { width, height } = page.getSize();
                    const off = document.createElement('canvas');
                    off.width = Math.round(width * 2);
                    off.height = Math.round(height * 2);
                    pdfAnotarPintarTrazos(off.getContext('2d'), off.width, off.height, trazos);
                    const img = await doc.embedPng(off.toDataURL('image/png'));
                    page.drawImage(img, { x: 0, y: 0, width, height });
                }
                const bytes = await doc.save();
                pdfDescargarBytes(bytes, `con-anotaciones-${pdfEstudio.nombreVisible}`);
                showToast('PDF exportado con anotaciones');
            } catch (e) {
                console.error(e);
                showToast('No se pudo exportar el PDF con anotaciones', true);
            }
        }

