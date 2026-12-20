# Cardice: rules used in the digital prototype

Sources, in order of authority: your latest messages and `List of icons and actions.docx`, then your explanation of the original design, then `game.docx`, then the symbols printed on the cards and boards.
Where all three are silent I made a provisional call, marked **[P]**. Most of those can be changed in `js/config.js`.

## Dice

- Each player starts with three dice of each colour, waiting in the free pool for the first Prepare step. Nobody gets a free die each turn; dice come from cards.
- The active pool holds six dice of a colour. "MAX 9" on the last three Engineers raises that for the rest of the game. In Prepare, dice that do not fit go to the common pool. Dice on cards do not count.
- Every die you gain goes to your free pool, so you can use it after your next Prepare step.
- Dice that come back from cards wait in the free pool. They are rolled in their owner's next Prepare step. Until then they cannot be used, not even for a lightning reaction.
- Unused dice in the pool are never rerolled.

## Turn

Eight rounds per Age, three Ages, both players take one turn per round. Each round goes like this:

1. Five cards are dealt.
2. The first player takes a full turn and may take **only one** card.
3. One more card is dealt. The second player takes a full turn and may also take only one card.
4. Cards left over are discarded and the other player goes first in the next round.

The one-card limit is **on trial**. Reserving a card, or recruiting one you reserved earlier, counts as your one card **[P]**. Set `recruitsPerTurn` to 0 in `js/config.js` to remove the limit.

Your turn has six steps, always in this order. You may take one card in step 1. In steps 2 to 4 you may do as much as you can pay for. You cannot go back, and steps with nothing to do are skipped.

0. **Prepare.** Your Workers produce dice into your free pool. Then roll the whole free pool into your active pool.
1. **Recruit.** Pay the required colours, any values, to take one card from the market into your hand. Extra dice of any colour earn the printed Glory. All of these dice go to the common pool.
   You may also **reserve** a card **[P: in this step]**: pay any die per lock and lose the printed Glory, below zero if need be **[P]**. Only you can recruit it. When you do, you get the benefit under the lock: set a die to any value (Worker), gain Time (Knight), +1 Strength (Mage), reroll one die (Engineer).
2. **Summon.** Put the required colours on a card from your hand and reach its number. Extra dice of any colour cost the printed Strength. You then get the grey bar's benefit once for each card of that type in play, the new one included.
3. **Actions.** Place dice on your cards in play, following the signs and sums. Dotted spaces are optional. Attack, Defense and Ward dice are placed here, and spells give their benefits here.
4. **Attack.** Attack with warriors that have Attack dice. Spells strike in this step **[P]**.
5. **End Turn.** All dice on white-bordered spaces return to your free pool. Then one time die on each of your cards returns to your free pool too. A card with no time die left retires under its Age, and the dice still on it are discarded.

Dice you gain later in the turn cannot be used in a step that is over.

## Time dice

The dice you summon a card with become its time dice. It spends one at the end of each of your turns, so a card summoned with two dice gives you three turns: the one it arrives in and two more. Time dice lie on white spaces, so each one spent returns to your free pool. Cards stay in play from one Age to the next.

The hourglass means gain Time: a die from the common pool goes on the next summon space of one of your cards, so it stays one turn longer. It can go on any card of yours. The space decides the colour; on a grey or two-coloured space you choose. A penalty printed on the space is paid, as for any other die. A card has six summon spaces, so a full one cannot gain Time.

## Borders

| Border | What happens to the die |
|---|---|
| White (also the time dice) | Returns to your free pool at the end of your turn. Dice your Mage used for a reaction return at the end of the rival's turn **[P]**. |
| Black | Spent. Stays on the card and goes to the common pool when the card retires or is defeated. You can add more on later turns. |
| Grey (your new idea) | Construction. Stays until you refresh the row, then goes to the common pool, and the row can be built again for its benefits. |
| Black and white (hybrids) | The grey transition spaces on your sheets. Counts for both actions and is spent, like black **[P]** |

The red spaces on your hybrid sheets are construction spaces, so they now use the grey border. Their dice do not count as Defense or Ward **[P]**.

## Cards

- **Worker:** Rally and Produce. Produce adds dice to your free pool at the start of your Prepare step. Rally takes any dice.
- **Knight:** Attack and Defense. Red dice on Attack (rising) and Defense (falling). Extra Attack dice cost Glory, extra Defense dice cost Strength.
- **Engineer:** yellow dice. Repair gives benefits for sums. Construct is filled over several turns. The gears with an arrow refresh any one Construct row you have, on hybrids too **[P]**; you may decline.
- **Mage:** blue dice. A spell gives benefits, or strikes instead. Ward protects the Mage.
- **Machine, Beast, Alchemist:** combine two of these lines.
- **Warlord:** uses all three colours. Placeholder until you design them.

## Battle

Attacks can happen in every round.

- You choose one of your warriors and one enemy warrior. Then you may attack with your other warriors, one by one. Each attacks once per turn **[P]**.
- **Printed values:** the sword, shield or hand in a black box means the card already has 1 Attack, Defense or Ward. This holds for Knights, Mages, hybrids and Warlords. A warrior can therefore attack without any dice.
- Attack, Defense and Ward are 1 plus the **number** of dice on that line, not their total. Attack dice stay on the card.
- The coloured spaces are capacity. Nobody has to fill them. Empty spaces are free; the others cost the printed penalty (Strength on Defense and Ward, Glory on Attack).
- The wand and tool icons boxed on hybrids add nothing to a spell or repair **[P]**.
- Each point of attack destroys one Defense die, starting from the end of the line. Destroyed dice go to the common pool. The printed 1 is never lost **[P]**.
- If the attack is higher than the Defense, the card is defeated and becomes a trophy. If the numbers are equal, the card loses its Defense dice but survives. Time dice left on a defeated card return to their owner's free pool, as do any other dice on white spaces; the rest go to the common pool **[P]**.
- If the rival has no warrior, they lose 1 Strength for each point of attack.
- Warriors are the cards with a Defense line: Knights, Machines, Beasts and Warlords. Common cards and hybrids can attack each other.
- Mages work the same way. A spell can strike instead of giving its benefits. Its strength is the number of dice in it; the printed Ward and Ward dice protect. It can strike cards with a Ward line: Mages, Beasts and Alchemists.
- Workers and Engineers are never attacked.
- A cube counts as one point. The attacker chooses how many Attack cubes to spend; the defender's cubes are spent automatically if they save the card **[P]**.
- A Mage's lightning group is a quick action for any turn. It works once per round: on your own turn, after the groups before it, or on the rival's turn. There you are asked when they attack, or else once before they end the turn **[P]**.

## Symbols

| Symbol | Meaning used |
|---|---|
| X / faction | X for each card of that faction in play, counting the new one. A hybrid's two parts pay separately. |
| A : B / faction | Discard A once, then gain B for each card of that faction in play |
| `<` `>` `=` `≠` between spaces | How each die compares with the one before it |
| Number in a circle | The linked spaces must total at least this |
| Penalties on several covered spaces | Each one is paid |
| One die with a circular arrow | Reroll one die of that colour (grey: any colour). Two or three separate dice: reroll up to that many. |
| Stacked dice with a circular arrow | Reroll every die of that colour (grey: choose one colour) |
| Straight arrow into a die, in the first summoning space | Marks the summoning price. No effect of its own. |
| Circular arrow in the first summoning space (Dara, Nia, Derrik) | Reroll one die of that colour when you summon the card **[P]** |
| Die with ? | Set one die of that colour (grey: any) to any value |
| White hand / sword / shield | Add one Ward (blue) / Attack (red) / Defense (red) die from the common pool to the next space of that line on one of your cards, with a value that fits. The space's penalty is paid and its benefit earned, as for any other die. For Ward you choose the value if several fit. |
| Yellow hand / sword / shield | Remove one Ward / Attack / Defense die from a rival card you choose **[P: you choose]**. The printed 1 cannot be removed. |
| White gears | Add one yellow die to the next Construct space of one of your cards, with a value that fits. The space's penalty is paid and its benefit earned. |
| Gears with an arrow | Refresh: empty one Construct row on one of your cards |
| Hourglass | Gain Time, see above |
| Lightning | Quick action, once per round, on your turn or the rival's |

## Scoring

- **End of the game:** Glory printed on retired cards, trophies and cards still in play **[P]**. Ties go to the higher Strength **[P]**.
- **End of each Age:** Strength 15 / 20 / 25 gives 2 / 4 / 7 Glory (the values are **[P]**), and Age Bonuses give 4 / 6 / 8 by Age **[P]**.

## Waiting for your design

- Five Warlords (19 to 23), which copy Dreadlord Varkhul's layout.
- All twelve Age Bonus cards.
- Leaders: only the printed 1 Attack, 1 Defense and 1 Ward are used, as one-use cubes.

## Card details to check

- Draven Mireborn (Alchemist 15) is worth 2 Glory. Every other 15 is worth 3.
- Zyrris, Sylvaris, Dravios and Zareth show an antenna in the lock space. I treated it as a lock.
- Beasts 13 to 15 give +2 Glory per Mage. Mages and Alchemists at that level give +4.
- "Sir Cedric", "Cedric the Coal Hauler" and "Cedric the Ironmind" share a name, as do two Dravens, two Kaeliths and two called "the Emberhand".

## Playtest numbers

Run `node test/balance.js 100`. To try a rule without editing anything:

```
RULES='{"spaceNumbers":"last"}' node test/balance.js 100
```

The computer plays both sides, so treat the numbers as hints, not proof.
