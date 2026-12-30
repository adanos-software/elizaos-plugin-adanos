# Adanos Market Sentiment for elizaOS

Read-only [Adanos Market Sentiment API](https://adanos.com/) context for
elizaOS agents. The plugin adds one `ADANOS_MARKET_SENTIMENT` action for:

- stock sentiment from Reddit, X / FinTwit, financial news, or Polymarket
- Reddit crypto sentiment
- trending assets
- asset comparisons
- market-wide sentiment

The action uses the official `finance-sentiment` TypeScript SDK. It returns
sentiment as additional research evidence and never places trades or changes a
portfolio.

## Install

```bash
npm install elizaos-plugin-adanos
```

Add the plugin to the agent and provide an API key:

```bash
export ADANOS_API_KEY="your_adanos_api_key"
```

Create a key at [adanos.com/register](https://adanos.com/register). API plans
support inclusive historical windows of up to 30 days for Free, 90 days for
Hobby, and 365 days for Professional. The action accepts explicit `from` and
`to` UTC dates and does not use the deprecated `days` shorthand.

```ts
import adanosPlugin from "elizaos-plugin-adanos";

export const character = {
  name: "Research Agent",
  plugins: [adanosPlugin],
};
```

Example requests:

- "Get Reddit sentiment for NVDA from 2026-07-01 through 2026-07-07."
- "Compare BTC and ETH sentiment for the first week of July 2026."
- "Show the ten stocks trending in financial news this week."

See the [API documentation](https://api.adanos.org/docs) for endpoint fields,
quotas, and plan access.

## Development

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
```

## License

MIT
