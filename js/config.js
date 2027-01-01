/* TradeNova owner configuration.
 * Edit the marked values, then reload the site.
 */
export const CONFIG = {
  /* ★ DERIV APP ID
   * Replace 1089 with the app id from your Deriv developer dashboard.
   * 1089 can stream public market prices. Trading with a personal access
   * token needs the app id that issued that token.
   * Register the published site URL as the OAuth redirect URL. */
  APP_ID: '1089',

  /* ★ OAUTH CLIENT ID
   * Optional. Set this when you register a Deriv OAuth 2.0 client.
   * Leave blank to use classic Deriv OAuth with APP_ID. */
  OAUTH_CLIENT_ID: '',

  /* ★ BRAND COLORS */
  COLORS: {
    background: '#ffffff',
    surface: '#ffffff',
    mint: '#1f6f8b',
    gold: '#f5c518',
    danger: '#d92d20',
    text: '#1f2933',
  },

  /* ★ COMMUNITY LINKS
   * Paste full https links. Leave blank to hide that button. */
  TELEGRAM_URL: '',
  WHATSAPP_URL: '',

  /* Deriv endpoints */
  OAUTH_AUTHORIZE_URL: 'https://oauth.deriv.com/oauth2/authorize',
  OAUTH_AUTH_URL: 'https://auth.deriv.com/oauth2/auth',
  OAUTH_TOKEN_URL: 'https://auth.deriv.com/oauth2/token',
  LEGACY_WS_URL: 'wss://ws.derivws.com/websockets/v3',
  PUBLIC_WS_URL: 'wss://api.derivws.com/trading/v1/options/ws/public',
  API_BASE: 'https://api.derivws.com',

  SIGNUP_URL: 'https://home.deriv.com/dashboard/signup',
  TOKEN_PAGE_URL: 'https://developers.deriv.com/dashboard/tokens/',
  CLASSIC_TOKEN_PAGE_URL: 'https://app.deriv.com/account/api-token',

  APP_NAME: 'TradeNova',
  STORAGE_KEY: 'tradenova.session',
  WORKSPACE_KEY: 'tradenova.workspace',
};
