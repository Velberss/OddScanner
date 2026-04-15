'use strict';

function isFinitePositiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function pickBestOdds(game) {
  const best = {
    home: { odd: null, book: null },
    draw: { odd: null, book: null },
    away: { odd: null, book: null }
  };

  for (const book of game.books || []) {
    const odds = book?.odds || {};

    if (isFinitePositiveNumber(odds.home) && (best.home.odd === null || odds.home > best.home.odd)) {
      best.home = { odd: odds.home, book: book.name || book.id || 'unknown' };
    }
    if (isFinitePositiveNumber(odds.draw) && (best.draw.odd === null || odds.draw > best.draw.odd)) {
      best.draw = { odd: odds.draw, book: book.name || book.id || 'unknown' };
    }
    if (isFinitePositiveNumber(odds.away) && (best.away.odd === null || odds.away > best.away.odd)) {
      best.away = { odd: odds.away, book: book.name || book.id || 'unknown' };
    }
  }

  const complete = best.home.odd !== null && best.draw.odd !== null && best.away.odd !== null;
  return { best, complete };
}

function calcArbSum(bestOdds) {
  const o1 = bestOdds.home.odd;
  const oX = bestOdds.draw.odd;
  const o2 = bestOdds.away.odd;

  if (![o1, oX, o2].every(isFinitePositiveNumber)) return null;
  return 1 / o1 + 1 / oX + 1 / o2;
}

function analyzeGame(game) {
  const { best, complete } = pickBestOdds(game);
  if (!complete) {
    return {
      game,
      status: 'incomplete_odds',
      bestOdds: best,
      arbSum: null,
      isArbitrage: false
    };
  }

  const arbSum = calcArbSum(best);
  const isArbitrage = typeof arbSum === 'number' && arbSum < 1;

  return {
    game,
    status: 'ok',
    bestOdds: best,
    arbSum,
    isArbitrage
  };
}

module.exports = {
  analyzeGame,
  pickBestOdds,
  calcArbSum
};

