# Cardice: rules used in the digital prototype

Sources, in order of authority: your latest messages and `List of icons and actions.docx`, then your explanation of the original design, then `game.docx`, then the symbols printed on the cards and boards.
Where all three are silent I made a provisional call, marked **[P]**. Most of those can be changed in `js/config.js`.

## Dice

- Each player starts with three dice of each colour, waiting in the free pool for the first Prepare step. Nobody gets a free die each turn; dice come from cards.
- The active pool holds six dice of a colour. "MAX 9" on the last three Engineers raises that for the rest of the game. In Prepare, each die that does not fit goes back to the common pool and gives nothing. Dice on cards do not count.
- Every die you gain goes to your free pool, so you can use it after your next Prepare step.
- Dice that come back from cards wait in the free pool. They are rolled in their owner's next Prepare step. Until then they cannot be used, not even for a lightning reaction.
- Unused dice in the pool are never rerolled.

## Turn

2 to 4 players. Three Ages of eight rounds: Age I – The Age of Foundations, Age II – The Age of Ascendancy, Age III – The Age of Power **[designer]**. Every player takes one turn per round, in the player order. Each round goes like this:

1. Cards are dealt to the market: **5** with 2 players, **4** with 3, **3** with 4.
2. The first player takes a full turn and may recruit **one** market card and also reserve **one**.
3. One more card is dealt at the start of each next player's turn, to the first empty place of the market. That player takes a full turn with the same limits. So every round has 6 cards (`cardsPerRound` in `js/config.js`), and 8 rounds use exactly the 48 cards of an Age.
4. Cards left over are discarded and a new player order is made from the Glory track **[designer]**: the player with the least Glory goes first, then the next one on the track (`firstPlayer` and `turnOrder` in `js/config.js`). Round 1 of the game is drawn by lot.

**Stacks on the Glory track [designer].** Each player has a disc on the track. A disc that comes to a space with other discs goes on top of them. In the player order, the top disc of a stack comes before the ones below it. When an Age ends, the players score in player order, so the last one to score lands on top **[P]**. At the start of the game all discs are in one stack, with the first player on top **[P]**.

Recruiting your own reserved cards does not count toward the limit: you may recruit any number of them, also one reserved this turn **[P]**. The limits are `recruitsPerTurn` and `reservesPerTurn` in `js/config.js`.

Your turn has six steps, always in this order. In step 1 you may recruit one market card, reserve one, and recruit any of your reserved cards. In steps 2 to 4 you may do as much as you can pay for. You cannot go back, and steps with nothing to do are skipped.

0. **Prepare.** Your Workers produce dice into your free pool. Then roll the whole free pool into your active pool.
1. **Recruit.** Pay the required colours, any values, to take one card from the market into your hand. Extra dice of any colour earn the printed Glory. All of these dice go to the common pool.
   You may also **reserve** a card **[P: in this step]**: pay any die per lock and the printed Glory, and get the benefit under the lock at once: set a die to any value (Worker), gain Time (Knight), +1 Strength (Mage), reroll one die (Engineer). Hybrids have none printed. Only you can recruit the card later, for its normal price.
2. **Summon.** Put the required colours on a card from your hand with a total of **exactly** its number. Extra dice of any colour cost the printed Strength. You then get the grey bar's benefit once.
   **Spaces [designer]:** a player's table has 4 spaces for fighters (Knights, Mages, hybrids and Warlords), 3 for Workers and 2 for Engineers (`spaces` in `js/config.js`). When the area of a new card is full, choose one of your cards in that area to replace: it retires at once, before the new card's bonus is counted, and scores its Legacy Glory at the end of the Age.
3. **Actions.** Place dice on your cards in play, following the signs and sums. Dotted spaces are optional. Attack, Defense and Ward dice are placed here, and spells are cast here: they give their benefits, and each yellow hand attacks at once.
4. **Attack.** Attack with your warriors, one by one.
5. **End Turn.** All dice on white-bordered spaces return to your free pool. Then one time die on each of your cards returns to your free pool too. A card with no time die left retires under the current Age, and the dice still on it are discarded.

Dice you gain later in the turn cannot be used in a step that is over.

## Time dice

The dice you summon a card with become its time dice. It spends one at the end of each of your turns, so a card summoned with two dice gives you three turns: the one it arrives in and two more. Time dice lie on white spaces, so each one spent returns to your free pool. Cards stay in play from one Age to the next.

The hourglass means gain Time: a die from the common pool goes on the next summon space of one of your cards, so it stays one turn longer. It can go on any card of yours. The space decides the colour; on a grey or two-coloured space you choose. A penalty printed on the space is paid, as for any other die. A card has six summon spaces, so a full one cannot gain Time.

## Borders

| Border | What happens to the die |
|---|---|
| White (also the time dice) | Returns to your free pool at the end of your turn. Dice your Mage used for a reaction return at the end of the rival's turn **[P]**. |
| Black | Spent. Stays on the card and goes to the common pool when the card retires or is defeated. Neighbouring black spaces are filled in one turn; the player cannot add more to them later. A die gained from a white icon can still be added, and does not close the spaces. On a hybrid, black spaces after a grey one are a new group and can be filled later. If an attack destroys the dice, the spaces stay closed. Refreshing a Construct row opens its line again **[P]**. |
| Grey (your new idea) | Construction. Stays until you refresh the row, then goes to the common pool, and the row can be built again for its benefits. |
| Black and white (hybrids) | The grey transition spaces on your sheets. Counts for both actions and is spent, like black **[P]** |

The red spaces on your hybrid sheets are construction spaces, so they now use the grey border. Their dice do not count as Defense or Ward **[P]**.

## Cards

- **Worker:** Rally and Produce. Produce adds dice to your free pool at the start of your Prepare step. Rally takes any dice. It adds dice from the common pool to your other cards (Defense, Ward, Construct, and Attack on the highest Workers) and gives Time. The first six Workers help one line only: the one in the colour they produce.
- **Knight:** Attack and Defense. Red dice on Attack (rising) and Defense (falling). Extra Attack dice cost Glory, extra Defense dice cost Strength.
- **Engineer:** yellow dice. Repair gives benefits for sums: shuffle all dice of a colour, set a die to any value, one Construct die, and Time. A shuffle and a set are never in the same group **[designer]**. Age I Repairs use two printed colours; higher ones use any colour, and set two dice in Age III. Construct is filled over several turns. The gears with an arrow refresh any one Construct row you have, on hybrids too **[P]**; you may decline.
- **Mage:** blue dice. Dice on the Spell give their benefits; each yellow hand attacks a rival Mage with 1, or the rival's Strength if there is none. Ward protects the Mage: it is three pairs, and the two dice of a pair are equal.
- **Machine, Beast, Alchemist:** combine two of these lines.
- **Warlord:** all three hybrids in one card, with dice of any colour and totals from 22 to 27 **[P]**. Each of its two lines is three pairs of spaces, one pair from each hybrid, in the order Machine, Beast, Alchemist. Each pair is placed whole, in order. **Command** (Attack + Spell + Tool): Attack + Tool (a black space that rerolls a die, then a shared space with a die set to any value), Attack + Spell (a shared space with a yellow hand, then a white hand), Spell + Tool (Time, then the card's own icon); each pair has its own exact sum, so it reaches at most Attack 4. **Dominion** (Defense + Ward + Construct): Defense + Construct (a black space that gives 1 die, then a Construct space that gives 3 dice), Defense + Ward (a white shield, then a white hand), Ward + Construct (Time, then the refresh). Its black spaces count as both Defense and Ward. Every space gives a benefit and none costs anything. Its summon bonus is 3 dice of any colour, 4 Strength and 4 cards from the discard pile.

## Battle

Attacks can happen in every round.

- You choose one of your warriors and one enemy warrior. Then you may attack with your other warriors, one by one. Each attacks once per turn **[P]**.
- **Printed values:** the sword, shield or hand in a black box means the card already has 1 Attack, Defense or Ward. This holds for Knights, Mages, hybrids and Warlords. A warrior can therefore attack without any dice.
- Attack, Defense and Ward are 1 plus the **number** of dice on that line, not their total. Attack dice stay on the card.
- The coloured spaces are capacity. Nobody has to fill them. Empty spaces are free; the others cost the printed penalty (Strength on Defense and Ward, Glory on Attack).
- The wand and tool icons boxed on hybrids add nothing to a spell or repair **[P]**.
- **Both cards strike at once:** the attacker's Attack against the defender's Defense, and the defender's Attack against the attacker's Defense.
- Each point of attack destroys one Defense die, starting from the end of the line. Destroyed dice go to the common pool. The printed 1 is never lost **[P]**.
- A card whose Defense is not higher than the blow it takes (0 or less is left) is defeated and becomes the other player's trophy. One card, both or neither may fall. Example: 3/2 attacks 2/1, and both are defeated. Example: 2/1 attacks 1/3; the attacker is defeated and the defender survives as 1/1. Time dice left on a defeated card return to their owner's free pool, as do any other dice on white spaces; the rest go to the common pool **[P]**.
- If the rival has no warrior, they lose 1 Strength for each point of attack. A spell does the same when they have no card with Ward.
- **With 3 or 4 players, each attacking card chooses its own target among all rivals [designer]:** any warrior of any rival, or the Strength of a rival who has no warriors. Each spell chooses in the same way among cards with Ward. Yellow swords and shields may also take a die from any rival's card.
- **A player with 0 Strength loses the game at once.** Glory is not compared. With 3 or 4 players, that player is out: their cards leave the table, they take no more turns, and the others play on. The last player standing wins **[P]**.
- With 3 or 4 players, only the player who is attacked may answer an attack with a quick action. At the end of a turn, each rival who was not asked yet is asked once **[P]**.
- Warriors are the cards with a Defense line: Knights, Machines, Beasts and Warlords. Common cards and hybrids can attack each other.
- Mages work the same way. Each yellow hand completed on a Spell attacks with 1, right after the other benefits. The target loses one Ward die; with no Ward dice it is defeated; with no such card the rival loses 3 Strength (`spellStrength` in `js/config.js`). The number of dice placed does not matter. Two yellow hands completed together attack one target with 2 **[P]**. A spell can attack cards with a Ward line: Mages, Beasts and Alchemists. Nothing strikes back at a spell **[designer]**.
- Workers and Engineers are never attacked.
- A Mage's lightning group is a quick action for any turn. It works once per round: on your own turn, after the groups before it, or on the rival's turn. There you are asked when they attack, or else once before they end the turn **[P]**. A yellow hand in it attacks with 1 on that turn too **[P]**.

## Paying

- Each player starts with 30 Strength (a full track) and 0 Glory.
- Strength never goes above 30. Each point gained above 30 becomes 1 Glory at once **[designer]** (`gloryPerExtraStrength` in `js/config.js`).
- **Dice on the Strength track [designer]:** spaces 19 and 9 show a die. The first time a player's Strength drops to such a space or below it, they gain 1 die of any colour for their free pool, whether the Strength was paid or lost to an attack. Each space gives its die once in the game **[P]**; a blow that passes both gives both. A player who falls to 0 has lost and gains nothing (`strengthDice` in `js/config.js`).
- A die cannot be placed if its printed Glory or Strength cannot be paid in full. This holds for summoning, actions, quick actions and gained dice. Costs never bring Glory below 0.
- Reserving is the one exception **[ASSUMPTION]**: a player short of Glory may still reserve and pays only the Glory they have. The reserved card stays face up beside its owner, with the paid dice on its lock spaces, so all players can see it. When it is recruited, those dice go back to the common pool.
- A player cannot pay their last Strength, because 0 Strength loses the game **[P]** (`keepStrength` in `js/config.js`).

## Symbols

| Symbol | Meaning used |
|---|---|
| `<` `>` `=` `≠` between spaces | How each die compares with the one before it |
| Number in a circle | The linked spaces must total **exactly** this. On five hybrids the signs make the printed number impossible, so the lowest possible total is used **[P]**: Warlord-Null and Godframe Titan 6 (printed 5), Bragthorn 8 (6), Zyrax and Ulgrak 8 (5). |
| Penalties on several covered spaces | Each one is paid |
| One die with a circular arrow | Reroll one die of that colour (grey: any colour). Two or three separate dice: reroll up to that many. |
| Stacked dice with a circular arrow | Reroll every die of that colour (grey: choose one colour) |
| Straight arrow into a die, in the first summoning space | Marks the summoning price. No effect of its own. |
| Die with ? | Set one die of that colour (grey: any) to any value |
| White hand / sword / shield | Add one Ward (blue) / Attack (red) / Defense (red) die from the common pool to the next space of that line on one of your cards, with a value that fits. The space's penalty is paid and its benefit earned, as for any other die. For Ward you choose the value if several fit. |
| Yellow hand | Attack with 1: a rival card loses one Ward die, or is defeated if it has none; with no such card the rival loses 3 Strength. |
| Yellow sword / shield | Remove one Attack / Defense die from a rival card you choose **[P: you choose]**. The printed 1 cannot be removed. |
| White gears | Add one yellow die to the next Construct space of one of your cards, with a value that fits. The space's penalty is paid and its benefit earned. |
| Gears with an arrow | Refresh: empty one Construct row on one of your cards |
| Hourglass | Gain Time, see above |
| Lightning | Quick action, once per round, on your turn or the rival's |

## Free actions

They are on the player board. A player may use them as often as they like, in any step of their own turn, also before rolling. They wait while another effect is being resolved **[P]**.

| Pay | Get |
|---|---|
| 2 Glory | 1 Strength |
| 1 Strength | 1 die of any colour in the free pool |
| Discard 1 card from your hand | 1 die for each Age of the card (Age III: 3 dice) in the free pool, each in a colour of its recruit cost **[designer]** |

The discarded card goes to the discard pile, where cards that take from it can bring it back. Reserved cards cannot be discarded **[P]**.

Prices are in `trade` in `js/config.js`; `tradesPerTurn` sets how often each may be used in a turn (0 = without limit).

## Age Fates

- One card is dealt at the start of round 1 and one at the start of round 5 of every Age.
- Each card has three parts of the same size, one of each type, in a different order. Only the part of the current Age counts: part I in Age I, part II in Age II and part III in Age III.
- **Edict:** a rule for all players, from when it is dealt until the Age ends.
- **Challenge:** the first player to do it gets the reward. "From now on" counts from when the card is dealt **[P]**.
- **Achievement:** scored when the Age ends. Players who are equal all score **[P]**.
- Challenges and Achievements give 8 / 12 / 16 Glory by Age **[designer]**. The texts of all 36 lines (12 cards) are **[P]**; they are in `js/cards.js`.

## The Glory of a card

- A player gains the printed Glory of a card at once when they summon it.
- When that card is defeated, its owner loses the same Glory. This can bring the Glory below 0 **[P]**.
- A card that retires, also to make room, keeps its Glory.

## When an Age ends

1. **Achievements.**
2. **Legacy Glory:** for each card that retired in this Age: common 1, hybrid 2, Warlord 3. A card retires in the current Age, whatever Age is printed on it **[P]**.
3. **Veteran Glory:** for each card still in play, by the Age that ends:

| Card in play | Age I | Age II | Age III |
|---|---|---|---|
| Common | 1 | 2 | 3 |
| Hybrid | – | 3 | 4 |
| Warlord | – | – | 5 |

Commons are Knights, Mages, Engineers and Workers. Hybrids are Machines, Beasts and Alchemists. The numbers are `legacy` and `veteran` in `js/config.js`.

## How the game ends

- A player with 0 Strength loses at once, whatever the Glory. The last player standing wins. The final results show a total Glory for every player, also the defeated ones, for comparison only **[designer]**.
- Otherwise the most Glory among the players still in the game after Age III wins. After the three steps above, add:
  - 1 Glory for each Strength left;
  - **Battle Glory:** each trophy gives the number of the player's trophies of the same type and the same Age × that Age **[designer]**. Example: 3 Knights from Age I and 2 from Age II give 3 × 3 × 1 + 2 × 2 × 2 = 17. A hybrid counts only its own type **[P]**.
- Ties go to the higher Strength **[P]**.

## Waiting for your design

- The six Warlords are a proposal built from the hybrids' pattern, still to be tested.
- The final texts of the Age Fates. Mine are in `js/cards.js`.
- Leaders: the 1 Attack, 1 Defense and 1 Ward printed on the player board do nothing yet. The one-use cubes of earlier versions are removed.

## Card details to check

- The Glory of every card comes from the model in `docs/GLORY-MODEL.md`, not from the old sheets.
- Zyrris, Sylvaris, Dravios and Zareth show an antenna in the lock space. I treated it as a lock.
- Beasts 13 to 15 give +2 Glory per Mage. Mages and Alchemists at that level give +4.
- "Sir Cedric", "Cedric the Coal Hauler" and "Cedric the Ironmind" share a name, as do two Dravens, two Kaeliths and two called "the Emberhand".

## Playtest numbers

Run `node test/balance.js 100`. To try a rule without editing anything:

```
RULES='{"spaceNumbers":"last"}' node test/balance.js 100
```

The computer plays both sides, so treat the numbers as hints, not proof.
