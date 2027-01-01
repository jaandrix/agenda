// Copia js/libro-inversion.js para el conector, que no puede leer archivos de fuera de supabase/functions.
//     node scripts/libro-servidor.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('../js/libro-inversion.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
export const copia = `// Copia de js/libro-inversion.js hecha por scripts/libro-servidor.mjs: no se edita a mano.\n${src}\nexport { ${[...src.matchAll(/^(?:function|const) (\w+)/gm)].map(m => m[1]).join(', ')} };\n`;
if (process.argv[1]?.endsWith('libro-servidor.mjs')) writeFileSync(new URL('../supabase/functions/_shared/libro-inversion.js', import.meta.url), copia);
