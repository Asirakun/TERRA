import { readdir, copyFile } from 'node:fs/promises';
import { join, basename, dirname } from 'node:path';
// Next 16 emits segment directories while the client prefetches flattened names.
// Keep both paths so static hosting serves the observed prefetch URLs directly.
let aliases = 0;
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === '_next') continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (entry.name === '__PAGE__.txt' && basename(directory).startsWith('__next.')) {
      await copyFile(path, join(dirname(directory), `${basename(directory)}.${entry.name}`)); aliases++;
    }
  }
}
await walk('out'); console.log(`Prepared ${aliases} static segment aliases.`);
