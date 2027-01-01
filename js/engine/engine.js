import { deriv } from '../deriv/client.js';
import { account } from '../account/account.js';
import { Interpreter } from './interpreter.js';
import { friendlyError, sleep } from '../utils.js';
import { log } from '../logger.js';
import { getState, setState } from '../state.js';

export const engine = {
  running: false,
  contract: null,
  lastQuote: null,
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
      running: this.running,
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
    this.running = false;
    this.log('Stop requested.', 'warn');
    this.publish();
  },

  async waitForTick(symbol) {
    await deriv.connectPublic();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error('No tick received for ' + symbol));
      }, 15000);
      const off = deriv.onPublic((msg) => {
        if (msg.msg_type === 'tick' && msg.tick) {
          const quoteSymbol = msg.tick.symbol || msg.tick.underlying_symbol;
          if (!symbol || quoteSymbol === symbol) {
            this.lastQuote = Number(msg.tick.quote);
            clearTimeout(timer);
            off();
            resolve(msg.tick);
          }
        }
      });
      deriv.subscribeTicks(symbol).catch((err) => {
        clearTimeout(timer);
        off();
        reject(err);
      });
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
    this.log('Bought ' + contractType + ' on ' + options.symbol + ' for ' + Number(options.amount).toFixed(2), 'ok');
    return buy.buy;
  },

  async waitForContract(contractId) {
    const started = Date.now();
    const sub = await deriv.tradeSubscribe({ proposal_open_contract: 1, contract_id: contractId }, null);
    try {
      while (this.running) {
        const update = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            off();
            reject(new Error('Contract update timed out'));
          }, 20000);
          const off = deriv.onTrade((msg) => {
            if (msg.msg_type === 'proposal_open_contract' && msg.proposal_open_contract) {
              const poc = msg.proposal_open_contract;
              if (!contractId || String(poc.contract_id) === String(contractId)) {
                clearTimeout(timer);
                off();
                resolve(poc);
              }
            }
          });
        });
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
      return this.contract;
    } finally {
      try { await sub.unsubscribe(); } catch (e) {}
    }
  },

  record(contract, options, contractType) {
    const profit = Number(contract && contract.profit || 0);
    const stake = Number(options.amount);
    const quotedPayout = Number(contract && (contract.payout || contract.sell_price || contract.bid_price));
    const payout = Number.isFinite(quotedPayout) && quotedPayout > 0 ? quotedPayout : Math.max(0, stake + profit);
    this.totalProfit += profit;
    if (profit > 0) this.wins += 1;
    else this.losses += 1;
    this.trades.unshift({
      time: new Date().toLocaleTimeString(),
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
    if (this.running) return;
    if (!account.isLoggedIn()) throw new Error('Log in with a Deriv demo account before running a bot');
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
        this.log('Watching ' + options.symbol + ' · stake ' + Number(options.amount).toFixed(2));
        await this.waitForTick(options.symbol);
        if (!this.running) break;
        let contractType = null;
        try {
          contractType = await this.interpreter.runBeforePurchase();
        } catch (err) {
          this.log(friendlyError(err), 'err');
          if (!options.restartOnError) throw err;
        }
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
        if (!settled) break;
        this.record(settled, options, contractType);
        try { await account.refreshBalance(); } catch (e) {}
        this.publish();
        again = await this.interpreter.runAfterPurchase();
        if (!again) this.log('Bot finished: Trade again was not reached.');
      }
    } catch (err) {
      this.log(friendlyError(err), 'err');
    } finally {
      this.running = false;
      this.log('Bot stopped.');
      this.publish();
    }
  },
};

deriv.onPublic((msg) => {
  if (msg.msg_type === 'tick' && msg.tick) engine.lastQuote = Number(msg.tick.quote);
});

export function currentStats() {
  return getState().stats;
}
