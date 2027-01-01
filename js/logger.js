import { getState, setState } from './state.js';

export function log(message, level) {
  const entry = {
    time: new Date().toLocaleTimeString([], { hour12: false }),
    message: String(message),
    level: level || '',
  };
  const journal = getState().journal.concat(entry).slice(-300);
  setState({ journal });
  const method = level === 'err' ? 'error' : level === 'warn' ? 'warn' : 'log';
  console[method]('[TradeNova]', entry.message);
}

export function installGlobalErrorLogging() {
  window.addEventListener('error', (event) => {
    log(event.message || 'Unexpected page error', 'err');
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason && event.reason.message ? event.reason.message : String(event.reason || 'Unhandled error');
    log(reason, 'err');
  });
}
