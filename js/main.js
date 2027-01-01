import { CONFIG } from './config.js';
import { account } from './account/account.js';
import { deriv } from './deriv/client.js';
import { engine } from './engine/engine.js';
import { chart } from './charts/chart.js';
import { SYMBOLS } from './builder/blocks.js';
import {
  applyTradeChoices,
  downloadXml,
  getWorkspace,
  loadXml,
  mountBuilder,
  resizeBuilder,
  savedXml,
} from './builder/workspace.js';
import { loadStrategyXml, QUICK_STRATEGIES } from './strategies/loader.js';
import { renderRun } from './run/panel.js';
import { installGlobalErrorLogging, log } from './logger.js';
import { getState, setState, subscribe } from './state.js';
import { escapeHtml, isHttpUrl, money } from './utils.js';

const ROUTES = ['dashboard', 'builder', 'charts', 'run', 'account'];

function $(id) {
  return document.getElementById(id);
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => el.classList.remove('show'), 2800);
}

function routeFromHash() {
  const hash = (location.hash || '#dashboard').replace('#', '');
  return ROUTES.includes(hash) ? hash : 'dashboard';
}

function showRoute(route) {
  setState({ route });
  ROUTES.forEach((name) => {
    const view = $('view-' + name);
    if (view) view.classList.toggle('active', name === route);
  });
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-nav') === route);
  });
  if (route === 'builder') {
    mountBuilder($('blocklyDiv'));
    resizeBuilder();
    const ws = getWorkspace();
    if (ws) {
      ws.setScale(window.innerWidth < 860 ? 0.62 : 0.78);
      const root = ws.getBlocksByType('trade_definition', false)[0];
      if (root) ws.centerOnBlock(root.id);
    }
  }
  if (route === 'charts') {
    chart.resize();
    chart.load($('chartSymbol').value || 'R_100').catch((err) => {
      $('chartStatus').textContent = err.message;
      log(err.message, 'err');
    });
  }
}

function fillSymbols(select) {
  select.innerHTML = SYMBOLS.map((item) => '<option value="' + item[1] + '">' + escapeHtml(item[0]) + '</option>').join('');
  select.value = 'R_100';
}

function renderHeader() {
  const state = getState();
  const pill = $('accountPill');
  const bal = $('headerBalance');
  const conn = $('connectionPill');
  conn.textContent = state.connection === 'online' ? 'Live' : state.connection === 'reconnecting' ? 'Reconnecting' : 'Offline';
  conn.className = 'pill ' + (state.connection === 'online' ? 'demo' : '');
  if (!account.isLoggedIn()) {
    pill.textContent = 'Guest';
    pill.className = 'pill';
    bal.textContent = '—';
    return;
  }
  const current = account.active();
  pill.textContent = current.demo ? 'Demo' : 'Real';
  pill.className = 'pill ' + (current.demo ? 'demo' : 'real');
  bal.textContent = money(state.balance, state.currency);
}

function renderAccount() {
  $('appIdLabel').textContent = CONFIG.APP_ID;
  const details = $('accountDetails');
  const select = $('accountSwitch');
  if (!account.isLoggedIn()) {
    details.textContent = 'Not logged in. Market data still works without an account.';
    select.innerHTML = '<option>Log in to choose an account</option>';
    return;
  }
  const current = account.active();
  details.textContent = (current.demo ? 'Demo' : 'Real') + ' account ' + current.id + ' · balance ' + money(account.session.balance, account.session.currency);
  select.innerHTML = account.session.accounts.map((item) => (
    '<option value="' + escapeHtml(item.id) + '"' + (item.id === current.id ? ' selected' : '') + '>' + escapeHtml(item.label || item.id) + '</option>'
  )).join('');
}

function renderCommunity() {
  const box = $('communityLinks');
  const links = [];
  if (isHttpUrl(CONFIG.TELEGRAM_URL)) links.push('<a class="btn secondary" href="' + escapeHtml(CONFIG.TELEGRAM_URL) + '" target="_blank" rel="noopener">Telegram</a>');
  if (isHttpUrl(CONFIG.WHATSAPP_URL)) links.push('<a class="btn secondary" href="' + escapeHtml(CONFIG.WHATSAPP_URL) + '" target="_blank" rel="noopener">WhatsApp</a>');
  box.innerHTML = links.join('');
  box.hidden = links.length === 0;
}

function promptValue(label, kind) {
  return new Promise((resolve) => {
    const modal = $('promptModal');
    const input = $('promptInput');
    $('promptTitle').textContent = 'TradeNova needs a value';
    $('promptLabel').textContent = label;
    input.type = kind === 'NUMBER' ? 'number' : 'text';
    input.value = kind === 'NUMBER' ? '1' : '';
    modal.classList.add('open');
    const ok = $('promptOk');
    const done = () => {
      ok.removeEventListener('click', done);
      modal.classList.remove('open');
      resolve(input.value);
    };
    ok.addEventListener('click', done);
    input.focus();
  });
}

async function ensureBuilder() {
  mountBuilder($('blocklyDiv'));
  if (!getWorkspace().getAllBlocks(false).length) {
    const saved = savedXml();
    if (saved) loadXml(saved);
    else loadXml(await loadStrategyXml('starter'));
  }
}

async function openXmlFile(file) {
  const text = await file.text();
  if (!text.includes('<xml') && !text.includes('<block')) throw new Error('That file is not a Blockly XML bot.');
  await ensureBuilder();
  loadXml(text);
  setState({ botName: file.name });
  $('loadedBotName').textContent = 'Current bot: ' + file.name;
  location.hash = '#builder';
  toast('Bot loaded');
}

async function boot() {
  installGlobalErrorLogging();
  engine.promptFn = promptValue;
  document.documentElement.style.setProperty('--bg', CONFIG.COLORS.background);
  document.documentElement.style.setProperty('--surface', CONFIG.COLORS.surface);
  document.documentElement.style.setProperty('--mint', CONFIG.COLORS.mint);
  document.documentElement.style.setProperty('--gold', CONFIG.COLORS.gold);
  document.documentElement.style.setProperty('--danger', CONFIG.COLORS.danger);
  document.documentElement.style.setProperty('--text', CONFIG.COLORS.text);

  fillSymbols($('chartSymbol'));
  fillSymbols($('qsSymbol'));
  $('qsStrategy').innerHTML = QUICK_STRATEGIES.map((item) => '<option value="' + item.id + '">' + escapeHtml(item.name) + '</option>').join('');
  $('signupLink').href = CONFIG.SIGNUP_URL;
  $('signupLinkAccount').href = CONFIG.SIGNUP_URL;
  $('tokenPageLink').href = CONFIG.TOKEN_PAGE_URL;
  $('classicTokenLink').href = CONFIG.CLASSIC_TOKEN_PAGE_URL;
  renderCommunity();

  chart.mount($('chart'));
  subscribe(() => {
    renderHeader();
    renderAccount();
    renderRun();
  });

  window.addEventListener('hashchange', () => showRoute(routeFromHash()));
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (event) => {
      const route = el.getAttribute('data-nav');
      if (el.tagName === 'BUTTON') {
        event.preventDefault();
        location.hash = '#' + route;
      }
    });
  });

  $('btnImport').addEventListener('click', () => $('xmlFile').click());
  $('btnLoadXml').addEventListener('click', () => $('xmlFile').click());
  $('xmlFile').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try { await openXmlFile(file); } catch (err) { toast(err.message); log(err.message, 'err'); }
  });
  $('btnScratch').addEventListener('click', async () => {
    await ensureBuilder();
    loadXml(await loadStrategyXml('starter'));
    setState({ botName: 'starter' });
    $('loadedBotName').textContent = 'Current bot: starter';
    location.hash = '#builder';
  });
  $('btnQuick').addEventListener('click', () => $('quickModal').classList.add('open'));
  $('qsCancel').addEventListener('click', () => $('quickModal').classList.remove('open'));
  $('qsLoad').addEventListener('click', async () => {
    try {
      await ensureBuilder();
      const id = $('qsStrategy').value;
      loadXml(await loadStrategyXml(id));
      applyTradeChoices({
        symbol: $('qsSymbol').value,
        contract: $('qsContract').value,
        stake: Number($('qsStake').value || 1),
      });
      const name = QUICK_STRATEGIES.find((item) => item.id === id).name;
      setState({ botName: name });
      $('loadedBotName').textContent = 'Current bot: ' + name;
      $('quickModal').classList.remove('open');
      location.hash = '#builder';
      toast(name + ' loaded');
    } catch (err) {
      toast(err.message);
      log(err.message, 'err');
    }
  });
  $('btnSaveXml').addEventListener('click', () => downloadXml((getState().botName || 'tradenova-bot') + '.xml'));
  $('btnResetBot').addEventListener('click', async () => {
    loadXml(await loadStrategyXml('starter'));
    setState({ botName: 'starter' });
    $('loadedBotName').textContent = 'Current bot: starter';
  });
  $('btnGoRun').addEventListener('click', () => { location.hash = '#run'; });
  $('chartSymbol').addEventListener('change', () => {
    chart.load($('chartSymbol').value).catch((err) => {
      $('chartStatus').textContent = err.message;
    });
  });
  $('btnRun').addEventListener('click', async () => {
    try {
      await ensureBuilder();
      await engine.start(getWorkspace());
    } catch (err) {
      log(err.message, 'err');
      toast(err.message);
    }
  });
  $('btnStop').addEventListener('click', () => engine.stop());
  $('btnOauth').addEventListener('click', () => {
    account.startOAuth().catch((err) => toast(err.message));
  });
  $('btnLogout').addEventListener('click', () => account.logout());
  $('btnTokenLogin').addEventListener('click', async () => {
    try {
      await account.loginWithToken($('tokenInput').value, false);
      $('tokenInput').value = '';
      toast('Account connected');
    } catch (err) {
      toast(err.message);
      log(err.message, 'err');
    }
  });
  $('accountSwitch').addEventListener('change', async () => {
    try { await account.switchAccount($('accountSwitch').value); } catch (err) { toast(err.message); }
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  try {
    await deriv.connectPublic();
    log('Market data connected.', 'ok');
  } catch (err) {
    log(err.message, 'err');
  }

  try {
    const redirected = await account.consumeRedirect();
    if (!redirected && account.isLoggedIn()) await account.refreshBalance();
  } catch (err) {
    log(err.message, 'err');
    toast(err.message);
  }

  await ensureBuilder();
  if (!location.hash) location.hash = '#dashboard';
  showRoute(routeFromHash());
  account.publish();
  log('TradeNova ready.');
}

boot().catch((err) => {
  log(err.message || String(err), 'err');
});
