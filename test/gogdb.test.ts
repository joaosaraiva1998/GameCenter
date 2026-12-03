import { describe, expect, it } from 'vitest';
import initSqlJs from 'sql.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readGalaxyDb } from '../src/main/scanners/gog';

describe('gog galaxy db', () => {
  it('reads owned games from a Galaxy-shaped database', async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    db.run(`
      CREATE TABLE LibraryReleases (releaseKey TEXT, userId INTEGER);
      CREATE TABLE GamePieceTypes (id INTEGER, type TEXT);
      CREATE TABLE GamePieces (releaseKey TEXT, gamePieceTypeId INTEGER, userId INTEGER, value TEXT);
      CREATE TABLE ReleaseProperties (releaseKey TEXT, isDlc INTEGER);
      INSERT INTO GamePieceTypes VALUES (1,'title'),(2,'originalImages');
      INSERT INTO LibraryReleases VALUES ('gog_10',1),('gog_11',1),('steam_5',1);
      INSERT INTO GamePieces VALUES ('gog_10',1,1,'{"title":"Cyberpunk 2077"}'),
        ('gog_10',2,1,'{"verticalCover":"https://c/cp.jpg"}'),
        ('gog_11',1,1,'{"title":"Some DLC"}'),
        ('steam_5',1,1,'{"title":"Steam game"}');
      INSERT INTO ReleaseProperties VALUES ('gog_11',1);`);
    const dir = mkdtempSync(path.join(tmpdir(), 'gc-'));
    const file = path.join(dir, 'galaxy-2.0.db');
    writeFileSync(file, Buffer.from(db.export()));
    const games = await readGalaxyDb(file);
    expect(games).toEqual([expect.objectContaining({ title: 'Cyberpunk 2077', coverUrl: 'https://c/cp.jpg', installed: false })]);
  });
});
