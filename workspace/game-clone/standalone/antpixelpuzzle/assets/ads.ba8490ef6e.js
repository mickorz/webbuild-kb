/* Website ads (antpixelpuzzle.com only): Google AdSense.
 * - game pages: H5 Games Ads (Ad Placement API, adConfig/adBreak). An interstitial only at a natural break (after a win,
 *   on the way to the next level or the menu); a rewarded ad only when the player taps an empty booster and says yes.
 *   Auto ads stay off on these URLs (AdSense URL group, docs/ads.md), so nothing covers the board or the controls.
 * - content pages (level list, level guides, guide articles, dev log): Auto ads.
 * scripts/build.mjs inlines this file into dist/ pages only. The WeChat mini-game, Android and portal builds never carry
 * it (tools/check-no-adsense.mjs runs on every `npm run check` and at the end of build-wechat).
 * Everything here may fail (blocked, offline, no fill): the game never waits on it for longer than a moment.
 * Knobs come from GET /api/ads-config (worker, D1 table kv, key 'ads'), so they change without a deploy; DEF is the
 * fallback when that is unreachable. The reasoning for each default is in docs/ads.md. */
(function () {
  var CLIENT = 'ca-pub-2049388216238737', MODE = window.ADS_MODE === 'game' ? 'game' : 'content';
  // on: master switch (false = no ad script on any page). test: H5 test ads (data-adbreak-test="on").
  // holdout: share of players who never get ads (the control group). free: levels a new player clears before the first
  // interstitial. gapSec: least time between two interstitials (and after a rewarded ad). firstMin: no interstitial in
  // a new player's first minutes. reward: rewarded ads for empty boosters. hint: data-ad-frequency-hint for Google.
  var DEF = { on: true, test: true, holdout: 0.1, free: 9, gapSec: 180, firstMin: 30, inter: true, reward: true, hint: '180s', content: true };
  var LIVE = /^antpixelpuzzle\.com$/.test(location.hostname);
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  var q = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; } })();
  var num = function (v, lo, hi, d) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : d; };
  function clean(c) { c = c || {}; return { on: c.on !== false, test: c.test !== false, holdout: num(c.holdout, 0, 1, DEF.holdout), free: num(c.free, 0, 999, DEF.free),
    gapSec: num(c.gapSec, 30, 7200, DEF.gapSec), firstMin: num(c.firstMin, 0, 1440, DEF.firstMin), inter: c.inter !== false, reward: c.reward !== false,
    hint: typeof c.hint === 'string' && /^\d{1,4}s$/.test(c.hint) ? c.hint : DEF.hint, content: c.content !== false }; }

  // the same anonymous id the game's stats use (index.html creates it on the game page); a stable bucket 0..999
  function pid() { var p = ls.get('cc-pid'); if (!p) { p = (Math.random().toString(36).slice(2, 10) + Date.now().toString(36)).replace(/[^a-z0-9]/g, ''); ls.set('cc-pid', p); } return p; }
  function bucket(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 1000; }

  var A = window.WEBADS = { mode: MODE, group: null, cfg: clean(DEF), state: 'idle', hooks: null, // {pause(), resume()}; when unset, window.GAME_AD_HOOKS (the game defines it before this deferred script runs)
    canReward: function () { return MODE === 'game' && A.state === 'ready' && A.group === 'ads' && A.cfg.reward; } };

  // ---------- measurement: our own /api/ev (table ads, worker/schema.sql) and GA4 ----------
  var best = 0;
  function ev(e, x) { x = x || {};
    try { if (typeof window.gtag === 'function') window.gtag('event', e, { ad_kind: x.k, ad_status: x.r, ad_group: A.group, booster: x.b }); } catch (err) {}
    if (!LIVE) return;
    try { navigator.sendBeacon('/api/ev', new Blob([JSON.stringify({ p: pid(), e: e, k: x.k, r: x.r, b: x.b, l: best || undefined, g: A.group })], { type: 'text/plain' })); } catch (err) {} }

  // ---------- config, group, script ----------
  function config(done) {
    var c = null; try { c = JSON.parse(ls.get('cc-adcfg') || 'null'); } catch (e) {}
    var age = c ? Date.now() - c.t : -1;
    if (c && age >= 0 && age < 600e3) return done(clean(c.v));
    // nothing read and nothing cached: on the live site no ads (so {"on":false} reaches everyone); elsewhere the defaults
    var fin = false, end = function (v) { if (fin) return; fin = true; done(clean(v || (LIVE ? { on: false } : null))); };
    setTimeout(function () { end(c && c.v); }, 1500);
    try { fetch('/api/ads-config', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) { if (v && typeof v === 'object') { ls.set('cc-adcfg', JSON.stringify({ t: Date.now(), v: v })); end(v); } else end(c && c.v); }, function () { end(c && c.v); }); }
    catch (e) { end(c && c.v); }
  }
  function loadScript(test) {
    var s = document.createElement('script');
    s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENT;
    s.setAttribute('data-ad-client', CLIENT);
    if (MODE === 'game') { s.setAttribute('data-ad-frequency-hint', A.cfg.hint); if (test) s.setAttribute('data-adbreak-test', 'on'); }
    s.onerror = function () { A.state = 'blocked'; ev('ad_none', { k: 'load', r: 'blocked' }); };
    window.adsbygoogle = window.adsbygoogle || [];
    if (MODE === 'game') {
      window.adBreak = window.adConfig = function (o) { window.adsbygoogle.push(o); };
      // the API calls onReady once it can place ads; a script that loads but never gets there leaves state 'loading',
      // and every placement is then skipped at once
      window.adConfig({ preloadAdBreaks: 'on', sound: 'on', onReady: function () { if (A.state === 'loading') A.state = 'ready'; } });
    }
    A.state = 'loading';
    document.head.appendChild(s);
  }
  function start() {
    config(function (cfg) {
      A.cfg = cfg;
      var force = q.get('ads'); // ?ads=on / ?ads=off for checks; never stored
      A.group = force === 'on' ? 'ads' : force === 'off' ? 'off' : bucket(pid()) < cfg.holdout * 1000 ? 'off' : 'ads';
      // no ads inside someone else's frame (the game is embedded on pomodiary.com pages): AdSense wants them on our own page
      var framed = false; try { framed = window.top !== window.self; } catch (e) { framed = true; }
      // the holdout comparison counts only players the split really applies to: not framed, not forced, ads switched on
      if (MODE === 'game' && cfg.on && !framed && !force) ev('ad_grp', { k: A.group });
      if (!cfg.on || A.group !== 'ads' || framed || (MODE === 'content' && !cfg.content)) { A.state = 'off'; return; }
      // test ads everywhere except the live site with test switched off; ?adtest=1 forces them there too
      loadScript(!LIVE || cfg.test || q.get('adtest') === '1');
    });
  }
  // after the page has loaded and gone quiet, so the ad script never competes with the game or the text for LCP
  function later() { var go = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 1200); })(start, { timeout: 4000 }); };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true }); }
  later();
  if (MODE !== 'game') return;

  // ---------- game: pacing ----------
  var S = { last: +ls.get('cc-adlast') || 0, first: +ls.get('cc-ad1') || 0 };
  if (S.last > Date.now()) S.last = 0; if (S.first > Date.now()) S.first = 0; // the clock was set back
  var mark = function () { S.last = Date.now(); ls.set('cc-adlast', String(S.last)); };
  // why an interstitial is not shown now (null = it may be)
  A.why = function (lv) {
    var c = A.cfg, now = Date.now();
    if (!S.first) { S.first = lv > c.free ? 1 : now; ls.set('cc-ad1', String(S.first)); } // a player with progress from before is not new
    if (A.state !== 'ready' || A.group !== 'ads' || !c.on || !c.inter) return A.state !== 'ready' ? A.state : 'off';
    if (lv <= c.free) return 'new';
    if (now - S.first < c.firstMin * 60e3) return 'first';
    if (now - S.last < c.gapSec * 1e3) return 'gap';
    return null;
  };
  var hk = function () { return A.hooks || window.GAME_AD_HOOKS; };
  var pause = function () { try { hk() && hk().pause(); } catch (e) {} }, resume = function () { try { hk() && hk().resume(); } catch (e) {} };

  // an interstitial at a natural break. type 'next' (to the next level) or 'browse' (back to the menu); lv: the furthest
  // level the player has cleared. next() runs exactly once: when the break is over, at once when no ad is due, or after
  // a short wait when the API does not answer.
  A.brk = function (type, lv, next) {
    best = lv; var done = false, shown = false, g1, g2;
    var fin = function () { if (done) return; done = true; clearTimeout(g1); clearTimeout(g2); try { next(); } catch (e) {} };
    if (A.why(lv)) return fin();
    ev('ad_req', { k: type });
    g1 = setTimeout(function () { if (!shown) { ev('ad_none', { k: type, r: 'timeout' }); fin(); } }, 4000);
    try {
      window.adBreak({ type: type, name: type === 'next' ? 'level_clear' : 'to_menu',
        // after the 4 s wait the next step has already run: an ad that still comes covers the level, so the game pauses
        // for it all the same and the event says 'late'
        beforeAd: function () { shown = true; clearTimeout(g1); mark(); pause(); ev('ad_show', { k: type, r: done ? 'late' : undefined }); g2 = setTimeout(function () { resume(); fin(); }, 120e3); },
        afterAd: function () { resume(); clearTimeout(g2); g2 = setTimeout(fin, 1500); },
        adBreakDone: function (p) { var s = p && p.breakStatus; if (!done) ev(s === 'viewed' ? 'ad_done' : s === 'dismissed' ? 'ad_skip' : 'ad_none', { k: type, r: s }); fin(); } });
    } catch (e) { fin(); }
  };

  // rewarded: offer(b, ready, none) asks the API for an ad; ready() when one is there (the game then shows its own
  // "watch an ad for 1 booster?" box), none() when not. show(cb) plays it after the player said yes: cb(true) only
  // when it was watched to the end. decline() when they said no.
  var R = null; // the open offer: {id, b, showFn, cb, viewed}
  var rid = 0;
  A.offer = function (b, ready, none) {
    if (!A.canReward()) return none();
    var me = R = { id: ++rid, b: b, showFn: null, cb: null, viewed: false, settled: false };
    var settle = function (ok) { if (me.settled) return; me.settled = true; clearTimeout(me.g); if (R === me) R = null;
      if (me.cb) { var cb = me.cb; me.cb = null; cb(ok); } else if (!me.showFn) none(); };
    me.g = setTimeout(function () { if (!me.showFn) { ev('ad_none', { k: 'reward', r: 'timeout', b: b }); settle(false); } }, 4000);
    me.settle = settle;
    ev('ad_req', { k: 'reward', b: b });
    try {
      window.adBreak({ type: 'reward', name: 'booster_' + b,
        beforeReward: function (showFn) { if (me.settled || R !== me) return; clearTimeout(me.g); me.showFn = showFn; ready(); },
        beforeAd: function () { pause(); ev('ad_show', { k: 'reward', b: b }); },
        afterAd: function () { resume(); clearTimeout(me.g); me.g = setTimeout(function () { me.settle(me.viewed); }, 1500); },
        adViewed: function () { me.viewed = true; mark(); ev('ad_rw', { k: 'reward', b: b }); },
        adDismissed: function () { me.viewed = false; ev('ad_skip', { k: 'reward', b: b }); },
        adBreakDone: function (p) { var s = p && p.breakStatus; if (!me.showFn && s !== 'viewed') ev('ad_none', { k: 'reward', r: s, b: b }); settle(me.viewed); } });
    } catch (e) { settle(false); }
  };
  A.show = function (cb) { var me = R; if (!me || !me.showFn || me.settled) return cb(false);
    me.cb = cb; me.g = setTimeout(function () { me.settle(me.viewed); }, 120e3); try { me.showFn(); } catch (e) { me.settle(false); } };
  A.decline = function () { var me = R; if (!me) return; R = null; me.settled = true; clearTimeout(me.g); };
})();
