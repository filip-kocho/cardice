/* Card data, transcribed from the "Cardice Ages of Power" card sheets.
   48 cards per Age. Independent of both engine and interface.

   Ability track = { kind, slots:[slot], groups:[{from,to,min}], stops:[n], thunder }
   slot = { b, rel, fx:[effects], g, s, opt }
     b    printed border:  w white  die returns to the pool
                           k black  die stays on the card
                           g grey   construction: stays until the row is refreshed, gives no protection
                           t black/white  shared by both halves of a hybrid: stays, and counts for the sum
     rel  how this die must compare with the previous one:  <  >  =  !=  <=  >=
     fx   rewards for covering the space       g / s  Glory / Strength penalty
     opt  printed with a dotted border
   groups: those spaces must sum to at least `min`
   stops: how many spaces may be filled when you finish placing
   thunder: the group marked with lightning, a quick action playable on any turn      */
(function (root) {
  const FACTIONS = {
    knight:    { name: 'Knights',    one: 'Knight',    dice: 'R',   color: '#c00000', age: 1 },
    mage:      { name: 'Mages',      one: 'Mage',      dice: 'B',   color: '#2f5597', age: 1 },
    engineer:  { name: 'Engineers',  one: 'Engineer',  dice: 'Y',   color: '#bf9000', age: 1 },
    worker:    { name: 'Workers',    one: 'Worker',    dice: 'RBY', color: '#7a7a7a', age: 1 },
    machine:   { name: 'Machines',   one: 'Machine',   dice: 'RY',  color: '#c55a11', age: 2 },
    beast:     { name: 'Beasts',     one: 'Beast',     dice: 'RB',  color: '#7030a0', age: 2 },
    alchemist: { name: 'Alchemists', one: 'Alchemist', dice: 'BY',  color: '#385723', age: 2 },
    warlord:   { name: 'Warlords',   one: 'Warlord',   dice: 'RBY', color: '#111111', age: 3 },
  };

  // ---- effects ----
  const grow = (c) => ({ t: 'add', c });                  // white icon: one die from the common pool on that line of your card
  const brk = (c) => ({ t: 'break', c });                 // yellow icon: remove one such die from a rival card
  const time = (n = 1) => ({ t: 'time', n });             // hourglass: one die from the common pool on the next summon space of your card
  const set = (c) => ({ t: 'set', c });                   // die with "?": choose its value
  const roll = (c, n = 99) => ({ t: 'reroll', c, n });    // reroll up to n single dice; 99 = one whole colour
  const gain = (s) => ({ t: 'gain', dice: s });           // 'RR*' : two red + one of choice, all to the free pool
  const again = { t: 'refresh' };                         // gears + arrow: empty one of your construction rows
  const draw = (n) => ({ t: 'draw', n });                 // card: choose n cards from the discard pile and take them into your hand
  const might = (n) => ({ t: 'strength', n });
  const max9 = (c) => ({ t: 'max', c });

  const slot = (fx, o = {}) => Object.assign({ fx: fx ? [].concat(fx) : [] }, o);
  const six = [1, 2, 3, 4, 5, 6];
  const border = (track, b) => { track.slots.forEach((x, i) => { x.b = b[i] || b[0]; }); return track; };
  const effect = (e) => (e[0] === '+' ? grow(e.slice(1)) : brk(e.slice(1)));

  // ---- the plain chains: Attack < , Defense > , Ward = (in pairs) ----
  function chain(kind, rel, free, pen) {
    return border({ kind: [kind], groups: [], stops: six, slots: six.map((n) =>
      slot(null, { rel: n > 1 ? rel : null, [pen]: n > free ? n - free : 0 })) }, 'k');
  }
  const attack = (free) => chain('attack', '<', free, 'g');
  const defense = (free) => chain('defense', '>', free, 's');
  const ward = (free) => { const w = chain('ward', '=', free, 's'); [2, 4].forEach((i) => { w.slots[i].rel = null; }); return w; }; // three pairs of equal dice

  // ---- sum tracks (Spell, Tool and both): three pairs, or two groups of three dice, each with its own exact sum ----
  // by: the benefits by space, price: Glory by space. The circle with the sum of three dice covers spaces 2 and 5, so nothing is printed there
  function sumTrack(kind, sums, by, price = {}) {
    const n = 6 / sums.length;
    return border({ kind, stops: sums.map((_, i) => (i + 1) * n), groups: sums.map((sum, i) => ({ from: i * n, to: (i + 1) * n - 1, sum })),
      slots: six.map((k) => slot(by[k], { ...(k > n ? { opt: 1 } : {}), ...(price[k] ? { g: price[k] } : {}) })) }, 'w');
  }
  const W = brk('ward'), H = time(), S = set('*');
  function spell(shape, sums, e) {
    const x = effect(e);
    const by = { 1: { 2: W, 4: H, 6: x }, 2: { 1: W, 3: H, 6: x }, 3: { 1: W, 3: W, 4: H, 6: x }, 4: { 1: W, 3: W, 4: time(2), 6: x } }[shape];
    const t = sumTrack(['spell'], sums, by, { 1: { 3: 1, 5: 2 }, 2: { 4: 1 } }[shape]);
    t.thunder = { ...t.groups[t.groups.length - 1] }; // the last group is the lightning action
    return t;
  }
  // Repair: shuffle dice, set a die, one Construct die and Time. A shuffle and a set never stand in the same group [designer].
  // c = the two colours, * = any; with two groups, odd cards start with the shuffle and even cards with the set
  function tool(shape, sums, c, odd) {
    const [a, b] = c || '**', K = grow('construct');
    if (shape === 1) return sumTrack(['tool'], sums, { 1: roll(a), 2: roll(b), 3: set(a), 4: set(b), 5: K, 6: H });
    const shuffle = roll(a), fix = shape === 2 ? set(b) : [set(a), set(b)];
    return sumTrack(['tool'], sums, { 1: odd ? shuffle : fix, 3: K, 4: odd ? fix : shuffle, 6: time(shape === 2 ? 1 : shape - 1) });
  }

  const K = grow('construct');
  const constructI = (a, b) => border({ kind: ['construct'], groups: [], stops: six, slots: [
    slot(), slot(gain(a), { rel: '!=' }), slot(null, { rel: '!=', g: 3 }),
    slot(gain(b), { rel: '!=' }), slot(null, { rel: '!=', g: 1 }), slot(again, { rel: '!=' })] }, 'g');
  const constructII = () => border({ kind: ['construct'], groups: [], stops: six, slots: [
    slot(), slot(null, { rel: '!=' }), slot(gain('****'), { rel: '!=' }),
    slot(null, { rel: '!=', g: 2 }), slot(null, { rel: '!=', g: 1 }), slot(again, { rel: '!=' })] }, 'g');
  const constructIII = (m) => border({ kind: ['construct'], groups: [], stops: six, slots: [
    slot(), slot(null, { rel: '!=' }), slot(null, { rel: '!=' }), slot(gain('*****'), { rel: '!=' }),
    slot(null, { rel: '!=', g: 1 }), slot(m ? max9(m) : again, { rel: '!=' })] }, 'g');

  // ---- Workers ----
  // Rally adds dice to your other cards and gives Time. The first Workers help one line: the one in the colour they produce
  const D = grow('defense'), B = grow('ward');
  const rallyA = (line, n) => border({ kind: ['rally'], stops: [2, 4, 6], groups: [{ from: 4, to: 5, sum: n }], slots: [
    slot(), slot(grow(line), { rel: '<' }), slot(null, { opt: 1 }), slot(H, { rel: '=', opt: 1 }),
    slot(null, { opt: 1 }), slot(grow(line), { opt: 1 })] }, 'w');
  const rallyB = (n) => border({ kind: ['rally'], stops: [3, 6], groups: [{ from: 3, to: 5, sum: n }], slots: [
    slot(), slot(D, { rel: '<' }), slot(B, { rel: '>' }),
    slot(null, { opt: 1 }), slot(null, { opt: 1 }), slot(H, { opt: 1 })] }, 'w');
  const rallyC = (n) => border({ kind: ['rally'], stops: [4, 6], groups: [{ from: 4, to: 5, sum: n }], slots: [
    slot(), slot(D, { rel: '<' }), slot(B, { rel: '=' }), slot(K, { rel: '>' }),
    slot(null, { opt: 1 }), slot(H, { opt: 1 })] }, 'w');
  const rallyD = () => border({ kind: ['rally'], stops: [5, 6], groups: [], slots: [
    slot(), slot(D, { rel: '<' }), slot(B, { rel: '=' }), slot(K, { rel: '>' }), slot(grow('attack'), { rel: '!=' }),
    slot(H, { opt: 1 })] }, 'w');

  // ---- hybrids ----
  function offence(kind, shape, n, r1, r2, last, chained) {
    const le = chained ? '<=' : null;
    if (shape === 1) return border({ kind, stops: [1, 2, 5, 6], groups: [{ from: 2, to: 4, sum: n }], slots: [
      slot(), slot(null, { rel: '<' }), slot(r1, { rel: '<=' }), slot(), slot(r2), slot(last, { rel: '<=', opt: 1 })] }, 'kkwwww');
    if (shape === 2) return border({ kind, stops: [1, 2, 3, 6], groups: [{ from: 2, to: 5, sum: n }], slots: [
      slot(), slot(null, { rel: '<' }), slot(chained ? r1 : null, { rel: '<=' }), slot(r1), slot(r2), slot(last)] }, 'kktwww');
    return border({ kind, stops: [1, 2, 3, 4, 6], groups: [{ from: 1, to: 5, sum: n }], slots: [
      slot(), slot(r1, { rel: '<' }), slot(r1, { rel: le }), slot(null, { rel: le }), slot(r2), slot(last)] }, 'ktttww');
  }
  const machineOff = (shape, n) => offence(['attack', 'tool'], shape, n, S, S, H, false);
  const beastOff = (shape, n, e) => offence(['attack', 'spell'], shape, n, W, H, effect(e), true);
  const machineDef = (age) => border({ kind: ['defense', 'construct'], groups: [], stops: six, slots: age === 2
    ? [slot(), slot(null, { rel: '>=' }), slot(gain('****'), { rel: '>=' }), slot(null, { rel: '>=', s: 1, g: 2 }),
       slot(null, { rel: '!=', s: 2, g: 1 }), slot(again, { rel: '!=' })]
    : [slot(), slot(null, { rel: '>=' }), slot(null, { rel: '>=' }), slot(gain('*****'), { rel: '>=' }),
       slot(null, { rel: '!=', s: 1, g: 1 }), slot(again, { rel: '!=' })] }, age === 2 ? 'kkgkkg' : 'kkkkkg');
  const beastDef = (free) => border({ kind: ['defense', 'ward'], groups: [], stops: six, slots: six.map((n) =>
    slot(null, { rel: n > 1 ? '>=' : null, s: n > free ? n - free : 0 })) }, 'k');
  const alchOff = (shape, sums, e) => sumTrack(['spell', 'tool'], sums, { 1: { 1: W, 3: S, 4: H, 6: e && effect(e) }, 2: { 1: W, 3: W, 4: S, 6: e && effect(e) }, 3: { 1: W, 3: W, 4: S, 6: H } }[shape]);
  const alchDef = (age) => border({ kind: ['ward', 'construct'], groups: [], stops: six, slots: age === 2
    ? [slot(), slot(null, { rel: '=' }), slot(gain('****'), { rel: '=' }), slot(null, { rel: '=', s: 1, g: 2 }),
       slot(null, { rel: '!=', s: 2, g: 1 }), slot(again, { rel: '!=' })]
    : [slot(), slot(null, { rel: '=' }), slot(null, { rel: '=' }), slot(gain('*****'), { rel: '=' }),
       slot(null, { rel: '=', s: 1, g: 1 }), slot(again, { rel: '!=' })] }, age === 2 ? 'kkgkkg' : 'kkkgkg');

  // ---- assemble ----
  const CARDS = [];
  function add(faction, age, r, sv, glory, name, extra) {
    const f = FACTIONS[faction];
    CARDS.push(Object.assign({
      id: `${faction}-${age}-${sv}-${r}-${name.split(' ').slice(0, 2).join('')}`.replace(/[^\w-]/g, ''),
      name, faction, age, glory, summonValue: sv,
      recruit: Array(r).fill(f.dice), recruitGlory: Array.from({ length: 4 - r }, (_, i) => i + 1),
      summon: Array(age + 1).fill(f.dice),
      summonPenalty: Array.from({ length: 5 - age }, (_, i) => ({ s: i + 1 })),
      reserve: { dice: f.dice.length === 2 ? 2 : 1, glory },
      abilityDice: f.dice, anchorReturns: false, income: null, art: null,
    }, extra));
  }
  // summon bonus: a list of effects, paid once when the card is summoned; it grows with the recruit dice [designer]

  const numbered = (type, i) => `${type}-${String(i + 1).padStart(2, '0')}`; // its own picture for every card

  // KNIGHTS  [age, recruit dice, summon value, glory, name]
  [[1,1,7,2,'Sir Aldric the Bold'],[1,1,8,2,'Dame Evelyne of the Silver Crest'],[1,1,9,2,'Sir Baldwin the Steadfast'],
   [1,1,10,3,'Sir Cedric Dawnblade'],[1,1,11,3,'Dame Rosalind the Just'],[1,1,12,4,'Sir Godfrey the Lion’s Fang'],
   [1,2,7,2,'Sir Bertram of the Twin Shields'],[1,2,8,2,'Dame Isolde the Resolute'],[1,2,9,3,'Sir Percival Strongarm'],
   [1,2,10,3,'Sir Alistair Ironhelm'],[1,2,11,3,'Dame Lenore of the Silent Oath'],[1,2,12,4,'Sir Tiberius the Unshaken'],
   [2,2,13,4,'Sir Draven the Phantom Knight'],[2,2,14,4,'Dame Seraphina the Bloodied Oath'],[2,2,15,4,'Sir Garren Duskbane'],
   [2,2,15,4,'Sir Kaelith the Forsaken Blade'],[2,3,16,5,'Lord Malric the Ravenborn'],[2,3,16,5,'Dame Myrrha the Veil Piercer'],
   [2,3,17,6,'Sir Zephar the Windborne Knight'],[2,3,18,7,'Sir Orion Starforged'],
   [3,3,19,7,'Lord Thalion Skybreaker'],[3,3,20,7,'Sir Vaelrik Guardian of the Eternal Flame'],[3,3,21,8,'Sir Mortain the Black Blade'],
   [3,4,22,9,'Dame Sylvara the Red Oathbearer'],[3,4,23,10,'Sir Veylan of the Hollow Order'],[3,4,24,12,'Sir Ural Shadowsun'],
  ].forEach(([age, r, sv, g, n], i) => add('knight', age, r, sv, g, n, {
    art: numbered('knight', i), bonus: [might(r)], reserveFx: [H],
    tracks: [attack(r), defense(age + 1)] }));

  // MAGES  [age, r, sv, glory, name, spell shape, sums, closing icon: + white, yours / - yellow, the rival's]
  [[1,1,7,3,'Aldwin the Emberhand',1,[7,6,5],'+attack'],[1,1,8,3,'Selene of the Whispering Winds',1,[7,6,5],'-attack'],
   [1,1,9,4,'Thalos the Starborn',1,[6,5,4],'+defense'],[1,1,10,4,'Lyra Dawnweaver',1,[6,5,4],'-defense'],
   [1,1,11,5,'Eldric Runecaller',1,[5,4,3],'+ward'],[1,1,12,6,'Vaelin the Frostbrand',1,[5,4,3],'-ward'],
   [1,2,7,3,'Isara Moonpetal',2,[10,9],'+attack'],[1,2,8,3,'Orwin the Sparkcaster',2,[10,9],'-attack'],
   [1,2,9,3,'Cyril the Arcane Novice',2,[9,8],'+defense'],[1,2,10,4,'Mira of the Shifting Veil',2,[9,8],'-defense'],
   [1,2,11,4,'Talon the Stormtouched',2,[8,7],'+ward'],[1,2,12,5,'Veyla the Mirage Weaver',2,[8,7],'-ward'],
   [2,2,13,4,'Xandor the Mindshaper',2,[10,9],'+attack'],[2,2,14,5,'Seraphis the Flamebinder',2,[10,9],'-attack'],
   [2,2,15,5,'Eldora the Echoing Song',2,[9,8],'+defense'],[2,2,15,5,'Kaedrin Voidtouched',2,[9,8],'-defense'],
   [2,3,16,6,'Nyssa the Spellforged',3,[8,7],'+defense'],[2,3,16,6,'Varian the Chronomancer',3,[8,7],'+attack'],
   [2,3,17,7,'Orris the Phantom Sage',3,[8,7],'-defense'],[2,3,18,8,'Zyrris Keeper of the Everspark',3,[7,6],'-attack'],
   [3,3,19,7,'Malzareth the Eternal',3,[10,9],'+ward'],[3,3,20,8,'Sylvaris the Starlit Ascendant',3,[10,9],'-ward'],
   [3,3,21,8,'Itharion Master of the Veil',3,[9,8],'+defense'],[3,4,22,10,'Velmora the Arcane Titan',4,[8,7],'+attack'],
   [3,4,23,11,'Dravios the Planesbreaker',4,[7,6],'-defense'],[3,4,24,13,'Zareth Herald of the Unseen',4,[6,5],'-attack'],
  ].forEach(([age, r, sv, g, n, sh, mins, e], i) => add('mage', age, r, sv, g, n, {
    art: numbered('mage', i),
    bonus: [draw(r)], reserveFx: [{ t: 'strength', n: 1 }],
    tracks: [spell(sh, mins, e), ward(age + 1)] }));

  // ENGINEERS  [age, r, sv, glory, name, bonus dice, tool shape, sums, "?" colours, construct gains, extra]
  const ret = { anchorReturns: true };
  [[1,1,7,3,'Garrik the Gearhand','R',1,[7,6,5],'BY',['***','RR']],[1,1,8,3,'Elwin Sparksmith','B',1,[7,6,5],'YR',['RRR','BB']],
   [1,1,9,4,'Tessa the Ironwright','Y',1,[6,5,4],'RB',['BBB','**']],[1,1,10,4,'Voren Cogwhistle','R',1,[6,5,4],'YR',['BBB','**']],
   [1,1,11,5,'Rurik the Brass-Touched','B',1,[5,4,3],'RB',['***','RR']],[1,1,12,5,'Milo the Tinkerer','Y',1,[5,4,3],'BY',['RRR','BB']],
   [1,2,7,3,'Joren Boltgrip','B*',2,[10,9],'BY',['**B','RR']],[1,2,8,3,'Kara Steamfuse','Y*',2,[10,9],'RY',['**R','BB']],
   [1,2,9,3,'Felix the Riveter','R*',2,[9,8],'BR',['RRB','**']],[1,2,10,3,'Dara the Copper-Eyed','BB',2,[9,8],'RY',['BB*','RR'],ret],
   [1,2,11,4,'Torren Sprocketweaver','RR',2,[8,7],'BR',['**R','BB']],
   [1,2,12,5,'Nia the Mechanist','YY',2,[8,7],'YB',['RRB','**'],{ anchorReturns: true, summonPenalty: [{ s: 1 }, { s: 2 }, { s: 3 }, { s: 0, fx: [K] }] }],
   [2,2,13,4,'Cedric the Ironmind','**',2,[10,9],'**'],[2,2,14,4,'Brenna the Clockmaker','**',2,[10,9],'**'],
   [2,2,15,5,'Oswin the Arcane Mechanist','**',2,[9,8],'**'],[2,2,15,5,'Derrik the Siegewright','**',2,[9,8],'**',null,ret],
   [2,3,16,6,'Zara the Steel Architect','BRY',3,[8,7]],[2,3,16,6,'Thalric the Automancer','BR*',3,[8,7]],
   [2,3,17,7,'Edris the Forgebinder','BY*',3,[8,7]],[2,3,18,8,'Magnus the Steamforged','RY*',3,[7,6]],
   [3,3,19,7,'Halric the Titan-Crafter','B**',3,[10,9]],[3,3,20,8,'Sylva the Ethermechanic','R**',3,[10,9]],
   [3,3,21,8,'Dorian Master of Constructs','Y**',3,[9,8]],[3,4,22,9,'Vexis the Gearborn','RRBY',4,[8,7],null,'B'],
   [3,4,23,11,'Orren the Worldshaper','YYBR',4,[7,6],null,'R'],[3,4,24,13,'Gideon the Artifice King','BBRY',4,[6,5],null,'Y'],
  ].forEach(([age, r, sv, g, n, dice, sh, mins, cols, con, extra], i) => add('engineer', age, r, sv, g, n, {
    art: numbered('engineer', i),
    bonus: [gain(dice)], reserveFx: [roll('*', 1)],
    tracks: [tool(sh, mins, cols, i % 2 === 0), age === 1 ? constructI(con[0], con[1]) : age === 2 ? constructII() : constructIII(con)],
    ...extra }));

  // WORKERS  [age, r, sv, glory, name, rally track, income]
  [[1,1,7,1,'Borin the Stonemason',rallyA('defense',4),'R'],[1,1,8,1,'Jarek the Lumberjack',rallyA('defense',4),'R'],
   [1,1,9,1,'Tomas Ironarm',rallyA('ward',3),'B'],[1,1,10,1,'Lena the Weaver',rallyA('ward',3),'B'],
   [1,1,11,1,'Harold the Grainkeeper',rallyA('construct',2),'Y'],[1,1,12,2,'Finn the Ditchdigger',rallyA('construct',2),'Y'],
   [1,2,7,2,'Otis the Millwright',rallyB(7),'*'],[1,2,8,2,'Gunnar the Quarryman',rallyB(7),'*'],
   [1,2,9,2,'Elda the Pottery Maker',rallyB(6),'*'],[1,2,10,2,'Rufus the Cartwright',rallyB(6),'*'],
   [1,2,11,2,'Tilda the Tanner',rallyB(5),'*'],[1,2,12,2,'Cedric the Coal Hauler',rallyB(5),'*'],
   [2,2,13,2,'Gregor the Taskmaster',rallyB(7),'RB'],[2,2,14,2,'Vigo the Bridgebuilder',rallyB(6),'BY'],
   [2,2,15,2,'Soren the Ironforger',rallyB(5),'RY'],[2,3,16,3,'Marta the Architect',rallyC(6),'RR'],
   [2,3,17,3,'Brandt the Shipwright',rallyC(5),'BB'],[2,3,18,4,'Elric the Bastion Maker',rallyC(5),'YY'],
   [3,3,19,3,'Helga the Grand Overseer',rallyC(8),'**'],[3,3,20,3,'Brann the Fortress Builder',rallyC(7),'**'],
   [3,3,21,3,'Ewald the Railmaster',rallyC(6),'**'],[3,4,22,4,'Duncan the Iron Fist',rallyD(),'***'],
   [3,4,23,5,'Wilhelm the Warfounder',rallyD(),'***'],[3,4,24,6,'Thorne the Titan Hauler',rallyD(),'***'],
  ].forEach(([age, r, sv, g, n, rally, inc], i) => add('worker', age, r, sv, g, n, {
    art: numbered('worker', i),
    bonus: [time(r)],
    reserveFx: [set('*')], tracks: [rally],
    income: { dice: inc } }));

  // HYBRIDS  the bonuses of both parents: Strength, dice or cards
  const shapeOf = (sv) => (sv <= 15 ? 1 : sv <= 21 ? 2 : 3);

  [[2,2,13,2,'Ironfang MK-II',8],[2,2,14,3,'Hexforge Sentinel',7],[2,2,15,3,'Dreadclank',6],[2,3,16,3,'Tremor-9',7],[2,3,17,4,'Blitzgear Strider',6],
   [2,3,18,5,'Pyron Core',6],[3,3,19,3,'Omega-Vault',9],[3,3,20,4,'Harbinger-X',8],[3,3,21,4,'Eon-Forge',7],[3,4,22,6,'Aetherion Prime',6],
   [3,4,23,7,'Warlord-Null',5],[3,4,24,8,'Godframe Titan',5],
  ].forEach(([age, r, sv, g, n, m], i) => add('machine', age, r, sv, g, n, { art: numbered('machine', i),
    bonus: [might(r), gain('*'.repeat(r))],
    reserveFx: [], tracks: [machineOff(shapeOf(sv), m), machineDef(age)] }));

  [[2,2,13,2,'Bloodfang the War Wolf',8,'+attack'],[2,2,14,3,'Gorath the Ironhide Bear',7,'-attack'],[2,2,15,3,'Ravik the Deathclaw Raptor',6,'+defense'],
   [2,3,16,3,'Nyx the Shadow Lynx',7,'-defense'],[2,3,17,4,'Volgrin the Thunderhorn Stag',6,'-defense'],[2,3,18,5,'Skarn the Bonecrusher Boar',6,'-attack'],
   [3,3,19,3,'Morvok the Doom Serpent',9,'+ward'],[3,3,20,4,'Varkhul the Night Howler',8,'-ward'],[3,3,21,4,'Tzaryx the Storm Phoenix',7,'+defense'],
   [3,4,22,5,'Bragthorn the Titan Mammoth',6,'+attack'],[3,4,23,6,'Zyrax the Abyssal Chimera',5,'-defense'],[3,4,24,8,'Ulgrak the World-Eater',5,'-attack'],
  ].forEach(([age, r, sv, g, n, m, e], i) => add('beast', age, r, sv, g, n, { art: numbered('beast', i),
    bonus: [draw(r), might(r)],
    reserveFx: [], tracks: [beastOff(shapeOf(sv), m, e), beastDef(age + 1)] }));

  [[2,2,13,2,'Veyron the Emberhand',[10,9],'+attack'],[2,2,14,3,'Selara the Gilded',[10,9],'-attack'],[2,2,15,3,'Draven Mireborn',[9,8],'+defense'],
   [2,3,16,4,'Ignios the Blightforger',[8,7],'+defense'],[2,3,17,4,'Lysenna Moondew',[8,7],'-defense'],[2,3,18,5,'Balthas the Fumeweaver',[7,6],'-attack'],
   [3,3,19,4,'Xylaris the Ætherborn',[10,9],'+ward'],[3,3,20,4,'Zorvath the Fleshshaper',[10,9],'-ward'],[3,3,21,4,'Vaelstryx the Eclipse Binder',[9,8],'+defense'],
   [3,4,22,5,'Kaelith the Voidforger',[8,7]],[3,4,23,6,'Ormund the Philosopher King',[7,6]],[3,4,24,8,'Syrris the Godflame',[6,5]],
  ].forEach(([age, r, sv, g, n, m, e], i) => add('alchemist', age, r, sv, g, n, { art: numbered('alchemist', i),
    bonus: [draw(r), gain('*'.repeat(r))],
    reserveFx: [], tracks: [alchOff(shapeOf(sv), m, e), alchDef(age)] }));

  // WARLORDS  all three hybrids in one card [PROPOSAL, to be tested]: each line is three pairs, one from each hybrid, in the order
  // Machine, Beast, Alchemist. Command (Attack + Spell + Tool): Attack + Tool, Attack + Spell, Spell + Tool; each pair has its own exact sum.
  // Dominion (Defense + Ward + Construct): Defense + Construct, Defense + Ward, Ward + Construct; its black spaces count as Defense and Ward.
  // Every space gives a benefit, and none costs anything [designer].
  const warlordOff = (m, last) => border({ kind: ['attack', 'spell', 'tool'], stops: [2, 4, 6],
    groups: [{ from: 0, to: 1, sum: m[0] }, { from: 2, to: 3, sum: m[1] }, { from: 4, to: 5, sum: m[2] }], slots: [
    slot(roll('*', 1)), slot(S, { rel: '<=' }), slot(W), slot(grow('ward'), { rel: '<=' }), slot(H), slot(last, { rel: '<=' })] }, 'kttwww');
  const warlordDef = () => border({ kind: ['defense', 'ward', 'construct'], groups: [], stops: six, slots: [
    slot(gain('*')), slot(gain('***'), { rel: '!=' }), slot(grow('defense'), { rel: '!=' }), slot(grow('ward'), { rel: '>=' }),
    slot(H, { rel: '>=' }), slot(again)] }, 'kgkkkg');
  [[22,4,'Warlord of Ash',[9,8,7],'+attack'],[23,4,'Warlord of Iron',[8,7,6],'+defense'],[24,5,'Warlord of Storms',[7,6,5],'-ward'],
   [25,5,'Warlord of Bones',[6,5,4],'-defense'],[26,5,'Warlord of Night',[5,4,3],'-attack'],[27,5,'Warlord of Souls',[5,4,3],'+ward']]
    .forEach(([sv, g, n, m, e], i) => add('warlord', 3, 4, sv, g, n, { art: numbered('warlord', i),
      recruit: ['R', 'B', 'Y', 'RBY', 'RBY'], recruitGlory: [], summon: ['R', 'R', 'B', 'B', 'Y', 'Y'], summonPenalty: [], reserve: null, reserveFx: [], abilityDice: 'RBY',
      bonus: [gain('***'), might(4), draw(4)],
      tracks: [warlordOff(m, effect(e)), warlordDef()] }));
  // Sums are exact [RULE], but on a few hybrids the signs make the printed number impossible: those use the lowest total that can be made [PROV].
  const OKAY = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '=': (a, b) => a === b, '!=': (a, b) => a !== b };
  CARDS.forEach((c) => c.tracks.forEach((t) => t.groups.forEach((g) => {
    const sums = new Set(), go = (i, last, sum) => { if (i > g.to) { sums.add(sum); return; } for (const v of six) if (!i || last === null || !t.slots[i].rel || OKAY[t.slots[i].rel](last, v)) go(i + 1, v, i < g.from ? 0 : sum + v); };
    go(Math.max(0, g.from - 1), null, 0);
    if (!sums.has(g.sum)) { g.printed = g.sum; g.sum = Math.min(...sums); }
  })));
  CARDS.forEach((c) => { if (c.faction === 'warlord') c.id = `warlord-3-${c.summonValue}`; });

  // ---- Age Fates. Each card has three lines, one of each type, in a different order [RULE]. Its slot on the
  // board shows line 1 in Age I, line 2 in Age II and line 3 in Age III, so each line is written for its Age. All texts are PROVISIONAL.
  const E = 'Edict', C = 'Challenge', A = 'Achievement';
  const AGE_BONUSES = [
    // Age I: settle and gather
    { id: 'masonry', type: E, name: 'Edict of Masonry', text: 'You may add 1 to the total of each summon.' },
    { id: 'banners', type: E, name: 'Edict of Banners', text: 'Summoning a type you do not have in play gives 1 Strength.' },
    { id: 'plenty', type: E, name: 'Edict of Plenty', text: 'Recruiting with extra dice gives 1 more Glory.' },
    { id: 'harvest', type: E, name: 'Edict of Harvest', text: 'Prepare with a Worker in play gives 1 Glory.' },
    { id: 'host', type: C, name: 'Raise a Host', text: 'First to summon 3 cards from now on.' },
    { id: 'alliance', type: C, name: 'Grand Alliance', text: 'First to summon 3 different types from now on.' },
    { id: 'powers', type: C, name: 'Three Powers', text: 'First to have a Knight, a Mage and an Engineer in play.' },
    { id: 'blood', type: C, name: 'First Blood', text: 'First to win a trophy from now on.' },
    { id: 'legion', type: A, name: 'The Legion', text: 'Most cards in play.' },
    { id: 'builders', type: A, name: 'Master Builders', text: 'Most dice on Construct.' },
    { id: 'settlers', type: A, name: 'The Settlers', text: 'Most Workers, in play and retired this Age.' },
    { id: 'hoard', type: A, name: 'The Hoard', text: 'Most dice, on cards and in both pools.' },
    // Age II: combine and build
    { id: 'mercy', type: E, name: 'Edict of Mercy', text: 'Strength penalties for summoning are 1 lower.' },
    { id: 'gates', type: E, name: 'Edict of Open Gates', text: 'Summoning a hybrid gives 1 die of any colour.' },
    { id: 'war', type: E, name: 'Edict of War', text: 'Each card you defeat gives 2 Glory at once.' },
    { id: 'forge', type: E, name: 'Edict of the Forge', text: 'Placing dice on a Construct space gives 1 Strength.' },
    { id: 'ritual', type: C, name: 'Great Ritual', text: 'First to have 5 or more dice on one action.' },
    { id: 'union', type: C, name: 'The Union', text: 'First to summon 2 hybrids from now on.' },
    { id: 'court', type: C, name: 'The High Court', text: 'First to have 4 different types in play.' },
    { id: 'spoils', type: C, name: 'Spoils of War', text: 'First to hold 3 trophies.' },
    { id: 'bulwark', type: A, name: 'The Bulwark', text: 'Most dice on Defense and Ward.' },
    { id: 'arsenal', type: A, name: 'The Arsenal', text: 'Most dice on Attack.' },
    { id: 'guilds', type: A, name: 'The Guilds', text: 'Most different types in play.' },
    { id: 'artisans', type: A, name: 'The Artisans', text: 'Most Engineers and hybrids in play.' },
    // Age III: rule
    { id: 'lastwar', type: E, name: 'Edict of the Last War', text: 'Each card you defeat gives 4 Glory at once.' },
    { id: 'veterans', type: E, name: 'Edict of Veterans', text: 'Each card you retire gives 2 Glory at once.' },
    { id: 'sorcery', type: E, name: 'Edict of Sorcery', text: 'Each Spell you cast gives 1 Strength.' },
    { id: 'crowns', type: E, name: 'Edict of Crowns', text: 'Summoning a hybrid or a Warlord gives 3 Glory.' },
    { id: 'crown', type: C, name: 'Crown of Ages', text: 'First to summon a Warlord from now on.' },
    { id: 'pair', type: C, name: 'Twin Powers', text: 'First to have 2 different hybrid types in play.' },
    { id: 'conquest', type: C, name: 'The Conquest', text: 'First to win 2 trophies from now on.' },
    { id: 'wonder', type: C, name: 'The Wonder', text: 'First to fill all 6 spaces of a Construct.' },
    { id: 'conquerors', type: A, name: 'The Conquerors', text: 'Most trophies.' },
    { id: 'elders', type: A, name: 'The Elders', text: 'Most cards retired this Age.' },
    { id: 'legends', type: A, name: 'The Legends', text: 'Most different types, in play and retired this Age.' },
    { id: 'titans', type: A, name: 'The Titans', text: 'Most hybrids and Warlords in play.' },
  ];
  const AGE_CARDS = [
    ['masonry', 'ritual', 'conquerors'], ['banners', 'bulwark', 'crown'], ['host', 'mercy', 'elders'], ['alliance', 'arsenal', 'lastwar'], ['legion', 'gates', 'pair'], ['builders', 'union', 'veterans'],
    ['plenty', 'court', 'legends'], ['harvest', 'guilds', 'conquest'], ['powers', 'war', 'titans'], ['blood', 'artisans', 'sorcery'], ['settlers', 'forge', 'wonder'], ['hoard', 'spoils', 'crowns'],
  ].map((lines, i) => ({ id: 'age-' + (i + 1), lines }));

  // card numbers: KN01 to KN26 and so on, in the order of the sheets, Age I first
  const CODE = { knight: 'KN', mage: 'MG', engineer: 'EN', worker: 'WR', machine: 'MC', beast: 'BS', alchemist: 'AL', warlord: 'WL' }, last = {};
  CARDS.forEach((c) => { last[c.faction] = (last[c.faction] || 0) + 1; c.no = CODE[c.faction] + String(last[c.faction]).padStart(2, '0'); });

  const api = { FACTIONS, CARDS, AGE_BONUSES, AGE_CARDS, byId: Object.fromEntries(CARDS.map((c) => [c.id, c])) };
  if (typeof module !== 'undefined') module.exports = api; else root.DATA = api;
})(typeof window !== 'undefined' ? window : globalThis);
