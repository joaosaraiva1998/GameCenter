/**
 * Genres come from different stores (the Steam store in Portuguese, the Xbox title list in
 * English or Portuguese), so the same genre can arrive under several names. They are all
 * brought to one Portuguese name, so each genre shows once in the filter; the English
 * interface translates that name like any other text.
 */
const SAME: Record<string, string[]> = {
  'action': ['Ação'],
  'ação': ['Ação'],
  'adventure': ['Aventura'],
  'aventura': ['Aventura'],
  'action & adventure': ['Ação', 'Aventura'],
  'action and adventure': ['Ação', 'Aventura'],
  'ação e aventura': ['Ação', 'Aventura'],
  'ação & aventura': ['Ação', 'Aventura'],
  'strategy': ['Estratégia'],
  'simulation': ['Simulação'],
  'role playing': ['RPG'],
  'role-playing': ['RPG'],
  'role-playing games': ['RPG'],
  'representação de papéis': ['RPG'],
  'jogos de rpg': ['RPG'],
  'shooter': ['Tiros'],
  'shooters': ['Tiros'],
  'atirador': ['Tiros'],
  'card & board': ['Cartas e tabuleiro'],
  'card and board': ['Cartas e tabuleiro'],
  'cartas e tabuleiro': ['Cartas e tabuleiro'],
  'cartas & tabuleiro': ['Cartas e tabuleiro'],
  'classics': ['Clássicos'],
  'clássicos': ['Clássicos'],
  'racing': ['Corridas'],
  'racing & flying': ['Corridas'],
  'corridas e voo': ['Corridas'],
  'corridas & voo': ['Corridas'],
  'sports': ['Desporto'],
  'desportos': ['Desporto'],
  'puzzle & trivia': ['Puzzle'],
  'puzzles & trivia': ['Puzzle'],
  'puzzle e curiosidades': ['Puzzle'],
  'quebra-cabeças': ['Puzzle'],
  'platformer': ['Jogos de plataformas'],
  'platform': ['Jogos de plataformas'],
  'plataformas': ['Jogos de plataformas'],
  'fighting': ['Luta'],
  'music': ['Música'],
  'family & kids': ['Família'],
  'kids & family': ['Família'],
  'família e crianças': ['Família'],
  'família & crianças': ['Família'],
  'educational': ['Educativo'],
  'educação': ['Educativo'],
  'multi-player online battle arena': ['MOBA'],
  'multiplayer online battle arena': ['MOBA'],
  'independente': ['Indie'],
  'free to play': ['Grátis para Jogar'],
  'free-to-play': ['Grátis para Jogar'],
  'early access': ['Acesso Antecipado'],
  'massively multiplayer': ['Multijogador Massivo Online (MMO)'],
  'multijogador massivo': ['Multijogador Massivo Online (MMO)'],
  'multijogador massivo online': ['Multijogador Massivo Online (MMO)'],
  // Says nothing about the game
  'other': [],
  'outro': [],
  'outros': []
};

/** One name per genre, no blanks or repeats, in the order the store gave them. */
export function normalizeGenres(genres: string[] | undefined): string[] | undefined {
  if (!genres) return genres;
  const out: string[] = [];
  for (const raw of genres) {
    const name = raw?.trim();
    if (!name) continue;
    for (const g of SAME[name.toLowerCase()] ?? [name]) if (!out.includes(g)) out.push(g);
  }
  return out;
}
