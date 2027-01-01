import { escapeHtml, money } from '../utils.js';
import { getState } from '../state.js';
import { contractLabel, symbolLabel } from '../builder/blocks.js';

function signed(value) {
  return (value > 0 ? '+' : '') + Number(value || 0).toFixed(2);
}

export function renderRun() {
  const state = getState();
  const stats = state.stats || { profit: 0, wins: 0, losses: 0, trades: [] };
  const trades = stats.trades || [];
  const profit = document.getElementById('statProfit');
  profit.textContent = signed(stats.profit);
  profit.className = stats.profit > 0 ? 'pos' : stats.profit < 0 ? 'neg' : '';
  const wins = document.getElementById('statWins');
  const losses = document.getElementById('statLosses');
  wins.textContent = String(stats.wins || 0);
  losses.textContent = String(stats.losses || 0);
  wins.className = stats.wins ? 'pos' : '';
  losses.className = stats.losses ? 'neg' : '';
  document.getElementById('statTrades').textContent = String(trades.length);
  const stake = trades.reduce((sum, trade) => sum + Number(trade.stake || 0), 0);
  const payout = trades.reduce((sum, trade) => sum + Number(trade.payout || 0), 0);
  document.getElementById('statStake').textContent = stake.toFixed(2);
  document.getElementById('statPayout').textContent = payout.toFixed(2);
  document.getElementById('summaryEmpty').hidden = trades.length > 0;
  const summaryList = document.getElementById('summaryList');
  summaryList.hidden = trades.length === 0;
  summaryList.innerHTML = trades.slice(0, 12).map((trade) => {
    const profit = Number(trade.profit || 0);
    const tone = profit > 0 ? 'pos' : profit < 0 ? 'neg' : '';
    return (
      '<div class="summary-item">' +
        '<strong>' + escapeHtml(contractLabel(trade.contract)) + ' · ' + escapeHtml(symbolLabel(trade.symbol)) + '</strong>' +
        '<strong class="' + tone + '">' + signed(profit) + '</strong>' +
        '<span>' + escapeHtml(trade.time) + ' · stake ' + money(trade.stake) + '</span>' +
        '<span class="' + tone + '">' + escapeHtml(trade.result) + '</span>' +
      '</div>'
    );
  }).join('');
  document.getElementById('btnRun').disabled = !!state.running;
  document.getElementById('btnStop').disabled = !state.running || !!state.stopping;
  document.getElementById('runState').textContent = state.stopping ? 'Stopping' : state.running ? 'Running' : 'Idle';
  document.getElementById('runDot').className = 'status-dot' + (state.running ? ' on' : '');

  const body = document.getElementById('txBody');
  document.getElementById('txEmpty').hidden = trades.length > 0;
  document.getElementById('txTable').hidden = trades.length === 0;
  if (!trades.length) {
    body.innerHTML = '';
  } else {
    body.innerHTML = trades.map((trade) => {
      const profit = Number(trade.profit || 0);
      const tone = profit > 0 ? 'pos' : profit < 0 ? 'neg' : '';
      return (
        '<tr>' +
          '<td>' + escapeHtml(trade.time) + '</td>' +
          '<td>' + escapeHtml(contractLabel(trade.contract)) + '<small>' + escapeHtml(symbolLabel(trade.symbol)) + '</small></td>' +
          '<td class="num">' + money(trade.stake) + '</td>' +
          '<td class="num ' + tone + '">' + signed(profit) + '<small>' + escapeHtml(trade.result) + '</small></td>' +
        '</tr>'
      );
    }).join('');
  }

  const journal = document.getElementById('journal');
  const entries = state.journal || [];
  if (!entries.length) {
    journal.innerHTML = '<div class="empty-state"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 10h18l6 6v22H12z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M30 10v6h6M18 24h12M18 30h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><p>There are no messages to display.</p></div>';
  } else {
    journal.innerHTML = entries.map((entry) => (
      '<div class="' + escapeHtml(entry.level || '') + '">' + escapeHtml(entry.time + '  ' + entry.message) + '</div>'
    )).join('');
  }
  journal.scrollTop = journal.scrollHeight;
}
