// La página oculta no tiene origen y leer localStorage lanza un error: se pone uno de memoria antes de cargar la web.
(function () {
    function almacen() {
        var d = {};
        return { getItem: function (k) { return k in d ? d[k] : null; }, setItem: function (k, v) { d[k] = String(v); }, removeItem: function (k) { delete d[k]; }, clear: function () { d = {}; }, key: function () { return null; }, length: 0 };
    }
    ['localStorage', 'sessionStorage'].forEach(function (k) { Object.defineProperty(window, k, { value: almacen(), configurable: true, writable: true }); });
})();
