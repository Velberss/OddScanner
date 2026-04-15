'use strict';

function fmt(num, digits = 4) {
  if (num === null || num === undefined) return '—';
  if (typeof num !== 'number' || !Number.isFinite(num)) return '—';
  return num.toFixed(digits);
}

function fmtMoney(num) {
  if (num === null || num === undefined) return '—';
  if (typeof num !== 'number' || !Number.isFinite(num)) return '—';
  return num.toFixed(2);
}

function printAnalysis(result, stakingResult) {
  const { game, status, bestOdds, arbSum, isArbitrage } = result;

  const title = `${game.teams.home} x ${game.teams.away}`;
  console.log('='.repeat(80));
  console.log(`Jogo: ${title}  (id: ${game.id})`);

  console.log('Melhores odds (1X2):');
  console.log(`  Casa : ${fmt(bestOdds.home.odd, 3)}  @ ${bestOdds.home.book || '—'}`);
  console.log(`  Empate: ${fmt(bestOdds.draw.odd, 3)}  @ ${bestOdds.draw.book || '—'}`);
  console.log(`  Fora : ${fmt(bestOdds.away.odd, 3)}  @ ${bestOdds.away.book || '—'}`);

  if (status !== 'ok') {
    console.log(`Status: ${status} (faltam odds em alguma casa)`);
    return;
  }

  console.log(`Soma arbitragem (∑ 1/odd): ${fmt(arbSum, 6)}`);
  console.log(`Oportunidade: ${isArbitrage ? 'SIM' : 'NÃO'}`);

  if (isArbitrage && stakingResult) {
    console.log('Divisão sugerida (total):');
    console.log(`  Casa : R$ ${fmtMoney(stakingResult.stakes.home)}`);
    console.log(`  Empate: R$ ${fmtMoney(stakingResult.stakes.draw)}`);
    console.log(`  Fora : R$ ${fmtMoney(stakingResult.stakes.away)}`);
    console.log(`Retorno mínimo esperado: R$ ${fmtMoney(stakingResult.expectedPayout)}`);
    console.log(`Lucro estimado: R$ ${fmtMoney(stakingResult.profit)}  (${fmt(stakingResult.profitPct, 3)}%)`);
  }
}

module.exports = { printAnalysis };

