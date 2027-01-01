import { CONFIG } from '../config.js';
import { deriv } from '../deriv/client.js';
import { friendlyError } from '../utils.js';
import { log } from '../logger.js';
import { getState, setState } from '../state.js';

function readSession() {
  try { return JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY) || 'null'); } catch (e) { return null; }
}

function writeSession(session) {
  if (!session) localStorage.removeItem(CONFIG.STORAGE_KEY);
  else localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(session));
}

function randomString(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ('0' + b.toString(16)).slice(-2)).join('');
}

function base64Url(buffer) {
  const bytes = new Uint8Array(buffer);
  let text = '';
  bytes.forEach((b) => { text += String.fromCharCode(b); });
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function sha256(text) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
}

function redirectUri() {
  return window.location.origin + window.location.pathname;
}

function normalizeAccounts(raw, token) {
  return (raw || []).map((item) => {
    const id = item.account_id || item.loginid || item.id;
    const demo = item.account_type === 'demo' || item.is_virtual === 1 || /^VR/i.test(id || '');
    const currency = String(item.currency || 'USD').toUpperCase();
    return {
      id,
      token,
      currency,
      demo,
      balance: item.balance,
      label: (demo ? 'Demo' : 'Real') + ' · ' + id + ' · ' + currency,
    };
  }).filter((item) => item.id);
}

function parseLegacyRedirect(params) {
  const accounts = [];
  for (let i = 1; i < 12; i++) {
    const id = params.get('acct' + i);
    const token = params.get('token' + i);
    if (id && token) {
      accounts.push({
        id,
        token,
        currency: String(params.get('cur' + i) || params.get('curr' + i) || 'USD').toUpperCase(),
        demo: /^VR/i.test(id),
        label: (/^VR/i.test(id) ? 'Demo' : 'Real') + ' · ' + id,
      });
    }
  }
  return accounts;
}

export const account = {
  session: readSession(),

  isLoggedIn() {
    return !!(this.session && this.session.token && this.session.accounts && this.session.accounts.length);
  },

  active() {
    if (!this.session) return null;
    return this.session.accounts.find((item) => item.id === this.session.activeId) || this.session.accounts[0];
  },

  publish() {
    const current = this.active();
    setState({
      account: current,
      balance: this.session ? this.session.balance : null,
      currency: this.session ? this.session.currency : '',
    });
  },

  save(session) {
    this.session = session;
    writeSession(session);
    this.publish();
  },

  logout() {
    this.save(null);
    deriv.tradeSession.close();
    log('Logged out.');
  },

  async startOAuth() {
    if (CONFIG.OAUTH_CLIENT_ID) {
      const verifier = randomString(64);
      const state = randomString(24);
      sessionStorage.setItem('tradenova.pkce', verifier);
      sessionStorage.setItem('tradenova.state', state);
      const challenge = base64Url(await sha256(verifier));
      const url = new URL(CONFIG.OAUTH_AUTH_URL);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('client_id', CONFIG.OAUTH_CLIENT_ID);
      url.searchParams.set('redirect_uri', redirectUri());
      url.searchParams.set('scope', 'trade');
      url.searchParams.set('state', state);
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      url.searchParams.set('app_id', CONFIG.APP_ID);
      window.location.href = url.toString();
      return;
    }
    const url = new URL(CONFIG.OAUTH_AUTHORIZE_URL);
    url.searchParams.set('app_id', CONFIG.APP_ID);
    window.location.href = url.toString();
  },

  async consumeRedirect() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('code') && CONFIG.OAUTH_CLIENT_ID) {
      const expected = sessionStorage.getItem('tradenova.state');
      const verifier = sessionStorage.getItem('tradenova.pkce');
      if (!params.get('state') || params.get('state') !== expected || !verifier) {
        throw new Error('Deriv login could not be verified. Start login again.');
      }
      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: CONFIG.OAUTH_CLIENT_ID,
        code: params.get('code'),
        code_verifier: verifier,
        redirect_uri: redirectUri(),
      });
      const response = await fetch(CONFIG.OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      const data = await response.json();
      if (!response.ok || !data.access_token) throw new Error(data.error_description || 'Deriv login failed');
      sessionStorage.removeItem('tradenova.pkce');
      sessionStorage.removeItem('tradenova.state');
      history.replaceState({}, '', redirectUri() + window.location.hash);
      await this.loginWithToken(data.access_token, true);
      return true;
    }
    const legacy = parseLegacyRedirect(params);
    if (legacy.length) {
      history.replaceState({}, '', redirectUri() + window.location.hash);
      const preferred = legacy.find((item) => item.demo) || legacy[0];
      await this.establish(preferred.token, legacy, preferred.id, false);
      return true;
    }
    return false;
  },

  async loginWithToken(token, oauth) {
    const clean = String(token || '').trim();
    if (!clean) throw new Error('Paste a Deriv token first.');
    let accounts = [];
    let lastError = null;
    try {
      accounts = normalizeAccounts(await deriv.listAccounts(clean, !!oauth), clean);
    } catch (err) {
      lastError = err;
      if (err.status === 401 || /rejected this token|Invalid or expired token|Invalid token/i.test(err.message || '')) {
        throw new Error(friendlyError(err));
      }
      try {
        const legacy = await deriv.authorizeLegacy(clean);
        const list = legacy.account_list || [];
        accounts = list.map((item) => ({
          id: item.loginid,
          token: clean,
          currency: String(item.currency || legacy.currency || 'USD').toUpperCase(),
          demo: item.is_virtual === 1 || /^VR/i.test(item.loginid),
          label: ((item.is_virtual === 1 || /^VR/i.test(item.loginid)) ? 'Demo' : 'Real') + ' · ' + item.loginid,
        }));
        if (!accounts.length && legacy.loginid) {
          accounts = [{
            id: legacy.loginid,
            token: clean,
            currency: String(legacy.currency || 'USD').toUpperCase(),
            demo: !!legacy.is_virtual,
            label: legacy.loginid,
          }];
        }
      } catch (legacyErr) {
        throw new Error(friendlyError(lastError) + ' If this is a personal access token, set APP_ID in js/config.js to the app id that created it.');
      }
    }
    if (!accounts.length) throw new Error('Deriv returned no trading accounts for this token.');
    const preferred = accounts.find((item) => item.demo) || accounts[0];
    await this.establish(clean, accounts, preferred.id, !!oauth);
  },

  async establish(token, accounts, activeId, oauth) {
    const chosen = accounts.find((item) => item.id === activeId) || accounts[0];
    this.save({
      token,
      oauth: !!oauth,
      accounts,
      activeId: chosen.id,
      balance: chosen.balance == null ? null : chosen.balance,
      currency: chosen.currency,
    });
    await this.refreshBalance();
    log('Connected to ' + (chosen.demo ? 'demo' : 'real') + ' account ' + chosen.id, 'ok');
  },

  async switchAccount(accountId) {
    if (!this.session) return;
    const chosen = this.session.accounts.find((item) => item.id === accountId);
    if (!chosen) throw new Error('That account is not in this session.');
    this.session.activeId = chosen.id;
    this.session.token = chosen.token || this.session.token;
    this.session.currency = chosen.currency;
    this.save(this.session);
    await this.refreshBalance();
  },

  /* Deriv rejects a second balance stream on the same connection. The first one
   * is still running in that case, so the rejection needs no handling. */
  followBalance() {
    deriv.tradeSend({ balance: 1, subscribe: 1 }).catch(() => {});
  },

  async refreshBalance() {
    if (!this.isLoggedIn()) return null;
    const current = this.active();
    const token = current.token || this.session.token;
    try {
      await deriv.connectTrading(token, current.id, this.session.oauth);
      const bal = await deriv.tradeSend({ balance: 1 });
      this.followBalance();
      this.session.balance = bal.balance ? bal.balance.balance : this.session.balance;
      this.session.currency = (bal.balance && bal.balance.currency) || current.currency;
      this.save(this.session);
      return bal.balance;
    } catch (err) {
      try {
        const legacy = await deriv.authorizeLegacy(token);
        const bal = await deriv.tradeSession.send({ balance: 1 });
        this.followBalance();
        this.session.balance = bal.balance ? bal.balance.balance : legacy.balance;
        this.session.currency = (bal.balance && bal.balance.currency) || legacy.currency || current.currency;
        this.save(this.session);
        return bal.balance;
      } catch (legacyErr) {
        throw new Error(friendlyError(err));
      }
    }
  },
};

deriv.onTrade((msg) => {
  if (msg.msg_type === 'balance' && msg.balance && account.session) {
    account.session.balance = msg.balance.balance;
    account.session.currency = msg.balance.currency || account.session.currency;
    account.save(account.session);
  }
});
