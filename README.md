# Cardice: Ages of Power

A browser version of the strategic dice and card game Cardice, for two players on one screen or one player against the computer. In development.

## Play

Open `index.html` in a browser. There is nothing to install or build.

To serve it locally instead, run `node serve.js` and open http://localhost:4173/.

## Files

| Path | What it holds |
|---|---|
| `docs/RULES.md` | The rules in use; provisional choices are marked **[P]** |
| `js/config.js` | Adjustable rules and numbers |
| `js/cards.js` | All card data |
| `js/engine.js` | The rules engine |
| `js/bot.js` | The computer player |
| `js/ui.js`, `js/cardview.js` | The screens and card drawing |

## Test

```
node --test test/engine.test.js
node test/balance.js 20
```

The second command lets the computer play against itself and prints statistics for balancing.
