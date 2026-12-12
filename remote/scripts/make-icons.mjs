import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const assets = resolve(here, '..', 'assets');
const source = resolve(root, 'public', 'nod-logo.png');

await mkdir(assets, { recursive: true });

await sharp(source)
  .resize(192, 192, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(resolve(assets, 'icon-192.png'));
await sharp(source)
  .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(resolve(assets, 'icon-512.png'));

const inner = await sharp(source)
  .resize(358, 358, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

await sharp({
  create: {
    width: 512,
    height: 512,
    channels: 4,
    background: { r: 250, g: 250, b: 250, alpha: 1 },
  },
})
  .composite([{ input: inner, gravity: 'center' }])
  .png()
  .toFile(resolve(assets, 'icon-maskable-512.png'));

console.log(`Icônes générées dans ${assets}`);
