import { t as tr } from '../shared/i18n';
import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron';
import { TRAY_ICON_PNG } from './trayIcon';

let tray: Tray | null = null;
let enabled = false;
let quitting = false;

app.on('before-quit', () => {
  quitting = true;
});

function show(win: BrowserWindow): void {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/**
 * With "minimize to tray" on, minimizing or closing the window hides it next
 * to the clock; the tray icon brings it back, and "Sair" really quits.
 */
export function setupTray(win: BrowserWindow, on: boolean): void {
  enabled = on;
  if (!on) {
    tray?.destroy();
    tray = null;
    win.setSkipTaskbar(false);
    return;
  }
  if (tray) return;
  tray = new Tray(nativeImage.createFromDataURL(TRAY_ICON_PNG));
  tray.setToolTip('Game Hub');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: tr('Abrir o Game Hub'), click: () => show(win) },
      { type: 'separator' },
      { label: tr('Sair'), click: () => app.quit() }
    ])
  );
  tray.on('click', () => show(win));
}

/** Hooks the window once; the behaviour follows the current setting. */
export function attachTrayBehaviour(win: BrowserWindow): void {
  // 'minimize' isn't in Electron's typings for every version, hence the cast
  (win as unknown as NodeJS.EventEmitter).on('minimize', (e: Electron.Event) => {
    if (!enabled) return;
    e.preventDefault?.();
    win.hide();
  });
  win.on('close', (e) => {
    if (!enabled || quitting) return;
    e.preventDefault();
    win.hide();
  });
}
