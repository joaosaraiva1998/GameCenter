import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';

const appEvents = new EventEmitter();
const trays: { destroyed: boolean }[] = [];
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
    setContextMenu() {}
    on() {}
    destroy() {
      this.destroyed = true;
    }
  }
}));

const { attachTrayBehaviour, setupTray } = await import('../src/main/tray');

function fakeWindow() {
  const w = Object.assign(new EventEmitter(), { hide: vi.fn(), show: vi.fn(), focus: vi.fn(), restore: vi.fn(), isMinimized: () => false, setSkipTaskbar: vi.fn() });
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
  it('on: closing or minimizing hides to the tray; quitting still quits', () => {
    const w = fakeWindow();
    attachTrayBehaviour(w);
    setupTray(w, true);
    expect(trays.at(-1)?.destroyed).toBe(false);
    expect(close(w)).toBe(true);
    w.emit('minimize', {});
    expect(w.hide).toHaveBeenCalledTimes(2);
    appEvents.emit('before-quit');
    expect(close(w)).toBe(false);
  });
  it('turning it off removes the icon', () => {
    const w = fakeWindow();
    setupTray(w, false);
    expect(trays.at(-1)?.destroyed).toBe(true);
  });
});
