import path from 'node:path';
import { Game, ScanResult, Settings } from '../../shared/types';
import { exists } from '../util/fs';

export async function scanManual(settings: Settings): Promise<ScanResult> {
  const games: Game[] = await Promise.all(
    settings.manualGames.map(async (m) => ({
      id: `manual:${m.id}`,
      platform: 'manual' as const,
      platformGameId: m.id,
      title: m.title,
      installed: await exists(m.exePath),
      installPath: path.dirname(m.exePath),
      coverUrl: m.coverUrl,
      launch: {
        kind: 'exe' as const,
        path: m.exePath,
        cwd: path.dirname(m.exePath),
        args: m.args ? m.args.split(' ').filter(Boolean) : []
      }
    }))
  );
  return { platform: 'manual', ok: true, notFound: games.length === 0, games };
}
