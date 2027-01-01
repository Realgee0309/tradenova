const listeners = new Set();

const state = {
  route: 'dashboard',
  connection: 'offline',
  account: null,
  balance: null,
  currency: '',
  running: false,
  botName: 'starter',
  journal: [],
  stats: { profit: 0, wins: 0, losses: 0, trades: [] },
};

export function getState() {
  return state;
}

export function setState(patch) {
  Object.assign(state, patch);
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}
