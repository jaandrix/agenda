// Pasa los iconos de js/iconos.js a la app del iPhone (IconosTrazos.swift). Tras cambiar un icono: node scripts/iconos.mjs
// y después este. Lo vigila pruebas/contrato-ios.mjs.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const raiz = new URL('../', import.meta.url), destino = new URL('ios/BitacoraApp/BitacoraNative/DesignSystem/IconosTrazos.swift', raiz);
export function iconosSwift() {
  const ICONOS = new Function(fs.readFileSync(new URL('js/iconos.js', raiz), 'utf8') + ';return ICONOS')();
  return `// Hecho por scripts/iconos-ios.mjs a partir de js/iconos.js: no editar a mano.\nenum IconosTrazos {\n    // swiftlint:disable:next line_length\n    static let todos: [String: String] = [\n${Object.entries(ICONOS).map(([k, d]) => `        "${k}": "${d}",`).join('\n')}\n    ]\n}\n`;
}
export const enSwift = () => fs.readFileSync(destino, 'utf8');
if (process.argv[1] === fileURLToPath(import.meta.url)) { fs.writeFileSync(destino, iconosSwift()); console.log('IconosTrazos.swift'); }
