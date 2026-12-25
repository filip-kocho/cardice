/* CARDICE - every adjustable rule lives here, in one place.
   [RULE] = confirmed by the designer   [SPEC] = stated in game.docx
   [CARD] = printed on the card / board [PROV] = provisional, change freely       */
(function (root) {
  const CONFIG = {
    title: 'Cardice', subtitle: 'Ages of Power',
    ageNames: ['', 'The Age of Foundations', 'The Age of Ascendancy', 'The Age of Power'], // [designer] Age I, II, III
    ages: 3, roundsPerAge: 8,            // [SPEC]
    maxPlayers: 4,                       // [designer]
    cardsPerRound: 6,                    // [designer] 2 players: 5 cards + 1 for the next turn; 3: 4 + 1 for each next turn; 4: 3 + 1 for each; always 6, so 8 rounds use exactly the 48 cards
    extraPerTurn: 1,                     // [SPEC] cards dealt when each next player's turn starts
    recruitsPerTurn: 1,                  // [RULE] market cards a player may recruit per turn (0 = no limit); reserved cards do not count
    reservesPerTurn: 1,                  // [RULE] market cards a player may also reserve per turn (0 = no limit)
    firstPlayer: 'least',                // [RULE] the player with the least Glory goes first in each round; in a stack, the top disc comes first ('most' = the most Glory first, 'swap' = always swaps)
    turnOrder: 'track',                  // the others follow in the order of the Glory track, a stack from top to bottom ('clockwise' = only the first player is set by the track)

    startDice: { R: 3, B: 3, Y: 3 },     // [RULE] in the free pool, rolled in your first Prepare step; no free dice each turn
    prepareDice: 0,                      // [RULE] dice of any colour each player gains in Prepare (0 = none; try 1 to 3)
    maxDicePerColor: 6,                  // [SPEC] "considered"; per colour in the ACTIVE pool; in Prepare, dice that do not fit go to the common pool, for nothing [RULE]
    raisedMaxDice: 9,                    // [CARD] "MAX 9" on the last three Engineers
    // [RULE] unused dice keep their values; dice in the free pool are rolled in their owner's Prepare step

    startStrength: 30,                   // [RULE] a full track
    maxStrength: 30,                     // [CARD]
    strengthDice: [19, 9],               // [RULE] the first time a player's Strength drops to each of these spaces or below, they gain 1 die of any colour ([] = off)
    spaces: { front: 4, worker: 3, engineer: 2 }, // [designer] cards a player may have in play in each area; full: a new card replaces one, which retires at once (0 = no limit)
    gloryPerExtraStrength: 1,            // [designer] Glory for each point of Strength gained above maxStrength
    startGlory: 0,                       // [RULE]
    // [RULE] a price in Glory or Strength must be paid in full, or the action is not possible
    keepStrength: 1,                     // [PROV] paying must leave you this much Strength, because 0 Strength loses the game [RULE]
    spaceNumbers: 'each',                // [RULE] every covered space pays its number ('last' = only the highest one)

    // battle [RULE]: both cards strike at once, each Attack against the other card's Defense; strength = printed value + NUMBER of dice; lost protecting dice go to the general supply;
    // warriors fight warriors, Mages fight Mages; with none to defend, the rival loses Strength
    printedValue: 1,                     // [RULE] the black box on Attack, Defense and Ward: every such card already has 1, without dice
    blackOnce: true,                     // [RULE] neighbouring black spaces are filled in one go; nothing can be added to them later (false = add more on later turns)
    spellStrength: 3,                    // [designer] Strength each yellow hand takes from a player with no card that has Ward; against a card it takes one Ward die, or defeats it; nothing strikes back at a spell
    attacksPerUnit: 1,                   // [PROV] per turn
    timeDice: 'pool',                    // [RULE] time dice lie on white spaces: each one spent returns to its owner's free pool
                                         // ('supply' = time dice, and every die on a card that leaves play, are lost)

    ageCardRounds: [1, 5],               // [RULE] an Age Fate card is dealt at the start of these rounds
    ageBonusReward: [0, 8, 12, 16],      // [designer] Glory for a Challenge or an Achievement, by Age
    // [RULE] end of each Age: Achievements, then Legacy Glory, then Veteran Glory; after Age III also Strength and Battle Glory
    // [RULE] what cards score. Common = Knight, Mage, Engineer, Worker; hybrid = Machine, Beast, Alchemist
    legacy: { common: 1, hybrid: 2, warlord: 3 },  // for each card that retired in this Age, when the Age ends
    veteran: { common: 0, hybrid: 1, warlord: 2 }, // for each card still in play when an Age ends: the number of that Age plus this
    gloryPerStrength: 1,                 // [RULE] at the end of the game
    // [RULE] free actions, any time in your turn: pay -> get
    trade: { strength: 2, die: 1, card: 1 }, // card [designer]: discard 1 card from your hand -> this many dice for each Age of the card, in the colours of its recruit cost (0 = off); 2 Glory -> 1 Strength; 1 Strength -> 1 die
    tradesPerTurn: 0,                    // [RULE] without limit; how often each free action may be used in a turn (0 = no limit)
  };
  if (typeof module !== 'undefined') module.exports = CONFIG; else root.CONFIG = CONFIG;
})(typeof window !== 'undefined' ? window : globalThis);
