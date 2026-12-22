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
  const max9 = (c) => ({ t: 'max', c });

  const slot = (fx, o = {}) => Object.assign({ fx: fx ? [].concat(fx) : [] }, o);
  const six = [1, 2, 3, 4, 5, 6];
  const border = (track, b) => { track.slots.forEach((x, i) => { x.b = b[i] || b[0]; }); return track; };
  const effect = (e) => (e[0] === '+' ? grow(e.slice(1)) : brk(e.slice(1)));

  // ---- the plain chains: Attack < , Defense > , Ward = ----
  function chain(kind, rel, free, pen) {
    return border({ kind: [kind], groups: [], stops: six, slots: six.map((n) =>
      slot(null, { rel: n > 1 ? rel : null, [pen]: n > free ? n - free : 0 })) }, 'k');
  }
  const attack = (free) => chain('attack', '<', free, 'g');
  const defense = (free) => chain('defense', '>', free, 's');
  const ward = (free) => chain('ward', '=', free, 's');

  // ---- sum tracks (Spell and Tool share their printed shapes) ----
  // shape 1: two / two / two     shape 2: three + three
  // shape 3: four + two          shape 4: five + one
  function sumTrack(kind, shape, mins, r) {
    const o = { opt: 1 };
    if (shape === 1) return { kind, stops: [2, 4, 6],
      groups: [{ from: 0, to: 1, sum: mins[0] }, { from: 2, to: 3, sum: mins[1] }, { from: 4, to: 5, sum: mins[2] }],
      slots: [slot(), slot(r[0]), slot(null, { ...o, g: 1 }), slot(r[1], o), slot(null, { ...o, g: 2 }), slot(r[2], o)] };
    if (shape === 2) return { kind, stops: [3, 6],
      groups: [{ from: 0, to: 2, sum: mins[0] }, { from: 3, to: 5, sum: mins[1] }],
      slots: [slot(r[0]), slot(), slot(r[1]), slot(null, { ...o, g: 1 }), slot(null, o), slot(r[2], o)] };
    if (shape === 3) return { kind, stops: [4, 6],
      groups: [{ from: 0, to: 3, sum: mins[0] }, { from: 4, to: 5, sum: mins[1] }],
      slots: [slot(), slot(r[0]), slot(r[1]), slot(r[2]), slot(null, { ...o, g: 1 }), slot(r[3], o)] };
    return { kind, stops: [5, 6], groups: [{ from: 0, to: 4, sum: mins[0] }],
      slots: [slot(r[0]), slot(r[1]), slot(), slot(r[2]), slot(r[3]), slot(r[4], o)] };
  }
  const W = brk('ward'), H = time();
  function spell(shape, mins, e) {
    const x = effect(e);
    const r = { 1: [W, H, x], 2: [W, H, x], 3: [W, W, H, x], 4: [W, W, H, H, x] }[shape];
    const t = border(sumTrack(['spell'], shape, mins, r), 'w');
    const from = [0, 4, 3, 4, 5][shape];
    t.thunder = { from, to: 5, sum: shape === 4 ? 0 : mins[mins.length - 1] };
    return t;
  }
  function tool(shape, mins, c) { // c = colours of the "?" dice, * = any
    const S = set('*');
    const r = shape <= 2 ? [set(c[0]), set(c[1]), H] : shape === 3 ? [S, S, S, H] : [S, S, S, S, H];
    return border(sumTrack(['tool'], shape, mins, r), 'w');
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
  const ANY = roll('*');
  const rallyA = (c, n) => border({ kind: ['rally'], stops: [2, 4, 6], groups: [{ from: 4, to: 5, sum: n }], slots: [
    slot(), slot(roll('*', 2), { rel: '<' }), slot(null, { opt: 1, g: 1 }), slot(roll(c), { rel: '=', opt: 1 }),
    slot(null, { opt: 1, g: 2 }), slot(K, { opt: 1 })] }, 'w');
  const rallyB = (c, n) => border({ kind: ['rally'], stops: [3, 6], groups: [{ from: 3, to: 5, sum: n }], slots: [
    slot(), slot(roll('*', 3), { rel: '<' }), slot(roll(c), { rel: '>' }),
    slot(null, { opt: 1, g: 1 }), slot(null, { opt: 1 }), slot(K, { opt: 1 })] }, 'w');
  const rallyC = (n) => border({ kind: ['rally'], stops: [4, 6], groups: [{ from: 4, to: 5, sum: n }], slots: [
    slot(), slot(roll('R'), { rel: '<' }), slot(roll('B'), { rel: '=' }), slot(roll('Y'), { rel: '>' }),
    slot(null, { opt: 1, g: 1 }), slot(K, { opt: 1 })] }, 'w');
  const rallyD = () => border({ kind: ['rally'], stops: [5, 6], groups: [], slots: [
    slot(), slot(ANY, { rel: '<' }), slot(ANY, { rel: '=' }), slot(ANY, { rel: '>' }), slot(ANY, { rel: '!=' }),
    slot(K, { opt: 1 })] }, 'w');

  // ---- hybrids ----
  const S = set('*');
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
  const alchOff = (shape, mins, e) => {
    const kind = ['spell', 'tool'], o = { opt: 1 }, x = e ? effect(e) : null;
    if (shape === 1) return border({ kind, stops: [3, 6], groups: [{ from: 0, to: 2, sum: mins[0] }, { from: 3, to: 5, sum: mins[1] }],
      slots: [slot(W), slot(), slot(S), slot(H, o), slot(null, o), slot(x, o)] }, 'w');
    if (shape === 2) return border({ kind, stops: [4, 6], groups: [{ from: 0, to: 3, sum: mins[0] }, { from: 4, to: 5, sum: mins[1] }],
      slots: [slot(W), slot(W), slot(S), slot(S), slot(H, o), slot(x, o)] }, 'w');
    return border({ kind, stops: [5, 6], groups: [{ from: 0, to: 4, sum: mins[0] }],
      slots: [slot(W), slot(W), slot(), slot(S), slot(S), slot(H, o)] }, 'w');
  };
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
  const per = (f, fx) => ({ per: f, fx });

  const numbered = (type, i) => `${type}-${String(i + 1).padStart(2, '0')}`; // its own picture for every card

  // KNIGHTS  [age, recruit dice, summon value, glory, name]
  [[1,1,7,1,'Sir Aldric the Bold'],[1,1,8,1,'Dame Evelyne of the Silver Crest'],[1,1,9,2,'Sir Baldwin the Steadfast'],
   [1,1,10,2,'Sir Cedric Dawnblade'],[1,1,11,3,'Dame Rosalind the Just'],[1,1,12,3,'Sir Godfrey the Lion’s Fang'],
   [1,2,7,1,'Sir Bertram of the Twin Shields'],[1,2,8,1,'Dame Isolde the Resolute'],[1,2,9,2,'Sir Percival Strongarm'],
   [1,2,10,2,'Sir Alistair Ironhelm'],[1,2,11,3,'Dame Lenore of the Silent Oath'],[1,2,12,3,'Sir Tiberius the Unshaken'],
   [2,2,13,2,'Sir Draven the Phantom Knight'],[2,2,14,2,'Dame Seraphina the Bloodied Oath'],[2,2,15,3,'Sir Garren Duskbane'],
   [2,2,15,3,'Sir Kaelith the Forsaken Blade'],[2,3,16,4,'Lord Malric the Ravenborn'],[2,3,16,4,'Dame Myrrha the Veil Piercer'],
   [2,3,17,8,'Sir Zephar the Windborne Knight'],[2,3,18,8,'Sir Orion Starforged'],
   [3,3,19,3,'Lord Thalion Skybreaker'],[3,3,20,4,'Sir Vaelrik Guardian of the Eternal Flame'],[3,3,21,6,'Sir Mortain the Black Blade'],
   [3,4,22,9,'Dame Sylvara the Red Oathbearer'],[3,4,23,18,'Sir Veylan of the Hollow Order'],[3,4,24,18,'Sir Ural Shadowsun'],
  ].forEach(([age, r, sv, g, n], i) => add('knight', age, r, sv, g, n, {
    art: numbered('knight', i), bonus: [per('knight', [{ t: 'strength', n: r }])], reserveFx: [H],
    tracks: [attack(r), defense(age + 1)] }));

  // MAGES  [age, r, sv, glory, name, spell shape, sums, closing icon: + white, yours / - yellow, the rival's]
  [[1,1,7,1,'Aldwin the Emberhand',1,[6,5,4],'+attack'],[1,1,8,1,'Selene of the Whispering Winds',1,[6,5,4],'-attack'],
   [1,1,9,2,'Thalos the Starborn',1,[5,4,3],'+defense'],[1,1,10,2,'Lyra Dawnweaver',1,[5,4,3],'-defense'],
   [1,1,11,3,'Eldric Runecaller',1,[4,3,2],'+ward'],[1,1,12,3,'Vaelin the Frostbrand',1,[4,3,2],'-ward'],
   [1,2,7,1,'Isara Moonpetal',2,[8,7],'+attack'],[1,2,8,1,'Orwin the Sparkcaster',2,[8,7],'-attack'],
   [1,2,9,2,'Cyril the Arcane Novice',2,[7,6],'+defense'],[1,2,10,2,'Mira of the Shifting Veil',2,[7,6],'-defense'],
   [1,2,11,3,'Talon the Stormtouched',2,[6,5],'+ward'],[1,2,12,3,'Veyla the Mirage Weaver',2,[6,5],'-ward'],
   [2,2,13,2,'Xandor the Mindshaper',2,[8,7],'+attack'],[2,2,14,2,'Seraphis the Flamebinder',2,[7,6],'-attack'],
   [2,2,15,3,'Eldora the Echoing Song',2,[6,5],'+defense'],[2,2,15,3,'Kaedrin Voidtouched',2,[6,5],'-defense'],
   [2,3,16,4,'Nyssa the Spellforged',3,[7,6],'+defense'],[2,3,16,4,'Varian the Chronomancer',3,[7,6],'+attack'],
   [2,3,17,8,'Orris the Phantom Sage',3,[6,5],'-defense'],[2,3,18,8,'Zyrris Keeper of the Everspark',3,[6,5],'-attack'],
   [3,3,19,3,'Malzareth the Eternal',3,[9,8],'+ward'],[3,3,20,4,'Sylvaris the Starlit Ascendant',3,[8,7],'-ward'],
   [3,3,21,6,'Itharion Master of the Veil',3,[7,6],'+defense'],[3,4,22,9,'Velmora the Arcane Titan',4,[6],'+attack'],
   [3,4,23,18,'Dravios the Planesbreaker',4,[5],'-defense'],[3,4,24,18,'Zareth Herald of the Unseen',4,[5],'-attack'],
  ].forEach(([age, r, sv, g, n, sh, mins, e], i) => add('mage', age, r, sv, g, n, {
    art: numbered('mage', i),
    bonus: [per('mage', [{ t: 'glory', n: 2 * r }])], reserveFx: [{ t: 'strength', n: 1 }],
    tracks: [spell(sh, mins, e), ward(age + 1)] }));

  // ENGINEERS  [age, r, sv, glory, name, give, get, tool shape, sums, "?" colours, construct gains, extra]
  const ret = { anchorReturns: true };
  [[1,1,7,1,'Garrik the Gearhand','*','R',1,[6,5,4],'BY',['***','RR']],[1,1,8,1,'Elwin Sparksmith','*','B',1,[6,5,4],'YR',['RRR','BB']],
   [1,1,9,2,'Tessa the Ironwright','*','Y',1,[5,4,3],'RB',['BBB','**']],[1,1,10,2,'Voren Cogwhistle','R','*',1,[5,4,3],'YR',['BBB','**']],
   [1,1,11,3,'Rurik the Brass-Touched','B','*',1,[4,3,2],'RB',['***','RR']],[1,1,12,3,'Milo the Tinkerer','Y','*',1,[4,3,2],'BY',['RRR','BB']],
   [1,2,7,1,'Joren Boltgrip','R','B*',2,[8,7],'BY',['**B','RR']],[1,2,8,1,'Kara Steamfuse','B','Y*',2,[8,7],'RY',['**R','BB']],
   [1,2,9,2,'Felix the Riveter','Y','R*',2,[7,6],'BR',['RRB','**']],[1,2,10,2,'Dara the Copper-Eyed','*','RR',2,[7,6],'RY',['BB*','RR'],ret],
   [1,2,11,3,'Torren Sprocketweaver','*','BB',2,[6,5],'BR',['**R','BB']],
   [1,2,12,3,'Nia the Mechanist','*','YY',2,[6,5],'YB',['RRB','**'],{ anchorReturns: true, summonPenalty: [{ s: 1 }, { s: 2 }, { s: 3 }, { s: 0, fx: [K] }] }],
   [2,2,13,2,'Cedric the Ironmind','*','**',2,[8,7],'**'],[2,2,14,2,'Brenna the Clockmaker','*','**',2,[7,6],'**'],
   [2,2,15,3,'Oswin the Arcane Mechanist','*','**',2,[6,5],'**'],[2,2,15,3,'Derrik the Siegewright','*','**',2,[6,5],'**',null,ret],
   [2,3,16,4,'Zara the Steel Architect','**','***',3,[7,6]],[2,3,16,4,'Thalric the Automancer','**','***',3,[7,6]],
   [2,3,17,8,'Edris the Forgebinder','**','***',3,[6,5]],[2,3,18,8,'Magnus the Steamforged','**','***',3,[6,5]],
   [3,3,19,3,'Halric the Titan-Crafter','**','***',3,[9,8]],[3,3,20,4,'Sylva the Ethermechanic','**','***',3,[8,7]],
   [3,3,21,6,'Dorian Master of Constructs','**','***',3,[7,6]],[3,4,22,9,'Vexis the Gearborn','***','***',4,[6],null,'B'],
   [3,4,23,18,'Orren the Worldshaper','***','***',4,[5],null,'R'],[3,4,24,18,'Gideon the Artifice King','***','***',4,[5],null,'Y'],
  ].forEach(([age, r, sv, g, n, give, get, sh, mins, cols, con, extra], i) => add('engineer', age, r, sv, g, n, {
    art: numbered('engineer', i),
    bonus: [per('engineer', [{ t: 'exchange', give, get }])], reserveFx: [roll('*', 1)],
    tracks: [tool(sh, mins, cols), age === 1 ? constructI(con[0], con[1]) : age === 2 ? constructII() : constructIII(con)],
    ...extra }));

  // WORKERS  [age, r, sv, glory, name, rally track, income]
  const payH = { t: 'payTime' };
  [[1,1,7,1,'Borin the Stonemason',rallyA('B',4),'R'],[1,1,8,1,'Jarek the Lumberjack',rallyA('Y',4),'R'],
   [1,1,9,2,'Tomas Ironarm',rallyA('Y',3),'B'],[1,1,10,2,'Lena the Weaver',rallyA('R',3),'B'],
   [1,1,11,3,'Harold the Grainkeeper',rallyA('B',2),'Y'],[1,1,12,3,'Finn the Ditchdigger',rallyA('R',2),'Y'],
   [1,2,7,1,'Otis the Millwright',rallyB('B',7),'*'],[1,2,8,1,'Gunnar the Quarryman',rallyB('Y',7),'*'],
   [1,2,9,2,'Elda the Pottery Maker',rallyB('Y',6),'*'],[1,2,10,2,'Rufus the Cartwright',rallyB('R',6),'*'],
   [1,2,11,3,'Tilda the Tanner',rallyB('B',5),'*'],[1,2,12,3,'Cedric the Coal Hauler',rallyB('R',5),'*'],
   [2,2,13,2,'Gregor the Taskmaster',rallyB('*',7),'RB'],[2,2,14,2,'Vigo the Bridgebuilder',rallyB('*',6),'BY'],
   [2,2,15,3,'Soren the Ironforger',rallyB('*',5),'RY'],[2,3,16,4,'Marta the Architect',rallyC(6),'RR'],
   [2,3,17,8,'Brandt the Shipwright',rallyC(5),'BB'],[2,3,18,8,'Elric the Bastion Maker',rallyC(5),'YY'],
   [3,3,19,3,'Helga the Grand Overseer',rallyC(8),'**'],[3,3,20,4,'Brann the Fortress Builder',rallyC(7),'**'],
   [3,3,21,6,'Ewald the Railmaster',rallyC(6),'**'],[3,4,22,9,'Duncan the Iron Fist',rallyD(),null],
   [3,4,23,18,'Wilhelm the Warfounder',rallyD(),null],[3,4,24,18,'Thorne the Titan Hauler',rallyD(),null],
  ].forEach(([age, r, sv, g, n, rally, inc], i) => add('worker', age, r, sv, g, n, {
    art: numbered('worker', i),
    bonus: [per('worker', age === 1 ? (r === 1 ? [payH] : [H]) : r === 2 ? [K, H] : [{ t: 'glory', n: r === 3 ? 2 : 4 }, K, H])],
    reserveFx: [set('*')], tracks: [rally],
    income: inc ? { dice: inc } : { perWorker: true, glory: 2, dice: '*' } }));

  // HYBRIDS  bonus grows with the recruit dice: 2 / 3 / 4
  const HB = { 2: { g: 2, s: 2, ga: 4, give: '*', get: '**', own: 5 }, 3: { g: 6, s: 3, ga: 6, give: '**', get: '***', own: 7 },
    4: { g: 8, s: 4, ga: 8, give: '***', get: '***', own: 10 } };
  const own = (f, n) => per(f, [{ t: 'glory', n }, { t: 'strength', n }]);
  const shapeOf = (sv) => (sv <= 15 ? 1 : sv <= 21 ? 2 : 3);
  const swap = (r) => per('engineer', [{ t: 'exchange', give: HB[r].give, get: HB[r].get }]);

  [[2,2,13,2,'Ironfang MK-II',8],[2,2,14,2,'Hexforge Sentinel',7],[2,2,15,3,'Dreadclank',6],[2,3,16,4,'Tremor-9',7],[2,3,17,8,'Blitzgear Strider',6],
   [2,3,18,8,'Pyron Core',6],[3,3,19,3,'Omega-Vault',9],[3,3,20,4,'Harbinger-X',8],[3,3,21,6,'Eon-Forge',7],[3,4,22,9,'Aetherion Prime',6],
   [3,4,23,18,'Warlord-Null',5],[3,4,24,18,'Godframe Titan',5],
  ].forEach(([age, r, sv, g, n, m], i) => add('machine', age, r, sv, g, n, { art: numbered('machine', i),
    bonus: [per('knight', [{ t: 'strength', n: HB[r].s }]), swap(r), own('machine', HB[r].own)],
    reserveFx: [], tracks: [machineOff(shapeOf(sv), m), machineDef(age)] }));

  [[2,2,13,2,'Bloodfang the War Wolf',8,'+attack'],[2,2,14,2,'Gorath the Ironhide Bear',7,'-attack'],[2,2,15,3,'Ravik the Deathclaw Raptor',6,'+defense'],
   [2,3,16,4,'Nyx the Shadow Lynx',7,'-defense'],[2,3,17,8,'Volgrin the Thunderhorn Stag',6,'-defense'],[2,3,18,8,'Skarn the Bonecrusher Boar',6,'-attack'],
   [3,3,19,3,'Morvok the Doom Serpent',9,'+ward'],[3,3,20,4,'Varkhul the Night Howler',8,'-ward'],[3,3,21,6,'Tzaryx the Storm Phoenix',7,'+defense'],
   [3,4,22,9,'Bragthorn the Titan Mammoth',6,'+attack'],[3,4,23,18,'Zyrax the Abyssal Chimera',5,'-defense'],[3,4,24,18,'Ulgrak the World-Eater',5,'-attack'],
  ].forEach(([age, r, sv, g, n, m, e], i) => add('beast', age, r, sv, g, n, { art: numbered('beast', i),
    bonus: [per('mage', [{ t: 'glory', n: HB[r].g }]), per('knight', [{ t: 'strength', n: HB[r].s }]), own('beast', HB[r].own)],
    reserveFx: [], tracks: [beastOff(shapeOf(sv), m, e), beastDef(age + 1)] }));

  [[2,2,13,2,'Veyron the Emberhand',[8,7],'+attack'],[2,2,14,2,'Selara the Gilded',[7,6],'-attack'],[2,2,15,2,'Draven Mireborn',[6,5],'+defense'],
   [2,3,16,4,'Ignios the Blightforger',[7,6],'+defense'],[2,3,17,8,'Lysenna Moondew',[6,5],'-defense'],[2,3,18,8,'Balthas the Fumeweaver',[6,5],'-attack'],
   [3,3,19,3,'Xylaris the Ætherborn',[9,8],'+ward'],[3,3,20,4,'Zorvath the Fleshshaper',[8,7],'-ward'],[3,3,21,6,'Vaelstryx the Eclipse Binder',[7,6],'+defense'],
   [3,4,22,9,'Kaelith the Voidforger',[6]],[3,4,23,18,'Ormund the Philosopher King',[5]],[3,4,24,18,'Syrris the Godflame',[5]],
  ].forEach(([age, r, sv, g, n, m, e], i) => add('alchemist', age, r, sv, g, n, { art: numbered('alchemist', i),
    bonus: [per('mage', [{ t: 'glory', n: HB[r].ga }]), swap(r), own('alchemist', HB[r].own)],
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
  [[19,3,'Warlord of Ash',[9,8,7],'+attack'],[20,4,'Warlord of Iron',[8,7,6],'+defense'],[21,6,'Warlord of Storms',[7,6,5],'-ward'],
   [22,9,'Warlord of Bones',[6,5,4],'-defense'],[23,18,'Warlord of Night',[5,4,3],'-attack'],[24,18,'Warlord of Souls',[5,4,3],'+ward']]
    .forEach(([sv, g, n, m, e], i) => add('warlord', 3, 4, sv, g, n, { art: numbered('warlord', i),
      recruit: ['R', 'B', 'Y', 'RBY', 'RBY'], recruitGlory: [], summon: ['R', 'R', 'B', 'B', 'Y', 'Y'], summonPenalty: [], reserve: null, reserveFx: [], abilityDice: 'RBY',
      bonus: [per('machine', [{ t: 'exchange', give: '***', get: '***' }]), per('beast', [{ t: 'strength', n: 4 }]), per('alchemist', [{ t: 'glory', n: 8 }]), own('warlord', 6)], // one part for each hybrid in play, like a hybrid's parts for its commons
      tracks: [warlordOff(m, effect(e)), warlordDef()] }));
  // Sums are exact [RULE], but on a few hybrids the signs make the printed number impossible: those use the lowest total that can be made [PROV].
  const OKAY = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '=': (a, b) => a === b, '!=': (a, b) => a !== b };
  CARDS.forEach((c) => c.tracks.forEach((t) => t.groups.forEach((g) => {
    const sums = new Set(), go = (i, last, sum) => { if (i > g.to) { sums.add(sum); return; } for (const v of six) if (!i || last === null || !t.slots[i].rel || OKAY[t.slots[i].rel](last, v)) go(i + 1, v, i < g.from ? 0 : sum + v); };
    go(Math.max(0, g.from - 1), null, 0);
    if (!sums.has(g.sum)) { g.printed = g.sum; g.sum = Math.min(...sums); }
  })));
  CARDS.forEach((c) => { if (c.faction === 'warlord') c.id = `warlord-3-${c.summonValue}`; });

  // ---- Age Bonus cards. Each card has three lines, one of each type, in a different order [RULE]. Its slot on the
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
