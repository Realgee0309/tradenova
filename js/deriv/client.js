import { CONFIG } from '../config.js';
import { friendlyError, sleep } from '../utils.js';
import { log } from '../logger.js';
import { setState } from '../state.js';

class SocketSession {
  constructor(name) {
    this.name = name;
    this.url = '';
    this.ws = null;
    this.reqId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    this.subscriptions = new Map();
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.shouldRun = false;
    this.opening = null;
    this.urlProvider = null;
  }

  onMessage(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  async connect(url, urlProvider) {
    this.url = url;
    this.urlProvider = urlProvider || null;
    this.shouldRun = true;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    if (this.opening) return this.opening;
    this.opening = this.openOnce();
    try {
      await this.opening;
    } finally {
      this.opening = null;
    }
  }

  openOnce() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch (e) {}
          reject(new Error('Timed out connecting to Deriv'));
        }
      }, 12000);
      ws.onopen = () => {
        clearTimeout(timer);
        this.startPing();
        if (!settled) {
          settled = true;
          resolve();
        }
        this.resubscribe();
      };
      ws.onerror = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(new Error('Could not open the Deriv connection'));
        }
      };
      ws.onclose = () => {
        this.stopPing();
        this.pending.forEach((item) => item.reject(new Error('Deriv connection closed')));
        this.pending.clear();
        if (this.shouldRun) this.scheduleReconnect();
      };
      ws.onmessage = (event) => {
        if (event.data === 'ping') {
          ws.send('pong');
          return;
        }
        let msg;
        try { msg = JSON.parse(event.data); } catch (e) { return; }
        if (msg.msg_type === 'ping') return;
        this.listeners.forEach((fn) => fn(msg));
        if (msg.subscription && msg.subscription.id && msg.echo_req && msg.echo_req.subscribe) {
          const key = msg.echo_req.req_id;
          if (this.subscriptions.has(key)) this.subscriptions.get(key).id = msg.subscription.id;
        }
        if (msg.req_id && this.pending.has(msg.req_id)) {
          const pending = this.pending.get(msg.req_id);
          this.pending.delete(msg.req_id);
          if (msg.error) {
            const err = new Error(friendlyError({ message: msg.error.message, code: msg.error.code }));
            err.code = msg.error.code;
            pending.reject(err);
          } else {
            pending.resolve(msg);
          }
        }
      };
    });
  }

  startPing() {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ ping: 1 }));
      }
    }, 20000);
  }

  stopPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  scheduleReconnect() {
    if (this.reconnectTimer) return;
    setState({ connection: 'reconnecting' });
    log('Deriv connection dropped. Reconnecting…', 'warn');
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        if (this.urlProvider) this.url = await this.urlProvider();
        await this.openOnce();
        setState({ connection: 'online' });
        log('Deriv connection restored.', 'ok');
      } catch (err) {
        this.scheduleReconnect();
      }
    }, 1500);
  }

  async resubscribe() {
    for (const item of this.subscriptions.values()) {
      try {
        const response = await this.send(item.payload);
        if (response.subscription) item.id = response.subscription.id;
      } catch (e) {}
    }
  }

  send(payload) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('Deriv connection is not open'));
        return;
      }
      const req_id = this.reqId++;
      this.pending.set(req_id, { resolve, reject });
      this.ws.send(JSON.stringify(Object.assign({}, payload, { req_id })));
      setTimeout(() => {
        if (this.pending.has(req_id)) {
          this.pending.delete(req_id);
          reject(new Error('Deriv request timed out'));
        }
      }, 20000);
    });
  }

  async subscribe(payload, handler) {
    const key = 'sub-' + this.reqId;
    this.subscriptions.set(key, { payload: Object.assign({}, payload, { subscribe: 1 }), id: null });
    const off = handler ? this.onMessage(handler) : function () {};
    let response;
    try {
      response = await this.send(Object.assign({}, payload, { subscribe: 1 }));
    } catch (err) {
      off();
      this.subscriptions.delete(key);
      throw err;
    }
    if (response.subscription && response.subscription.id) {
      this.subscriptions.get(key).id = response.subscription.id;
    }
    return {
      response,
      id: response.subscription && response.subscription.id,
      unsubscribe: async () => {
        off();
        const current = this.subscriptions.get(key);
        this.subscriptions.delete(key);
        if (current && current.id) {
          try { await this.send({ forget: current.id }); } catch (e) {}
        }
      },
    };
  }

  async forgetAll(kind) {
    this.subscriptions.clear();
    try { await this.send({ forget_all: kind }); } catch (e) {}
  }

  close() {
    this.shouldRun = false;
    this.stopPing();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.ws) this.ws.close();
    this.ws = null;
  }
}

function authHeaders(token, oauth) {
  const headers = { Authorization: 'Bearer ' + token };
  if (!oauth) headers['Deriv-App-ID'] = String(CONFIG.APP_ID);
  return headers;
}

async function readBody(response) {
  const text = await response.text();
  try { return JSON.parse(text); } catch (e) { return { message: text }; }
}

export const deriv = {
  publicSession: new SocketSession('public'),
  tradeSession: new SocketSession('trade'),
  symbolField: 'underlying_symbol',
  tickFeeds: new Map(),
  tradeAccountId: '',
  tradeToken: '',
  tradeOauth: false,

  async connectPublic() {
    const attempts = [
      { url: CONFIG.PUBLIC_WS_URL, field: 'underlying_symbol' },
      { url: CONFIG.LEGACY_WS_URL + '?app_id=' + encodeURIComponent(CONFIG.APP_ID), field: 'symbol' },
    ];
    let lastError = null;
    for (const attempt of attempts) {
      try {
        await this.publicSession.connect(attempt.url);
        this.symbolField = attempt.field;
        setState({ connection: 'online' });
        return this.publicSession;
      } catch (err) {
        lastError = err;
        this.publicSession.close();
      }
    }
    setState({ connection: 'offline' });
    throw lastError || new Error('Could not reach Deriv market data');
  },

  normalize(payload, field) {
    const out = Object.assign({}, payload);
    if (field === 'underlying_symbol') {
      if (out.symbol && !out.underlying_symbol && (out.proposal || out.buy)) {
        out.underlying_symbol = out.symbol;
        delete out.symbol;
      }
    } else if (out.underlying_symbol && !out.symbol) {
      out.symbol = out.underlying_symbol;
      delete out.underlying_symbol;
    }
    return out;
  },

  publicSend(payload) {
    return this.connectPublic().then(() => this.publicSession.send(this.normalize(payload, this.symbolField)));
  },

  publicSubscribe(payload, handler) {
    return this.connectPublic().then(() => this.publicSession.subscribe(this.normalize(payload, this.symbolField), handler));
  },

  ticksHistory(symbol, count) {
    return this.publicSend({
      ticks_history: symbol,
      end: 'latest',
      count: count || 150,
      style: 'ticks',
    });
  },

  /* Deriv allows one tick stream per symbol on a connection, so the chart and
   * the running bot share it. The stream closes when the last user leaves. */
  async subscribeTicks(symbol, handler) {
    let feed = this.tickFeeds.get(symbol);
    if (!feed) {
      feed = { users: 0, stream: this.publicSubscribe({ ticks: symbol }, null) };
      this.tickFeeds.set(symbol, feed);
    }
    feed.users += 1;
    const off = handler ? this.onPublic(handler) : function () {};
    try {
      await feed.stream;
    } catch (err) {
      off();
      if (this.tickFeeds.get(symbol) === feed) this.tickFeeds.delete(symbol);
      throw err;
    }
    let active = true;
    return {
      unsubscribe: async () => {
        if (!active) return;
        active = false;
        off();
        feed.users -= 1;
        if (feed.users > 0) return;
        this.tickFeeds.delete(symbol);
        await (await feed.stream).unsubscribe();
      },
    };
  },

  onPublic(fn) {
    return this.publicSession.onMessage(fn);
  },

  onTrade(fn) {
    return this.tradeSession.onMessage(fn);
  },

  async listAccounts(token, oauth) {
    const response = await fetch(CONFIG.API_BASE + '/trading/v1/options/accounts', {
      headers: authHeaders(token, oauth),
    });
    const data = await readBody(response);
    if (!response.ok) {
      const message = (data.errors && data.errors[0] && data.errors[0].message) || data.message || 'Could not read Deriv accounts';
      const err = new Error(friendlyError({ message }));
      err.status = response.status;
      throw err;
    }
    return data.data || [];
  },

  async getOtpUrl(token, accountId, oauth) {
    const response = await fetch(CONFIG.API_BASE + '/trading/v1/options/accounts/' + encodeURIComponent(accountId) + '/otp', {
      method: 'POST',
      headers: authHeaders(token, oauth),
    });
    const data = await readBody(response);
    if (!response.ok) {
      const message = (data.errors && data.errors[0] && data.errors[0].message) || data.message || 'Could not open a trading session';
      throw new Error(friendlyError({ message }));
    }
    const url = data.data && data.data.url;
    if (!url) throw new Error('Deriv did not return a trading connection');
    return url;
  },

  async connectTrading(token, accountId, oauth) {
    const open = this.tradeSession.ws && this.tradeSession.ws.readyState === WebSocket.OPEN;
    if (open && this.tradeAccountId === accountId && this.tradeToken === token) return;
    this.tradeSession.close();
    this.tradeAccountId = accountId;
    this.tradeToken = token;
    this.tradeOauth = !!oauth;
    const url = await this.getOtpUrl(token, accountId, oauth);
    await this.tradeSession.connect(url, () => this.getOtpUrl(token, accountId, oauth));
  },

  /* A legacy token trades over the older API, which names the field differently
   * from the market data connection. */
  tradeField() {
    return this.tradeSession.name === 'legacy' ? 'symbol' : 'underlying_symbol';
  },

  tradeSend(payload) {
    return this.tradeSession.send(this.normalize(payload, this.tradeField()));
  },

  tradeSubscribe(payload, handler) {
    return this.tradeSession.subscribe(this.normalize(payload, this.tradeField()), handler);
  },

  async authorizeLegacy(token) {
    const session = new SocketSession('legacy');
    try {
      await session.connect(CONFIG.LEGACY_WS_URL + '?app_id=' + encodeURIComponent(CONFIG.APP_ID));
      const auth = await session.send({ authorize: token });
      this.tradeSession.close();
      session.listeners = this.tradeSession.listeners;
      this.tradeSession = session;
      return auth.authorize;
    } catch (err) {
      session.close();
      throw err;
    }
  },

  async withRetry(fn, tries) {
    let lastError = null;
    for (let i = 0; i < (tries || 3); i++) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        if (!/rate limit|timed out|connection/i.test(err.message || '')) throw err;
        await sleep(800 * (i + 1));
      }
    }
    throw lastError;
  },
};
