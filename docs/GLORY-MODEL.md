# Card Glory: the calculation of every card

In the game since 24 December 2026. In this file, "Now" means the Glory before that date. The game uses the last column, "New with the suggested actions". Warlords follow their new totals, 22 to 27.

**Glory = 0.8 × (S + A + C)**, rounded, at least 1.

| Part | Meaning |
|---|---|
| S | How hard the summon is: log2(1 / chance to roll the exact total) |
| A | How hard the actions are: log2(1 / chance to fill a line to its first stop of 3 or more spaces in one turn), added for both lines and divided by 2 |
| C | Dice paid to recruit and summon, divided by 2 |

Each time something becomes twice as hard, it adds 1 point before the 0.8. The chances use 4 ready dice for each colour the card may use: 4 for one colour, 8 for two, 12 for Workers and Warlords (a Warlord needs two of each colour). Extra summon dice, rerolls and set dice are not counted.

**Example, KN19 (total 17):** the summon chance is 4.5%, so S = 4.5. Attack 84% and Defense 84% give A = 0.2. It costs 6 dice, so C = 3.0. 0.8 × (4.5 + 0.2 + 3.0) = 6.2. **Now 8, new 6.**

"New" uses the cards as they are today. "New with the suggested actions" uses the changes in [ACTION-IDEAS.md](ACTION-IDEAS.md).

| Average | Now | New | New with the suggested actions |
|---|---|---|---|
| Knights | 4.5 | 4.8 | 4.8 |
| Mages | 4.5 | 8.0 | 5.8 |
| Engineers | 4.5 | 6.7 | 5.6 |
| Workers | 4.5 | 2.5 | 2.5 |
| Machines | 7.1 | 4.3 | 4.3 |
| Beasts | 7.1 | 4.2 | 4.2 |
| Alchemists | 7.0 | 5.3 | 4.3 |
| Warlords | 9.7 | 4.3 | 4.7 |

## Knights

| Card | Name | Total | Summon chance | Action chances | Calculation | Now | New | New with the suggested actions |
|---|---|---|---|---|---|---|---|---|
| KN01 | Sir Aldric the Bold | 7 | 64% | 84% / 84% | 0.8 × (0.6 + 0.2 + 1.5) = 1.9 | 1 | **2** | 2 |
| KN02 | Dame Evelyne of the Silver Crest | 8 | 56% | 84% / 84% | 0.8 × (0.8 + 0.2 + 1.5) = 2.1 | 1 | **2** | 2 |
| KN03 | Sir Baldwin the Steadfast | 9 | 45% | 84% / 84% | 0.8 × (1.2 + 0.2 + 1.5) = 2.3 | 2 | **2** | 2 |
| KN04 | Sir Cedric Dawnblade | 10 | 36% | 84% / 84% | 0.8 × (1.5 + 0.2 + 1.5) = 2.6 | 2 | **3** | 3 |
| KN05 | Dame Rosalind the Just | 11 | 23% | 84% / 84% | 0.8 × (2.1 + 0.2 + 1.5) = 3.1 | 3 | **3** | 3 |
| KN06 | Sir Godfrey the Lion’s Fang | 12 | 13% | 84% / 84% | 0.8 × (2.9 + 0.2 + 1.5) = 3.7 | 3 | **4** | 4 |
| KN07 | Sir Bertram of the Twin Shields | 7 | 64% | 84% / 84% | 0.8 × (0.6 + 0.2 + 2.0) = 2.3 | 1 | **2** | 2 |
| KN08 | Dame Isolde the Resolute | 8 | 56% | 84% / 84% | 0.8 × (0.8 + 0.2 + 2.0) = 2.5 | 1 | **2** | 2 |
| KN09 | Sir Percival Strongarm | 9 | 45% | 84% / 84% | 0.8 × (1.2 + 0.2 + 2.0) = 2.7 | 2 | **3** | 3 |
| KN10 | Sir Alistair Ironhelm | 10 | 36% | 84% / 84% | 0.8 × (1.5 + 0.2 + 2.0) = 3.0 | 2 | **3** | 3 |
| KN11 | Dame Lenore of the Silent Oath | 11 | 23% | 84% / 84% | 0.8 × (2.1 + 0.2 + 2.0) = 3.5 | 3 | **3** | 3 |
| KN12 | Sir Tiberius the Unshaken | 12 | 13% | 84% / 84% | 0.8 × (2.9 + 0.2 + 2.0) = 4.1 | 3 | **4** | 4 |
| KN13 | Sir Draven the Phantom Knight | 13 | 30% | 84% / 84% | 0.8 × (1.7 + 0.2 + 2.5) = 3.6 | 2 | **4** | 4 |
| KN14 | Dame Seraphina the Bloodied Oath | 14 | 22% | 84% / 84% | 0.8 × (2.2 + 0.2 + 2.5) = 4.0 | 2 | **4** | 4 |
| KN15 | Sir Garren Duskbane | 15 | 14% | 84% / 84% | 0.8 × (2.8 + 0.2 + 2.5) = 4.4 | 3 | **4** | 4 |
| KN16 | Sir Kaelith the Forsaken Blade | 15 | 14% | 84% / 84% | 0.8 × (2.8 + 0.2 + 2.5) = 4.4 | 3 | **4** | 4 |
| KN17 | Lord Malric the Ravenborn | 16 | 9.0% | 84% / 84% | 0.8 × (3.5 + 0.2 + 3.0) = 5.4 | 4 | **5** | 5 |
| KN18 | Dame Myrrha the Veil Piercer | 16 | 9.0% | 84% / 84% | 0.8 × (3.5 + 0.2 + 3.0) = 5.4 | 4 | **5** | 5 |
| KN19 | Sir Zephar the Windborne Knight | 17 | 4.5% | 84% / 84% | 0.8 × (4.5 + 0.2 + 3.0) = 6.2 | 8 | **6** | 6 |
| KN20 | Sir Orion Starforged | 18 | 1.6% | 84% / 84% | 0.8 × (5.9 + 0.2 + 3.0) = 7.4 | 8 | **7** | 7 |
| KN21 | Lord Thalion Skybreaker | 19 | 4.3% | 84% / 84% | 0.8 × (4.5 + 0.2 + 3.5) = 6.6 | 3 | **7** | 7 |
| KN22 | Sir Vaelrik Guardian of the Eternal Flame | 20 | 2.7% | 84% / 84% | 0.8 × (5.2 + 0.2 + 3.5) = 7.2 | 4 | **7** | 7 |
| KN23 | Sir Mortain the Black Blade | 21 | 1.5% | 84% / 84% | 0.8 × (6.0 + 0.2 + 3.5) = 7.8 | 6 | **8** | 8 |
| KN24 | Dame Sylvara the Red Oathbearer | 22 | 0.8% | 84% / 84% | 0.8 × (7.0 + 0.2 + 4.0) = 9.0 | 9 | **9** | 9 |
| KN25 | Sir Veylan of the Hollow Order | 23 | 0.3% | 84% / 84% | 0.8 × (8.3 + 0.2 + 4.0) = 10.1 | 18 | **10** | 10 |
| KN26 | Sir Ural Shadowsun | 24 | 0.1% | 84% / 84% | 0.8 × (10.3 + 0.2 + 4.0) = 11.7 | 18 | **12** | 12 |

## Mages

| Card | Name | Total | Summon chance | Action chances | Calculation | Now | New | New with the suggested actions |
|---|---|---|---|---|---|---|---|---|
| MG01 | Aldwin the Emberhand | 7 | 64% | 5.8% / 9.5% | 0.8 × (0.6 + 3.8 + 1.5) = 4.7 | 1 | **5** | 3 |
| MG02 | Selene of the Whispering Winds | 8 | 56% | 5.8% / 9.5% | 0.8 × (0.8 + 3.8 + 1.5) = 4.9 | 1 | **5** | 3 |
| MG03 | Thalos the Starborn | 9 | 45% | 3.6% / 9.5% | 0.8 × (1.2 + 4.1 + 1.5) = 5.4 | 2 | **5** | 4 |
| MG04 | Lyra Dawnweaver | 10 | 36% | 3.6% / 9.5% | 0.8 × (1.5 + 4.1 + 1.5) = 5.7 | 2 | **6** | 4 |
| MG05 | Eldric Runecaller | 11 | 23% | 1.1% / 9.5% | 0.8 × (2.1 + 4.9 + 1.5) = 6.8 | 3 | **7** | 5 |
| MG06 | Vaelin the Frostbrand | 12 | 13% | 1.1% / 9.5% | 0.8 × (2.9 + 4.9 + 1.5) = 7.5 | 3 | **7** | 6 |
| MG07 | Isara Moonpetal | 7 | 64% | 31% / 9.5% | 0.8 × (0.6 + 2.5 + 2.0) = 4.1 | 1 | **4** | 3 |
| MG08 | Orwin the Sparkcaster | 8 | 56% | 31% / 9.5% | 0.8 × (0.8 + 2.5 + 2.0) = 4.3 | 1 | **4** | 3 |
| MG09 | Cyril the Arcane Novice | 9 | 45% | 23% / 9.5% | 0.8 × (1.2 + 2.8 + 2.0) = 4.7 | 2 | **5** | 3 |
| MG10 | Mira of the Shifting Veil | 10 | 36% | 23% / 9.5% | 0.8 × (1.5 + 2.8 + 2.0) = 5.0 | 2 | **5** | 4 |
| MG11 | Talon the Stormtouched | 11 | 23% | 16% / 9.5% | 0.8 × (2.1 + 3.0 + 2.0) = 5.7 | 3 | **6** | 4 |
| MG12 | Veyla the Mirage Weaver | 12 | 13% | 16% / 9.5% | 0.8 × (2.9 + 3.0 + 2.0) = 6.4 | 3 | **6** | 5 |
| MG13 | Xandor the Mindshaper | 13 | 30% | 31% / 9.5% | 0.8 × (1.7 + 2.5 + 2.5) = 5.4 | 2 | **5** | 4 |
| MG14 | Seraphis the Flamebinder | 14 | 22% | 23% / 9.5% | 0.8 × (2.2 + 2.8 + 2.5) = 6.0 | 2 | **6** | 5 |
| MG15 | Eldora the Echoing Song | 15 | 14% | 16% / 9.5% | 0.8 × (2.8 + 3.0 + 2.5) = 6.7 | 3 | **7** | 5 |
| MG16 | Kaedrin Voidtouched | 15 | 14% | 16% / 9.5% | 0.8 × (2.8 + 3.0 + 2.5) = 6.7 | 3 | **7** | 5 |
| MG17 | Nyssa the Spellforged | 16 | 9.0% | 1.5% / 9.5% | 0.8 × (3.5 + 4.7 + 3.0) = 9.0 | 4 | **9** | 6 |
| MG18 | Varian the Chronomancer | 16 | 9.0% | 1.5% / 9.5% | 0.8 × (3.5 + 4.7 + 3.0) = 9.0 | 4 | **9** | 6 |
| MG19 | Orris the Phantom Sage | 17 | 4.5% | 0.7% / 9.5% | 0.8 × (4.5 + 5.3 + 3.0) = 10.2 | 8 | **10** | 7 |
| MG20 | Zyrris Keeper of the Everspark | 18 | 1.6% | 0.7% / 9.5% | 0.8 × (5.9 + 5.3 + 3.0) = 11.4 | 8 | **11** | 8 |
| MG21 | Malzareth the Eternal | 19 | 4.3% | 4.6% / 9.5% | 0.8 × (4.5 + 3.9 + 3.5) = 9.6 | 3 | **10** | 7 |
| MG22 | Sylvaris the Starlit Ascendant | 20 | 2.7% | 3.1% / 9.5% | 0.8 × (5.2 + 4.2 + 3.5) = 10.3 | 4 | **10** | 8 |
| MG23 | Itharion Master of the Veil | 21 | 1.5% | 1.5% / 9.5% | 0.8 × (6.0 + 4.7 + 3.5) = 11.4 | 6 | **11** | 8 |
| MG24 | Velmora the Arcane Titan | 22 | 0.8% | <0.1% / 9.5% | 0.8 × (7.0 + 7.7 + 4.0) = 15.0 | 9 | **15** | 10 |
| MG25 | Dravios the Planesbreaker | 23 | 0.3% | <0.1% / 9.5% | 0.8 × (8.3 + 7.7 + 4.0) = 16.0 | 18 | **16** | 11 |
| MG26 | Zareth Herald of the Unseen | 24 | 0.1% | <0.1% / 9.5% | 0.8 × (10.3 + 7.7 + 4.0) = 17.6 | 18 | **18** | 13 |

## Engineers

| Card | Name | Total | Summon chance | Action chances | Calculation | Now | New | New with the suggested actions |
|---|---|---|---|---|---|---|---|---|
| EN01 | Garrik the Gearhand | 7 | 64% | 5.8% / 99% | 0.8 × (0.6 + 2.1 + 1.5) = 3.4 | 1 | **3** | 3 |
| EN02 | Elwin Sparksmith | 8 | 56% | 5.8% / 99% | 0.8 × (0.8 + 2.1 + 1.5) = 3.5 | 1 | **4** | 3 |
| EN03 | Tessa the Ironwright | 9 | 45% | 3.6% / 99% | 0.8 × (1.2 + 2.4 + 1.5) = 4.1 | 2 | **4** | 4 |
| EN04 | Voren Cogwhistle | 10 | 36% | 3.6% / 99% | 0.8 × (1.5 + 2.4 + 1.5) = 4.3 | 2 | **4** | 4 |
| EN05 | Rurik the Brass-Touched | 11 | 23% | 1.1% / 99% | 0.8 × (2.1 + 3.2 + 1.5) = 5.5 | 3 | **5** | 5 |
| EN06 | Milo the Tinkerer | 12 | 13% | 1.1% / 99% | 0.8 × (2.9 + 3.2 + 1.5) = 6.1 | 3 | **6** | 5 |
| EN07 | Joren Boltgrip | 7 | 64% | 31% / 99% | 0.8 × (0.6 + 0.8 + 2.0) = 2.8 | 1 | **3** | 3 |
| EN08 | Kara Steamfuse | 8 | 56% | 31% / 99% | 0.8 × (0.8 + 0.8 + 2.0) = 2.9 | 1 | **3** | 3 |
| EN09 | Felix the Riveter | 9 | 45% | 23% / 99% | 0.8 × (1.2 + 1.1 + 2.0) = 3.4 | 2 | **3** | 3 |
| EN10 | Dara the Copper-Eyed | 10 | 36% | 23% / 99% | 0.8 × (1.5 + 1.1 + 2.0) = 3.6 | 2 | **4** | 3 |
| EN11 | Torren Sprocketweaver | 11 | 23% | 16% / 99% | 0.8 × (2.1 + 1.3 + 2.0) = 4.3 | 3 | **4** | 4 |
| EN12 | Nia the Mechanist | 12 | 13% | 16% / 99% | 0.8 × (2.9 + 1.3 + 2.0) = 5.0 | 3 | **5** | 5 |
| EN13 | Cedric the Ironmind | 13 | 30% | 31% / 99% | 0.8 × (1.7 + 0.8 + 2.5) = 4.1 | 2 | **4** | 4 |
| EN14 | Brenna the Clockmaker | 14 | 22% | 23% / 99% | 0.8 × (2.2 + 1.1 + 2.5) = 4.6 | 2 | **5** | 4 |
| EN15 | Oswin the Arcane Mechanist | 15 | 14% | 16% / 99% | 0.8 × (2.8 + 1.3 + 2.5) = 5.3 | 3 | **5** | 5 |
| EN16 | Derrik the Siegewright | 15 | 14% | 16% / 99% | 0.8 × (2.8 + 1.3 + 2.5) = 5.3 | 3 | **5** | 5 |
| EN17 | Zara the Steel Architect | 16 | 9.0% | 1.5% / 99% | 0.8 × (3.5 + 3.0 + 3.0) = 7.6 | 4 | **8** | 6 |
| EN18 | Thalric the Automancer | 16 | 9.0% | 1.5% / 99% | 0.8 × (3.5 + 3.0 + 3.0) = 7.6 | 4 | **8** | 6 |
| EN19 | Edris the Forgebinder | 17 | 4.5% | 0.7% / 99% | 0.8 × (4.5 + 3.6 + 3.0) = 8.9 | 8 | **9** | 7 |
| EN20 | Magnus the Steamforged | 18 | 1.6% | 0.7% / 99% | 0.8 × (5.9 + 3.6 + 3.0) = 10.0 | 8 | **10** | 8 |
| EN21 | Halric the Titan-Crafter | 19 | 4.3% | 4.6% / 99% | 0.8 × (4.5 + 2.2 + 3.5) = 8.2 | 3 | **8** | 7 |
| EN22 | Sylva the Ethermechanic | 20 | 2.7% | 3.1% / 99% | 0.8 × (5.2 + 2.5 + 3.5) = 9.0 | 4 | **9** | 8 |
| EN23 | Dorian Master of Constructs | 21 | 1.5% | 1.5% / 99% | 0.8 × (6.0 + 3.0 + 3.5) = 10.0 | 6 | **10** | 8 |
| EN24 | Vexis the Gearborn | 22 | 0.8% | <0.1% / 99% | 0.8 × (7.0 + 6.0 + 4.0) = 13.6 | 9 | **14** | 9 |
| EN25 | Orren the Worldshaper | 23 | 0.3% | <0.1% / 99% | 0.8 × (8.3 + 6.0 + 4.0) = 14.7 | 18 | **15** | 11 |
| EN26 | Gideon the Artifice King | 24 | 0.1% | <0.1% / 99% | 0.8 × (10.3 + 6.0 + 4.0) = 16.3 | 18 | **16** | 13 |

## Workers

| Card | Name | Total | Summon chance | Action chances | Calculation | Now | New | New with the suggested actions |
|---|---|---|---|---|---|---|---|---|
| WR01 | Borin the Stonemason | 7 | 100% | 100% | 0.8 × (0.0 + 0.0 + 1.5) = 1.2 | 1 | **1** | 1 |
| WR02 | Jarek the Lumberjack | 8 | 100% | 100% | 0.8 × (0.0 + 0.0 + 1.5) = 1.2 | 1 | **1** | 1 |
| WR03 | Tomas Ironarm | 9 | 97% | 100% | 0.8 × (0.0 + 0.0 + 1.5) = 1.2 | 2 | **1** | 1 |
| WR04 | Lena the Weaver | 10 | 94% | 100% | 0.8 × (0.1 + 0.0 + 1.5) = 1.3 | 2 | **1** | 1 |
| WR05 | Harold the Grainkeeper | 11 | 78% | 100% | 0.8 × (0.4 + 0.0 + 1.5) = 1.5 | 3 | **1** | 1 |
| WR06 | Finn the Ditchdigger | 12 | 62% | 100% | 0.8 × (0.7 + 0.0 + 1.5) = 1.8 | 3 | **2** | 2 |
| WR07 | Otis the Millwright | 7 | 100% | 100% | 0.8 × (0.0 + 0.0 + 2.0) = 1.6 | 1 | **2** | 2 |
| WR08 | Gunnar the Quarryman | 8 | 100% | 100% | 0.8 × (0.0 + 0.0 + 2.0) = 1.6 | 1 | **2** | 2 |
| WR09 | Elda the Pottery Maker | 9 | 97% | 100% | 0.8 × (0.0 + 0.0 + 2.0) = 1.6 | 2 | **2** | 2 |
| WR10 | Rufus the Cartwright | 10 | 94% | 100% | 0.8 × (0.1 + 0.0 + 2.0) = 1.7 | 2 | **2** | 2 |
| WR11 | Tilda the Tanner | 11 | 78% | 100% | 0.8 × (0.4 + 0.0 + 2.0) = 1.9 | 3 | **2** | 2 |
| WR12 | Cedric the Coal Hauler | 12 | 62% | 100% | 0.8 × (0.7 + 0.0 + 2.0) = 2.2 | 3 | **2** | 2 |
| WR13 | Gregor the Taskmaster | 13 | 98% | 100% | 0.8 × (0.0 + 0.0 + 2.5) = 2.0 | 2 | **2** | 2 |
| WR14 | Vigo the Bridgebuilder | 14 | 96% | 100% | 0.8 × (0.1 + 0.0 + 2.5) = 2.1 | 2 | **2** | 2 |
| WR15 | Soren the Ironforger | 15 | 90% | 100% | 0.8 × (0.2 + 0.0 + 2.5) = 2.1 | 3 | **2** | 2 |
| WR16 | Marta the Architect | 16 | 78% | 100% | 0.8 × (0.4 + 0.0 + 3.0) = 2.7 | 4 | **3** | 3 |
| WR17 | Brandt the Shipwright | 17 | 54% | 100% | 0.8 × (0.9 + 0.0 + 3.0) = 3.1 | 8 | **3** | 3 |
| WR18 | Elric the Bastion Maker | 18 | 32% | 100% | 0.8 × (1.6 + 0.0 + 3.0) = 3.7 | 8 | **4** | 4 |
| WR19 | Helga the Grand Overseer | 19 | 89% | 100% | 0.8 × (0.2 + 0.0 + 3.5) = 2.9 | 3 | **3** | 3 |
| WR20 | Brann the Fortress Builder | 20 | 80% | 100% | 0.8 × (0.3 + 0.0 + 3.5) = 3.1 | 4 | **3** | 3 |
| WR21 | Ewald the Railmaster | 21 | 67% | 100% | 0.8 × (0.6 + 0.0 + 3.5) = 3.3 | 6 | **3** | 3 |
| WR22 | Duncan the Iron Fist | 22 | 49% | 100% | 0.8 × (1.0 + 0.0 + 4.0) = 4.0 | 9 | **4** | 4 |
| WR23 | Wilhelm the Warfounder | 23 | 27% | 100% | 0.8 × (1.9 + 0.0 + 4.0) = 4.7 | 18 | **5** | 5 |
| WR24 | Thorne the Titan Hauler | 24 | 13% | 100% | 0.8 × (3.0 + 0.0 + 4.0) = 5.6 | 18 | **6** | 6 |

## Machines

| Card | Name | Total | Summon chance | Action chances | Calculation | Now | New | New with the suggested actions |
|---|---|---|---|---|---|---|---|---|
| MC01 | Ironfang MK-II | 13 | 88% | 77% / 100% | 0.8 × (0.2 + 0.2 + 2.5) = 2.3 | 2 | **2** | 2 |
| MC02 | Hexforge Sentinel | 14 | 79% | 59% / 100% | 0.8 × (0.3 + 0.4 + 2.5) = 2.6 | 2 | **3** | 3 |
| MC03 | Dreadclank | 15 | 65% | 36% / 100% | 0.8 × (0.6 + 0.7 + 2.5) = 3.1 | 3 | **3** | 3 |
| MC04 | Tremor-9 | 16 | 48% | 93% / 100% | 0.8 × (1.0 + 0.1 + 3.0) = 3.3 | 4 | **3** | 3 |
| MC05 | Blitzgear Strider | 17 | 28% | 69% / 100% | 0.8 × (1.8 + 0.3 + 3.0) = 4.1 | 8 | **4** | 4 |
| MC06 | Pyron Core | 18 | 13% | 69% / 100% | 0.8 × (2.9 + 0.3 + 3.0) = 4.9 | 8 | **5** | 5 |
| MC07 | Omega-Vault | 19 | 60% | 100% / 100% | 0.8 × (0.7 + 0.0 + 3.5) = 3.4 | 3 | **3** | 3 |
| MC08 | Harbinger-X | 20 | 46% | 99% / 100% | 0.8 × (1.1 + 0.0 + 3.5) = 3.7 | 4 | **4** | 4 |
| MC09 | Eon-Forge | 21 | 32% | 93% / 100% | 0.8 × (1.7 + 0.1 + 3.5) = 4.2 | 6 | **4** | 4 |
| MC10 | Aetherion Prime | 22 | 19% | 30% / 100% | 0.8 × (2.4 + 0.9 + 4.0) = 5.8 | 9 | **6** | 6 |
| MC11 | Warlord-Null | 23 | 8.8% | 30% / 100% | 0.8 × (3.5 + 0.9 + 4.0) = 6.7 | 18 | **7** | 7 |
| MC12 | Godframe Titan | 24 | 3.1% | 30% / 100% | 0.8 × (5.0 + 0.9 + 4.0) = 7.9 | 18 | **8** | 8 |

## Beasts

| Card | Name | Total | Summon chance | Action chances | Calculation | Now | New | New with the suggested actions |
|---|---|---|---|---|---|---|---|---|
| BS01 | Bloodfang the War Wolf | 13 | 88% | 77% / 100% | 0.8 × (0.2 + 0.2 + 2.5) = 2.3 | 2 | **2** | 2 |
| BS02 | Gorath the Ironhide Bear | 14 | 79% | 59% / 100% | 0.8 × (0.3 + 0.4 + 2.5) = 2.6 | 2 | **3** | 3 |
| BS03 | Ravik the Deathclaw Raptor | 15 | 65% | 36% / 100% | 0.8 × (0.6 + 0.7 + 2.5) = 3.1 | 3 | **3** | 3 |
| BS04 | Nyx the Shadow Lynx | 16 | 48% | 93% / 100% | 0.8 × (1.0 + 0.1 + 3.0) = 3.3 | 4 | **3** | 3 |
| BS05 | Volgrin the Thunderhorn Stag | 17 | 28% | 69% / 100% | 0.8 × (1.8 + 0.3 + 3.0) = 4.1 | 8 | **4** | 4 |
| BS06 | Skarn the Bonecrusher Boar | 18 | 13% | 69% / 100% | 0.8 × (2.9 + 0.3 + 3.0) = 4.9 | 8 | **5** | 5 |
| BS07 | Morvok the Doom Serpent | 19 | 60% | 100% / 100% | 0.8 × (0.7 + 0.0 + 3.5) = 3.4 | 3 | **3** | 3 |
| BS08 | Varkhul the Night Howler | 20 | 46% | 99% / 100% | 0.8 × (1.1 + 0.0 + 3.5) = 3.7 | 4 | **4** | 4 |
| BS09 | Tzaryx the Storm Phoenix | 21 | 32% | 93% / 100% | 0.8 × (1.7 + 0.1 + 3.5) = 4.2 | 6 | **4** | 4 |
| BS10 | Bragthorn the Titan Mammoth | 22 | 19% | 51% / 100% | 0.8 × (2.4 + 0.5 + 4.0) = 5.5 | 9 | **5** | 5 |
| BS11 | Zyrax the Abyssal Chimera | 23 | 8.8% | 51% / 100% | 0.8 × (3.5 + 0.5 + 4.0) = 6.4 | 18 | **6** | 6 |
| BS12 | Ulgrak the World-Eater | 24 | 3.1% | 51% / 100% | 0.8 × (5.0 + 0.5 + 4.0) = 7.6 | 18 | **8** | 8 |

## Alchemists

| Card | Name | Total | Summon chance | Action chances | Calculation | Now | New | New with the suggested actions |
|---|---|---|---|---|---|---|---|---|
| AL01 | Veyron the Emberhand | 13 | 88% | 90% / 69% | 0.8 × (0.2 + 0.3 + 2.5) = 2.4 | 2 | **2** | 2 |
| AL02 | Selara the Gilded | 14 | 79% | 81% / 69% | 0.8 × (0.3 + 0.4 + 2.5) = 2.6 | 2 | **3** | 3 |
| AL03 | Draven Mireborn | 15 | 65% | 67% / 69% | 0.8 × (0.6 + 0.6 + 2.5) = 2.9 | 2 | **3** | 3 |
| AL04 | Ignios the Blightforger | 16 | 48% | 33% / 69% | 0.8 × (1.0 + 1.1 + 3.0) = 4.1 | 4 | **4** | 4 |
| AL05 | Lysenna Moondew | 17 | 28% | 20% / 69% | 0.8 × (1.8 + 1.4 + 3.0) = 5.0 | 8 | **5** | 4 |
| AL06 | Balthas the Fumeweaver | 18 | 13% | 20% / 69% | 0.8 × (2.9 + 1.4 + 3.0) = 5.8 | 8 | **6** | 5 |
| AL07 | Xylaris the Ætherborn | 19 | 60% | 63% / 69% | 0.8 × (0.7 + 0.6 + 3.5) = 3.9 | 3 | **4** | 4 |
| AL08 | Zorvath the Fleshshaper | 20 | 46% | 49% / 69% | 0.8 × (1.1 + 0.8 + 3.5) = 4.3 | 4 | **4** | 4 |
| AL09 | Vaelstryx the Eclipse Binder | 21 | 32% | 33% / 69% | 0.8 × (1.7 + 1.1 + 3.5) = 5.0 | 6 | **5** | 4 |
| AL10 | Kaelith the Voidforger | 22 | 19% | 1.7% / 69% | 0.8 × (2.4 + 3.2 + 4.0) = 7.7 | 9 | **8** | 5 |
| AL11 | Ormund the Philosopher King | 23 | 8.8% | 0.4% / 69% | 0.8 × (3.5 + 4.3 + 4.0) = 9.4 | 18 | **9** | 6 |
| AL12 | Syrris the Godflame | 24 | 3.1% | 0.4% / 69% | 0.8 × (5.0 + 4.3 + 4.0) = 10.7 | 18 | **11** | 8 |

## Warlords

| Card | Name | Total | Summon chance | Action chances | Calculation | Now | New | New with the suggested actions |
|---|---|---|---|---|---|---|---|---|
| WL01 | Warlord of Ash | 19 | 94% | 95% / 100% | 0.8 × (0.1 + 0.0 + 5.5) = 4.5 | 3 | **4** | 4 |
| WL02 | Warlord of Iron | 20 | 96% | 99% / 100% | 0.8 × (0.1 + 0.0 + 5.5) = 4.5 | 4 | **4** | 4 |
| WL03 | Warlord of Storms | 21 | 96% | 99% / 100% | 0.8 × (0.1 + 0.0 + 5.5) = 4.5 | 6 | **4** | 5 |
| WL04 | Warlord of Bones | 22 | 95% | 95% / 100% | 0.8 × (0.1 + 0.0 + 5.5) = 4.5 | 9 | **4** | 5 |
| WL05 | Warlord of Night | 23 | 93% | 85% / 100% | 0.8 × (0.1 + 0.1 + 5.5) = 4.6 | 18 | **5** | 5 |
| WL06 | Warlord of Souls | 24 | 89% | 85% / 100% | 0.8 × (0.2 + 0.1 + 5.5) = 4.6 | 18 | **5** | 5 |
