'use strict';

function toCents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

function fromCents(cents) {
  return Math.round(cents) / 100;
}

function calcStakes(totalAmount, bestOdds, arbSum) {
  const totalCents = toCents(totalAmount);
  if (totalCents === null || totalCents <= 0) return null;

  const o1 = bestOdds.home.odd;
  const oX = bestOdds.draw.odd;
  const o2 = bestOdds.away.odd;
  if (![o1, oX, o2].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) return null;

  const sum = typeof arbSum === 'number' && Number.isFinite(arbSum) ? arbSum : (1 / o1 + 1 / oX + 1 / o2);
  if (!(sum > 0)) return null;

  const weights = {
    home: (1 / o1) / sum,
    draw: (1 / oX) / sum,
    away: (1 / o2) / sum
  };

  const stakeCents = {
    home: Math.floor(totalCents * weights.home),
    draw: Math.floor(totalCents * weights.draw),
    away: Math.floor(totalCents * weights.away)
  };

  let allocated = stakeCents.home + stakeCents.draw + stakeCents.away;
  let remainder = totalCents - allocated;

  // distribui o resto (centavos) para minimizar distorção; prioriza maior weight
  const order = Object.entries(weights)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);

  let i = 0;
  while (remainder > 0) {
    const key = order[i % order.length];
    stakeCents[key] += 1;
    remainder -= 1;
    i += 1;
  }

  allocated = stakeCents.home + stakeCents.draw + stakeCents.away;

  const stakes = {
    home: fromCents(stakeCents.home),
    draw: fromCents(stakeCents.draw),
    away: fromCents(stakeCents.away),
    total: fromCents(allocated)
  };

  const payoutIfHome = stakes.home * o1;
  const payoutIfDraw = stakes.draw * oX;
  const payoutIfAway = stakes.away * o2;
  const expectedPayout = Math.min(payoutIfHome, payoutIfDraw, payoutIfAway);

  const profit = expectedPayout - totalAmount;
  const profitPct = (profit / totalAmount) * 100;

  return {
    stakes,
    expectedPayout,
    profit,
    profitPct,
    payouts: {
      home: payoutIfHome,
      draw: payoutIfDraw,
      away: payoutIfAway
    }
  };
}

module.exports = { calcStakes };

