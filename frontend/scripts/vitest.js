// Lanza Vitest con la letra de unidad en mayúscula. En Windows, si la terminal abre la
// carpeta como "c:\..." Vitest carga dos copias de sí mismo y falla con
// "failed to find the runner". En Linux y macOS no cambia nada.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const cwd = process.cwd().replace(/^[a-z](?=:)/, (d) => d.toUpperCase());
process.chdir(cwd);
await import(pathToFileURL(join(cwd, 'node_modules', 'vitest', 'vitest.mjs')).href);
