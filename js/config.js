/* The one place that holds the game's name. The wordmark drawing (js/wordmark.js) is the only other. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.WT = root.WT || {}; root.WT.config = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var NAME = 'Goblillion';
  var ONLINE = true; // the website build sets this to true: no sending of answers, no game data, other privacy texts
  var api = {
    online: ONLINE,
    name: NAME,
    topTier: 'One in a ' + NAME,
    saveKey: 'delve.v1',
    shortNotice: ONLINE ? 'Unofficial fan-made game. Suggested for ages 14+ (some crude jokes).' : 'Unofficial fan-made game.',
    dataNotice: 'Game data provided by Blizzard Entertainment', // shown only while such data is in use
    privacy: ONLINE ? 'Nothing you type is sent to us. It stays in this browser.'
      : 'Only answers you submit are sent. The time each one arrives is noted.',
    notice: NAME + ' is a free, unofficial game made by a fan. It is not made, approved, sponsored or endorsed by ' +
      'Blizzard Entertainment, Inc., or affiliated with it. World of Warcraft\u00ae, Warcraft\u00ae and Blizzard Entertainment\u00ae are trademarks or ' +
      'registered trademarks of Blizzard Entertainment, Inc., in the U.S. and/or other countries.',
    format: 'Format inspired by Krillion (krillion.io); not affiliated with or endorsed by Krillion.',
    art: ONLINE ? 'Art and sounds are original. Names and quoted lines from the games belong to Blizzard Entertainment or their owners. People mentioned are not involved.'
      : 'All art in the game is original.',
    // Shown in How it works.
    missed: ONLINE ? 'Typed something right that was not on the list? You see it again after the game, but this website cannot collect answers.'
      : 'Typed something right that was not on the list? Submit it after the game and the goblins will look into it.',
    // Online the lists are the game's own, shorter ones, so a list under 100 answers can hold several gems too.
    gems: ONLINE ? 'Each question hides at least one gem, and many hide more.'
      : 'Each question hides one gem. Those with 100 or more answers hide two, and the biggest can hide more.',
    broken: 'The question list did not load. Reload the page' + (ONLINE ? '.' : ', or download the game again.'),
    storage: ONLINE ? 'Your progress and what you type are stored in this browser and nowhere else. Nothing you type is sent to us. The game has no account and sets no cookies. ' +
      'GitHub hosts this page and logs visitors\' IP addresses for security. To erase your progress, clear this site\'s data. ' +
      'Privacy or takedown requests: github.com/rmostasso/goblillion/issues (public).'
      : 'Your progress is stored in this browser. Only the answers you choose to submit are sent, each with its question and its day, and the time it arrives is noted. No name, no account, nothing about you or your browser.'
  };
  // A page on the same website can name a save of its own, so it never touches the one of the game.
  var own = ONLINE && typeof document === 'object' && document.documentElement.getAttribute('data-save');
  if (own) api.saveKey = own;
  return api;
});
