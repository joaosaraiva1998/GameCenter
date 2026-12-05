/**
 * One name per genre, whatever the source: the Steam store (in Portuguese or English,
 * with its own spelling variants), Steam user tags (English) and Xbox (English).
 * Names are in Portuguese; the interface translates them like any other text.
 */

const ALIASES: Record<string, string[]> = {
  'Ação': ['acao', 'action', 'action & adventure', 'action and adventure', 'acao e aventura', 'acao & aventura'],
  'Aventura': ['aventura', 'adventure', 'action & adventure', 'action and adventure', 'acao e aventura', 'acao & aventura'],
  'RPG': ['rpg', 'role playing', 'role-playing', 'roleplaying', 'jrpg', 'action rpg', 'rpg de acao', 'rpg de ação', 'crpg', 'role-playing games', 'representacao de papeis', 'jogos de rpg'],
  'Estratégia': ['estrategia', 'strategy', 'rts', 'turn-based strategy', 'real time strategy', 'real-time strategy', 'grand strategy', '4x'],
  'Simulação': ['simulacao', 'simulation', 'simulador', 'simulator'],
  'Desporto': ['desporto', 'desportos', 'esportes', 'esporte', 'sports', 'sport'],
  'Corridas': ['corridas', 'corrida', 'racing', 'racing & flying', 'corridas e voo', 'corridas & voo', 'driving'],
  'Casual': ['casual'],
  'Indie': ['indie', 'independente'],
  'Multijogador massivo': ['multijogador massivo', 'multijogador massivo online', 'multijogador massivo online (mmo)', 'massivamente multijogador', 'massively multiplayer', 'mmo', 'mmorpg'],
  'Gratuito para jogar': ['gratuito para jogar', 'gratuito', 'free to play', 'free-to-play', 'gratis para jogar'],
  'Acesso antecipado': ['acesso antecipado', 'early access'],
  'Tiros': ['tiros', 'tiro', 'shooter', 'shooters', 'atirador', 'fps', 'third-person shooter', 'third person shooter', 'looter shooter', 'arena shooter', 'tactical shooter', "shoot 'em up", 'bullet hell'],
  'Jogos de plataformas': ['jogos de plataformas', 'platformer', 'platform', '2d platformer', '3d platformer', 'precision platformer', 'puzzle platformer'],
  'Puzzle': ['puzzle', 'quebra-cabecas', 'puzzle & trivia', 'puzzles & trivia', 'puzzle e curiosidades', 'logic'],
  'Terror': ['terror', 'horror', 'survival horror', 'psychological horror'],
  'Luta': ['luta', 'fighting', 'beat em up', "beat 'em up", '2d fighter', '3d fighter', 'martial arts'],
  'Sobrevivência': ['sobrevivencia', 'survival', 'survival craft'],
  'Mundo aberto': ['mundo aberto', 'open world', 'open world survival craft'],
  'Sandbox': ['sandbox'],
  'Roguelike': ['roguelike', 'roguelite', 'action roguelike', 'roguelike deckbuilder', 'traditional roguelike'],
  'Metroidvania': ['metroidvania'],
  'Soulslike': ['soulslike', 'souls-like'],
  'Furtividade': ['furtividade', 'stealth'],
  'Hack and slash': ['hack and slash', "hack 'n' slash"],
  'Battle royale': ['battle royale'],
  'MOBA': ['moba', 'multi-player online battle arena', 'multiplayer online battle arena'],
  'Cartas e tabuleiro': ['cartas e tabuleiro', 'card + board', 'card & board', 'card and board', 'cartas & tabuleiro', 'card game', 'board game', 'deckbuilding', 'card battler', 'tabletop'],
  'Construção de cidades': ['construcao de cidades', 'city builder', 'colony sim', 'base building'],
  'Gestão': ['gestao', 'management', 'resource management', 'automation'],
  'Tower defense': ['tower defense'],
  'Romance visual': ['romance visual', 'visual novel'],
  'Música e ritmo': ['musica e ritmo', 'music', 'rhythm', 'musica'],
  'Point and click': ['point and click', 'point & click'],
  'Cooperativo': ['cooperativo', 'co-op', 'online co-op', 'local co-op', 'co-op campaign'],
  'Família': ['familia', 'family & kids', 'kids & family', 'familia e criancas', 'familia & criancas', 'family friendly'],
  'Educativo': ['educativo', 'educational', 'education', 'educacao'],
  'Clássicos': ['classicos', 'classics', 'classic']
};

const key = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const LOOKUP = new Map<string, string[]>();
for (const [name, aliases] of Object.entries(ALIASES)) {
  for (const a of [name, ...aliases]) {
    const k = key(a);
    LOOKUP.set(k, [...(LOOKUP.get(k) ?? []), name].filter((v, i, arr) => arr.indexOf(v) === i));
  }
}

/** Every genre the app knows, in Portuguese. */
export const KNOWN_GENRES = Object.keys(ALIASES);

/** The app's genre names for one store genre or tag, or [] when it isn't one the app knows. */
export function knownGenre(raw: string): string[] {
  return LOOKUP.get(key(raw)) ?? [];
}

/**
 * Store genres in the app's names, without repeats. Unknown store genres stay as they
 * are (only spaces fixed), so nothing a store sends is lost. Software categories
 * that Steam lists as genres (utilities, video editing…) and Xbox's "Other" are left out.
 */
export function normalizeGenres(list: (string | undefined)[] | undefined): string[] {
  const out: string[] = [];
  for (const raw of list ?? []) {
    const s = raw?.replace(/\s+/g, ' ').trim();
    if (!s || SOFTWARE.has(key(s))) continue;
    const names = knownGenre(s);
    for (const n of names.length ? names : [s]) if (!out.includes(n)) out.push(n);
  }
  return out;
}

const SOFTWARE = new Set(
  [
    // Says nothing about the game (Xbox)
    'other', 'outro', 'outros',
    'utilities', 'utilitarios', 'design & illustration', 'design e ilustracao', 'animation & modeling', 'animacao e modelagem',
    'animacao e modelacao', 'video production', 'producao de video', 'edicao de video', 'audio production', 'producao de audio',
    'photo editing', 'edicao de fotos', 'edicao de fotografia', 'software training', 'formacao de software', 'treinamento de software',
    'web publishing', 'publicacao na web', 'accounting', 'contabilidade', 'game development', 'desenvolvimento de jogos'
  ].map(key)
);
