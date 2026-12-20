/* CARDICE - every adjustable rule lives here, in one place.
   [RULE] = confirmed by the designer   [SPEC] = stated in game.docx
   [CARD] = printed on the card / board [PROV] = provisional, change freely       */
(function (root) {
  const CONFIG = {
    title: 'Cardice', subtitle: 'Ages of Power',
    ages: 3, roundsPerAge: 8,            // [SPEC]
    marketSize: 5,                       // [SPEC]
    secondPlayerExtraCard: 1,            // [SPEC] 5+1 cards x 8 rounds = exactly 48
    recruitsPerTurn: 1,                  // [RULE, on trial] cards a player may take per turn; reserving counts too [PROV] (0 = no limit)
    alternateFirstPlayer: true,          // [RULE]

    startDice: { R: 3, B: 3, Y: 3 },     // [RULE] in the free pool, rolled in your first Prepare step; no free dice each turn
    prepareDice: 0,                      // [RULE] dice of any colour each player gains in Prepare (0 = none; try 1 to 3)
    maxDicePerColor: 6,                  // [SPEC] "considered"; per colour in the ACTIVE pool; in Prepare, dice that do not fit go to the common pool [PROV]
    raisedMaxDice: 9,                    // [CARD] "MAX 9" on the last three Engineers
    // [RULE] unused dice keep their values; dice in the free pool are rolled in their owner's Prepare step

    startStrength: 10,                   // [SPEC]
    maxStrength: 30,                     // [CARD]
    allowNegativeGlory: true,            // [PROV] reserving and penalties may take you below zero
    spaceNumbers: 'each',                // [RULE] every covered space pays its number ('last' = only the highest one)

    leader: { attack: 1, defense: 1, ward: 1 }, // [SPEC] printed starting values, used as cubes

    // battle [RULE]: strength = printed value + NUMBER of dice; lost protecting dice go to the general supply;
    // warriors fight warriors, Mages fight Mages; with none to defend, the rival loses Strength
    printedValue: 1,                     // [RULE] the black box on Attack, Defense and Ward: every such card already has 1, without dice
    attacksPerUnit: 1,                   // [PROV] per turn
    timeDice: 'pool',                    // [RULE] time dice lie on white spaces: each one spent returns to its owner's free pool
                                         // ('supply' = time dice, and every die on a card that leaves play, are lost)

    constructRefresh: 'supply',          // [CARD list] dice of a refreshed construction row go to the common pool ('pool' = to your free pool, as first described)

    strengthMilestones: [[25, 7], [20, 4], [15, 2]], // thresholds [SPEC], Glory [PROV]
    scoreCardsInPlay: true,              // [PROV] cards still in play when the game ends score like retired ones
    ageBonusCount: 2,                    // [SPEC]
    ageBonusReward: [0, 4, 6, 8],        // [PROV] by Age
  };
  if (typeof module !== 'undefined') module.exports = CONFIG; else root.CONFIG = CONFIG;
})(typeof window !== 'undefined' ? window : globalThis);
