import { readFile, readdir, writeFile, cp } from 'node:fs/promises';
import { dirname, join } from 'node:path';

// Collect the packages actually present in emitted chunks, including indirect imports.
const roots = new Set();
export const collectNotices = {
  name: 'collect-license-notices',
  generateBundle(_, bundle) {
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== 'chunk') continue;
      for (const id of Object.keys(chunk.modules)) {
        const file = id.replaceAll('\\', '/').replace(/^\0/, '');
        const marker = '/node_modules/';
        const start = file.lastIndexOf(marker);
        if (start < 0) continue;
        const dir = file.slice(start + marker.length).split('/');
        roots.add(
          file.slice(0, start + marker.length) +
            dir.slice(0, dir[0].startsWith('@') ? 2 : 1).join('/'),
        );
      }
    }
  },
};
export async function writeNotices(extension, outDir) {
  roots.add(join(dirname(extension), 'app/node_modules/tailwindcss'));
  const notices = new Map();
  for (const root of roots) {
    const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
    if (pkg.name.startsWith('@dcs/')) continue;
    const files = (await readdir(root)).filter((f) =>
      /^(license|licence|notice)(\.(txt|md))?$/i.test(f),
    );
    if (!files.length) throw new Error('Review missing license for ' + pkg.name);
    const text = await Promise.all(files.sort().map((f) => readFile(join(root, f), 'utf8')));
    notices.set(pkg.name + '@' + pkg.version, text.join('\n').trim());
  }
  const parts = [...notices.keys()].sort().map((key) => key + '\n\n' + notices.get(key));
  await writeFile(
    join(outDir, 'THIRD-PARTY-NOTICES.txt'),
    parts.join('\n\n' + '='.repeat(64) + '\n\n') + '\n',
  );
  await cp(join(extension, '../../LICENSE'), join(outDir, 'LICENSE'));
}
