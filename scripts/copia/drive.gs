// Recibe la copia cifrada de Bitácora y la guarda en tu Drive, en la carpeta «Bitácora, copias». Se quedan las 12 últimas.
// Este script no puede leer las copias: solo las guarda. Los pasos, en scripts/copia/LEEME.md.
const TOKEN = 'PON_AQUI_EL_TOKEN';
const CUANTAS = 12;

function carpeta_() {
  const guardada = PropertiesService.getScriptProperties().getProperty('carpeta');
  if (guardada) try { const c = DriveApp.getFolderById(guardada); if (!c.isTrashed()) return c; } catch (e) { /* se hace otra */ }
  const nueva = DriveApp.createFolder('Bitácora, copias');
  PropertiesService.getScriptProperties().setProperty('carpeta', nueva.getId());
  return nueva;
}
function copias_(carpeta) {
  const lista = [], it = carpeta.getFiles();
  while (it.hasNext()) { const f = it.next(); if (/^bitacora-\d{4}-\d{2}-\d{2}\.cifrada\.json$/.test(f.getName())) lista.push(f); }
  return lista.sort((a, b) => b.getDateCreated() - a.getDateCreated());
}
function doPost(e) {
  const responder = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  try {
    const p = JSON.parse(e.postData.contents);
    if (TOKEN.length < 32 || p.token !== TOKEN) return responder({ error: 'no autorizado' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.fecha) || JSON.parse(p.contenido).bitacora !== 'copia-cifrada') return responder({ error: 'no es una copia' });
    const c = carpeta_(), archivo = c.createFile('bitacora-' + p.fecha + '.cifrada.json', p.contenido, 'application/json');
    const guardado = archivo.getBlob().getDataAsString('UTF-8');
    const huella = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, guardado, Utilities.Charset.UTF_8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
    copias_(c).slice(CUANTAS).forEach(f => f.setTrashed(true));
    return responder({ huella: huella });
  } catch (err) { return responder({ error: 'fallo al guardar' }); }
}
// Ejecútala una vez a mano: crea la carpeta, pide los permisos y programa la vigilancia.
function preparar() {
  carpeta_();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'vigilar').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('vigilar').timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.TUESDAY).atHour(10).create();
}
// Si en nueve días no ha llegado ninguna copia, te escribe a ti mismo.
function vigilar() {
  const ultima = copias_(carpeta_())[0];
  if (ultima && Date.now() - ultima.getDateCreated() < 9 * 864e5) return;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Bitácora: falta la copia semanal', 'Hace más de nueve días que no llega una copia a tu Drive.');
}
