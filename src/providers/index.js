'use strict';

const { createJsonFileProvider } = require('./jsonFileProvider');
const { createTheOddsApiProvider } = require('./theOddsApiProvider');

async function createProvider({ source, file, ...options } = {}) {
  // Default agora é fonte real
  if (!source) source = 'theoddsapi';

  if (source === 'json') return createJsonFileProvider(file);
  if (source === 'theoddsapi') return createTheOddsApiProvider(options);

  throw new Error(`Fonte desconhecida: ${source}. Use json|theoddsapi`);
}

module.exports = { createProvider };
