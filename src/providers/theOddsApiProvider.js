'use strict';

const DEFAULT_BASE_URL = 'https://api.the-odds-api.com';

function normalizeList(value, fallback) {
  if (value === null || value === undefined) return fallback;
  const s = String(value).trim();
  return s ? s : fallback;
}

function hasFetch() {
  return typeof fetch === 'function';
}

function outcomeKeyFromName(name, homeTeam, awayTeam) {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return null;
  if (n === 'draw' || n === 'tie' || n === 'empate') return 'draw';
  if (homeTeam && n === String(homeTeam).trim().toLowerCase()) return 'home';
  if (awayTeam && n === String(awayTeam).trim().toLowerCase()) return 'away';
  return null;
}

function extractH2HOdds(bookmaker, homeTeam, awayTeam) {
  const markets = Array.isArray(bookmaker?.markets) ? bookmaker.markets : [];
  const h2h = markets.find((m) => m && m.key === 'h2h');
  const outcomes = Array.isArray(h2h?.outcomes) ? h2h.outcomes : [];

  const odds = { home: null, draw: null, away: null };
  for (const o of outcomes) {
    const key = outcomeKeyFromName(o?.name, homeTeam, awayTeam);
    const price = o?.price;
    if (!key) continue;
    odds[key] = typeof price === 'number' && Number.isFinite(price) ? price : null;
  }

  return odds;
}

function buildOddsUrl({ baseUrl, apiKey, sport, regions, markets, oddsFormat, dateFormat, bookmakers }) {
  const url = new URL(`/v4/sports/${encodeURIComponent(sport)}/odds`, baseUrl);
  const params = new URLSearchParams();

  params.set('apiKey', apiKey);
  params.set('regions', regions);
  params.set('markets', markets);
  params.set('oddsFormat', oddsFormat);
  params.set('dateFormat', dateFormat);
  if (bookmakers) params.set('bookmakers', bookmakers);

  url.search = params.toString();
  return url;
}

function buildSportsUrl({ baseUrl, apiKey }) {
  const url = new URL('/v4/sports/', baseUrl);
  url.search = new URLSearchParams({ apiKey }).toString();
  return url;
}

function printQuotaHeaders(res) {
  const remaining = res.headers.get('x-requests-remaining');
  const used = res.headers.get('x-requests-used');
  if (remaining !== null || used !== null) {
    const info = [
      remaining !== null ? `remaining=${remaining}` : null,
      used !== null ? `used=${used}` : null
    ].filter(Boolean);
    if (info.length) console.log(`The Odds API quota: ${info.join(' ')}`);
  }
}

async function fetchSports({ baseUrl, apiKey }) {
  const url = buildSportsUrl({ baseUrl, apiKey });
  const res = await fetch(url, { method: 'GET' });
  // docs: /sports não conta no quota, mas ainda assim pode vir headers
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ao listar sports. ${text ? text.slice(0, 200) : ''}`);
  }
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('Resposta inesperada em /v4/sports (esperado array)');
  return data;
}

function pickBrazilSerieAKey(sports) {
  const soccer = sports.filter((s) => s && typeof s.key === 'string' && String(s.key).startsWith('soccer'));

  const score = (s) => {
    const hay = `${s.key} ${s.title || ''} ${s.group || ''} ${s.description || ''}`.toLowerCase();
    let pts = 0;
    if (hay.includes('brazil') || hay.includes('brasil')) pts += 10;
    if (hay.includes('serie a') || hay.includes('série a')) pts += 10;
    if (hay.includes('campeonato') || hay.includes('brasileir')) pts += 6;
    return pts;
  };

  const sorted = soccer
    .map((s) => ({ s, pts: score(s) }))
    .filter((x) => x.pts > 0)
    .sort((a, b) => b.pts - a.pts);

  return sorted.length ? sorted[0].s.key : null;
}

async function resolveSportKey({ baseUrl, apiKey, requestedSport }) {
  const req = String(requestedSport || '').trim();
  if (!req) return null;

  if (!req.startsWith('auto:')) return req;

  const mode = req.slice('auto:'.length).toLowerCase();
  const sportsList = await fetchSports({ baseUrl, apiKey });

  if (mode === 'brazil_serie_a' || mode === 'brasileirao' || mode === 'brazil') {
    const key = pickBrazilSerieAKey(sportsList);
    if (key) return key;

    const soccer = sportsList.filter((s) => s && typeof s.key === 'string' && String(s.key).startsWith('soccer'));
    const brazilKeys = soccer
      .filter((s) => `${s.key} ${s.title || ''} ${s.group || ''}`.toLowerCase().includes('brazil'))
      .map((s) => s.key);

    throw new Error(
      `Não encontrei a sport key do Brasileirão na sua conta. Rode --list-sports e escolha uma key. Encontradas (brazil): ${brazilKeys.join(', ') || 'nenhuma'}`
    );
  }

  // fallback: tenta devolver a primeira key que contenha o termo
  const found = sportsList.find((s) => s && typeof s.key === 'string' && String(s.key).includes(mode));
  if (found) return found.key;
  throw new Error(`auto:${mode} não encontrou nenhuma sport key.`);
}

function tryParseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function createTheOddsApiProvider(options = {}) {
  const apiKey = normalizeList(options.apiKey || process.env.THE_ODDS_API_KEY, null);
  if (!apiKey) throw new Error('Defina THE_ODDS_API_KEY (variável de ambiente) para usar theoddsapi');

  const baseUrl = normalizeList(options.baseUrl || process.env.THE_ODDS_API_BASE_URL, DEFAULT_BASE_URL);
  const requestedSport = normalizeList(options.sport, 'auto:brazil_serie_a');
  const regions = normalizeList(options.regions, 'eu');
  const markets = normalizeList(options.markets, 'h2h');
  const oddsFormat = normalizeList(options.oddsFormat, 'decimal');
  const dateFormat = normalizeList(options.dateFormat, 'iso');
  const bookmakers = options.bookmakers ? normalizeList(options.bookmakers, null) : null;

  return {
    name: 'theoddsapi',
    async fetchGames({ tick } = {}) {
      if (!hasFetch()) throw new Error('Node.js sem fetch disponível (requer Node 18+)');

      let sport = await resolveSportKey({ baseUrl, apiKey, requestedSport });

      const doRequest = async (sportKey) => {
        const url = buildOddsUrl({ baseUrl, apiKey, sport: sportKey, regions, markets, oddsFormat, dateFormat, bookmakers });
        const res = await fetch(url, { method: 'GET' });
        printQuotaHeaders(res);
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          const parsed = tryParseJson(text);
          const code = parsed && typeof parsed.error_code === 'string' ? parsed.error_code : null;
          return { ok: false, res, text, code };
        }
        const data = await res.json();
        return { ok: true, data };
      };

      // 1ª tentativa
      let attempt = await doRequest(sport);

      // Se o usuário passou uma key errada (UNKNOWN_SPORT), tenta auto resolver e repetir 1 vez
      if (!attempt.ok && attempt.code === 'UNKNOWN_SPORT') {
        sport = await resolveSportKey({ baseUrl, apiKey, requestedSport: 'auto:brazil_serie_a' });
        attempt = await doRequest(sport);
      }

      if (!attempt.ok) {
        throw new Error(
          `HTTP ${attempt.res.status} ao buscar odds (${sport}). ${attempt.text ? attempt.text.slice(0, 200) : ''}`
        );
      }

      /** @type {any[]} */
      const data = attempt.data;
      if (!Array.isArray(data)) throw new Error('Resposta inesperada da The Odds API (esperado array)');

      return data.map((event, index) => {
        const id = String(event?.id ?? `event-${tick ?? 0}-${index}`);
        const homeTeam = String(event?.home_team ?? '').trim();
        const awayTeam = String(event?.away_team ?? '').trim();

        const bookmakersArr = Array.isArray(event?.bookmakers) ? event.bookmakers : [];
        const books = bookmakersArr.map((bm, bi) => {
          const bookId = String(bm?.key ?? `${id}-book-${bi}`);
          const name = String(bm?.title ?? bm?.key ?? bookId);
          const odds = extractH2HOdds(bm, homeTeam, awayTeam);
          return { id: bookId, name, odds };
        });

        return {
          id,
          teams: { home: homeTeam || 'Home', away: awayTeam || 'Away' },
          books
        };
      });
    }
  };
}

module.exports = { createTheOddsApiProvider };

