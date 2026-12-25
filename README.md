<div align="center">

<a href="https://filip-kocho.github.io/cardice/"><img src=".github/assets/banner.png" alt="Cardice: Command the Ages of Power" width="100%"></a>

<a href="https://filip-kocho.github.io/cardice/"><img src="https://img.shields.io/badge/Play-in%20your%20browser-ff9d5c?style=flat-square&labelColor=1a1030" alt="Play in your browser"></a> <img src="https://img.shields.io/badge/Players-1%E2%80%934-4b3b73?style=flat-square&labelColor=1a1030" alt="Players: 1–4"> <img src="https://img.shields.io/badge/Built%20with-JavaScript-4b3b73?style=flat-square&labelColor=1a1030" alt="Built with: JavaScript"> <img src="https://img.shields.io/badge/Status-in%20playtesting-4b3b73?style=flat-square&labelColor=1a1030" alt="Status: in playtesting">

**[Play now](https://filip-kocho.github.io/cardice/)** · [How to play](#how-to-play) · [Run it yourself](#run-it-yourself) · [Development](#development)

</div>

## About

> *Who will command the Ages of Power?*

Before kingdoms, before magic, before the rise of civilization, there was the Cardice: an ancient crystalline mystery whose power shaped the world. From its energy emerged four fundamental powers: Strength, Knowledge, Creation and Unity.

Roll red, blue and yellow dice and spend them to recruit cards from a shared market and summon them to your side. The dice you summon a card with decide how long it stays, so every roll is a choice between power now and time later. Place dice to attack, defend, cast spells and build. After three Ages of eight rounds, the player with the most Glory wins.

| Players | 1–4 |
| --- | --- |
| **Type** | Dice, Card strategy |
| **Ways to play** | Shared screen, for 2 to 4 players<br>Against 1 to 3 computer players<br>Online with up to 3 friends, using a room code |
| **Built with** | JavaScript, HTML, CSS |

## Screenshots

| The market, the dice and both players' boards | Eight powers around the Cardice |
| --- | --- |
| <img src=".github/assets/screenshot-2.jpg" alt="The market, the dice and both players' boards"> | <img src=".github/assets/screenshot-1.jpg" alt="Eight powers around the Cardice"> |

## Features

- Eight powers, from Workers and Knights to Beasts and Warlords
- Dice are your currency, your weapons and your time
- Illustrated cards that grow stronger across three Ages
- 2 to 4 players: against the computer, with friends on the same screen, or online with a room code

## How to play

1. **Prepare.** Your Workers produce dice, and you roll them.
2. **Recruit.** Pay with dice to take a card from the market.
3. **Summon.** Put dice on a card to bring it into play. They decide how long it stays.
4. **Act and attack.** Place dice on your cards to build, cast spells, defend and strike.
5. After three Ages of eight rounds (Age I – The Age of Foundations, Age II – The Age of Ascendancy, Age III – The Age of Power), the most Glory wins.

The best start is **How to play** inside the game: 14 short lessons on the real table. Full rules: [docs/RULES.md](docs/RULES.md).

## Run it yourself

The quickest way is to **[play online](https://filip-kocho.github.io/cardice/)**. To run your own copy:

Download or clone the repository and open `index.html` in a browser. There is nothing to install, and it works without an internet connection. Only online play with friends needs a connection.

## Development

Plain HTML, CSS and JavaScript with no build step. [Node.js](https://nodejs.org) is only needed for the local server and the tests.

```sh
node serve.js                      # http://localhost:4173
node --test test/engine.test.js    # rules engine tests
node --test test/tutorial.test.js  # plays every lesson of the tutorial
node test/balance.js 20            # the computer plays itself, for balancing
```

### Project structure

| Path | What it holds |
| --- | --- |
| `js/config.js` | Adjustable rules and numbers |
| `js/cards.js` | Card data |
| `js/engine.js` | Rules engine |
| `js/bot.js` | Computer player |
| `js/net.js` | Online play: the host's browser keeps the game; a friend joins with a room code (PeerJS, loaded only when someone plays online) |
| `js/ui.js`, `js/cardview.js` | Screens and card drawing |
| `js/guide.js` | Card catalog, rulebook and the How to play page |
| `js/lessons.js` | The 14 lessons of the tutorial: words, positions and moves |
| `js/tutorial.js` | Plays the lessons on the real table |
| `js/fx.js` | Movement and sound |
| `assets/art/` | Free card pictures, with their [credits](assets/art/CREDITS.txt) |
| `assets/scenes/` | The landscapes behind the figures, one for each card type and Age |
| `assets/tables/` | The pictures behind the table (Foundations, Ascendancy and Power) and the surfaces of the boards |
| `css/` | `style.css` layout, `theme.css` look, `world.css` the three Ages, Glory track, crests and big moments |
| `assets/sounds/` | CC0 sound effects and music, with their [credits](assets/sounds/CREDITS.txt) |
| `test/` | Engine tests and balance runs |

### Documentation

- [The rules in use, with provisional choices marked](docs/RULES.md)

## Status

Playable and in active development. Some rules are still on trial, and the six Warlords are a first proposal still to be tested.

Found a bug or have an idea? [Open an issue](https://github.com/filip-kocho/cardice/issues).

## Tekton Games

Part of **[Tekton Games](https://filip-kocho.github.io/tekton-games/)**, a collection of original strategy board games playable in the browser: [Chronotechnia](https://github.com/filip-kocho/chronotechnia) · [Quantum Flux](https://github.com/filip-kocho/Quantum-Flux) · [Rogue Miners](https://github.com/filip-kocho/Rogue-Miners) · [The Mirrors](https://github.com/filip-kocho/The-Mirrors) · [Tides of Ruin](https://github.com/filip-kocho/Tides-of-Ruin) · [Hesperia](https://github.com/filip-kocho/Hesperia) · [Sephturica](https://github.com/filip-kocho/Sephturica) · [Cardice](https://github.com/filip-kocho/cardice).

## Credits and license

Game design and rules © Filip Kochoski. All rights reserved. You are welcome to play; please ask before reusing or redistributing any part of it.

The card pictures are not part of that. They are free works by other artists, mostly from [Battle for Wesnoth](https://www.wesnoth.org/) and its add-ons and from [OpenGameArt](https://opengameart.org/), under the GNU GPL or Creative Commons licenses. See the [picture credits](assets/art/CREDITS.txt) for each one. The sounds and music are CC0; see the [sound credits](assets/sounds/CREDITS.txt).
