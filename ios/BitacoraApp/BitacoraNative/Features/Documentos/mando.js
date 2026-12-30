// El mando de presentar en el iPhone (Mando.swift). El cifrado, quitar las notas y el marco de la vista previa son los de
// la web (presentar-nucleo.js); aquí solo está lo que en la web pone la librería de Supabase: el canal en directo, que
// reenvía mensajes ya cifrados. Los botones, las notas y el almacén son de la app: a esta página no llega la sesión.
(function () {
    var alSwift = function (d) { if (window.webkit) webkit.messageHandlers.mando.postMessage(JSON.stringify(d)); else window.dispatchEvent(new CustomEvent('mando', { detail: d })); };

    // Lo justo del protocolo de Supabase Realtime (Phoenix) para mandar y recibir por un canal, volviendo solo si se corta.
    function directo(url) {
        return {
            channel: function (nombre, opciones) {
                var tema = 'realtime:' + nombre, oidos = {}, avisar = function () {}, ws = null, latido = 0, vuelta = 0, ref = 0, unido = '', cerrado = false, intento = 0, sinRespuesta = 0;
                var mandar = function (event, payload, topic) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: topic || tema, event: event, payload: payload, ref: String(++ref), join_ref: topic ? null : unido })); };
                var caer = function () {
                    clearInterval(latido);
                    if (!ws) return;
                    var w = ws; ws = null; unido = '';
                    w.onopen = w.onmessage = w.onclose = w.onerror = null;
                    try { w.close(); } catch (e) { }
                    if (cerrado) return;
                    avisar('CLOSED');
                    clearTimeout(vuelta);
                    vuelta = setTimeout(abrir, Math.min(8000, 500 * Math.pow(2, intento++)));
                };
                var abrir = function () {
                    if (cerrado || ws) return;
                    ws = new WebSocket(url);
                    ws.onopen = function () {
                        sinRespuesta = 0;
                        unido = String(ref + 1);
                        mandar('phx_join', { config: { broadcast: opciones.config.broadcast, presence: { key: '' }, postgres_changes: [], private: false } });
                        latido = setInterval(function () { if (sinRespuesta++ > 1) return caer(); mandar('heartbeat', {}, 'phoenix'); }, 20000);
                    };
                    ws.onclose = ws.onerror = caer;
                    ws.onmessage = function (ev) {
                        var m = JSON.parse(ev.data);
                        if (m.topic === 'phoenix') { sinRespuesta = 0; return; }
                        if (m.topic !== tema) return;
                        if (m.event === 'phx_reply' && m.ref === unido) { if (m.payload.status === 'ok') { intento = 0; avisar('SUBSCRIBED'); } else caer(); }
                        else if (m.event === 'broadcast' && oidos[m.payload.event]) oidos[m.payload.event]({ payload: m.payload.payload });
                        else if (m.event === 'phx_close' || m.event === 'phx_error') caer();
                    };
                };
                return {
                    on: function (tipo, filtro, f) { oidos[filtro.event] = f; return this; },
                    subscribe: function (f) { avisar = f; abrir(); return this; },
                    send: function (d) { mandar('broadcast', d); return Promise.resolve('ok'); },
                    // Al volver de segundo plano iOS puede haber cortado la conexión sin decirlo.
                    revisar: function () { if (!cerrado && (!ws || ws.readyState > 1)) { clearTimeout(vuelta); intento = 0; if (ws) caer(); clearTimeout(vuelta); abrir(); } },
                    cerrar: function () { cerrado = true; clearTimeout(vuelta); var w = ws; mandar('phx_leave', {}); caer(); if (w) try { w.close(); } catch (e) { } }
                };
            },
            removeChannel: function (c) { c.cerrar(); }
        };
    }

    var canal = null, conexion = null, marco = null, pase = 0;
    window.mando = {
        conectar: async function (codigo, url) {
            var este = ++pase, sb = directo(url), hacer = sb.channel;
            sb.channel = function (n, o) { return (conexion = hacer(n, o)); };
            var c = await presCanal(sb, codigo, 'mando', {
                alMensaje: function (d) { if (este === pase) alSwift({ t: 'mensaje', d: d }); },
                alEstado: function (e) { if (este === pase) alSwift({ t: 'estado', v: e }); }
            });
            if (este !== pase) return c.cerrar();
            canal = c;
        },
        enviar: function (d) { return canal ? canal.enviar(d) : null; },
        revisar: function () { if (conexion) conexion.revisar(); },
        // Devuelve la copia sin notas (la que va a la pantalla) y, aparte, las notas, que se quedan en el iPhone.
        preparar: async function (html) {
            var p = presPreparar(html);
            marco = await presMarco(document.getElementById('hueco'), { html: p.html });
            return JSON.stringify(p);
        },
        previa: function (n, paso) { if (marco) marco.ir(n, paso, 0); },
        cerrar: function () { pase++; if (canal) canal.cerrar(); canal = null; if (marco) marco.destruir(); marco = null; }
    };
})();
