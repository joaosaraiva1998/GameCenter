import { t as tr } from '../shared/i18n';
import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron';
import { TRAY_ICON_PNG } from './trayIcon';

let tray: Tray | null = null;
let enabled = false;
let quitting = false;

app.on('before-quit', () => {
  quitting = true;
});

function minimize(win: BrowserWindow): void {
  if (!win.isVisible()) win.show();
  win.minimize();
}

function show(win: BrowserWindow): void {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/**
 * With "keep running" on (the default), closing the window hides it next to the clock
 * and the app keeps running; the tray icon brings it back, and "Sair" really quits.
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
      { label: tr('Minimizar a janela'), click: () => minimize(win) },
      { type: 'separator' },
      { label: tr('Sair'), click: () => app.quit() }
    ])
  );
  // A click on the icon brings the window up, or minimizes it if it's already up
  tray.on('click', () => (win.isVisible() && !win.isMinimized() ? minimize(win) : show(win)));
}

/** Hooks the window once; the behaviour follows the current setting. */
export function attachTrayBehaviour(win: BrowserWindow): void {
  // Minimizing keeps the window in the taskbar as usual; closing sends it next to the clock
  let told = false;
  win.on('close', (e) => {
    if (!enabled || quitting) return;
    e.preventDefault();
    win.hide();
    if (!told && tray) {
      told = true;
      tray.displayBalloon({ title: 'Game Hub', content: tr('O Game Hub continua a correr aqui. Para sair, usa "Sair" neste ícone.') });
    }
  });
}
