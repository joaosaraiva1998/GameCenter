import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';

const appEvents = new EventEmitter();
const trays: { destroyed: boolean; menu: { label?: string; click?: () => void }[]; handlers: Record<string, () => void>; displayBalloon: ReturnType<typeof vi.fn> }[] = [];
vi.mock('electron', () => ({
  app: { on: (e: string, f: () => void) => appEvents.on(e, f), quit: vi.fn() },
  Menu: { buildFromTemplate: (t: unknown) => t },
  nativeImage: { createFromDataURL: () => ({}) },
  Tray: class {
    destroyed = false;
    constructor() {
      trays.push(this);
    }
    setToolTip() {}
    menu: { label?: string; click?: () => void }[] = [];
    setContextMenu(m: { label?: string; click?: () => void }[]) {
      this.menu = m;
    }
    handlers: Record<string, () => void> = {};
    on(e: string, f: () => void) {
      this.handlers[e] = f;
    }
    displayBalloon = vi.fn();
    destroy() {
      this.destroyed = true;
    }
  }
}));

const { attachTrayBehaviour, setupTray } = await import('../src/main/tray');

function fakeWindow() {
  const w = Object.assign(new EventEmitter(), { hide: vi.fn(), show: vi.fn(), focus: vi.fn(), restore: vi.fn(), minimize: vi.fn(), isMinimized: () => false, isVisible: () => true, setSkipTaskbar: vi.fn() });
  return w as unknown as Electron.BrowserWindow & EventEmitter & { hide: ReturnType<typeof vi.fn> };
}
const close = (w: EventEmitter) => {
  const e = { prevented: false, preventDefault() { this.prevented = true; } };
  w.emit('close', e);
  return e.prevented;
};

describe('tray', () => {
  it('off: closing really closes', () => {
    const w = fakeWindow();
    attachTrayBehaviour(w);
    setupTray(w, false);
    expect(close(w)).toBe(false);
    expect(w.hide).not.toHaveBeenCalled();
  });
  it('on: closing hides to the tray (once with a tip); minimizing stays in the taskbar; quitting still quits', () => {
    const w = fakeWindow();
    attachTrayBehaviour(w);
    setupTray(w, true);
    const tray = trays.at(-1)!;
    expect(tray.destroyed).toBe(false);
    expect(close(w)).toBe(true);
    expect(close(w)).toBe(true);
    expect(w.hide).toHaveBeenCalledTimes(2);
    expect(tray.displayBalloon).toHaveBeenCalledTimes(1);
    w.emit('minimize', {});
    expect(w.hide).toHaveBeenCalledTimes(2);
    // The icon's menu and a click on it minimize the window
    tray.menu.find((i) => i.label === 'Minimizar a janela')!.click!();
    tray.handlers.click();
    expect(w.minimize).toHaveBeenCalledTimes(2);
    appEvents.emit('before-quit');
    expect(close(w)).toBe(false);
  });
  it('turning it off removes the icon', () => {
    const w = fakeWindow();
    setupTray(w, false);
    expect(trays.at(-1)?.destroyed).toBe(true);
  });
});
