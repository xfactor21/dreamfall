'use strict';
/**
 * DREAMFALL ARENA — Electron shell.
 *
 * Serves the built game (apps/game/dist) over a privileged `dreamfall://`
 * protocol instead of file:// so that:
 *   - the Vite bundle's absolute `/assets/...` paths resolve, and
 *   - relative `models/*.glb` fetches work exactly like on the web build.
 *
 * Packaged layout (see electron-builder.yml): the game dist is copied to
 * resources/game-dist via extraResources. In dev we read ../../game/dist.
 * Overrides: DREAMFALL_GAME_DIST=<path>, DREAMFALL_DEV_URL=<vite dev url>.
 */
const { app, BrowserWindow, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
};

function gameDistDir() {
  if (process.env.DREAMFALL_GAME_DIST) return path.resolve(process.env.DREAMFALL_GAME_DIST);
  if (app.isPackaged) return path.join(process.resourcesPath, 'game-dist');
  return path.resolve(__dirname, '..', '..', 'game', 'dist');
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'dreamfall',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function registerGameProtocol() {
  const root = gameDistDir();
  protocol.handle('dreamfall', async (request) => {
    const url = new URL(request.url);
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (rel === '') rel = 'index.html';
    const file = path.resolve(root, rel);
    // Never serve anything outside the game dist.
    if (file !== root && !file.startsWith(root + path.sep)) {
      return new Response('Forbidden', { status: 403 });
    }
    try {
      const data = await fs.promises.readFile(file);
      return new Response(data, {
        headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' },
      });
    } catch {
      return new Response('Not found: ' + rel, { status: 404 });
    }
  });
}

function missingDistHtml(root) {
  const msg = [
    '<!doctype html><meta charset="utf-8"><title>DREAMFALL ARENA</title>',
    '<body style="background:#0b0614;color:#f5e9ff;font-family:system-ui;padding:40px">',
    '<h1>DREAMFALL ARENA</h1>',
    '<p>The built game was not found at:</p><pre>' + root + '</pre>',
    '<p>Build it first, then relaunch:</p>',
    '<pre>pnpm --filter @dreamfall/game build</pre>',
    '<p>See docs/WINDOWS-EXE.md.</p></body>',
  ].join('');
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(msg);
}

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#0b0614',
    title: 'DREAMFALL ARENA',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // External links (if the game ever adds any) open in the real browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('dreamfall://') && url !== process.env.DREAMFALL_DEV_URL) {
      event.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });

  // F11 toggles fullscreen (Esc stays the game's pause key).
  win.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
    }
  });

  if (process.env.DREAMFALL_DEV_URL) {
    win.loadURL(process.env.DREAMFALL_DEV_URL);
  } else if (fs.existsSync(path.join(gameDistDir(), 'index.html'))) {
    win.loadURL('dreamfall://game/index.html');
  } else {
    win.loadURL(missingDistHtml(gameDistDir()));
  }

  win.on('closed', () => {
    win = null;
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    registerGameProtocol();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
