import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const notices = ['TERRA — Third-party dependency notices', 'Generated from the installed package-lock.json; development tools are included.', 'Geographic data retain their own licenses. See public/data/eretan/LICENSE.md for OpenStreetMap ODbL, Copernicus DEM, BMKG and BPBD notices.'];
let included = 0;
for (const location of Object.keys(lock.packages).filter(path => path.includes('node_modules/')).sort()) {
  let pkg;
  try { pkg = JSON.parse(await readFile(join(location, 'package.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') continue; throw error; }
  included++;
  const files = (await readdir(location)).filter(name => /^(license|licence|copying|ofl)(\.(txt|md))?$/i.test(name));
  notices.push(`\n${'='.repeat(72)}\n${pkg.name} ${pkg.version}\nLicense: ${typeof pkg.license === 'string' ? pkg.license : JSON.stringify(pkg.license ?? pkg.licenses ?? 'See package source')}\nSource: ${typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? pkg.homepage ?? 'https://www.npmjs.com/package/' + pkg.name}`);
  for (const file of files.sort()) notices.push(`\n${file}\n${await readFile(join(location, file), 'utf8')}`);
}
await writeFile('THIRD_PARTY_NOTICES.txt', notices.join('\n') + '\n');
console.log(`Generated notices for ${included} installed dependencies.`);
