import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { promisify } from 'node:util';
import { build } from 'esbuild';
import sharp from 'sharp';

const run = promisify(execFile);
const output = resolve(process.argv[2] ?? '.local/remote-android');
const destination = resolve(process.argv[3] ?? 'docs/src/assets/readme');
await mkdir(output, { recursive: true });
await mkdir(destination, { recursive: true });

await build({
  entryPoints: ['docs/media/remote-android.tsx'],
  bundle: true,
  outfile: `${output}/remote.js`,
  jsx: 'automatic',
  format: 'iife',
  logLevel: 'warning',
  plugins: [
    {
      name: 'skip-app-styles',
      setup(builder) {
        builder.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'css' }));
      },
    },
  ],
});

const styles = await readFile('docs/media/remote-android.css', 'utf8');
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://127.0.0.1').pathname;
  if (path === '/') {
    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    response.end(
      `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Nod remote</title><link rel="stylesheet" href="/remote.css"></head><body style="margin:0"><div id="root"></div><script src="/remote.js"></script></body></html>`,
    );
    return;
  }
  if (path === '/remote.css') {
    response.setHeader('Content-Type', 'text/css; charset=utf-8');
    response.end(
      `html,body{margin:0;padding:0;overflow:hidden}#root{display:inline-block}${styles}`,
    );
    return;
  }
  if (path === '/remote.js') {
    response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    response.end(await readFile(`${output}/remote.js`));
    return;
  }
  response.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const electron = resolve('desktop/node_modules/electron/dist/electron');
const captures = [
  { name: 'remote-android-desktop', kind: 'desktop', width: 1600, height: 1000, out: 1600 },
  { name: 'remote-android-phone', kind: 'phone', width: 460, height: 940, out: 460 },
];

try {
  for (const capture of captures) {
    const png = `${output}/${capture.name}.png`;
    const environment = { ...process.env };
    delete environment.ELECTRON_RUN_AS_NODE;
    environment.REMOTE_URL = `${origin}/?kind=${capture.kind}`;
    environment.REMOTE_OUT = png;
    environment.REMOTE_WIDTH = String(capture.width);
    environment.REMOTE_HEIGHT = String(capture.height);

    environment.DISPLAY ??= ':0';
    await run(
      electron,
      [
        '--no-sandbox',
        '--hide-scrollbars',
        '--ozone-platform=x11',
        'docs/media/capture-remote-main.cjs',
      ],
      { env: environment, timeout: 120000 },
    );
    const webp = await sharp(png)
      .resize({ width: capture.out, withoutEnlargement: false })
      .webp({ quality: 86 })
      .toBuffer();
    assert(webp.length > 10_000, `${capture.name} looks empty.`);
    await writeFile(`${destination}/${capture.name}.webp`, webp);
    console.log(`${capture.name}.webp ${Math.round(webp.length / 1024)} KB`);
  }
} finally {
  server.close();
}
