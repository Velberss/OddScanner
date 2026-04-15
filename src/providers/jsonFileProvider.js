'use strict';

const fs = require('node:fs/promises');

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeGame(raw, index) {
  if (!isObject(raw)) throw new Error(`Game inválido no índice ${index}`);
  const id = String(raw.id ?? `game-${index}`);

  const teams = raw.teams;
  if (!isObject(teams)) throw new Error(`teams inválido no jogo ${id}`);
  const home = String(teams.home ?? '').trim();
  const away = String(teams.away ?? '').trim();
  if (!home || !away) throw new Error(`teams.home/teams.away obrigatórios no jogo ${id}`);

  const booksRaw = Array.isArray(raw.books) ? raw.books : [];
  const books = booksRaw
    .filter(isObject)
    .map((b, bi) => {
      const bookId = String(b.id ?? `${id}-book-${bi}`);
      const name = String(b.name ?? bookId);
      const odds = isObject(b.odds) ? b.odds : {};
      return {
        id: bookId,
        name,
        odds: {
          home: odds.home ?? null,
          draw: odds.draw ?? null,
          away: odds.away ?? null
        }
      };
    });

  return { id, teams: { home, away }, books };
}

async function createJsonFileProvider(filePath) {
  if (!filePath) throw new Error('json provider requer --file=<caminho>');

  return {
    name: 'json',
    async fetchGames() {
      const rawText = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(rawText.replace(/^\uFEFF/, ''));

      const gamesRaw = Array.isArray(parsed) ? parsed : parsed?.games;
      if (!Array.isArray(gamesRaw)) throw new Error('JSON deve ser um array de jogos ou { "games": [...] }');

      return gamesRaw.map(normalizeGame);
    }
  };
}

module.exports = { createJsonFileProvider };


