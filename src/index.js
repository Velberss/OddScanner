'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { runOnce } = require('./engine/runner');
const { createProvider } = require('./providers');
const { loadSpaAuthorizedFromCsv, filterGamesToAuthorizedBR } = require('./compliance/spaAuthorized');

function loadDotEnv(dotEnvPath = path.join(process.cwd(), '.env')) {
  if (process.env.THE_ODDS_API_KEY) return false;
  if (!fs.existsSync(dotEnvPath)) return false;

  const text = fs.readFileSync(dotEnvPath, 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;

    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }

  return true;
}

function parseArgs(argv) {
  const args = {
    total: 200,
    interval: 5000,
    once: false,
    source: 'theoddsapi',
    file: null,
    listSports: false,
    onlyAuthorizedBr: false,
    spaCsv: null,

    // theoddsapi options
    sport: 'auto:brazil_serie_a',
    regions: 'eu',
    markets: 'h2h',
    oddsFormat: 'decimal',
    dateFormat: 'iso',
    bookmakers: null,
    baseUrl: null
  };

  for (const raw of argv) {
    if (raw === '--once') args.once = true;
    else if (raw === '--list-sports') args.listSports = true;
    else if (raw === '--only-authorized-br') args.onlyAuthorizedBr = true;
    else if (raw.startsWith('--spa-csv=')) args.spaCsv = String(raw.slice('--spa-csv='.length)).trim();
    else if (raw.startsWith('--total=')) args.total = Number(raw.slice('--total='.length));
    else if (raw.startsWith('--interval=')) args.interval = Number(raw.slice('--interval='.length));
    else if (raw.startsWith('--source=')) args.source = String(raw.slice('--source='.length)).trim();
    else if (raw.startsWith('--file=')) args.file = String(raw.slice('--file='.length)).trim();

    else if (raw.startsWith('--sport=')) args.sport = String(raw.slice('--sport='.length)).trim();
    else if (raw.startsWith('--regions=')) args.regions = String(raw.slice('--regions='.length)).trim();
    else if (raw.startsWith('--markets=')) args.markets = String(raw.slice('--markets='.length)).trim();
    else if (raw.startsWith('--oddsFormat=')) args.oddsFormat = String(raw.slice('--oddsFormat='.length)).trim();
    else if (raw.startsWith('--dateFormat=')) args.dateFormat = String(raw.slice('--dateFormat='.length)).trim();
    else if (raw.startsWith('--bookmakers=')) args.bookmakers = String(raw.slice('--bookmakers='.length)).trim();
    else if (raw.startsWith('--baseUrl=')) args.baseUrl = String(raw.slice('--baseUrl='.length)).trim();
  }

  return args;
}

async function listSports() {
  const apiKey = process.env.THE_ODDS_API_KEY;
  if (!apiKey) throw new Error('Defina THE_ODDS_API_KEY para listar sports');

  const baseUrl = process.env.THE_ODDS_API_BASE_URL || 'https://api.the-odds-api.com';
  const url = new URL('/v4/sports/', baseUrl);
  url.search = new URLSearchParams({ apiKey }).toString();

  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ao listar sports. ${text ? text.slice(0, 200) : ''}`);
  }

  const data = await res.json();
  const keys = Array.isArray(data) ? data.map((s) => s && s.key).filter(Boolean) : [];

  console.log('Sport keys (soccer):');
  for (const k of keys.filter((k) => String(k).startsWith('soccer'))) console.log(`- ${k}`);
}

async function main() {
  // Carrega .env automaticamente (se existir) para facilitar uso local
  loadDotEnv();
  loadDotEnv(path.join(__dirname, '..', '.env'));

  const {
    total,
    interval,
    once,
    source,
    file,
    listSports: shouldListSports,
    onlyAuthorizedBr,
    spaCsv,
    sport,
    regions,
    markets,
    oddsFormat,
    dateFormat,
    bookmakers,
    baseUrl
  } = parseArgs(process.argv.slice(2));

  if (shouldListSports) {
    try {
      await listSports();
    } catch (err) {
      console.error('Falha ao listar sports:', err?.message || err);
      process.exitCode = 1;
    }
    return;
  }

  if (!(typeof total === 'number' && Number.isFinite(total) && total > 0)) {
    console.error('Parâmetro inválido: --total deve ser um número > 0');
    process.exitCode = 2;
    return;
  }

  if (!(typeof interval === 'number' && Number.isFinite(interval) && interval >= 250)) {
    console.error('Parâmetro inválido: --interval deve ser um número >= 250 (ms)');
    process.exitCode = 2;
    return;
  }

  let spaAuth = null;
  if (onlyAuthorizedBr) {
    if (!spaCsv) {
      console.error('Parâmetro obrigatório: --spa-csv=<caminho> quando usar --only-authorized-br');
      process.exitCode = 2;
      return;
    }
    try {
      spaAuth = await loadSpaAuthorizedFromCsv(spaCsv);
      console.log(`Filtro SPA ativo: ${spaAuth.domains.length} domínios, ${spaAuth.brands.length} marcas (${spaCsv})`);
    } catch (err) {
      console.error('Falha ao ler CSV da SPA:', err?.message || err);
      process.exitCode = 2;
      return;
    }
  }

  let provider;
  try {
    provider = await createProvider({
      source,
      file,
      sport,
      regions,
      markets,
      oddsFormat,
      dateFormat,
      bookmakers,
      baseUrl
    });
  } catch (err) {
    console.error(`Falha ao criar provider (${source}):`, err?.message || err);
    console.error('Dica: crie um arquivo .env na raiz com THE_ODDS_API_KEY=...');
    process.exitCode = 2;
    return;
  }

  let tick = 0;
  const execute = async () => {
    let games = await provider.fetchGames({ tick });
    if (spaAuth) games = filterGamesToAuthorizedBR(games, spaAuth);
    console.log(
      `\nAtualização #${tick}  |  Fonte: ${provider.name}  |  Total: R$ ${total.toFixed(2)}  |  ${new Date().toISOString()}`
    );
    runOnce({ games, totalStake: total });
    tick += 1;
  };

  try {
    await execute();
  } catch (err) {
    console.error('Falha na execução:', err?.message || err);
    process.exitCode = 1;
    return;
  }

  if (once) return;

  setInterval(() => {
    execute().catch((err) => console.error('Falha na execução:', err?.message || err));
  }, interval);
}

main();










