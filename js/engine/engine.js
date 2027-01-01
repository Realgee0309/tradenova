import { deriv } from '../deriv/client.js';
import { account } from '../account/account.js';
import { Interpreter } from './interpreter.js';
import { friendlyError, sleep } from '../utils.js';
import { log } from '../logger.js';
import { getState, setState } from '../state.js';
import { contractLabel, symbolLabel } from '../builder/blocks.js';

function tickSymbolOf(tick) {
  return tick.symbol || tick.underlying_symbol || '';
}

export const engine = {
  /* active covers the whole session. running turns false as soon as Stop is pressed. */
  active: false,
  running: false,
  contract: null,
  lastQuote: null,
  lastPip: null,
  tickSymbol: '',
  tickStream: null,
  totalProfit: 0,
  wins: 0,
  losses: 0,
  trades: [],
  interpreter: null,
  promptFn: null,

  log(message, level) {
    log(message, level);
  },

  prompt(label, kind) {
    if (!this.promptFn) return Promise.resolve(kind === 'NUMBER' ? '1' : '');
    return this.promptFn(label, kind);
  },

  publish() {
    setState({
      running: this.active,
      stopping: this.active && !this.running,
      stats: {
        profit: this.totalProfit,
        wins: this.wins,
        losses: this.losses,
        trades: this.trades.slice(),
      },
    });
  },

  resetStats() {
    this.totalProfit = 0;
    this.wins = 0;
    this.losses = 0;
    this.trades = [];
    this.contract = null;
    this.publish();
  },

  stop() {
    if (!this.running) return;
    this.running = false;
    this.log('Stop requested. An open contract is tracked until it settles.', 'warn');
    this.publish();
  },

  async watchTicks(symbol) {
    if (this.tickStream && this.tickSymbol === symbol) return;
    await this.releaseTicks();
    this.tickSymbol = symbol;
    this.tickStream = await deriv.subscribeTicks(symbol);
  },

  async releaseTicks() {
    const stream = this.tickStream;
    this.tickStream = null;
    this.tickSymbol = '';
    if (stream) await stream.unsubscribe();
  },

  waitForTick(symbol) {
    return new Promise((resolve, reject) => {
      const finish = (done, value) => {
        clearTimeout(timer);
        off();
        done(value);
      };
      const timer = setTimeout(() => finish(reject, new Error('No tick received for ' + symbol)), 15000);
      const off = deriv.onPublic((msg) => {
        if (msg.msg_type === 'tick' && msg.tick && tickSymbolOf(msg.tick) === symbol) finish(resolve, msg.tick);
      });
      this.watchTicks(symbol).catch((err) => finish(reject, err));
    });
  },

  async buy(options, contractType) {
    const current = account.active();
    const currency = (account.session && account.session.currency) || (current && current.currency) || options.currency || 'USD';
    const proposalReq = {
      proposal: 1,
      amount: Number(options.amount),
      basis: 'stake',
      contract_type: contractType,
      currency: currency,
      duration: Number(options.duration),
      duration_unit: options.duration_unit,
      underlying_symbol: options.symbol,
    };
    if (options.prediction != null && options.prediction !== '') proposalReq.barrier = String(options.prediction);
    if (options.barrier != null && options.barrier !== '') proposalReq.barrier = String(options.barrier);

    const proposal = await deriv.withRetry(() => deriv.tradeSend(proposalReq), 3);
    if (!proposal.proposal || !proposal.proposal.id) throw new Error('No proposal returned');
    const buy = await deriv.withRetry(() => deriv.tradeSend({
      buy: proposal.proposal.id,
      price: Number(proposal.proposal.ask_price || options.amount),
    }), 3);
    if (!buy.buy) throw new Error('Buy was not accepted');
    this.log('Bought ' + contractLabel(contractType) + ' on ' + symbolLabel(options.symbol) + ' for ' + Number(options.amount).toFixed(2), 'ok');
    return buy.buy;
  },

  async waitForContract(contractId) {
    const started = Date.now();
    let latest = null;
    let wake = null;
    const off = deriv.onTrade((msg) => {
      const poc = msg.msg_type === 'proposal_open_contract' && msg.proposal_open_contract;
      if (!poc || String(poc.contract_id) !== String(contractId)) return;
      latest = poc;
      if (wake) wake();
    });
    let sub = null;
    try {
      sub = await deriv.tradeSubscribe({ proposal_open_contract: 1, contract_id: contractId }, null);
      for (;;) {
        if (!latest) {
          await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('Contract update timed out')), 20000);
            wake = () => { clearTimeout(timer); resolve(); };
          });
          wake = null;
        }
        const update = latest;
        latest = null;
        this.contract = update;
        if (update.current_spot) this.lastQuote = Number(update.current_spot);
        this.publish();
        if (update.is_sold || update.is_expired || update.status === 'sold' || update.status === 'won' || update.status === 'lost') {
          return update;
        }
        const shouldSell = await this.interpreter.runDuringPurchase();
        if (shouldSell && update.is_valid_to_sell) {
          try {
            await deriv.tradeSend({ sell: contractId, price: 0 });
            this.log('Sold contract at market.', 'warn');
          } catch (err) {
            this.log(friendlyError(err) || 'Sell was not available', 'warn');
          }
        }
        if (Date.now() - started > 15 * 60 * 1000) throw new Error('Contract watch exceeded 15 minutes');
        await sleep(250);
      }
    } finally {
      off();
      if (sub) try { await sub.unsubscribe(); } catch (e) {}
    }
  },

  record(contract, options, contractType) {
    const profit = Number(contract && contract.profit || 0);
    const stake = Number(options.amount);
    const payout = Math.max(0, stake + profit);
    this.totalProfit += profit;
    if (profit > 0) this.wins += 1;
    else this.losses += 1;
    this.trades.unshift({
      time: new Date().toLocaleTimeString([], { hour12: false }),
      contract: contractType,
      symbol: options.symbol,
      stake: stake,
      payout: payout,
      result: profit > 0 ? 'Win' : 'Loss',
      profit: profit,
    });
    this.log((profit > 0 ? 'Win ' : 'Loss ') + profit.toFixed(2) + ' · session ' + this.totalProfit.toFixed(2), profit > 0 ? 'ok' : 'warn');
    this.publish();
  },

  async start(workspace) {
    if (this.active) return;
    if (!account.isLoggedIn()) throw new Error('Log in with a Deriv demo account before running a bot');
    this.active = true;
    this.running = true;
    this.resetStats();
    this.interpreter = new Interpreter(workspace, this);
    this.publish();
    this.log('Bot started.');
    try {
      await account.refreshBalance();
      await this.interpreter.runLooseInit();
      let again = true;
      while (this.running && again) {
        const options = await this.interpreter.readTradeOptions();
        if (!(options.amount > 0)) throw new Error('Stake must be greater than zero');
        this.log('Watching ' + symbolLabel(options.symbol) + ' · stake ' + Number(options.amount).toFixed(2));
        await this.waitForTick(options.symbol);
        if (!this.running) break;
        let contractType = null;
        try {
          contractType = await this.interpreter.runBeforePurchase();
        } catch (err) {
          this.log(friendlyError(err), 'err');
          if (!options.restartOnError) throw err;
        }
        if (!this.running) break;
        if (!contractType) continue;
        let bought;
        try {
          bought = await this.buy(options, contractType);
        } catch (err) {
          this.log('Buy failed: ' + friendlyError(err), 'err');
          if (!options.restartOnError) throw err;
          await sleep(1200);
          continue;
        }
        const settled = await this.waitForContract(bought.contract_id);
        this.record(settled, options, contractType);
        try { await account.refreshBalance(); } catch (e) {}
        this.publish();
        if (!this.running) break;
        again = await this.interpreter.runAfterPurchase();
        if (!again) this.log('Bot finished: Trade again was not reached.');
      }
    } catch (err) {
      this.log(friendlyError(err), 'err');
    } finally {
      this.running = false;
      try { await this.releaseTicks(); } catch (e) {}
      this.active = false;
      this.log('Bot stopped.');
      this.publish();
    }
  },
};

/* The chart may be showing another market, so only the bot's own symbol counts. */
deriv.onPublic((msg) => {
  if (msg.msg_type !== 'tick' || !msg.tick || tickSymbolOf(msg.tick) !== engine.tickSymbol) return;
  engine.lastQuote = Number(msg.tick.quote);
  engine.lastPip = msg.tick.pip_size;
});

export function currentStats() {
  return getState().stats;
}
