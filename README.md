# TradeNova

TradeNova is a no-code trading bot builder for Deriv synthetic indices. It is a static site: HTML, CSS, and vanilla JavaScript modules. Blockly and Lightweight Charts load from a CDN. There is no application server.

## Open locally

```bash
python3 -m http.server 8080
```

Then visit `http://127.0.0.1:8080`.

## What is included

- Dashboard with XML import from this computer or a Google Drive link, Bot Builder, and quick strategies
- Blockly bot builder with save and load
- Live synthetic-index charts
- Run panel with transactions, profit and loss, and a journal
- Deriv OAuth and personal-access-token login
- Demo and real account switcher
- Installable PWA shell

Session tokens stay in the browser's local storage only.

## Owner settings

Edit `js/config.js`:

- `APP_ID`: replace `1089` with the app id from your Deriv developer dashboard. Public market data works with `1089`. Trading with a personal access token needs the app id that issued that token.
- `OAUTH_CLIENT_ID`: set this when you register a Deriv OAuth 2.0 client, and save the published site URL as the redirect URL. Leave it blank to send users through classic Deriv OAuth with `APP_ID`.
- `TELEGRAM_URL` and `WHATSAPP_URL`: paste full `https` links to show the community buttons. Leave a value blank to hide that button.
- `COLORS`: brand colours.

Quick strategies live in `strategies/` as Blockly XML files.

## Account login

1. Create a Deriv account from the Create Deriv account link.
2. Create a token with Trade access on the Deriv token page.
3. Paste the token on the Account page, or use Log in with Deriv after the app id and redirect URL are registered.

Until `APP_ID` is replaced, classic Deriv OAuth with the public test id returns to Deriv's own site. Token login is the working path on that test id.

A token is rejected when it is invalid or expired. Trading also stops with a clear message for insufficient balance, a closed market, a dropped connection, and Deriv rate limits.

## Future backend

`js/backend.js` is a disabled adapter. A later Firebase or other backend can replace those functions without changing the trading screens.

## Risk

Trading involves a real risk of loss. Test on a demo account first. TradeNova is not affiliated with Deriv.
