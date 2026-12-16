// Renders Clay avatars off the page's main thread for devices whose WebGL
// driver has no parallel shader compile. The first frame compiles the shader
// here, where it can take seconds without freezing the interface, and the page
// receives each finished frame as a bitmap. See clay.js.

import { paintOffscreen, startOffscreenRenderer } from './clay.js';

let glCanvas = null;
let max = 0;

self.onmessage = (event) => {
  const message = event.data;
  if (message?.type === 'init') {
    max = message.max;
    let ok = false;
    try {
      glCanvas = new OffscreenCanvas(max, max);
      ok = startOffscreenRenderer(glCanvas);
    } catch {
      ok = false;
    }
    self.postMessage({ type: 'ready', ok });
    return;
  }
  if (message?.type !== 'frame' || !glCanvas) return;
  try {
    if (!paintOffscreen(message.px, message.look, message.pose, message.opts)) {
      self.postMessage({ type: 'frame', id: message.id, error: 'context lost' });
      return;
    }
    const out = new OffscreenCanvas(message.px, message.px);
    const ctx = out.getContext('2d');
    ctx.drawImage(
      glCanvas,
      0,
      max - message.px,
      message.px,
      message.px,
      0,
      0,
      message.px,
      message.px,
    );
    const bitmap = out.transferToImageBitmap();
    self.postMessage({ type: 'frame', id: message.id, bitmap }, [bitmap]);
  } catch (error) {
    self.postMessage({ type: 'frame', id: message.id, error: String(error) });
  }
};
