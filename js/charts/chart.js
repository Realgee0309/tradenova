import { deriv } from '../deriv/client.js';
import { formatQuote, lastDigit } from '../utils.js';
import { setState } from '../state.js';
import { symbolLabel } from '../builder/blocks.js';

function epochOf(time) {
  if (typeof time === 'number') return time;
  if (time && typeof time === 'object' && time.year) {
    return Date.UTC(time.year, (time.month || 1) - 1, time.day || 1) / 1000;
  }
  return 0;
}

function formatTickMark(time, narrow) {
  const date = new Date(epochOf(time) * 1000);
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  if (narrow) return date.getUTCSeconds() === 0 ? hh + ':' + mm : '';
  return hh + ':' + mm + ':' + ss;
}

export const chart = {
  chart: null,
  series: null,
  symbol: 'R_100',
  points: [],
  subscription: null,
  lastQuote: null,
  pip: 2,

  mount(container) {
    if (!window.LightweightCharts) {
      container.textContent = 'Chart library failed to load.';
      return;
    }
    const narrow = container.clientWidth < 520;
    this.chart = window.LightweightCharts.createChart(container, {
      layout: { background: { color: '#ffffff' }, textColor: '#4b5563' },
      grid: { vertLines: { color: '#eef1f3' }, horzLines: { color: '#eef1f3' } },
      rightPriceScale: { borderColor: '#e2e5e8' },
      timeScale: {
        borderColor: '#e2e5e8',
        timeVisible: true,
        secondsVisible: !narrow,
        rightOffset: narrow ? 2 : 4,
        tickMarkFormatter: (time) => formatTickMark(time, narrow),
      },
      width: container.clientWidth,
      height: container.clientHeight || 320,
    });
    this.series = this.chart.addAreaSeries({
      lineColor: '#1f2933',
      topColor: '#e7eef1',
      bottomColor: '#e7eef1',
      lineWidth: 2,
      lastValueVisible: true,
      priceLineVisible: true,
      crosshairMarkerVisible: true,
    });
    window.addEventListener('resize', () => this.resize());
  },

  resize() {
    const el = document.getElementById('chart');
    if (this.chart && el) {
      const narrow = el.clientWidth < 520;
      this.chart.applyOptions({
        width: el.clientWidth,
        height: el.clientHeight || 320,
        timeScale: {
          secondsVisible: !narrow,
          rightOffset: narrow ? 2 : 4,
          tickMarkFormatter: (time) => formatTickMark(time, narrow),
        },
      });
      this.insetTimeScale();
    }
  },

  insetTimeScale() {
    if (!this.chart || !this.points.length) return;
    const el = document.getElementById('chart');
    const scale = this.chart.timeScale();
    const range = scale.getVisibleLogicalRange();
    if (!range) return;
    const pad = el && el.clientWidth < 520 ? 1.8 : 1.2;
    if (range.from > -0.15) {
      scale.setVisibleLogicalRange({ from: range.from - pad, to: range.to });
    }
  },

  setQuote(quote, epoch) {
    const priceEl = document.getElementById('chartPrice');
    const digitEl = document.getElementById('chartDigit');
    if (priceEl) {
      const next = Number(quote);
      priceEl.textContent = formatQuote(next, this.pip);
      priceEl.classList.toggle('up', this.lastQuote != null && next > this.lastQuote);
      priceEl.classList.toggle('down', this.lastQuote != null && next < this.lastQuote);
      this.lastQuote = next;
    }
    if (digitEl) digitEl.textContent = lastDigit(quote, this.pip);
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
    const skeleton = document.getElementById('chartSkeleton');
    if (status) status.textContent = 'Loading ' + symbolLabel(this.symbol) + ' ticks…';
    if (skeleton) skeleton.classList.add('show');
    this.lastQuote = null;
    const priceEl = document.getElementById('chartPrice');
    if (priceEl) {
      priceEl.classList.remove('up', 'down');
      priceEl.textContent = '—';
    }
    try {
      if (this.subscription) {
        await this.subscription.unsubscribe();
        this.subscription = null;
      }
      const history = await deriv.ticksHistory(this.symbol, 150);
      const prices = (history.history && history.history.prices) || [];
      const times = (history.history && history.history.times) || [];
      this.points = prices.map((price, i) => ({ time: Number(times[i]), value: Number(price) }));
      this.pip = Number.isInteger(history.pip_size) ? history.pip_size : 2;
      if (this.series) {
        this.series.applyOptions({ priceFormat: { type: 'price', precision: this.pip, minMove: 1 / 10 ** this.pip } });
        this.series.setData(this.points);
      }
      if (prices.length) this.setQuote(prices[prices.length - 1], times[times.length - 1]);
      this.subscription = await deriv.subscribeTicks(this.symbol, (msg) => {
        if (msg.msg_type === 'tick' && msg.tick) {
          const sym = msg.tick.symbol || msg.tick.underlying_symbol;
          if (!sym || sym === this.symbol) this.setQuote(msg.tick.quote, msg.tick.epoch);
        }
      });
      if (status) status.textContent = 'Live ticks for ' + symbolLabel(this.symbol) + ' from Deriv.';
      this.resize();
      this.insetTimeScale();
    } finally {
      if (skeleton) skeleton.classList.remove('show');
    }
  },
};
