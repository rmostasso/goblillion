/* The witty lines shown after each answer. Ours, never mean to the player. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.WT = root.WT || {}; root.WT.lines = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Index = tier number, 1 to 6.
  var TIERS = [
    [],
    [
      'The goblin gives you four copper and keeps the receipt.',
      'Correct. The whole street said it with you.',
      'A classic. The drill barely woke up.',
      'It counts! So does walking to the dungeon.',
      'You could hear forty people typing the same thing.',
      'Safe, sturdy, sold in every town.',
      'The rig coughs, shrugs, and moves a bit.',
      'Good news: right. Other news: everybody knows.',
      'Even the guards at the gate knew that one.',
      'One small tap of the hammer. The rock says ow.',
      'The goblin has that one printed on his mug.',
      'Right! The crowd goes mild.',
      'It was the first thing in the bin, but it was in the bin.',
      'A shovelful. A small shovel.',
      'Your grandmother\u2019s raid group says hello.',
      'The drill did that one in its sleep.'
    ],
    [
      'Somebody in general chat is already arguing with you.',
      'A respectable shout across a very dry savanna.',
      'Known by most, spelled correctly by few.',
      'The second thing on everyone\u2019s mind, right after lunch.',
      'You asked chat. For once, chat was right.',
      'Not rare, but it did not come from a bin.',
      'Solid ground. The drill likes solid ground.',
      'Heard at every flight master, twice a day.',
      'Three people whispered you the same thing.',
      'Good answer. Somebody will still ask for a link.',
      'The drill nods politely.',
      'A bit past the obvious, just before the clever.',
      'The goblin has heard it, but he likes how you say it.',
      'Sold at every second vendor. Still sells.',
      'A decent dent in the rock.',
      'The chat scrolls on, slightly wiser.'
    ],
    [
      'You read the quest text. All of it. We can tell.',
      'Two levels too low for you, but it looks good.',
      'Somebody spent an evening in a cave for this one.',
      'Honest work. The drill hums along.',
      'A fair trade for twelve bear livers.',
      'That goes straight in the bag you keep meaning to sort.',
      'Green suits you.',
      'The village elder is pleased and slightly surprised.',
      'You turned it in, and there was a follow-up.',
      'The goblin writes it down. In pencil, but still.',
      'Worth the walk back to the inn.',
      'You did the side quests, didn\u2019t you?',
      'The rock gives way with a respectful crunch.',
      'Somebody\u2019s wiki page just blinked.',
      'Not bad. The goblin raises half an eyebrow.',
      'You could pick any reward, and you picked well.'
    ],
    [
      'It was up! Nobody else was around!',
      'Three hours of circling the same hill, paid back.',
      'Your map pin was in the right spot all along.',
      'Quick, before somebody tags it.',
      'Silver border, big grin.',
      'You had to be there. You were clearly there.',
      'The rig found a soft patch and took it personally.',
      'A goblin just offered to buy how you knew that.',
      'The drill found a gear nobody was using.',
      'You have walked roads that are not on the map.',
      'Two players in a hundred. The other one was guessing.',
      'The goblin checked his notes. It was in the margin.',
      'That one patrols once a week, and you met it.',
      'The rock was not ready for that.',
      'Somewhere a collector just got jealous.',
      'Your old notebook would be proud.'
    ],
    [
      'The whole raid just went quiet and looked at you.',
      'You rolled a 98 and nobody rolled higher.',
      'Your guild will hear about this. Often.',
      'Down, down, and the lanterns are getting nervous.',
      'You kept that one in the bank for years, didn\u2019t you?',
      'That knowledge has dust on it. Lovely dust.',
      'The drill is singing. The warranty does not cover singing.',
      'Somewhere an old raid leader sheds one proud tear.',
      'The goblin took his helmet off. He never does that.',
      'The lanterns flicker. The rock is impressed.',
      'You were there the first time, weren\u2019t you?',
      'Fifteen years ago that was a Tuesday. Today it is a legend.',
      'The drill asked for your autograph.',
      'Whoever taught you that is still up at three in the morning.',
      'Purple looks good at this depth.',
      'The bank vault just made room for you.'
    ],
    [
      'The gem. The actual gem. Sit down for a second.',
      'We hid that one. You walked right up to it.',
      'The rock opened by itself, out of respect.',
      'There was one of these down here, and now it is yours.',
      'Take the screenshot. We will wait.',
      'Even the drill took its hat off.',
      'The odds were silly. You were sillier.',
      'Some people farm for years. You typed it.',
      'The whole street came down to look.',
      'The goblin forgot to charge you. It is that serious.',
      'Down here they will name a tunnel after you.',
      'Nobody says that. You said that.',
      'The foreman stopped the shift to clap.',
      'It has been waiting for somebody like you since launch.',
      'The rock whispered your name. Correctly spelled.',
      'Frame it. Hang it next to your first epic.'
    ]
  ];

  var SKIPPED = [
    'You left that one for the next adventurer.',
    'Hearthstone used. No harm done.',
    'The drill enjoys the tea break.',
    'Some doors are fine closed.',
    'A tactical retreat. Very tactical.',
    'Onward. That rock looked boring anyway.',
    'Wise. Nobody clears every room.',
      'The goblin pretends he did not see that.',
      'Saved your strength for the next one. Smart.',
      'That tunnel smelled funny anyway.',
      'The rope goes around it. No problem.',
      'Moving on. The drill is already packed.',
      'Not every chest needs opening.',
      'You blinked, the rock blinked back.'
  ];

  var TIMEOUT = [
    'It will come to you in the shower.',
    'The answer despawned a second ago.',
    'It was on the tip of your tongue. We saw it.',
    'The fuse ran out. We have more fuses.',
    'So close to remembering that one guy.',
    'Lag. Let\u2019s call it lag.',
    'The lantern needed a refill anyway.',
      'The bell rang. The goblin always rings it too early.',
      'It was right there, behind the other thing.',
      'The clock is goblin-made. It runs on spite.',
      'Next time it comes to you in one second flat.',
      'You were typing. We heard typing.',
      'Twenty-five seconds are shorter down here.',
      'The drill waited as long as the union allows.'
  ];

  var REST = 10; // a line stays away for this many answers

  // One line of the list that is not among the last ones told. told is kept up to date here.
  function pick(list, told, rand) {
    var pool = list.filter(function (x) { return told.indexOf(x) < 0; });
    if (!pool.length) pool = list;
    var line = pool[Math.floor(rand() * pool.length)];
    told.push(line);
    if (told.length > REST) told.shift();
    return line;
  }

  return { tiers: TIERS, skipped: SKIPPED, timeout: TIMEOUT, pick: pick, REST: REST };
});
