import path from 'node:path';
import { promises as fs } from 'node:fs';
import { Game, ScanResult } from '../../shared/types';
import { powershell } from '../util/exec';
import { listDir } from '../util/fs';

const SCRIPT = `
$ErrorActionPreference='SilentlyContinue'
$out = @()
foreach ($p in Get-AppxPackage) {
  if ($p.IsFramework -or $p.SignatureKind -ne 'Store') { continue }
  $loc = $p.InstallLocation
  if (-not $loc) { continue }
  $cfg = Join-Path $loc 'MicrosoftGame.config'
  if (-not (Test-Path -LiteralPath $cfg)) { continue }
  [xml]$x = Get-Content -LiteralPath $cfg -Raw
  $m = Get-AppxPackageManifest $p
  $appId = @($m.Package.Applications.Application)[0].Id
  $name = $x.Game.ShellVisuals.DefaultDisplayName
  if (-not $name -or $name -like 'ms-resource*') { $name = $m.Package.Properties.DisplayName }
  $out += [pscustomobject]@{ name=$name; pfn=$p.PackageFamilyName; appId=$appId; loc=$loc; logo=$x.Game.ShellVisuals.Square150x150Logo }
}
$hasApp = [bool](Get-AppxPackage -Name 'Microsoft.GamingApp')
ConvertTo-Json -InputObject @{ hasApp = $hasApp; games = @($out) } -Compress -Depth 4
`;

export interface XboxRow {
  name: string;
  pfn: string;
  appId: string;
  loc: string;
  logo?: string;
}

export function xboxGame(r: XboxRow): Game {
  const title = r.name && !r.name.startsWith('ms-resource') ? r.name : r.pfn.split('_')[0];
  return {
    id: `xbox:${r.pfn}`,
    platform: 'xbox',
    platformGameId: r.pfn,
    title,
    installed: true,
    installPath: r.loc,
    launch: { kind: 'exe', path: 'explorer.exe', args: [`shell:AppsFolder\\${r.pfn}!${r.appId}`] }
  };
}

/** Logos in packages often only exist as scaled variants (Logo.scale-200.png). */
async function logoDataUrl(loc: string, rel: string | undefined): Promise<string | undefined> {
  if (!rel) return undefined;
  const full = path.join(loc, rel);
  const dir = path.dirname(full);
  const base = path.basename(full, path.extname(full));
  const ext = path.extname(full);
  const files = await listDir(dir);
  const pick =
    files.find((f) => f.toLowerCase() === path.basename(full).toLowerCase()) ??
    files
      .filter((f) => f.toLowerCase().startsWith(base.toLowerCase() + '.') && f.toLowerCase().endsWith(ext.toLowerCase()))
      .sort()
      .pop();
  if (!pick) return undefined;
  try {
    const buf = await fs.readFile(path.join(dir, pick));
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return undefined;
  }
}

export async function scanXbox(): Promise<ScanResult> {
  if (process.platform !== 'win32') return { platform: 'xbox', ok: true, notFound: true, games: [] };
  try {
    const out = (await powershell(SCRIPT, 120000)).trim();
    const parsed: { hasApp?: boolean; games?: XboxRow[] } = out ? JSON.parse(out) : {};
    const rows = parsed.games ?? [];
    const games = await Promise.all(
      rows.filter((r) => r && r.pfn).map(async (r) => ({ ...xboxGame(r), coverUrl: await logoDataUrl(r.loc, r.logo) }))
    );
    return {
      platform: 'xbox',
      ok: true,
      notFound: !parsed.hasApp && games.length === 0,
      notes: ['Só mostro os instalados. A Microsoft não expõe a biblioteca completa localmente.'],
      games
    };
  } catch (e) {
    return { platform: 'xbox', ok: false, error: (e as Error).message, games: [] };
  }
}
