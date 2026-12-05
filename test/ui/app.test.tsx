// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../../src/renderer/src/App';
import { installMockApi } from './mockApi';

let mock: ReturnType<typeof installMockApi>;

async function renderApp() {
  const r = render(<App />);
  await screen.findAllByText('Enshrouded');
  return r;
}
const rail = () => document.querySelector('.rail') as HTMLElement;
const goto = (title: 'Início' | 'Biblioteca' | 'Atualizações') => fireEvent.click(within(rail()).getByTitle(title));
const cards = () => [...document.querySelectorAll<HTMLElement>('.card')];
const libTitles = () => [...document.querySelectorAll('.grid .tile-caption .title, .grid .list-row .title')].map((e) => e.textContent);
const pill = (label: RegExp) =>
  [...document.querySelectorAll<HTMLButtonElement>('.filter-row .dd-btn')].find((b) => label.test(b.textContent ?? ''))!;
const pickOption = (label: string) => {
  const item = [...document.querySelectorAll<HTMLButtonElement>('.dd-menu .dd-item')].find((b) => b.textContent?.startsWith(label));
  if (!item) throw new Error(`option ${label} not found`);
  fireEvent.click(item);
};

beforeEach(() => {
  localStorage.clear();
  mock = installMockApi();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  Element.prototype.scrollBy = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Início', () => {
  it('shows the highlight and store-style cards', async () => {
    await renderApp();
    expect(document.querySelector('.hero')).not.toBeNull();
    expect(cards().length).toBeGreaterThan(0);
    expect(screen.getAllByText('GOG · Por Instalar').length).toBeGreaterThan(0);
  });
  it('has one "not installed" row per platform, and titles in title case', async () => {
    await renderApp();
    const heads = [...document.querySelectorAll('.row-section h2')].map((h) => h.textContent);
    expect(heads).toContain('Epic Games · Por Instalar');
    expect(heads).toContain('GOG · Por Instalar');
    expect(heads).not.toContain('Steam · Por Instalar'); // every Steam game here is installed
    expect(heads).toContain('Mais Jogados');
    const epic = [...document.querySelectorAll('.row-section')].find((s) => s.querySelector('h2')?.textContent === 'Epic Games · Por Instalar')!;
    expect([...epic.querySelectorAll('.card-title')].map((c) => c.textContent)).toEqual(['Alan Wake']);
  });

  it('toggles a favourite from the star on a card', async () => {
    await renderApp();
    const card = cards().find((c) => c.textContent?.includes('Palworld'))!;
    fireEvent.click(card.querySelector('.card-fav')!);
    await waitFor(() => expect(mock.settings().favorites).toContain('steam:Palworld'));
    expect(document.querySelector('.details')).toBeNull(); // the star must not open the details
  });

  it('"Instalar" on a card opens the install, not the details', async () => {
    await renderApp();
    const card = cards().find((c) => c.textContent?.includes('Alan Wake'))!;
    fireEvent.click(within(card).getByText('Instalar'));
    await waitFor(() => expect(mock.api.run).toHaveBeenCalledWith({ kind: 'url', url: 'epic://install/Alan Wake' }));
    expect(document.querySelector('.details')).toBeNull();
  });

  it('opens the details when a card is clicked', async () => {
    await renderApp();
    fireEvent.click(cards().find((c) => c.textContent?.includes('Palworld'))!);
    await waitFor(() => expect(document.querySelector('.details')?.textContent).toContain('Palworld'));
  });

  it('lists recently played games in the sidebar', async () => {
    await renderApp();
    const recent = document.querySelector('.rail-recent')!;
    expect(recent.textContent).toContain('Enshrouded');
  });

  it('in the recently played list, the cover plays and the name opens the details', async () => {
    await renderApp();
    fireEvent.click(document.querySelector('.rail-recent [aria-label="Jogar Enshrouded"]')!);
    await waitFor(() => expect(mock.api.run).toHaveBeenCalledWith({ kind: 'url', url: 'steam://launch/Enshrouded' }));
    fireEvent.click(document.querySelector('.rail-recent .recent-text')!);
    await waitFor(() => expect(document.querySelector('.details')?.textContent).toContain('Enshrouded'));
  });

  it('the download badge on a library tile opens the install', async () => {
    await renderApp();
    goto('Biblioteca');
    fireEvent.click(await screen.findByLabelText('Instalar Alan Wake'));
    await waitFor(() => expect(mock.api.run).toHaveBeenCalledWith({ kind: 'url', url: 'epic://install/Alan Wake' }));
    expect(document.querySelector('.details')).toBeNull();
  });

  it('clicking the logo expands and collapses the sidebar, and remembers it', async () => {
    await renderApp();
    const logo = document.querySelector('.rail-top') as HTMLElement;
    expect(rail().classList.contains('open')).toBe(false);
    fireEvent.click(logo);
    expect(rail().classList.contains('open')).toBe(true);
    expect(localStorage.getItem('gc.rail')).toBe('open');
    fireEvent.click(logo);
    expect(rail().classList.contains('open')).toBe(false);
  });
});

describe('Biblioteca', () => {
  it('filters by platform with the pill menu, with counts', async () => {
    await renderApp();
    goto('Biblioteca');
    fireEvent.click(pill(/^Plataforma/));
    const epic = [...document.querySelectorAll('.dd-menu .dd-item')].find((b) => b.textContent?.startsWith('Epic Games'))!;
    expect(epic.textContent).toContain('2');
    pickOption('Epic Games');
    expect(libTitles().sort()).toEqual(['Alan Wake', 'Cyberpunk 2077']);
    expect(pill(/^Plataforma/).textContent).toContain('(1)');
  });

  it('genre counts follow the other filters', async () => {
    await renderApp();
    goto('Biblioteca');
    fireEvent.click(pill(/^Estado/));
    pickOption('Instalados');
    fireEvent.click(pill(/^Géneros/));
    const rpg = [...document.querySelectorAll('.dd-menu .dd-item')].find((b) => b.textContent?.startsWith('RPG'))!;
    expect(rpg.querySelector('.dd-count')?.textContent).toBe('2'); // Enshrouded + Cyberpunk, not the Witcher (not installed)
    pickOption('RPG');
    expect(libTitles().sort()).toEqual(['Cyberpunk 2077', 'Enshrouded']);
  });

  it('the filter panel opens, applies and clears', async () => {
    await renderApp();
    goto('Biblioteca');
    fireEvent.click(document.querySelector('.dd-toggle')!);
    const drawer = document.querySelector('.filter-drawer') as HTMLElement;
    expect(drawer).not.toBeNull();
    fireEvent.click(within(drawer).getByText('Estado'));
    pickOption('Por Instalar');
    expect(libTitles().sort()).toEqual(['Alan Wake', 'The Witcher 3']);
    fireEvent.click(within(drawer).getByText('Limpar'));
    expect(libTitles()).toHaveLength(5);
    fireEvent.click(within(drawer).getByText('Aplicar'));
    expect(document.querySelector('.filter-drawer')).toBeNull();
  });

  it('sorts and switches view', async () => {
    await renderApp();
    goto('Biblioteca');
    fireEvent.click(pill(/Nome \(A–Z\)/));
    pickOption('Nome (Z–A)');
    expect(libTitles()[0]).toBe('The Witcher 3');
    fireEvent.click(screen.getByTitle('Lista'));
    expect(document.querySelector('.grid.list')).not.toBeNull();
  });

  it('search finds games by name', async () => {
    await renderApp();
    fireEvent.change(screen.getByPlaceholderText('Pesquisar na tua biblioteca'), { target: { value: 'witch' } });
    await waitFor(() => expect(libTitles()).toEqual(['The Witcher 3']));
  });

  it('hiding a game removes it from the library', async () => {
    await renderApp();
    goto('Biblioteca');
    fireEvent.click([...document.querySelectorAll<HTMLElement>('.grid .tile')].find((t) => t.textContent?.includes('Palworld'))!);
    fireEvent.click(await screen.findByText('Ocultar jogo'));
    await waitFor(() => expect(mock.settings().hidden).toContain('steam:Palworld'));
  });
});

describe('Jogar', () => {
  it('launches and records the time it was played', async () => {
    await renderApp();
    fireEvent.click(cards().find((c) => c.textContent?.includes('Palworld'))!);
    fireEvent.click(within(document.querySelector('.details') as HTMLElement).getByText('Jogar'));
    await waitFor(() => expect(mock.api.run).toHaveBeenCalledWith({ kind: 'url', url: 'steam://launch/Palworld' }));
    await waitFor(() => expect(mock.settings().lastPlayed?.['steam:Palworld']).toBeTruthy());
  });

  it('uses the game exe when the launcher link fails (Cyberpunk)', async () => {
    mock.api.run.mockImplementation(async (a?: { kind: string }) => (a?.kind === 'url' ? { ok: false, error: 'avariado' } : { ok: true }));
    await renderApp();
    goto('Biblioteca');
    fireEvent.click([...document.querySelectorAll<HTMLElement>('.grid .tile')].find((t) => t.textContent?.includes('Cyberpunk'))!);
    fireEvent.click(within(document.querySelector('.details') as HTMLElement).getByText('Jogar'));
    await waitFor(() =>
      expect(mock.api.run).toHaveBeenLastCalledWith({ kind: 'exe', path: 'D:\\Epic Games\\Cyberpunk2077\\bin\\x64\\Cyberpunk2077.exe' })
    );
  });
});

describe('Atualizações', () => {
  it('"Atualizar tudo agora" starts every pending Steam update', async () => {
    await renderApp();
    goto('Atualizações');
    fireEvent.click(screen.getByText('Atualizar tudo agora'));
    await waitFor(() => expect(mock.api.steamKeepUpdated).toHaveBeenCalledWith(undefined));
  });

  it('the update button of one Steam game starts only that game', async () => {
    await renderApp();
    goto('Biblioteca');
    fireEvent.click([...document.querySelectorAll<HTMLElement>('.grid .tile')].find((t) => t.textContent?.includes('Enshrouded'))!);
    fireEvent.click(within(document.querySelector('.details') as HTMLElement).getByText('Atualizar agora'));
    await waitFor(() => expect(mock.api.steamKeepUpdated).toHaveBeenCalledWith(['1203220']));
  });

  it('does nothing when the confirmation is cancelled', async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    await renderApp();
    goto('Atualizações');
    fireEvent.click(screen.getByText('Atualizar tudo agora'));
    await act(async () => {});
    expect(mock.api.steamKeepUpdated).not.toHaveBeenCalled();
  });

  it('other platforms open their own update action', async () => {
    await renderApp();
    goto('Biblioteca');
    fireEvent.click([...document.querySelectorAll<HTMLElement>('.grid .tile')].find((t) => t.textContent?.includes('Cyberpunk'))!);
    fireEvent.click(within(document.querySelector('.details') as HTMLElement).getByText('Atualizar'));
    await waitFor(() => expect(mock.api.run).toHaveBeenCalledWith({ kind: 'url', url: 'com.epicgames.launcher://apps/x?action=launch' }));
  });
});

describe('Contas: EA, Ubisoft e Battle.net pela web', () => {
  it('each has "Entrar" (app window only), and signing in shows the account', async () => {
    mock = installMockApi();
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Contas'));
    await screen.findByText('Ligadas pelo PC (alternativa)');
    const acc = (name: string) => [...document.querySelectorAll<HTMLElement>('.account')].find((a) => a.querySelector('.account-name')?.textContent === name && a.querySelector('button.primary')?.textContent === 'Entrar');
    for (const n of ['EA app', 'Ubisoft Connect', 'Battle.net']) expect(acc(n), n).toBeTruthy();
    expect(within(acc('EA app')!).queryByText('ou no navegador')).toBeNull();
    mock.api.accounts.mockResolvedValue({ ubisoft: { displayName: 'Joao' } } as never);
    fireEvent.click(within(acc('Ubisoft Connect')!).getByText('Entrar'));
    await waitFor(() => expect(mock.api.connectAccount).toHaveBeenCalledWith('ubisoft'));
    expect(await screen.findByText('Ligado como Joao')).toBeTruthy();
  });
});

describe('Contas e Definições', () => {
  it('connects an Epic account through the browser and a pasted code', async () => {
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Contas'));
    await screen.findByText('Ligadas pelo PC (alternativa)');
    const epicRow = [...document.querySelectorAll<HTMLElement>('.account')].find((a) => a.textContent?.startsWith('Epic Games'))!;
    fireEvent.click(within(epicRow).getByText('Entrar no navegador'));
    await waitFor(() => expect(mock.api.openBrowserLogin).toHaveBeenCalledWith('epic'));
    const box = await screen.findByPlaceholderText('Cola aqui');
    fireEvent.change(box, { target: { value: '{"authorizationCode":"0123456789abcdef0123456789abcdef"}' } });
    fireEvent.click(screen.getByText('Concluir'));
    await waitFor(() => expect(mock.api.submitLoginCode).toHaveBeenCalledWith('epic', '{"authorizationCode":"0123456789abcdef0123456789abcdef"}'));
    await waitFor(() => expect(screen.queryByPlaceholderText('Cola aqui')).toBeNull());
  });

  it('Xbox logs in in an app window; GOG in the browser (its human check fails in app windows)', async () => {
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Contas'));
    await screen.findByText('Ligadas pelo PC (alternativa)');
    const row = (n: string) => [...document.querySelectorAll<HTMLElement>('.account')].find((a) => a.textContent?.startsWith(n))!;
    expect(within(row('Xbox')).queryByText('Entrar no navegador')).toBeNull();
    fireEvent.click(within(row('Xbox')).getByText('Entrar'));
    await waitFor(() => expect(mock.api.connectAccount).toHaveBeenCalledWith('xbox'));
    fireEvent.click(within(row('GOG')).getByText('Entrar no navegador'));
    await waitFor(() => expect(mock.api.openBrowserLogin).toHaveBeenCalledWith('gog'));
    // The app window stays as a second choice
    expect(within(row('GOG')).getByText('Entrar numa janela da app')).toBeTruthy();
  });

  it('platforms without login can be linked and unlinked by the user', async () => {
    mock = installMockApi(undefined, {}, [
      { platform: 'battlenet', ok: true, games: [], unlinked: { installedCount: 1 } },
      { platform: 'ubisoft', ok: true, notFound: true, games: [] },
      { platform: 'ea', ok: true, games: [], unlinked: { installedCount: 1 } }
    ]);
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Contas'));
    await screen.findByText('Ligadas pelo PC (alternativa)');
    // The launcher rows under "Ligadas pelo PC" (the account rows above have their own login)
    const row = (name: RegExp) => [...document.querySelectorAll<HTMLElement>('.account.launcher')].find((a) => name.test(a.textContent ?? ''))!;
    expect(row(/^Battle\.net/).textContent).toContain('Não ligado · encontrei o launcher e 1 jogo instalado');
    expect((within(row(/^Ubisoft/)).getByText('Ligar') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(row(/^Battle\.net/)).getByText('Ligar'));
    // Uses the account signed into the launcher, and only after the user confirms
    expect(await within(row(/^Battle\.net/)).findByText('j***@gmail.com')).toBeTruthy();
    expect(mock.settings().linkedPlatforms ?? []).toEqual([]);
    fireEvent.click(within(row(/^Battle\.net/)).getByText('Ligar esta conta'));
    await waitFor(() => expect(mock.settings().linkedPlatforms).toEqual(['battlenet']));
    await waitFor(() => expect(row(/^Battle\.net/).textContent).toContain('Ligado como j***@gmail.com'));
    fireEvent.click(await within(row(/^Battle\.net/)).findByText('Desligar'));
    await waitFor(() => expect(mock.settings().linkedPlatforms).toEqual([]));
    expect(mock.api.forgetPlatform).toHaveBeenCalledWith('battlenet');
    // Without a session in the launcher: open it, never link on its own
    fireEvent.click(within(row(/^EA app/)).getByText('Ligar'));
    fireEvent.click(await within(row(/^EA app/)).findByText('Abrir o launcher'));
    await waitFor(() => expect(mock.api.run).toHaveBeenCalledWith({ kind: 'url', url: 'origin2://' }));
    expect(mock.settings().linkedPlatforms).toEqual([]);
  });

  it('Steam links with the Web API key first; browser sign-in only when no SteamID is found', async () => {
    mock.api.steamSignIn.mockResolvedValue({ ok: true, steamId: '76561197960287930' } as never);
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Contas'));
    await screen.findByText('Ligadas pelo PC (alternativa)');
    const steamRow = document.querySelector('.steam-account') as HTMLElement;
    fireEvent.click(within(steamRow).getByText('Ligar com Web API key'));
    const box = await within(steamRow).findByPlaceholderText('Cola aqui a tua Web API key');
    expect(mock.api.steamSignIn).not.toHaveBeenCalled(); // no browser by default
    expect((box as HTMLInputElement).type).toBe('password');
    fireEvent.change(box, { target: { value: 'KEY123' } });
    // No Steam account on this (mock) PC: the browser is offered only to learn the SteamID
    expect((within(steamRow).getByText('Concluir') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(steamRow).getByText('Entrar no navegador'));
    await waitFor(() => expect(mock.api.steamSignIn).toHaveBeenCalled());
    await waitFor(() => expect((within(steamRow).getByText('Concluir') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(within(steamRow).getByText('Concluir'));
    await waitFor(() =>
      expect(mock.api.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ steamApiKey: 'KEY123', steamId: '76561197960287930' }))
    );
  });

  it('"Desligar" on the Steam row asks, then removes the key and the SteamID', async () => {
    mock = installMockApi(undefined, { hasSteamApiKey: true, steamId: '76561197960287930' });
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Contas'));
    await screen.findByText('Ligadas pelo PC (alternativa)');
    const steamRow = document.querySelector('.steam-account') as HTMLElement;
    expect(steamRow.textContent).toContain('Ligado como 76561197960287930');
    expect(steamRow.querySelector('input')).toBeNull(); // the saved key is never shown
    fireEvent.click(within(steamRow).getByText('Desligar'));
    // Everything about Steam is forgotten (key, SteamID, cached data), then the settings are saved
    await waitFor(() => expect(mock.api.forgetPlatform).toHaveBeenCalledWith('steam'));
    await waitFor(() => expect(mock.api.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ steamId: '' })));
  });

  it('disconnecting Epic asks first and only then logs out', async () => {
    mock = installMockApi();
    mock.api.accounts.mockResolvedValue({ epic: { displayName: 'joao' } } as never);
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Contas'));
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.click(await screen.findByText('Desligar'));
    expect(mock.api.disconnectAccount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Desligar'));
    await waitFor(() => expect(mock.api.disconnectAccount).toHaveBeenCalledWith('epic'));
  });

  it('keeps running next to the clock by default, and can be turned off', async () => {
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Definições'));
    const box = (await screen.findByText(/continuar a correr na área de notificação/)).previousElementSibling as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    fireEvent.click(screen.getByText('Guardar e atualizar'));
    await waitFor(() => expect(mock.settings().minimizeToTray).toBe(false));
  });

  it('uninstalls an installed game only after confirming', async () => {
    await renderApp();
    goto('Biblioteca');
    const tile = [...document.querySelectorAll<HTMLElement>('.grid .tile')].find((t) => t.textContent?.includes('Enshrouded'))!;
    fireEvent.click(within(tile).getByTitle('Mais opções'));
    const menu = document.body.querySelector(':scope > .menu') as HTMLElement;
    const item = [...menu.querySelectorAll('button')].find((b) => /Desinstalar/.test(b.textContent ?? ''))!;
    const uninstall = { kind: 'url', url: 'steam://uninstall/1203220' };
    (window.confirm as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce(false);
    fireEvent.click(item);
    expect(mock.api.run).not.toHaveBeenCalledWith(uninstall);
    // Not offered for games that aren't installed
    const notInstalled = [...document.querySelectorAll<HTMLElement>('.grid .tile')].find((t) => t.querySelector('.tile-dl'))!;
    fireEvent.click(within(notInstalled).getByTitle('Mais opções'));
    const menu2 = document.body.querySelector(':scope > .menu') as HTMLElement;
    expect([...menu2.querySelectorAll('button')].some((b) => /Desinstalar/.test(b.textContent ?? ''))).toBe(false);
  });

  it('uninstalls from the details after confirming', async () => {
    await renderApp();
    goto('Biblioteca');
    const tile = [...document.querySelectorAll<HTMLElement>('.grid .tile')].find((t) => t.textContent?.includes('Enshrouded'))!;
    fireEvent.click(tile);
    fireEvent.click(await screen.findByText('Desinstalar…'));
    await waitFor(() => expect(mock.api.run).toHaveBeenCalledWith({ kind: 'url', url: 'steam://uninstall/1203220' }));
  });

  it('adds a manual game in the settings and saves', async () => {
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Definições'));
    fireEvent.click(await screen.findByRole('tab', { name: 'Plataformas' }));
    mock.api.pickExe.mockResolvedValue('C:\\Jogos\\x.exe' as never);
    fireEvent.change(await screen.findByPlaceholderText('Nome'), { target: { value: 'Jogo X' } });
    // The path can only come from the file dialog
    const exe = screen.getByPlaceholderText('Escolhe o .exe do jogo') as HTMLInputElement;
    expect(exe.readOnly).toBe(true);
    fireEvent.click(screen.getByText('Escolher…'));
    await waitFor(() => expect(exe.value).toBe('C:\\Jogos\\x.exe'));
    fireEvent.click(screen.getByText('Adicionar'));
    fireEvent.click(screen.getByText('Guardar e atualizar'));
    await waitFor(() => expect(mock.settings().manualGames.map((g) => g.title)).toContain('Jogo X'));
  });
});

describe('Separadores das Definições', () => {
  it('shows Idioma first, with the tray option and the error log, and keeps changes across tabs', async () => {
    mock = installMockApi();
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Definições'));
    expect((await screen.findAllByRole('tab')).map((b) => b.textContent)).toEqual(['Idioma', 'Início', 'Plataformas']);
    expect(screen.getByText(/área de notificação/)).toBeTruthy();
    expect(screen.getByText('Registos de Erros')).toBeTruthy();
    expect(screen.queryByText('Adicionar Jogo à Mão')).toBeNull();
    expect(screen.queryByLabelText('Steam · Instalados')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Início' }));
    fireEvent.click(screen.getByLabelText('Steam · Instalados'));
    expect(screen.queryByText(/área de notificação/)).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Plataformas' }));
    expect(screen.getByText('Adicionar Jogo à Mão')).toBeTruthy();
    expect(screen.queryByLabelText('Steam · Instalados')).toBeNull();
    fireEvent.click(screen.getByText('Guardar e atualizar'));
    await waitFor(() => expect(mock.api.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ homeHidden: ['steam:installed'] })));
  });
});

describe('Notas de "só os instalados" em Contas', () => {
  it('shows the note on the launcher rows and again before linking', async () => {
    mock = installMockApi(undefined, {}, [{ platform: 'battlenet', ok: true, games: [], unlinked: { installedCount: 1 } }]);
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Contas'));
    const rowIn = (sel: string, name: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((a) => a.querySelector('.account-name')?.textContent === name)!;
    const row = (name: string) => rowIn('.overlay .account.launcher', name) ?? rowIn('.overlay .account', name);
    await waitFor(() => expect(row('Epic Games Launcher')).toBeTruthy());
    expect(row('Epic Games Launcher').textContent).toContain('Pelo launcher só vejo os jogos instalados');
    expect(row('GOG Galaxy').textContent).toContain('Pelo GOG Galaxy só vejo os jogos que ele já sincronizou');
    for (const n of ['EA app', 'Ubisoft Connect', 'Battle.net']) expect(row(n).textContent).toContain(`usa “Entrar” na linha ${n} acima`);
    expect(row('Outros Launchers').textContent).toContain('só consigo mostrar os jogos instalados');
    expect(row('Steam').textContent).toContain('Ligar com Web API key');
    expect(row('Xbox / Microsoft Store').textContent).toContain('só indica os jogos que já jogaste');
    fireEvent.click(within(row('Battle.net')).getByText('Ligar'));
    const warn = await waitFor(() => {
      const w = row('Battle.net').querySelector('.launcher-warn');
      expect(w).toBeTruthy();
      return w!;
    });
    expect(warn.textContent).toContain('Pelo launcher só vejo os jogos instalados');
    expect(within(row('Battle.net')).getByText('Ligar esta conta')).toBeTruthy();
  });
});

describe('Menu ⋯ dos mosaicos', () => {
  it('opens the game folder from the tile menu', async () => {
    await renderApp();
    goto('Biblioteca');
    const tile = [...document.querySelectorAll<HTMLElement>('.grid .tile')].find((t) => t.textContent?.includes('Cyberpunk'))!;
    fireEvent.click(within(tile).getByTitle('Mais opções'));
    const menu = document.body.querySelector(':scope > .menu') as HTMLElement;
    const folder = [...menu.querySelectorAll('button')].find((b) => /pasta/i.test(b.textContent ?? ''));
    expect(folder).toBeTruthy();
    fireEvent.click(folder!);
    await waitFor(() => expect(mock.api.run).toHaveBeenCalledWith({ kind: 'folder', path: 'D:\\Epic Games\\Cyberpunk2077' }));
  });
});

describe('Capa de um jogo manual', () => {
  it('can be a photo picked on the PC', async () => {
    mock = installMockApi();
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Definições'));
    fireEvent.click(await screen.findByRole('tab', { name: 'Plataformas' }));
    fireEvent.click(await screen.findByText('Escolher foto…'));
    await waitFor(() => expect(mock.api.pickImage).toHaveBeenCalled());
    expect(await screen.findByDisplayValue('Foto escolhida do PC')).toBeTruthy();
    expect(document.querySelector('.cover-preview')?.getAttribute('src')).toBe('ghimg://custom/abc.png');
  });
});

describe('Linhas do Início', () => {
  const heads = () => [...document.querySelectorAll('.row-section h2')].map((h) => h.textContent);
  it('shows installed and not installed rows per platform', async () => {
    mock = installMockApi();
    await renderApp();
    expect(heads()).toEqual(expect.arrayContaining(['Steam · Instalados', 'Epic Games · Instalados', 'Epic Games · Por Instalar', 'GOG · Por Instalar']));
    expect(heads()).not.toContain('GOG · Instalados'); // no installed GOG game
  });
  it('hides the rows turned off in Definições', async () => {
    mock = installMockApi(undefined, { homeHidden: ['epic:installed', 'mostPlayed'] });
    await renderApp();
    expect(heads()).not.toContain('Epic Games · Instalados');
    expect(heads()).not.toContain('Mais Jogados');
    expect(heads()).toContain('Epic Games · Por Instalar');
  });
  it('Definições › Início turns a row off and saves it', async () => {
    mock = installMockApi();
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Definições'));
    fireEvent.click(await screen.findByRole('tab', { name: 'Início' }));
    fireEvent.click(await screen.findByLabelText('Steam · Por Instalar'));
    fireEvent.click(screen.getByLabelText('Steam · Instalados'));
    fireEvent.click(screen.getByText('Guardar e atualizar'));
    await waitFor(() =>
      expect(mock.api.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ homeHidden: ['steam:notInstalled', 'steam:installed'] }))
    );
  });
});

describe('Ordem das linhas do Início', () => {
  const heads = () => [...document.querySelectorAll('.row-section h2')].map((h) => h.textContent);
  it('follows the saved order', async () => {
    mock = installMockApi(undefined, { homeOrder: ['gog:notInstalled', 'epic:notInstalled', 'favorites'] });
    await renderApp();
    expect(heads().slice(0, 2)).toEqual(['GOG · Por Instalar', 'Epic Games · Por Instalar']);
    expect(heads()).toContain('Mais Jogados'); // rows missing from the saved order still show, after
  });
  it('moves a row with ↑ in Definições › Início and saves the order', async () => {
    mock = installMockApi();
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Definições'));
    fireEvent.click(await screen.findByRole('tab', { name: 'Início' }));
    fireEvent.click(await screen.findByLabelText('Subir Mais Jogados'));
    expect((screen.getByLabelText('Subir Mais Jogados') as HTMLButtonElement).disabled).toBe(true); // now first
    fireEvent.click(screen.getByText('Guardar e atualizar'));
    await waitFor(() => expect(mock.api.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ homeOrder: expect.arrayContaining(['mostPlayed']) })));
    const saved = (mock.api.saveSettings.mock.calls.at(-1)![0] as { homeOrder: string[] }).homeOrder;
    expect(saved.slice(0, 3)).toEqual(['mostPlayed', 'favorites', 'installed']);
  });
});

describe('Idioma', () => {
  it('shows the app in English when that language is chosen', async () => {
    mock = installMockApi(undefined, { language: 'en' });
    render(<App />);
    await screen.findAllByText('Enshrouded');
    expect(within(rail()).getByTitle('Library')).toBeTruthy();
    expect(within(rail()).getByTitle('Settings')).toBeTruthy();
    expect(screen.getByPlaceholderText('Search your library')).toBeTruthy();
  });

  it('switches to English in the settings', async () => {
    await renderApp();
    fireEvent.click(within(rail()).getByTitle('Definições'));
    fireEvent.click(await screen.findByText('English'));
    fireEvent.click(screen.getByText('Guardar e atualizar'));
    await waitFor(() => expect(mock.settings().language).toBe('en'));
    await waitFor(() => expect(within(rail()).getByTitle('Library')).toBeTruthy());
  });
});

describe('Nome da conta do launcher', () => {
  it('is translated for every platform', async () => {
    const { accountLabel } = await import('../../src/renderer/src/AccountsDialog');
    expect(accountLabel('conta EA n.º …5659')).toMatch(/EA/);
    expect(accountLabel('conta Hytale')).toMatch(/Hytale/);
    expect(accountLabel('j***@gmail.com')).toBe('j***@gmail.com');
  });
});
