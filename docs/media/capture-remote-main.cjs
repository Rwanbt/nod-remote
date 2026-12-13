const { app, BrowserWindow } = require('electron');
const { writeFileSync } = require('node:fs');

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-color-profile', 'srgb');
app.commandLine.appendSwitch('force-device-scale-factor', '1');

app.whenReady().then(async () => {
  const url = process.env.REMOTE_URL;
  const out = process.env.REMOTE_OUT;
  const width = Number(process.env.REMOTE_WIDTH);
  const height = Number(process.env.REMOTE_HEIGHT);
  const scale = Number(process.env.REMOTE_SCALE || 2);
  if (!url || !out || !width || !height) throw new Error('Missing capture settings.');
  const window = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    show: false,
    backgroundColor: '#f4f4f5',
    webPreferences: { contextIsolation: true },
  });
  await window.loadURL(url);
  await window.webContents.executeJavaScript('document.fonts.ready', true);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const image = await window.webContents.capturePage();
  const { width: shotWidth, height: shotHeight } = image.getSize();
  if (shotWidth < width || shotHeight < height)
    throw new Error(`Captured ${shotWidth}x${shotHeight}, expected ${width}x${height}.`);
  writeFileSync(out, image.toPNG());
  app.quit();
});

process.on('unhandledRejection', (error) => {
  console.error(error);
  app.exit(1);
});
