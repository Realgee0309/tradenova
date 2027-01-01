export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function money(value, currency) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  const amount = Number(value).toFixed(2);
  return currency ? amount + ' ' + currency : amount;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isHttpUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch (e) {
    return false;
  }
}

export function friendlyError(error) {
  const message = (error && (error.message || error.code)) || String(error || 'Unknown error');
  const code = (error && error.code) || '';
  const text = code + ' ' + message;
  if (/Invalid token format|Invalid or expired token|InvalidToken|expired token/i.test(text)) {
    return 'Deriv rejected this token. Create a new token with Trade access and paste it again.';
  }
  if (/InsufficientBalance|insufficient balance/i.test(text)) {
    return 'Insufficient balance for this stake.';
  }
  if (/MarketIsClosed|market is closed|Trading is suspended/i.test(text)) {
    return 'This market is closed or suspended right now.';
  }
  if (/RateLimit|rate limit|Too many requests/i.test(text)) {
    return 'Deriv rate limit reached. Wait a few seconds and try again.';
  }
  if (/AuthorizationRequired|Please log in/i.test(text)) {
    return 'Log in before trading.';
  }
  if (/Deriv-App-ID/i.test(text)) {
    return 'Deriv needs the app id that issued this token. Put that app id in js/config.js.';
  }
  return message;
}

export function lastDigit(quote) {
  const digits = String(quote ?? '').replace('.', '');
  return digits ? digits.slice(-1) : '—';
}
