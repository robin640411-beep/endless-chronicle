// A self-contained game for a file:// URL, alongside the normal Pages build.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';

const { output } = await build({
  build: {
    write: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const scripts = output.filter(item => item.type === 'chunk');
const css = output.filter(item => item.fileName.endsWith('.css')).map(item => item.source).join('\n');
const page = output.find(item => item.fileName === 'index.html');
if (!page || !css || scripts.length !== 1) throw new Error('Expected one self-contained client entry.');
const icon = 'data:image/svg+xml;base64,' + await readFile('public/icon.svg', 'base64');
const js = scripts[0].code.replaceAll('./icon.svg',icon).replaceAll('</script', '<\\/script');
const html = String(page.source)
  .replace(/<link\b[^>]*>/g,'')
  .replace(/<script\b[^>]*><\/script>/g,'')
  .replace('</head>', () => `<link rel="icon" href="${icon}"><style>${css}</style></head>`)
  .replace('</body>', () => `<script type="module">${js}</script></body>`);
await mkdir('offline', {recursive:true});
await writeFile('offline/無盡編年史.html', html);
console.log('Offline edition → offline/無盡編年史.html');
