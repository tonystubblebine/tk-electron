const { app, BaseWindow, WebContentsView, Menu, ipcMain, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { TK_HOME, TK_NEW_NOTE, AUTH_WINDOW_MS, classify, startsAuth } = require('./nav-policy');

const TAB_BAR_HEIGHT = 40;
const DEBUG = !!process.env.TK_DEBUG;
const isMac = process.platform === 'darwin';
const log = (...a) => DEBUG && console.log('[tk]', ...a);

app.setName('TK');

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;
let bar = null;
let tabs = [];
let activeId = null;
let seq = 0;
let saveTimer = null;

const stateFile = () => path.join(app.getPath('userData'), 'tabs.json');

// ---------- persistence ----------
function loadSavedTabs() {
  try {
    const { urls, active } = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    const ok = urls.filter((u) => classify(u) === 'tk');
    if (ok.length) return { urls: ok, active: Math.min(active ?? 0, ok.length - 1) };
  } catch {}
  return { urls: [TK_HOME], active: 0 };
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const urls = tabs.map((t) => t.view.webContents.getURL()).filter((u) => classify(u) === 'tk');
      const active = Math.max(0, tabs.findIndex((t) => t.id === activeId));
      fs.writeFileSync(stateFile(), JSON.stringify({ urls, active }));
    } catch {}
  }, 500);
}

// ---------- layout / state ----------
function layout() {
  if (!win) return;
  const { width, height } = win.getContentBounds();
  bar.setBounds({ x: 0, y: 0, width, height: TAB_BAR_HEIGHT });
  for (const t of tabs) {
    t.view.setBounds({ x: 0, y: TAB_BAR_HEIGHT, width, height: Math.max(0, height - TAB_BAR_HEIGHT) });
  }
}

function pushState() {
  if (!bar || bar.webContents.isDestroyed()) return;
  bar.webContents.send('tabs-state', {
    activeId,
    tabs: tabs.map(({ id, title, favicon }) => ({ id, title, favicon })),
  });
  scheduleSave();
}

function activate(id) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return;
  activeId = id;
  for (const t of tabs) t.view.setVisible(t.id === id);
  tab.view.webContents.focus();
  win.setTitle(tab.title ? `${tab.title} — TK` : 'TK');
  pushState();
}

// ---------- navigation guards ----------
const authActive = (tab) => Date.now() < tab.authUntil;

// Returns true if the navigation may proceed in-app.
function allowNavigation(tab, url) {
  const kind = classify(url, { authActive: authActive(tab) });
  if (kind === 'tk') return true;
  if (kind === 'auth') {
    if (startsAuth(url)) tab.authUntil = Date.now() + AUTH_WINDOW_MS;
    log('auth (in-app):', url);
    return true;
  }
  if (kind === 'external') {
    log('external:', url);
    openExternal(url);
  }
  return false;
}

function openExternal(url) {
  try {
    const u = new URL(url);
    if (['http:', 'https:', 'mailto:'].includes(u.protocol)) shell.openExternal(url);
  } catch {}
}

function guardNavigation(wc, tab) {
  const handler = (event, url) => {
    if (!allowNavigation(tab, url)) event.preventDefault();
  };
  wc.on('will-navigate', handler);
  wc.on('will-redirect', handler);
}

function openAuthPopup(tab) {
  return {
    action: 'allow',
    overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, icon: iconPath() },
  };
}

function iconPath() {
  return path.join(__dirname, '..', 'build', 'icon.png');
}

// ---------- tabs ----------
function createTab(url, { activateTab = true } = {}) {
  const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true } });
  const wc = view.webContents;
  const tab = { id: ++seq, view, title: '', favicon: '', authUntil: 0 };
  tabs.push(tab);
  win.contentView.addChildView(view);
  view.setVisible(false);
  layout();

  guardNavigation(wc, tab);

  wc.setWindowOpenHandler(({ url: target }) => {
    const kind = classify(target, { authActive: authActive(tab) });
    if (kind === 'tk') {
      createTab(target);
    } else if (kind === 'auth') {
      if (startsAuth(target)) tab.authUntil = Date.now() + AUTH_WINDOW_MS;
      log('auth popup:', target);
      return openAuthPopup(tab);
    } else if (kind === 'external') {
      log('external (popup):', target);
      openExternal(target);
    }
    return { action: 'deny' };
  });

  wc.on('did-create-window', (child) => {
    guardNavigation(child.webContents, tab);
    child.webContents.setWindowOpenHandler(({ url: t }) => {
      if (classify(t) === 'tk') createTab(t);
      else openExternal(t);
      return { action: 'deny' };
    });
  });

  wc.on('page-title-updated', (_e, title) => {
    tab.title = title;
    if (tab.id === activeId) win.setTitle(`${title} — TK`);
    pushState();
  });
  wc.on('page-favicon-updated', (_e, favicons) => {
    tab.favicon = favicons[0] || '';
    pushState();
  });
  wc.on('did-navigate', scheduleSave);
  wc.on('did-navigate-in-page', scheduleSave);

  wc.on('context-menu', (_e, p) => {
    const items = [];
    if (p.linkURL) {
      items.push(
        { label: 'Open Link in New Tab', visible: classify(p.linkURL) === 'tk', click: () => createTab(p.linkURL) },
        { label: 'Open Link in Browser', click: () => openExternal(p.linkURL) },
        { label: 'Copy Link Address', click: () => require('electron').clipboard.writeText(p.linkURL) },
        { type: 'separator' },
      );
    }
    if (p.isEditable) items.push({ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' });
    if (p.selectionText || p.isEditable) items.push({ role: 'copy' });
    if (p.isEditable) items.push({ role: 'paste' }, { role: 'selectAll' });
    if (DEBUG) items.push({ type: 'separator' }, { label: 'Inspect', click: () => wc.inspectElement(p.x, p.y) });
    if (items.length) Menu.buildFromTemplate(items).popup();
  });

  wc.loadURL(url);
  if (activateTab) activate(tab.id);
  else pushState();
  return tab;
}

function closeTab(id) {
  const i = tabs.findIndex((t) => t.id === id);
  if (i === -1) return;
  const [tab] = tabs.splice(i, 1);
  win.contentView.removeChildView(tab.view);
  tab.view.webContents.close();
  if (!tabs.length) {
    win.close();
    return;
  }
  if (activeId === id) activate(tabs[Math.min(i, tabs.length - 1)].id);
  else pushState();
}

function cycle(delta) {
  const i = tabs.findIndex((t) => t.id === activeId);
  if (i !== -1) activate(tabs[(i + delta + tabs.length) % tabs.length].id);
}

const activeTab = () => tabs.find((t) => t.id === activeId);

// ---------- menu / shortcuts ----------
function buildMenu() {
  const nth = (n) => ({
    label: `Tab ${n}`,
    accelerator: `CmdOrCtrl+${n}`,
    click: () => { const t = n === 9 ? tabs[tabs.length - 1] : tabs[n - 1]; if (t) activate(t.id); },
  });
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Note Tab', accelerator: 'CmdOrCtrl+T', click: () => createTab(TK_NEW_NOTE) },
        { label: 'Close Tab', accelerator: 'CmdOrCtrl+W', click: () => activeTab() && closeTab(activeId) },
        { label: 'Next Tab', accelerator: 'Ctrl+Tab', click: () => cycle(1) },
        { label: 'Previous Tab', accelerator: 'Ctrl+Shift+Tab', click: () => cycle(-1) },
        ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(nth),
        ...(isMac ? [] : [{ type: 'separator' }, { role: 'quit' }]),
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => activeTab()?.view.webContents.reload() },
        { label: 'Back', accelerator: 'Alt+Left', click: () => activeTab()?.view.webContents.goBack() },
        { label: 'Forward', accelerator: 'Alt+Right', click: () => activeTab()?.view.webContents.goForward() },
        { type: 'separator' },
        { label: 'Zoom In', accelerator: 'CmdOrCtrl+Plus', click: () => zoom(0.5) },
        { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => zoom(-0.5) },
        { label: 'Actual Size', accelerator: 'CmdOrCtrl+0', click: () => activeTab()?.view.webContents.setZoomLevel(0) },
        { role: 'togglefullscreen' },
        ...(DEBUG ? [{ label: 'Developer Tools', accelerator: 'CmdOrCtrl+Shift+I', click: () => activeTab()?.view.webContents.openDevTools({ mode: 'detach' }) }] : []),
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function zoom(delta) {
  const wc = activeTab()?.view.webContents;
  if (wc) wc.setZoomLevel(wc.getZoomLevel() + delta);
}

// ---------- startup ----------
function createWindow() {
  win = new BaseWindow({ width: 1280, height: 860, minWidth: 600, minHeight: 400, title: 'TK', icon: iconPath() });
  if (!isMac) win.setMenuBarVisibility(false);

  bar = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, 'preload-tabbar.js'), sandbox: true, contextIsolation: true },
  });
  win.contentView.addChildView(bar);
  bar.webContents.loadFile(path.join(__dirname, 'tabbar.html'));
  // The tab bar is local UI only: never let it navigate or open windows.
  bar.webContents.on('will-navigate', (e) => e.preventDefault());
  bar.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.on('resize', layout);
  win.on('closed', () => { win = null; bar = null; tabs = []; });

  const saved = loadSavedTabs();
  saved.urls.forEach((u) => createTab(u, { activateTab: false }));
  layout();
  activate(tabs[saved.active].id);
}

const fromBar = (e) => bar && e.sender === bar.webContents;
ipcMain.on('tab-select', (e, id) => fromBar(e) && activate(id));
ipcMain.on('tab-close', (e, id) => fromBar(e) && closeTab(id));
ipcMain.on('tab-new', (e) => fromBar(e) && createTab(TK_NEW_NOTE));
ipcMain.on('tabbar-ready', (e) => fromBar(e) && pushState());

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  // Google refuses OAuth in UAs that identify as Electron; present as plain Chrome.
  const ua = session.defaultSession.getUserAgent().replace(/\s*Electron\/\S+/, '').replace(/\s*tk\/\S+/i, '');
  session.defaultSession.setUserAgent(ua);
  buildMenu();
  createWindow();
});

app.on('window-all-closed', () => app.quit());
