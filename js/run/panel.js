import { escapeHtml, money } from '../utils.js';
import { getState } from '../state.js';

export function renderRun() {
  const state = getState();
  const stats = state.stats || { profit: 0, wins: 0, losses: 0, trades: [] };
  const profit = document.getElementById('statProfit');
  profit.textContent = Number(stats.profit || 0).toFixed(2);
  profit.className = stats.profit > 0 ? 'pos' : stats.profit < 0 ? 'neg' : '';
  document.getElementById('statWins').textContent = String(stats.wins || 0);
  document.getElementById('statLosses').textContent = String(stats.losses || 0);
  document.getElementById('statTrades').textContent = String((stats.trades || []).length);
  document.getElementById('btnRun').disabled = !!state.running;
  document.getElementById('btnStop').disabled = !state.running;
  document.getElementById('runState').textContent = state.running ? 'Running' : 'Idle';
  document.getElementById('runDot').className = 'status-dot ' + (state.running ? 'on' : 'off');

  const body = document.getElementById('txBody');
  const trades = stats.trades || [];
  if (!trades.length) {
    body.innerHTML = '<tr><td colspan="5">No contracts yet.</td></tr>';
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
  journal.innerHTML = (state.journal || []).map((entry) => (
    '<div class="' + escapeHtml(entry.level || '') + '">' + escapeHtml(entry.time + '  ' + entry.message) + '</div>'
  )).join('');
  journal.scrollTop = journal.scrollHeight;
}
