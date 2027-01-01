import { deriv } from '../deriv/client.js';
import { lastDigit } from '../utils.js';
import { setState } from '../state.js';

export const chart = {
  chart: null,
  series: null,
  symbol: 'R_100',
  points: [],
  subscription: null,

  mount(container) {
    if (!window.LightweightCharts) {
      container.textContent = 'Chart library failed to load.';
      return;
    }
    this.chart = window.LightweightCharts.createChart(container, {
      layout: { background: { color: '#0b1c27' }, textColor: '#c5dbe3' },
      grid: { vertLines: { color: '#163140' }, horzLines: { color: '#163140' } },
      rightPriceScale: { borderColor: '#234556' },
      timeScale: { borderColor: '#234556', timeVisible: true, secondsVisible: true },
      width: container.clientWidth,
      height: container.clientHeight || 320,
    });
    this.series = this.chart.addLineSeries({ color: '#3ee0b0', lineWidth: 2 });
    window.addEventListener('resize', () => this.resize());
  },

  resize() {
    const el = document.getElementById('chart');
    if (this.chart && el) this.chart.applyOptions({ width: el.clientWidth, height: el.clientHeight || 320 });
  },

  setQuote(quote, epoch) {
    const priceEl = document.getElementById('chartPrice');
    const digitEl = document.getElementById('chartDigit');
    if (priceEl) priceEl.textContent = Number(quote).toFixed(2);
    if (digitEl) digitEl.textContent = lastDigit(quote);
    setState({ lastQuote: Number(quote), lastSymbol: this.symbol });
    if (!this.series) return;
    const time = Number(epoch);
    const last = this.points[this.points.length - 1];
    if (last && last.time === time) {
      last.value = Number(quote);
      this.series.update(last);
    } else {
      const point = { time: time, value: Number(quote) };
      this.points.push(point);
      if (this.points.length > 300) this.points.shift();
      this.series.update(point);
    }
  },

  async load(symbol) {
    this.symbol = symbol || this.symbol;
    const status = document.getElementById('chartStatus');
    if (status) status.textContent = 'Loading ' + this.symbol + ' ticks…';
    if (this.subscription) {
      await this.subscription.unsubscribe();
      this.subscription = null;
    }
    const history = await deriv.ticksHistory(this.symbol, 150);
    const prices = (history.history && history.history.prices) || [];
    const times = (history.history && history.history.times) || [];
    this.points = prices.map((price, i) => ({ time: Number(times[i]), value: Number(price) }));
    if (this.series) this.series.setData(this.points);
    if (prices.length) this.setQuote(prices[prices.length - 1], times[times.length - 1]);
    this.subscription = await deriv.subscribeTicks(this.symbol, (msg) => {
      if (msg.msg_type === 'tick' && msg.tick) {
        const sym = msg.tick.symbol || msg.tick.underlying_symbol;
        if (!sym || sym === this.symbol) this.setQuote(msg.tick.quote, msg.tick.epoch);
      }
    });
    if (status) status.textContent = 'Live ticks for ' + this.symbol + ' from Deriv.';
    this.resize();
  },
};
