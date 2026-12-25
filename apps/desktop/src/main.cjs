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
const { app, BrowserWindow, protocol, shell, ipcMain } = require('electron');
const dgram = require('node:dgram');
const os = require('node:os');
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
      preload: path.join(__dirname, 'preload.cjs'),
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

/** LAN multiplayer (0.24.7): discovery scan + embedded room server.
 *  Protocol mirror of apps/server/src/discovery.ts — keep in sync. */
const LAN_DISCOVERY_PORT = 8933;
const LAN_DISCOVERY_MAGIC = 'DREAMFALL_DISCOVER v1';

function lanBroadcastTargets() {
  const targets = new Set(['255.255.255.255']);
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const iface of ifaces || []) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      const ip = iface.address.split('.').map(Number);
      const mask = iface.netmask.split('.').map(Number);
      if (ip.length !== 4 || mask.length !== 4) continue;
      targets.add(ip.map((octet, i) => (octet & mask[i]) | (~mask[i] & 255)).join('.'));
    }
  }
  return [...targets];
}
function lanAddresses() {
  const out = [];
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const iface of ifaces || []) {
      if (iface.family === 'IPv4' && !iface.internal) out.push(iface.address);
    }
  }
  return out;
}
function scanLanGames(timeoutMs = 1600) {
  return new Promise((resolve) => {
    const found = new Map();
    let socket;
    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    } catch {
      resolve([]);
      return;
    }
    const done = () => {
      try { socket.close(); } catch { /* already closed */ }
      resolve([...found.values()].sort((a, b) => a.name.localeCompare(b.name)));
    };
    const timer = setTimeout(done, timeoutMs);
    socket.on('error', () => { clearTimeout(timer); done(); });
    socket.on('message', (data, rinfo) => {
      let reply;
      try { reply = JSON.parse(data.toString('utf8')); } catch { return; }
      if (!reply || reply.service !== 'dreamfall-mp') return;
      const port = Number(reply.port);
      if (!Number.isInteger(port) || port < 1 || port > 65535) return;
      // Address comes from the packet source, never the payload.
      if (!/^[0-9.]+$/.test(rinfo.address)) return;
      found.set(rinfo.address + ':' + port, {
        name: String(reply.name || 'DREAMFALL host').slice(0, 48),
        address: rinfo.address,
        port,
        url: 'ws://' + rinfo.address + ':' + port,
        rooms: Math.max(0, Math.floor(Number(reply.rooms) || 0)),
        players: Math.max(0, Math.floor(Number(reply.players) || 0)),
        version: String(reply.version || '').slice(0, 24),
      });
    });
    socket.bind(0, () => {
      try { socket.setBroadcast(true); } catch { /* best effort */ }
      for (const target of lanBroadcastTargets()) {
        try {
          socket.send(LAN_DISCOVERY_MAGIC, LAN_DISCOVERY_PORT, target);
        } catch { /* one dead interface must not kill the scan */ }
      }
    });
  });
}

let lanHost = null;
async function hostLanGame() {
  if (lanHost) return lanHost.info;
  // Embedded room server bundle (tools/build-desktop-server.mjs).
  process.env.DREAMFALL_MP_EMBED = '1';
  const { startMpServer } = require('./mp-server.cjs');
  const start = (port) => startMpServer({
    port,
    dist: gameDistDir(),
    hostName: os.hostname(),
    version: app.getVersion(),
  });
  let running = start(8932);
  let port;
  try {
    port = await running.ready;
  } catch {
    // 8932 taken (another host/server on this PC): ephemeral port,
    // discovery still advertises the real one.
    running = start(0);
    port = await running.ready;
  }
  const info = {
    port,
    url: 'ws://127.0.0.1:' + port,
    lanUrls: lanAddresses().map((ip) => 'ws://' + ip + ':' + port),
    webUrls: lanAddresses().map((ip) => 'http://' + ip + ':' + port),
  };
  lanHost = { running, info };
  return info;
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
    ipcMain.handle('dreamfall:lan-scan', () => scanLanGames());
    ipcMain.handle('dreamfall:lan-host', () => hostLanGame());
    registerGameProtocol();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('before-quit', () => {
    if (lanHost) void lanHost.running.close().catch(() => {});
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
