import { escapeHtml, money } from '../utils.js';
import { getState } from '../state.js';

export function renderRun() {
  const state = getState();
  const stats = state.stats || { profit: 0, wins: 0, losses: 0, trades: [] };
  const trades = stats.trades || [];
  const profit = document.getElementById('statProfit');
  profit.textContent = Number(stats.profit || 0).toFixed(2);
  profit.className = stats.profit > 0 ? 'pos' : stats.profit < 0 ? 'neg' : '';
  document.getElementById('statWins').textContent = String(stats.wins || 0);
  document.getElementById('statLosses').textContent = String(stats.losses || 0);
  document.getElementById('statTrades').textContent = String(trades.length);
  const stake = trades.reduce((sum, trade) => sum + Number(trade.stake || 0), 0);
  const payout = trades.reduce((sum, trade) => sum + Number(trade.payout || 0), 0);
  document.getElementById('statStake').textContent = stake.toFixed(2);
  document.getElementById('statPayout').textContent = payout.toFixed(2);
  document.getElementById('summaryEmpty').hidden = trades.length > 0;
  document.getElementById('btnRun').disabled = !!state.running;
  document.getElementById('btnStop').disabled = !state.running;
  document.getElementById('runState').textContent = state.running ? 'Running' : 'Idle';
  document.getElementById('runDot').className = 'status-dot' + (state.running ? ' on' : '');

  const body = document.getElementById('txBody');
  if (!trades.length) {
    body.innerHTML = '<tr><td colspan="5">There are no transactions to display.</td></tr>';
  } else {
    body.innerHTML = trades.map((trade) => (
      '<tr>' +
        '<td>' + escapeHtml(trade.time) + '</td>' +
        '<td>' + escapeHtml(trade.contract) + ' · ' + escapeHtml(trade.symbol) + '</td>' +
        '<td>' + money(trade.stake) + '</td>' +
        '<td>' + escapeHtml(trade.result) + '</td>' +
        '<td>' + Number(trade.profit).toFixed(2) + '</td>' +
      '</tr>'
    )).join('');
  }

  const journal = document.getElementById('journal');
  const entries = state.journal || [];
  if (!entries.length) {
    journal.innerHTML = '<div class="empty-copy">There are no messages to display.</div>';
  } else {
    journal.innerHTML = entries.map((entry) => (
      '<div class="' + escapeHtml(entry.level || '') + '">' + escapeHtml(entry.time + '  ' + entry.message) + '</div>'
    )).join('');
  }
  journal.scrollTop = journal.scrollHeight;
}
