'use strict';

const { analyzeGame } = require('../analysis/arbitrage');
const { calcStakes } = require('../investment/staking');
const { printAnalysis } = require('../output/console');

function runOnce({ games, totalStake }) {
  const results = [];
  for (const game of games) {
    const analysis = analyzeGame(game);
    const staking = analysis.isArbitrage ? calcStakes(totalStake, analysis.bestOdds, analysis.arbSum) : null;
    printAnalysis(analysis, staking);
    results.push({ analysis, staking });
  }
  return results;
}

module.exports = { runOnce };

