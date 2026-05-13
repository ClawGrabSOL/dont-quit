# Don't Quit — pickaxe clicker

A cartoon clicker game. Swing the pickaxe, break through the dirt, find the green gems. Hit a rare **purple gem** and it triggers a real $QUIT buyback from the dev wallet.

🎮 **Live:** _(see Vercel link below)_

## How to play

- **Click** anywhere in the game area (or press **Space**) to swing the pickaxe
- Each hit chips the wall and may pop a few green gem chunks once you're close
- Spend diamonds on upgrades: Sharper Pickaxe (+dmg), Lucky Strike (+crit %), Apprentice (auto-hits)
- Break through the wall → reward + a tougher wall appears

## Purple gems = $QUIT buyback

Once a wall is ~35% dug, every swing has a small chance to spawn a glowing purple gem. Click it and:

1. Purple shard burst + `+ BUYBACK!` popup
2. Overlay opens: "Dev wallet is buying **1 SOL** worth of **$QUIT**…"
3. Game queries [Jupiter Quote API](https://station.jup.ag/docs/apis/swap-api) live for a fresh `1 SOL → $QUIT` quote
4. Game POSTs to a webhook endpoint that signs and sends the swap
5. Buyback count, total SOL spent, and a tx-signature feed appear in the sidebar

### Token

- **$QUIT mint:** `F7LundxxgSDX8BFqLr6Ab4TUFJyQq64Vq9zsqV3TNrQ6`
- **Network:** Solana
- **Per buyback:** 1 SOL

### Backend (required for real swaps)

By default the game runs in **demo mode** — the UI fires end-to-end but no real transaction is sent.

To enable real buybacks you need a serverless endpoint (e.g. Vercel function) that holds the dev wallet's private key as an env var and signs Jupiter swap transactions. Once it's live, set the URL in the browser console:

```js
localStorage.QUIT_WEBHOOK = 'https://your-site.vercel.app/api/buyback'
```

The endpoint receives:

```json
{
  "action": "buyback",
  "inputMint": "So11111111111111111111111111111111111111112",
  "outputMint": "F7LundxxgSDX8BFqLr6Ab4TUFJyQq64Vq9zsqV3TNrQ6",
  "inputAmount": 1,
  "source": "pickaxe-game"
}
```

And should return:

```json
{ "signature": "<solana tx signature>" }
```

⚠️ **Never put the dev wallet private key in the front-end** — anyone can view-source and drain it.

## Stack

- `index.html` — markup, SVG miner
- `styles.css` — cartoon theme (cream + bold black outlines)
- `game.js` — game loop, swing animation, gem spawning, Jupiter quote, buyback flow
- `public/` — reference images

No build step. Pure static site.

## Run locally

```bash
python -m http.server 8767
# open http://localhost:8767
```

## License

MIT
