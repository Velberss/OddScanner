'use strict';

const fs = require('node:fs/promises');

function stripBom(text) {
  return String(text || '').replace(/^\uFEFF/, '');
}

function normalizeToken(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function guessDelimiter(headerLine) {
  const candidates = [',', ';', '\t', '|'];
  let best = { delim: ',', count: -1 };
  for (const d of candidates) {
    const c = headerLine.split(d).length;
    if (c > best.count) best = { delim: d, count: c };
  }
  return best.delim;
}

function parseCsvLine(line, delimiter) {
  const out = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        const next = line[i + 1];
        if (next === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === delimiter) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
  }

  out.push(cur);
  return out.map((s) => s.trim());
}

function extractDomainsFromCell(cell) {
  const text = String(cell || '');
  if (!text) return [];

  // pega tokens tipo foo.bet.br; também lida com múltiplos separados por espaço/linha/ponto-e-vírgula
  const matches = text.match(/[a-z0-9.-]+\.bet\.br/gi);
  return matches ? matches.map((d) => d.toLowerCase()) : [];
}

function extractBrandsFromCell(cell) {
  const text = String(cell || '').trim();
  if (!text) return [];

  // muitas vezes vem algo como "BETFAST" ou "LANCE DE SORTE"; separa por quebra e vírgula
  return text
    .split(/[\r\n,;]+/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function loadSpaAuthorizedFromCsv(filePath) {
  const raw = stripBom(await fs.readFile(filePath, 'utf8'));
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) throw new Error('CSV vazio');

  const headerIndex = lines.findIndex((l) => normalizeToken(l).includes('dominios') || normalizeToken(l).includes('dominiosbetbr'));
  const idx = headerIndex >= 0 ? headerIndex : 0;
  const headerLine = lines[idx];
  const delimiter = guessDelimiter(headerLine);
  const headerCells = parseCsvLine(headerLine, delimiter).map(normalizeToken);

  const findCol = (...needles) => {
    for (let i = 0; i < headerCells.length; i++) {
      const h = headerCells[i];
      if (needles.some((n) => h.includes(n))) return i;
    }
    return -1;
  };

  const domainCol = findCol('dominios', 'dominiosbetbr', 'dominiobetbr');
  const brandCol = findCol('marcas', 'marca');

  if (domainCol < 0 && brandCol < 0) {
    throw new Error('Não consegui identificar colunas DOMÍNIOS ou MARCAS no CSV da SPA');
  }

  const domains = new Set();
  const brands = new Set();

  for (let i = idx + 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i], delimiter);
    if (domainCol >= 0) {
      for (const d of extractDomainsFromCell(row[domainCol])) domains.add(d);
    }
    if (brandCol >= 0) {
      for (const b of extractBrandsFromCell(row[brandCol])) brands.add(b);
    }
  }

  const normalizedAllowed = new Set();
  for (const d of domains) {
    normalizedAllowed.add(normalizeToken(d));
    // token principal antes de .bet.br
    const main = d.replace(/\.bet\.br$/i, '');
    normalizedAllowed.add(normalizeToken(main));
  }
  for (const b of brands) {
    normalizedAllowed.add(normalizeToken(b));
  }

  return {
    filePath,
    domains: Array.from(domains),
    brands: Array.from(brands),
    allowedTokens: normalizedAllowed
  };
}

function isBookAuthorizedBR(book, spaAuth) {
  if (!spaAuth || !spaAuth.allowedTokens) return true;

  const key = normalizeToken(book?.id);
  const title = normalizeToken(book?.name);

  if (spaAuth.allowedTokens.has(key) || spaAuth.allowedTokens.has(title)) return true;

  // match por substring (heurística)
  for (const t of spaAuth.allowedTokens) {
    if (!t) continue;
    if (key && key.includes(t)) return true;
    if (title && title.includes(t)) return true;
  }

  return false;
}

function filterGamesToAuthorizedBR(games, spaAuth) {
  return (games || []).map((g) => {
    const books = Array.isArray(g.books) ? g.books : [];
    const filtered = books.filter((b) => isBookAuthorizedBR(b, spaAuth));
    return { ...g, books: filtered };
  });
}

module.exports = {
  loadSpaAuthorizedFromCsv,
  filterGamesToAuthorizedBR,
  isBookAuthorizedBR
};
