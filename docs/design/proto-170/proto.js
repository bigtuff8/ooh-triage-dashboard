/* OOHDASH-170 design prototype, rev 3: bulk kitchen on/off, timetable- and time-of-day-aware.
   Mounted into the REAL captured OOH page (fixture-mode capture, styles.css inlined).
   Fictional site and ticket numbers. No network calls.
   Rev 2 (James, PR #227, 9 Dec 2026): D1 = B, D2 = A, D3 = A; a circuit that should be on and isn't → P1 in parallel.
   Rev 3 (James, 10 Dec 2026):
   - No fixed 30 min / 1 h / 2 h. The options depend on the time of the call against each circuit's timetable:
     before it's due on → on now and the timetable takes over; after it went off → until a clock time (01:00 latest).
   - More than an hour outside the timetable → the agent asks why, and the ticket asks the IoT team to contact the customer.
   - The agent can tick only the circuits the customer wants switched, without leaving the flow.
   - Lighthouse shows the state the customer is asking for (shows on, customer says off, or the reverse) → send it again
     anyway, and raise a P1 in parallel. No need to call back. */
(function () {
  'use strict';
  var TKT = '48213';
  var SITE = 'The Coach &amp; Horses';
  var HOUR = 60;                 // "say 1 hour": more than this outside the timetable → ask why, IoT team contacts the customer
  var NIGHT = 25 * 60;           // 01:00: nothing is turned on later than this (Sam S3, as heating)
  var WHY_AFTER_ALWAYS = true;   // after it's gone off, or keeping it on later: ask why every time (decision D)

  // times are minutes from midnight on the day of the call; 1440 and above is after midnight
  function t(h, m) { return h * 60 + (m || 0); }
  function hm(x) {
    var d = ((x % 1440) + 1440) % 1440;
    var s = ('0' + Math.floor(d / 60)).slice(-2) + ':' + ('0' + d % 60).slice(-2);
    return x >= 1440 + 420 ? s + ' tomorrow' : s;
  }
  function dur(m) {
    var h = Math.floor(m / 60), r = m % 60;
    if (h && r === 30) return h + '½ hours';
    return (h ? h + (h === 1 ? ' hour' : ' hours') : '') + (h && r ? ' ' : '') + (r ? r + ' minutes' : '');
  }

  // ---- scenarios ------------------------------------------------------------------------------
  // st:  on | off | offline                    (what Lighthouse reads now)
  // sch: on   = its timetable has it on now     (since, offAt; nextOn = next on after offAt)
  //      off  = its timetable has it off now    (lastOff, nextOn)
  //      none = no timetable, meant to be on all the time
  //      cant = the timetable can't be read
  //      hold = we turned it off from the dashboard earlier (until, offAt)
  // res: what the dispatch returns (ok | wait | fail)
  function D(n, st, sch, o) { o = o || {}; o.n = n; o.st = st; o.sch = sch; o.res = o.res || 'ok'; return o; }
  var TMRW11 = t(35), TMRW07 = t(31);
  var SCEN = {
    s1: { label: '1 · 16:20, just before opening: all off, all due on within the hour → P2', mode: 'allOff', now: t(16, 20), devs: function () { return [
      D('Fryer', 'off', 'off', { nextOn: t(17) }), D('Grill', 'off', 'off', { nextOn: t(17) }), D('Dishwasher', 'off', 'off', { nextOn: t(16, 30) }),
      D('Bain-marie', 'off', 'off', { nextOn: t(17) }), D('Glass washer', 'off', 'off', { nextOn: t(17, 15) })]; } },
    s2: { label: '2 · 13:00, hours before opening: all due on from 16:30 → ask why, IoT team to contact', mode: 'allOff', now: t(13), devs: function () { return [
      D('Fryer', 'off', 'off', { nextOn: t(17) }), D('Grill', 'off', 'off', { nextOn: t(17) }), D('Dishwasher', 'off', 'off', { nextOn: t(16, 30) }),
      D('Bain-marie', 'off', 'off', { nextOn: t(17) }), D('Glass washer', 'off', 'off', { nextOn: t(17, 30) })]; } },
    s3: { label: '3 · 23:20, after closing: went off at 23:00 → until what time, ask why', mode: 'allOff', now: t(23, 20), devs: function () { return [
      D('Fryer', 'off', 'off', { lastOff: t(23), nextOn: TMRW11 }), D('Grill', 'off', 'off', { lastOff: t(23), nextOn: TMRW11 }),
      D('Dishwasher', 'off', 'off', { lastOff: t(23), nextOn: TMRW07 }), D('Bain-marie', 'off', 'off', { lastOff: t(21), nextOn: TMRW11 }),
      D('Glass washer', 'off', 'off', { lastOff: t(23), nextOn: TMRW11 })]; } },
    s4: { label: '4 · 16:20, all off but all should be on → turn on + P1', mode: 'allOff', now: t(16, 20), devs: function () { return [
      D('Fryer', 'off', 'on', { since: t(16), offAt: t(23) }), D('Grill', 'off', 'on', { since: t(16), offAt: t(23) }), D('Dishwasher', 'off', 'none'),
      D('Bain-marie', 'off', 'on', { since: t(16), offAt: t(21) }), D('Glass washer', 'off', 'on', { since: t(16), offAt: t(23) })]; } },
    s5: { label: '5 · 16:20, split: some should be on, some due soon; 2 don\'t confirm → P1', mode: 'allOff', now: t(16, 20), devs: function () { return [
      D('Fryer', 'off', 'on', { since: t(16), offAt: t(23) }), D('Grill', 'off', 'on', { since: t(16), offAt: t(23) }), D('Dishwasher', 'off', 'none', { res: 'wait' }),
      D('Bain-marie', 'off', 'off', { nextOn: t(17) }), D('Glass washer', 'off', 'off', { nextOn: t(17, 15), res: 'fail' })]; } },
    s6: { label: '6 · 16:20, Lighthouse shows it on, customer says off → send again + P1', mode: 'allOff', now: t(16, 20), devs: function () { return [
      D('Fryer', 'on', 'on', { since: t(16), offAt: t(23) }), D('Grill', 'on', 'on', { since: t(16), offAt: t(23) }), D('Dishwasher', 'on', 'none'),
      D('Bain-marie', 'on', 'on', { since: t(16), offAt: t(21) }), D('Glass washer', 'on', 'on', { since: t(16), offAt: t(23) })]; } },
    s7: { label: '7 · 16:20, two not connecting, one of them should be on → P1 + panel', mode: 'allOff', now: t(16, 20), devs: function () { return [
      D('Fryer', 'offline', 'on', { since: t(16), offAt: t(23) }), D('Grill', 'offline', 'off', { nextOn: t(17) }), D('Dishwasher', 'off', 'off', { nextOn: t(16, 30) }),
      D('Bain-marie', 'off', 'off', { nextOn: t(17) }), D('Glass washer', 'off', 'off', { nextOn: t(17, 15) })]; } },
    s8: { label: '8 · 16:20, we turned it off from here earlier → back to normal, P2', mode: 'allOff', now: t(16, 20), devs: function () { return [
      D('Fryer', 'off', 'hold', { until: t(18), offAt: t(23) }), D('Grill', 'off', 'hold', { until: t(18), offAt: t(23) }), D('Dishwasher', 'off', 'hold', { until: t(18), offAt: t(23) }),
      D('Bain-marie', 'off', 'off', { nextOn: t(17) }), D('Glass washer', 'off', 'hold', { until: t(18), offAt: t(23) })]; } },
    s9: { label: '9 · 22:40, keep it on later: goes off at 23:00 (from Kitchen equipment)', mode: 'keep', tile: 'kitchen', now: t(22, 40), devs: function () { return [
      D('Fryer', 'on', 'on', { since: t(17), offAt: t(23), nextOn: TMRW11 }), D('Grill', 'on', 'on', { since: t(17), offAt: t(23), nextOn: TMRW11 }),
      D('Dishwasher', 'on', 'none'), D('Bain-marie', 'off', 'off', { lastOff: t(21), nextOn: TMRW11 }),
      D('Glass washer', 'on', 'on', { since: t(17), offAt: t(23), nextOn: TMRW11 })]; } },
    s10: { label: '10 · 20:30, turn some or all off. Tick the bain-marie (shows off, customer says on) to see the P1 (from Kitchen equipment)', mode: 'off', tile: 'kitchen', now: t(20, 30), devs: function () { return [
      D('Fryer', 'on', 'on', { since: t(17), offAt: t(23), nextOn: TMRW11 }), D('Grill', 'on', 'on', { since: t(17), offAt: t(23), nextOn: TMRW11 }),
      D('Dishwasher', 'on', 'none'), D('Bain-marie', 'off', 'off', { lastOff: t(20), nextOn: TMRW11 }),
      D('Glass washer', 'on', 'on', { since: t(17), offAt: t(23), nextOn: TMRW11 })]; } }
  };

  var S = null; // live state

  // ---- helpers (same markup as public/js/flows.js) -------------------------------------------
  function dyn(v) { return '<span class="dyn">' + v + '</span>'; }
  function sayBox(html, ask) {
    return '<div class="say"><span class="say-label">🗣 Say to the customer</span>' + (html || '') +
      (ask ? '<div class="say-ask"><b>Ask the customer:</b> ' + ask + '</div>' : '') + '</div>';
  }
  function infoBox(html) { return html ? '<div class="gtk"><span class="gtk-label">ℹ For you (background, not to read out)</span>' + html + '</div>' : ''; }
  function answers(btns) { return '<div class="answers"><div class="ans-label">👤 Customer\'s answer</div><div class="chips">' + btns + '</div></div>'; }
  function chip(label, act) { return '<button class="chip ans" onclick="P170.go(\'' + act + '\')">' + label + '</button>'; }
  function warnBox(t) { return '<div class="warnbox"><b>Before you press:</b> ' + t + '</div>'; }
  function p1WarnBox() { return '<div class="p1warn"><div class="p1warn-head">🚨 This raises a P1</div><div class="p1warn-body">It sends a text message to the on-call agent straight away.</div></div>'; }
  function p1Reason(text) {
    return '<div class="formrow" style="margin-top:10px"><label>Why is this urgent? (required, goes on the P1 ticket)</label>' +
      '<textarea style="width:100%;min-height:60px;border:1px solid var(--border);border-radius:6px;padding:8px">' + (text || '') + '</textarea>' +
      (text ? '<div class="small">Filled in by the dashboard from what it can see. Add anything the customer told you.</div>' : '') + '</div>';
  }
  function tkt(id) { return '<a href="#" onclick="return false">#' + id + '</a>'; }
  function afterCard(head, ticketId, lineHtml, scriptHtml, extra) {
    var badge = ticketId ? '<span class="tktbadge">Ticket ' + tkt(ticketId) + '</span>' : '';
    return (scriptHtml ? sayBox(scriptHtml) : '') +
      '<div class="outcome after"><div class="after-head"><span class="after-kicker">What happened</span>✔ ' + head + badge + '</div><div class="after-body">' + (lineHtml || '') + (extra || '') + '</div></div>';
  }
  function list(a) {
    if (a.length <= 1) return a.join('');
    return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  }
  function lc(n) { return n.toLowerCase(); }
  function names(a) { return list(a.map(function (d) { return dyn(lc(d.n)); })); }
  function plain(a) { return list(a.map(function (d) { return d.n; })); }
  function one(a) { return a.length === 1; }
  function isAre(a) { return one(a) ? 'is' : 'are'; }
  function isntArent(a) { return one(a) ? 'isn\'t' : 'aren\'t'; }
  function itThem(a) { return one(a) ? 'it' : 'them'; }
  function itThey(a) { return one(a) ? 'it' : 'they'; }
  function itsTheyre(a) { return one(a) ? 'it\'s' : 'they\'re'; }
  function itsTheir(a) { return one(a) ? 'its' : 'their'; }
  function s(a) { return one(a) ? 's' : ''; }
  function known(t, k, tag) { if (!S.known.some(function (x) { return x.t === t; })) S.known.push({ t: t, k: k, tag: tag }); }
  function knownHtml() {
    if (!S.known.length) return '';
    return '<div class="known"><div class="known-title">What we know so far</div><ul>' + S.known.map(function (d) {
      return '<li class="stepdone"><span class="kicon">' + (d.k === 'c' ? '👤' : '🔎') + '</span><span>' + d.t + '</span></li>'; }).join('') + '</ul></div>';
  }
  function maxOf(a) { return Math.max.apply(null, a); }
  function minOf(a) { return Math.min.apply(null, a); }
  function fromTo(times) { // "at 17:00" or "between 16:30 and 17:15"
    var u = times.slice().sort(function (a, b) { return a - b; });
    if (u[0] === u[u.length - 1]) return 'at ' + dyn(hm(u[0]));
    var a = hm(u[0]), b = hm(u[u.length - 1]);
    if (/ tomorrow$/.test(a) && / tomorrow$/.test(b)) return 'between ' + dyn(a.replace(' tomorrow', '')) + ' and ' + dyn(b.replace(' tomorrow', '')) + ' tomorrow';
    return 'between ' + dyn(a) + ' and ' + dyn(b);
  }

  // ---- what each circuit means for this call ---------------------------------------------------
  function sbo(d) { return d.sch === 'on' || d.sch === 'none'; }              // its timetable says it should be on now
  function phase(d) { return d.nextOn < NIGHT ? 'before' : 'after'; }        // still due on today, or finished for the day
  function role(d) {
    if (d.st === 'offline') return 'offline';
    if (S.mode === 'off') return d.st === 'off' ? 'mismatch' : 'switch';
    if (S.mode === 'keep') {
      if (d.sch === 'none' && d.st === 'on') return 'always';
      if (d.st === 'on' && d.sch === 'on') return 'ending';
    }
    if (S.mode === 'allOff' && d.st === 'on') return 'mismatch';             // the customer says it's off
    if (sbo(d)) return 'gap';
    if (d.sch === 'hold') return 'hold';
    if (d.sch === 'cant') return 'cant';
    return phase(d);
  }
  function tg(d) { // which timing rule a turn-on follows
    var r = role(d);
    if (r === 'gap' || r === 'hold') return r === 'gap' ? 'tt' : 'hold';
    if (r === 'mismatch') return sbo(d) ? 'tt' : phase(d);
    return r;
  }
  function canTick(d) { var r = role(d); return r !== 'offline' && r !== 'always'; }
  function sel(d) { return !!S.sel[d.n]; }
  function ticked() { return S.devs.filter(function (d) { return sel(d) && canTick(d); }); }
  function defaultSel() {
    S.sel = {};
    S.devs.forEach(function (d) {
      var r = role(d);
      S.sel[d.n] = S.mode === 'allOff' ? canTick(d) : S.mode === 'keep' ? r === 'ending' : r === 'switch';
    });
  }

  // P1: risk yes, or any circuit that should be on and isn't (the customer says it's all off), or
  // Lighthouse already shows the state the customer is asking for.
  function gapDevs() { return S.mode === 'allOff' ? S.devs.filter(function (d) { return sbo(d) && d.st !== 'on'; }) : []; }
  function misDevs() { return S.devs.filter(function (d) { return role(d) === 'mismatch' && (S.mode === 'allOff' || sel(d)); }); }
  function isP1() { return (S.mode === 'allOff' && !!S.risk) || gapDevs().length > 0 || misDevs().length > 0; }
  function p1Why() {
    var g = gapDevs(), m = misDevs(), parts = [], out = '';
    var due = g.filter(function (d) { return d.sch === 'on'; }), none = g.filter(function (d) { return d.sch === 'none'; });
    if (due.length) parts.push(plain(due) + ' should be on by ' + itsTheir(due) + ' timetable (since ' + hm(due[0].since) + ')');
    if (none.length) parts.push(plain(none) + ' ' + (one(none) ? 'has' : 'have') + ' no timetable and should be on all the time');
    if (parts.length) out = parts.join('; ') + ', but the customer says ' + (one(g) ? 'it is' : 'they are') + ' off.';
    if (m.length) {
      out += (out ? ' ' : '') + (S.mode === 'off'
        ? 'Lighthouse shows ' + plain(m) + ' off, but the customer says ' + (one(m) ? 'it is' : 'they are') + ' still on. The instruction to turn off was sent again.'
        : 'Lighthouse shows ' + plain(m) + ' on' + (m.every(sbo) ? ', as ' + itsTheir(m) + ' timetable says,' : '') + ' but the customer says ' + (one(m) ? 'it is' : 'they are') + ' off. The instruction to turn on was sent again.');
    }
    if (S.risk) out += (out ? ' ' : '') + 'The customer says there is an immediate risk to trade or health and safety.';
    return out;
  }

  // ---- timing: when does each turn-on end, and how far outside the timetable is that? ----------
  function endFor(d) {
    var g = tg(d);
    if (g === 'before') return (S.end === 'bridge' || S.end === undefined) ? d.nextOn : Math.min(S.end, d.nextOn);
    if (g === 'after' || g === 'cant' || g === 'ending') return S.end;
    return null;                                                                // follows its timetable
  }
  function devFor(d) {                                                          // minutes outside its timetable
    var e = endFor(d);
    if (e == null || e === 'bridge') return 0;
    return tg(d) === 'ending' ? e - d.offAt : e - S.now;
  }
  function devFor2(d, end) { var keep = S.end; S.end = end; var v = devFor(d); S.end = keep; return v; }
  function maxDev() { var a = ticked().map(devFor); return a.length ? maxOf(a) : 0; }
  function lateDevs() { return ticked().filter(function (d) { var g = tg(d); return g === 'after' || g === 'ending'; }); }
  function earlyDevs() { return ticked().filter(function (d) { return tg(d) === 'before'; }); }
  function needEnd() { return ticked().some(function (d) { var g = tg(d); return g === 'after' || g === 'cant' || g === 'ending'; }); }
  function askWhy() { return maxDev() > HOUR || (WHY_AFTER_ALWAYS && lateDevs().length > 0); }
  function flagged() { return maxDev() > HOUR; }
  function slots(from, cap, step, n) {
    var out = [], x = Math.ceil((from + 15) / 30) * 30;
    while (x <= cap && out.length < n) { out.push(x); x += step; }
    return out;
  }
  function endChips() {
    var end = ticked().filter(function (d) { return tg(d) === 'ending'; });
    var base = end.length ? maxOf(end.map(function (d) { return d.offAt; })) : S.now;
    return slots(base, NIGHT, 30, 4);
  }
  function partChips() { return slots(S.now, minOf(earlyDevs().map(function (d) { return d.nextOn; })) - 1, 60, 3); }

  // ---- the equipment list, with a tick per circuit --------------------------------------------
  function why(d) {
    var r = role(d);
    var w;
    if (d.st === 'on') {
      w = d.sch === 'none' ? 'it has no timetable, so it stays on' : d.sch === 'on' ? 'its timetable has it on until ' + dyn(hm(d.offAt)) : 'it\'s on, although its timetable has it off';
    } else {
      w = {
        on: 'it should have come on at ' + dyn(hm(d.since)),
        none: 'it has no timetable, so it\'s meant to be on all the time',
        off: d.nextOn < NIGHT ? 'its timetable turns it on at ' + dyn(hm(d.nextOn)) : (d.lastOff ? 'its timetable turned it off at ' + dyn(hm(d.lastOff)) + '; next on at ' + dyn(hm(d.nextOn)) : 'next on at ' + dyn(hm(d.nextOn))),
        cant: 'its timetable can\'t be read right now',
        hold: 'we turned it off from here earlier, until ' + dyn(hm(d.until))
      }[d.sch];
    }
    if (d.st === 'offline') w = 'not connecting to us, so we can\'t switch it; ' + w;
    if (r === 'mismatch' && (S.mode === 'allOff' || sel(d))) w = '<b style="color:#B91C1C">The customer says it\'s ' + (S.mode === 'off' ? 'on' : 'off') + '.</b> ' + w.charAt(0).toUpperCase() + w.slice(1);
    return w;
  }
  function stateTag(d) {
    if (d.st === 'on') return '<span class="tag green">On</span>';
    if (d.st === 'off') return '<span class="tag amber">Off</span>';
    return '<span class="tag grey">Not connecting</span>';
  }
  function expTag(d) {
    if (d.sch === 'none') return S.mode === 'allOff' && d.st !== 'on' ? '<span class="tag red">Should be on</span>' : '<span class="tag green">No timetable</span>';
    if (d.sch === 'on') {
      if (S.mode === 'allOff') return d.st === 'on' ? '<span class="tag green">Should be on</span>' : '<span class="tag red">Should be on</span>';
      return '<span class="tag green">On until ' + hm(d.offAt) + '</span>';
    }
    if (d.sch === 'off') return d.nextOn < NIGHT ? '<span class="tag grey">Due on at ' + hm(d.nextOn) + '</span>' : '<span class="tag grey">Finished for the day</span>';
    if (d.sch === 'hold') return '<span class="tag violet">Off from here</span>';
    return '<span class="tag amber">Can\'t tell</span>';
  }
  function stateList(editable) {
    var row = 'display:grid;grid-template-columns:24px 110px 105px 140px 1fr;gap:8px;align-items:center;padding:4px 0;border-top:1px solid #F1F5F9;font-size:13.5px';
    var hint = !editable ? '' : S.mode === 'off'
      ? 'Tick what the customer wants turned off. If they say something is still on that shows off here, tick that too.'
      : S.mode === 'keep' ? 'Tick what the customer wants kept on.' : 'Untick anything the customer doesn\'t need on.';
    return '<div class="p170-list"><div class="p170-list-h">What Lighthouse can see at ' + SITE + ' right now</div>' +
      (hint ? '<div class="small" style="margin:0 0 4px">☑ ' + hint + '</div>' : '') +
      '<div style="' + row + ';border-top:none;font-size:12px;color:var(--text-secondary)"><span></span><span>Equipment</span><span>Now</span><span>Timetable</span><span>Why</span></div>' +
      S.devs.map(function (d) {
        var box = canTick(d)
          ? '<input type="checkbox" ' + (sel(d) ? 'checked ' : '') + (editable ? '' : 'disabled ') + 'onclick="P170.tick(\'' + d.n + '\')" aria-label="Switch ' + d.n + '">'
          : '<input type="checkbox" disabled title="' + (role(d) === 'always' ? 'It stays on anyway' : 'Not connecting, so it can\'t be switched from here') + '">';
        return '<div style="' + row + '"><span>' + box + '</span><span>' + dyn(d.n) + '</span>' + stateTag(d) + expTag(d) + '<span class="p170-why">' + why(d) + '</span></div>'; }).join('') +
      '<div class="small" style="margin-top:6px">Checked at ' + dyn(hm(S.now)) + ' from this site\'s equipment list and each circuit\'s timetable.</div></div>';
  }

  // ---- render ---------------------------------------------------------------------------------
  function flowPanel(icon, title, body) {
    return '<div class="flowpanel" data-testid="flow-panel"><div class="flowhead"><span style="font-size:18px">' + icon + '</span><b>' + title + '</b>' +
      '<span class="small" style="margin-left:6px">guided flow</span><button class="btn link" style="margin-left:auto" onclick="P170.home()">Cancel issue</button></div>' +
      '<div class="flowbody">' + knownHtml() + body + notesBox() + '</div>' +
      '<div class="flowfoot"><span>You: <b>Alex Morgan</b></span><span style="margin-left:auto">Everything on this call is saved to the IoT Support Dashboard automatically</span></div></div>';
  }
  function notesBox() {
    if (S.step === 'done') return '';
    return '<div class="notesbox" style="margin-top:14px;border:1px solid var(--border);border-left:3px solid #A5B4FC;border-radius:8px;padding:10px 14px;background:var(--surface-variant)">' +
      '<div class="small" style="font-weight:600;margin-bottom:6px">📝 Anything the customer told you that isn\'t captured above, e.g. engineer due at 7am</div>' +
      '<textarea style="width:100%;min-height:54px;border:1px solid var(--border);border-radius:6px;padding:8px" placeholder="Anything the customer told you that isn\'t captured above"></textarea></div>';
  }
  function mount(html) {
    var tilesCard = document.getElementById('p170-tilescard');
    var slot = document.getElementById('p170-slot');
    if (!html) { tilesCard.style.display = ''; slot.innerHTML = ''; return; }
    tilesCard.style.display = 'none';
    slot.innerHTML = html;
  }
  function render() {
    if (!S) { mount(null); return; }
    var body = S.mode ? flow() : kitchenPicker();
    var head = S.tile === 'kitchen' ? ['🍳', 'Kitchen equipment'] : ['🔌', 'My kitchen equipment is all off'];
    mount(flowPanel(head[0], head[1], body));
  }

  // ---- Kitchen equipment tile: the picker, with the two NEW answers ---------------------------
  function kitchenPicker() {
    return sayBox('', 'which piece of kitchen equipment is the problem?') +
      '<div class="fromlist">📋 <b>From this site\'s equipment list.</b> These are the kitchen circuits Lighthouse controls here; the names come from this site, not a fixed list.</div>' +
      answers(S.devs.map(function (d) { return '<button class="chip ans">' + d.n + '</button>'; }).join('') +
        '<button class="chip ans">Several / all of it</button>' +
        chip('<span class="p170-new">NEW</span> They want it kept on later', 'kmode:keep') +
        chip('<span class="p170-new">NEW</span> They want some or all of it turned off', 'kmode:off') +
        '<button class="chip ans">Something not on this list</button>');
  }

  // ---- the flow (all three entries share it) --------------------------------------------------
  function flow() {
    // Step 1, "all off" only: the risk question, before any equipment detail (live OOHDASH-159 wording)
    if (S.mode === 'allOff' && S.risk === undefined) {
      return infoBox('<p>Trade means the site cannot serve customers or cannot open. Health and safety means anything that could hurt someone.</p>' +
        '<p>Yes raises a P1 straight away, and you can still turn the equipment on while you\'re on the call. The dashboard also raises a P1 by itself if any circuit should already be on, or if Lighthouse shows it on.</p>') +
        sayBox('', 'Is there an immediate risk to trade or to anyone\'s health and safety?') +
        answers(chip('Yes', 'risk:1') + chip('No', 'risk:0'));
    }
    if (!S._checked) { checkedLines(); S._checked = 1; }
    if (S.step === undefined) return planStep();
    if (S.step === 'part') return partStep();
    if (S.step === 'why') return whyStep();
    if (S.step === 'noon') return noOnOutcome();
    if (S.step === 'confirm') return confirmCard();
    if (S.step === 'sending' || S.step === 'sent') return resultCard();
    if (S.step === 'check') return checkStep();
    if (S.step === 'panel') return panelPath(S.notOn);
    if (S.step === 'p1') return p1Raise(S.p1Extra);
    if (S.step === 'done') return S.doneHtml;
    return '';
  }

  function checkedLines() {
    var by = function (f) { return S.devs.filter(f); };
    var nm = function (a) { return list(a.map(function (d) { return dyn(d.n); })); };
    if (S.mode === 'allOff') {
      var g = by(function (d) { return sbo(d) && d.st !== 'on'; });
      if (g.length) known(nm(g) + ' should be on by ' + itsTheir(g) + ' timetable but ' + isntArent(g), 'k');
      var b = by(function (d) { return d.st === 'off' && d.sch === 'off' && phase(d) === 'before'; });
      if (b.length) known(nm(b) + ' ' + isAre(b) + ' off and due on later today, ' + fromTo(b.map(function (d) { return d.nextOn; })), 'k');
      var a = by(function (d) { return d.st === 'off' && d.sch === 'off' && phase(d) === 'after'; });
      if (a.length) known(nm(a) + ' went off for the day, as ' + itsTheir(a) + ' timetable says, and ' + isAre(a) + ' next due on ' + fromTo(a.map(function (d) { return d.nextOn; })), 'k');
      var h = by(function (d) { return d.st === 'off' && d.sch === 'hold'; });
      if (h.length) known(nm(h) + ' ' + isAre(h) + ' off because we turned ' + itThem(h) + ' off from here earlier', 'k');
      var on = by(function (d) { return d.st === 'on'; });
      if (on.length) known(nm(on) + ' ' + (one(on) ? 'shows' : 'show') + ' on at our end, but the customer says ' + itsTheyre(on) + ' off', 'k');
    } else {
      known(S.mode === 'keep' ? 'The customer wants kitchen equipment kept on later than its timetable' : 'The customer wants kitchen equipment turned off', 'c');
      if (S.mode === 'keep') {
        var e = by(function (d) { return role(d) === 'ending'; });
        if (e.length) known(nm(e) + ' ' + (one(e) ? 'goes' : 'go') + ' off ' + fromTo(e.map(function (d) { return d.offAt; })) + ' on ' + itsTheir(e) + ' timetable', 'k');
      }
    }
    var off = by(function (d) { return d.st === 'offline'; });
    if (off.length) known(nm(off) + ' ' + isntArent(off) + ' connecting to us', 'k');
  }

  // The plan: what Lighthouse can see, the script for this mix of circuits, and one question
  function planStep() {
    var T = ticked(), byR = function (r) { return T.filter(function (d) { return role(d) === r; }); };
    var offline = S.devs.filter(function (d) { return d.st === 'offline'; });
    var gap = gapDevs(), mis = misDevs();
    var gapOn = byR('gap'), misT = byR('mismatch'), held = byR('hold'), cant = byR('cant');
    var early = T.filter(function (d) { return role(d) === 'before'; }), late = T.filter(function (d) { return role(d) === 'after'; });
    var ending = byR('ending'), sw = byR('switch');
    var p = [], info = [];

    if (S.mode === 'off') {
      if (sw.length) p.push('I can turn your ' + names(sw) + ' off from here. ' + (one(sw) ? 'It comes back on by itself when it\'s next due on its timetable, so it\'s' : 'Each one comes back on by itself when it\'s next due on its timetable, so they\'re') + ' ready for your next service.');
      if (misT.length) p.push('From here, your ' + names(misT) + ' already ' + (one(misT) ? 'shows' : 'show') + ' as off. I\'ll send the instruction again, but as you\'re telling me ' + itsTheyre(misT) + ' still on, I\'m also raising it as urgent with our team, so they can check it. You don\'t need to call us back; they\'ll pick it up as soon as they can.');
    } else {
      if (gap.length) {
        var due = gap.filter(function (d) { return d.sch === 'on'; }), none = gap.filter(function (d) { return d.sch === 'none'; }), bits = [];
        if (due.length) bits.push('your ' + names(due) + ' should already be on: the timetable turned ' + itThem(due) + ' on at ' + dyn(hm(due[0].since)));
        if (none.length) bits.push('your ' + names(none) + ' ' + isAre(none) + ' meant to be on all the time');
        p.push('I can see ' + bits.join(', and ') + '. As ' + itThey(gap) + ' ' + isntArent(gap) + ' on, there may be a fault with that equipment.');
      }
      if (mis.length) p.push('From here, your ' + names(mis) + ' already ' + (one(mis) ? 'shows' : 'show') + ' as on' + (mis.every(sbo) ? ', as ' + itsTheir(mis) + ' timetable says' : '') + '. As you\'re telling me ' + itsTheyre(mis) + ' off, something isn\'t right.');
      if (gap.length || mis.length) {
        var acts = [];
        if (gapOn.length) acts.push('turning ' + (gapOn.length === gap.length && !misT.length ? itThem(gapOn) : 'your ' + names(gapOn)) + ' on');
        if (misT.length) acts.push('sending the instruction to ' + (misT.length === mis.length && !gapOn.length ? itThem(misT) : 'your ' + names(misT)) + ' again');
        p.push((acts.length ? 'I\'d like to try ' + acts.join(', and ') + ' from here now. At the same time, I\'m' : 'I\'m') + ' raising it as urgent with our team, so they can check the equipment. You don\'t need to call us back; they\'ll pick it up as soon as they can.');
      } else if (S.risk) {
        p.push('As there\'s an immediate risk to trade or to anyone\'s health and safety, I\'m raising this as urgent with our team as well.');
      }
      if (held.length) p.push('We turned your ' + names(held) + ' off from here earlier, until ' + dyn(hm(held[0].until)) + '. I can put ' + itThem(held) + ' back to normal now, so ' + itThey(held) + ' follow' + s(held) + ' the timetable again.');
      if (early.length) {
        var whole = early.length === S.devs.length;
        var E = whole ? [early[0]] : early;   // "it" for the whole kitchen
        var lead = whole ? 'Your kitchen equipment is off because it isn\'t due on yet. '
          : 'Your ' + names(early) + ' ' + isntArent(early) + ' due on yet, so it\'s normal that ' + itsTheyre(early) + ' off. ';
        lead += 'The timetable turns ' + itThem(E) + ' on ' + fromTo(early.map(function (d) { return d.nextOn; })) + '. I can turn ' + itThem(E) + ' on now, and ' + itThey(E) + '\'ll stay on into the timetable, so there\'s no gap.';
        p.push(lead);
      }
      var L = late.length === S.devs.length ? [late[0]] : late;   // "it" for the whole kitchen
      if (late.length) p.push((L.length === 1 && late.length > 1 ? 'Your kitchen equipment' : 'Your ' + names(late)) + ' went off ' + fromTo(late.map(function (d) { return d.lastOff; })) + ', as ' + itsTheir(L) + ' timetable says, and ' + isAre(L) + ' next due on ' + fromTo(late.map(function (d) { return d.nextOn; })) + '. I can turn ' + itThem(L) + ' back on from here until a time you choose, up to ' + dyn(hm(NIGHT)) + '.');
      if (ending.length) p.push('Your ' + names(ending) + ' ' + (one(ending) ? 'goes' : 'go') + ' off ' + fromTo(ending.map(function (d) { return d.offAt; })) + ' on ' + itsTheir(ending) + ' timetable. I can keep ' + itThem(ending) + ' on later from here, up to ' + dyn(hm(NIGHT)) + '.');
      if (cant.length) p.push('I can\'t read the timetable for your ' + names(cant) + ' right now, so I\'ll turn ' + itThem(cant) + ' on until a time you choose.');
      if (S.mode === 'allOff' && offline.length) p.push('Your ' + names(offline) + ' ' + isntArent(offline) + ' connecting to us, so I can\'t switch ' + itThem(offline) + ' from here. I\'ll talk you through ' + itThem(offline) + ' after, on the PowerPause panel.');
    }

    // For you
    if (isP1()) {
      var whyP1 = [];
      if (gap.length) whyP1.push(list(gap.map(function (d) { return dyn(d.n); })) + ' should be on by ' + itsTheir(gap) + ' timetable');
      if (mis.length) whyP1.push('Lighthouse shows ' + list(mis.map(function (d) { return dyn(d.n); })) + ' ' + (S.mode === 'off' ? 'off' : 'on') + ', but the customer says ' + itsTheyre(mis) + ' ' + (S.mode === 'off' ? 'on' : 'off'));
      if (S.risk) whyP1.push('the customer said there is an immediate risk to trade or health and safety');
      info.push('<p><b>This will be a P1</b>, because ' + whyP1.join('; and ') + '. The P1 is raised when you press the button, at the same time as the switch.</p>');
    } else if (S.mode === 'allOff') {
      var why2 = held.length ? 'Nothing points to a fault: what\'s off is either off because we turned it off from here, or not due on yet.' : late.length ? 'Nothing here should be on at the moment, so it\'s the low-risk case.' : 'Nothing here should be on yet, so it\'s the low-risk case.';
      info.push('<p><b>This is a P2.</b> ' + why2 + ' The IoT team is told on a ticket, the same as turning on one piece of equipment.</p>');
    } else {
      info.push('<p><b>This is a P2.</b> The IoT team is told on a ticket, the same as for one piece of equipment.</p>');
    }
    if (misT.length) info.push('<p>Lighthouse already shows ' + (one(misT) ? 'this' : 'these') + ' as ' + (S.mode === 'off' ? 'off' : 'on') + ', but you can still send the instruction again. After it\'s sent, you\'ll check with the customer.</p>');
    if (gapOn.length) info.push('<p>Circuits that should already be on are turned on and then follow their timetable, so there\'s no time to choose for them.</p>');
    if (early.length) info.push('<p>Turning on early carries straight on into the timetable, so there\'s no gap. Here that\'s up to ' + dyn(dur(maxOf(early.map(function (d) { return d.nextOn - S.now; })))) + ' early. If it\'s more than an hour, you\'ll ask the customer why, and the ticket asks the IoT team to contact them about changing their timetable.</p>');
    if (late.length || ending.length) info.push('<p>Pick the time the customer needs it until. Nothing goes on later than ' + dyn(hm(NIGHT)) + '. You\'ll ask why they need it outside their timetable; if it\'s more than an hour, the ticket asks the IoT team to contact them about changing their timetable.</p>');
    if (S.mode === 'off') info.push('<p>Off never runs past each circuit\'s next timetable "on" time, so the next service isn\'t affected. Nothing in the timetable is changed.</p>');

    // the one question, and the answers that fit this time of day
    var ask = null, chips = '', btn = '';
    var noOn = S.mode === 'keep' ? chip('They don\'t need it kept on', 'noon') : S.mode === 'allOff' ? chip('They don\'t want it on', 'noon') : '';
    if (!T.length) {
      if (S.mode === 'allOff' && isP1()) btn = '<div class="outbtns"><button class="btn danger" onclick="P170.go(\'p1only\')">Raise P1 only</button></div>';
      else if (S.mode === 'allOff' && offline.length) btn = '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'topanel\')">Talk them through the panel button</button></div>';
      else { btn = '<div class="small" style="margin-top:6px">Tick at least one circuit to switch.</div>'; chips = noOn; }
    } else if (S.mode === 'off') {
      var allSw = !misT.length && sw.length === S.devs.filter(function (d) { return role(d) === 'switch'; }).length;
      ask = 'until when do you need ' + (allSw ? 'it all' : 'the ' + names(T)) + ' off?';
      var nxt = minOf(T.map(function (d) { return d.sch === 'none' ? TMRW07 : d.nextOn; }));
      chips = chip('Until it\'s next due on', 'end:next') + slots(S.now, nxt - 1, 60, 2).map(function (x) { return chip('Until ' + hm(x), 'end:' + x); }).join('');
    } else if (needEnd()) {
      var ec = endChips();
      if (!ec.length) {
        info.push('<p>It\'s too late to turn anything on from here tonight. Talk them through the panel button.</p>');
        btn = '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'topanel\')">Talk them through the panel button</button></div>';
      } else {
        ask = S.mode === 'keep' ? 'until what time do you need ' + itThem(T) + ' kept on?' : 'until what time do you need ' + (late.length === T.length ? itThem(T) : 'the ' + names(late)) + ' on?';
        chips = ec.map(function (x) { return chip('Until ' + hm(x), 'end:' + x); }).join('') + noOn;
      }
    } else if (early.length) {
      var gapMax = maxOf(early.map(function (d) { return d.nextOn - S.now; }));
      if (gapMax > HOUR && partChips().length) {
        ask = 'do you need ' + itThem(early) + ' on from now until ' + itsTheyre(early) + ' due on, or only for part of that time?';
        chips = chip('From now until it\'s due on', 'end:bridge') + chip('Only for part of that time', 'part') + noOn;
      } else {
        ask = 'is it OK if I turn ' + itThem(T) + ' on now?';
        chips = chip('Yes, turn ' + itThem(T) + ' on now', 'end:bridge') + noOn;
      }
    } else {
      var resend = misT.length && !gapOn.length && !held.length;
      ask = resend ? 'is it OK if I send the instruction again now?' : 'is it OK if I turn ' + itThem(T) + ' on now?';
      chips = chip(resend ? 'Yes, send it again' : 'Yes, turn ' + itThem(T) + ' on', 'yes') + noOn;
    }
    var sayHtml = p.map(function (x) { return '<p>' + x + '</p>'; }).join('');
    return stateList(true) + (sayHtml || ask ? sayBox(sayHtml, ask) : '') + infoBox(info.join('')) + (chips ? answers(chips) : '') + btn;
  }

  // "Only for part of that time": clock times before the timetable takes over
  function partStep() {
    var e = earlyDevs();
    return sayBox('', 'until what time do you need ' + itThem(e) + ' on?') +
      infoBox('The timetable turns ' + itThem(e) + ' on ' + fromTo(e.map(function (d) { return d.nextOn; })) + '. Pick when the customer needs ' + itThem(e) + ' until; ' + itThey(e) + ' go' + (one(e) ? 'es' : '') + ' off then, and the timetable turns ' + itThem(e) + ' on as normal.') +
      answers(partChips().map(function (x) { return chip('Until ' + hm(x), 'end:' + x); }).join('') + chip('Back', 'back'));
  }

  // More than an hour outside the timetable (or any time after it went off): why, and is it regular?
  function whyStep() {
    var late = lateDevs().length > 0, keep = S.mode === 'keep', md = maxDev();
    if (S.why === undefined) {
      var q = late ? (keep ? 'Can I ask why you need it on later than normal tonight?' : 'Can I ask why you need it back on after your normal closing time?')
        : (S.end === 'bridge' ? 'That\'s ' + dyn(dur(md)) + ' before your timetable would turn it on.' : 'That\'s ' + dyn(dur(md)) + ' outside your normal timetable.') + ' Can I ask why you need it on early?';
      var reasons = late ? [['Staying open later than usual', 'later'], ['A private event or function', 'event'], ['Cleaning down', 'clean'], ['Something else', 'other']]
        : [['Opening earlier than usual', 'earlier'], ['A private event or function', 'event'], ['Prep or a delivery', 'prep'], ['Something else', 'other']];
      return sayBox('<p>' + q + '</p>', null) +
        infoBox(flagged()
          ? 'It\'ll be on ' + dyn(dur(md)) + ' outside its timetable, which is over an hour. The reason goes on the ticket, and the ticket asks the IoT team to contact the customer about changing their timetable.'
          : 'It\'ll be on ' + dyn(dur(md)) + ' outside its timetable. The reason goes on the ticket, so the IoT team can see why. No contact is needed for an hour or less.') +
        '<div class="formrow"><label>The customer\'s words (optional, goes on the ticket)</label><input placeholder="e.g. 40th birthday party, food served until 12"></div>' +
        answers(reasons.map(function (r) { return chip(r[0], 'why:' + r[1]); }).join(''));
    }
    return sayBox('<p>Thanks.</p>', 'is this just for today, or will you need it like this regularly?') +
      infoBox('If it\'s regular, the timetable is probably wrong for how the site uses the kitchen. This goes on the ticket too.') +
      answers(chip('Just today', 'reg:once') + chip('Regularly', 'reg:regular') + chip('Not sure yet', 'reg:unsure'));
  }
  var WHY = { later: 'Staying open later than usual', event: 'A private event or function', clean: 'Cleaning down', other: 'Something else (see the customer\'s words)',
    earlier: 'Opening earlier than usual', prep: 'Prep or a delivery' };
  var REG = { once: 'just today', regular: 'regularly', unsure: 'not sure yet' };

  function contactNote() { // what the ticket asks the IoT team, when it's over an hour outside the timetable
    if (!S.why) return '';
    var md = maxDev(), late = lateDevs().length > 0;
    var span = late
      ? 'on until ' + hm(S.end) + ', ' + dur(md) + ' after ' + (S.mode === 'keep' ? 'the timetable turns it off' : 'it went off')
      : S.end === 'bridge' ? 'on from ' + hm(S.now) + ', ' + dur(md) + ' before the timetable turns it on' : 'on from ' + hm(S.now) + ' until ' + hm(S.end) + ', ' + dur(md) + ' outside the timetable';
    var head = flagged() ? '📞 <b>On the ticket for the IoT team: please contact the customer to talk about changing their timetable.</b>' : '📋 <b>On the ticket for the IoT team:</b> under an hour outside the timetable, no contact needed.';
    return '<div class="small" style="margin-top:8px;padding:8px 10px;border:1px solid #C7D2FE;border-radius:6px;background:#EEF2FF">' + head +
      '<br>Needed ' + span + '. Reason: ' + WHY[S.why] + '. Needed like this: ' + REG[S.reg] + '.</div>';
  }

  function untilTxt(d, done) {
    var r = role(d), g = tg(d);
    var again = done ? 'instruction sent again' : 'send the instruction again';
    if (S.mode === 'off') return (r === 'mismatch' ? again + ' (Lighthouse already showed it off); ' : '') + 'off until ' + dyn(hm(offEnd(d)));
    var pre = r === 'mismatch' ? again + ' (Lighthouse already showed it on); ' : '';
    if (g === 'tt') return pre + (d.sch === 'none' ? 'on (it has no timetable, so it stays on)' : 'on, then follows its timetable (off at ' + dyn(hm(d.offAt)) + ')');
    if (g === 'hold') return 'back to normal, so on until ' + dyn(hm(d.offAt)) + ' as its timetable says';
    if (g === 'before') { var e = endFor(d); return pre + (e >= d.nextOn ? 'on now, then its timetable keeps it on from ' + dyn(hm(d.nextOn)) : 'on until ' + dyn(hm(e)) + ', then off until its timetable turns it on at ' + dyn(hm(d.nextOn))); }
    if (g === 'ending') return 'kept on until ' + dyn(hm(S.end)) + ' (its timetable would turn it off at ' + dyn(hm(d.offAt)) + ')';
    return pre + 'on until ' + dyn(hm(S.end));
  }
  function offEnd(d) { var nx = d.sch === 'none' ? TMRW07 : d.nextOn; return S.end === 'next' ? nx : Math.min(S.end, nx); }
  function dirWord() { return S.mode === 'off' ? 'off' : 'on'; }
  function verb(n) {
    var plural = n > 1 ? 's' : '';
    return S.mode === 'off' ? 'Turn off ' + n + ' circuit' + plural : S.mode === 'keep' ? 'Keep ' + n + ' circuit' + plural + ' on' : 'Turn on ' + n + ' circuit' + plural;
  }

  function confirmCard() {
    var T = ticked(), p1 = isP1();
    var offline = S.mode === 'allOff' ? S.devs.filter(function (d) { return d.st === 'offline'; }) : [];
    var rows = T.map(function (d) { return '<li>' + dyn(d.n) + ': ' + untilTxt(d) + '</li>'; }).join('') +
      offline.map(function (d) { return '<li>' + dyn(d.n) + ': not connecting, so nothing can be sent. Panel button after.</li>'; }).join('');
    var warn = S.mode === 'off'
      ? 'this turns the equipment off at the site straight away, including anything that\'s cooking or washing. Make sure the customer is ready.'
      : 'this turns the equipment on at the site straight away. Make sure the customer is happy for it to come on.';
    return '<div class="reco"><b class="hd">' + verb(T.length) + (p1 ? ' and raise a P1' : '') + '</b>' +
      '<ul style="margin:4px 0 0 18px">' + rows + '</ul>' + contactNote() +
      warnBox(warn) +
      (p1 ? p1WarnBox() + p1Reason(p1Why()) : '<div class="small" style="margin-top:6px">A P2 ticket is raised for the IoT team when you press the button.</div>') +
      '<div class="outbtns"><button class="btn ' + (p1 ? 'danger' : 'primary') + '" onclick="P170.go(\'send\')">' + verb(T.length) + (p1 ? ' and raise P1' : '') + '</button><button class="btn" onclick="P170.go(\'back\')">Back</button></div></div>';
  }

  // Live per-circuit result: rows fill in as each circuit answers (one command per circuit, in turn)
  function resultCard() {
    var targets = S.targets, dir = dirWord(), p1 = isP1();
    var offline = S.mode === 'allOff' ? S.devs.filter(function (d) { return d.st === 'offline'; }) : [];
    var rows = targets.map(function (d, i) {
      var r = S.results[i], txt;
      if (!r) txt = '<span class="p170-ic">◌</span>' + dyn(d.n) + ': sending…';
      else if (r === 'ok') txt = '<span class="p170-ic">✅</span>' + dyn(d.n) + ': ' + untilTxt(d, true);
      else if (r === 'wait') txt = '<span class="p170-ic">⏳</span>' + dyn(d.n) + ': sent, but it hasn\'t confirmed yet. We keep checking for 2 minutes.';
      else txt = '<span class="p170-ic">❌</span>' + dyn(d.n) + ': we couldn\'t reach it, so it wasn\'t turned ' + dir + '.';
      return '<div class="p170-res">' + txt + '</div>'; }).join('') +
      offline.map(function (d) { return '<div class="p170-res"><span class="p170-ic">—</span>' + dyn(d.n) + ': not connecting to us, so nothing was sent.</div>'; }).join('');
    if (S.results.length < targets.length) {
      return '<div class="reco"><b class="hd">Turning ' + dir + ' ' + targets.length + ' circuit' + (targets.length > 1 ? 's' : '') + ', one at a time' + (p1 ? '. P1 raised.' : '') + '</b>' + rows +
        '<div class="small" style="margin-top:8px">You can keep talking to the customer while this runs. It usually takes a few seconds per circuit.</div></div>';
    }
    var ok = targets.filter(function (d, i) { return S.results[i] === 'ok'; });
    var unconf = targets.filter(function (d, i) { return S.results[i] !== 'ok'; });
    var okM = ok.filter(function (d) { return role(d) === 'mismatch'; }), okN = ok.filter(function (d) { return role(d) !== 'mismatch'; });
    var notOn = dir === 'on' ? unconf.concat(offline) : [];
    S.notOn = notOn; S.misOk = okM;
    var nM = targets.filter(function (d) { return role(d) === 'mismatch'; }).length;
    var summary = (okN.length || nM < targets.length + offline.length ? okN.length + ' of ' + (targets.length + offline.length - nM) + ' confirmed ' + dir + '.' : '') +
      (okM.length ? ' ' + okM.length + ' sent again: Lighthouse shows ' + itThem(okM) + ' ' + dir + ', as it did before, so only the customer can tell us if ' + (one(okM) ? 'it\'s' : 'they\'re') + ' really ' + dir + '.' : '') +
      (unconf.length ? ' ' + unconf.length + ' not confirmed.' : '') + (offline.length ? ' ' + offline.length + ' not connecting, so nothing was sent.' : '') +
      (unconf.length || offline.length ? ' The IoT team can see this on the ticket.' : '');
    var head = (p1 ? 'P1 raised. ' : '') + (ok.length === 0 ? 'We couldn\'t turn the kitchen equipment ' + dir : !okN.length ? 'Instruction sent again' : S.mode === 'keep' ? 'Kitchen equipment kept on' : 'Kitchen equipment turned ' + dir);
    var say = [];
    if (dir === 'on') {
      if (okN.length) say.push('That\'s done for your ' + names(okN) + '.');
      var br = okN.filter(function (d) { return tg(d) === 'before' && endFor(d) >= d.nextOn; });
      var pt = okN.filter(function (d) { return tg(d) === 'before' && endFor(d) < d.nextOn; });
      var lt = okN.filter(function (d) { var g = tg(d); return g === 'after' || g === 'cant'; });
      var en = okN.filter(function (d) { return tg(d) === 'ending'; });
      if (br.length) say.push((okN.length === br.length ? (one(br) ? 'It\'ll' : 'They\'ll') : 'Your ' + names(br) + ' will') + ' stay on, and the timetable takes over ' + fromTo(br.map(function (d) { return d.nextOn; })) + '.');
      if (pt.length) say.push((okN.length === pt.length ? (one(pt) ? 'It' : 'They') : 'Your ' + names(pt)) + ' will be on until ' + dyn(hm(S.end)) + ', then go' + (one(pt) ? 'es' : '') + ' off until the timetable turns ' + itThem(pt) + ' on ' + fromTo(pt.map(function (d) { return d.nextOn; })) + '.');
      if (lt.length) say.push((okN.length === lt.length ? (one(lt) ? 'It' : 'They') : 'Your ' + names(lt)) + ' will be on until ' + dyn(hm(S.end)) + ', and then go' + (one(lt) ? 'es' : '') + ' back to the normal timetable.');
      if (en.length) say.push((okN.length === en.length ? (one(en) ? 'It\'ll' : 'They\'ll') : 'Your ' + names(en) + ' will') + ' stay on until ' + dyn(hm(S.end)) + ', and then go' + (one(en) ? 'es' : '') + ' off as normal.');
      if (okM.length) say.push('I\'ve sent the instruction to your ' + names(okM) + ' again. From here ' + itThey(okM) + ' still ' + (one(okM) ? 'shows' : 'show') + ' as on, so I\'ll ask you to check ' + itThem(okM) + ' in a moment.');
      if (!ok.length) say.push('I\'m sorry, I couldn\'t turn your kitchen equipment on from here.');
      if (unconf.length) say.push('I couldn\'t confirm your ' + names(unconf) + '.');
      if (offline.length) say.push('Your ' + names(offline) + ' ' + isntArent(offline) + ' connecting to us, so I couldn\'t switch ' + itThem(offline) + '.');
      if (notOn.length && !okM.length) say.push('Let\'s try the button on the PowerPause panel for ' + itThem(notOn) + '.');
    } else {
      if (okN.length) say.push('That\'s done. Your ' + names(okN) + ' ' + isAre(okN) + ' off now. ' + (one(okN) ? 'It comes' : 'Each one comes') + ' back on when it\'s next due on its timetable' + (S.end === 'next' ? '' : ', or at ' + dyn(hm(S.end)) + ' if that\'s sooner') + '.');
      if (okM.length) say.push('I\'ve sent the instruction to your ' + names(okM) + ' again. From here ' + itThey(okM) + ' still ' + (one(okM) ? 'shows' : 'show') + ' as off, so I\'ll ask you to check ' + itThem(okM) + ' in a moment.');
      if (unconf.length) say.push('I couldn\'t confirm your ' + names(unconf) + ', so ' + itThey(unconf) + ' may still be on.');
    }
    if (p1) say.push('It\'s raised as urgent with our team, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; they\'ll pick it up as soon as they can.');
    else say.push('I\'ve let our IoT team know, reference ' + dyn('#' + TKT) + '.');
    if (S.why && flagged()) say.push('As you need it more than an hour outside your timetable, they\'ll get in touch to talk about changing it, so it fits how you use the kitchen.');
    var autolog = p1
      ? '<div class="autolog">🚨 P1 raised as ticket ' + tkt(TKT) + ', and the on-call agent has been sent a text. The results above are on the ticket, and any late confirmation is added to it.</div>'
      : '<div class="autolog">📋 P2 ticket ' + tkt(TKT) + ' raised for the IoT team, because we switched the kitchen equipment at the pub. The team is told now and picks it up the next working day. You can add notes before you finish.</div>';
    var card = afterCard(head, TKT, '<div style="margin:0 0 6px">' + rows + '</div><p class="after-line"><b>' + summary + '</b></p>' + contactNote(), say.join(' '), autolog);
    var next = okM.length ? ['check', 'Check with the customer'] : notOn.length ? ['topanel', 'Talk them through the panel button'] : ['finish', 'Finish this issue'];
    return card + '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'' + next[0] + '\')">' + next[1] + '</button></div>';
  }

  // Lighthouse already showed the state the customer asked for: check with them after sending it again
  function checkStep() {
    var m = S.misOk, on = S.mode !== 'off';
    var thenNext = function () {
      return S.notOn && S.notOn.length
        ? '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'topanel\')">Talk them through the panel button for the rest</button></div>'
        : '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
    };
    if (S.chk === undefined) {
      return sayBox('', (one(m) ? 'has the ' : 'have the ') + names(m) + ' ' + (on ? 'come on' : 'gone off') + ' now?') +
        infoBox(on ? 'Lighthouse showed ' + itThem(m) + ' on before you sent it again. Don\'t use the panel button for ' + itThem(m) + ': pressing it could turn ' + itThem(m) + ' off.'
          : 'Lighthouse showed ' + itThem(m) + ' off before you sent it again, so the instruction may not change anything. If ' + itsTheyre(m) + ' still on, the customer can switch ' + itThem(m) + ' off at the appliance.') +
        answers(chip('Yes, ' + itsTheyre(m) + ' ' + (on ? 'on' : 'off') + ' now', 'chk:yes') + chip('No, ' + itsTheyre(m) + ' still ' + (on ? 'off' : 'on'), 'chk:no'));
    }
    if (S.chk === 'yes') {
      known(on ? 'It came on after the instruction was sent again' : 'It went off after the instruction was sent again', 'c');
      return afterCard('Added to the P1', TKT, '<p class="after-line">The customer says ' + itsTheyre(m) + ' ' + dirWord() + ' now. Added to the P1, so the on-call agent can see it.</p>',
        'Great. I\'ve added that to the urgent ticket, reference ' + dyn('#' + TKT) + ', so our team can check why ' + itThey(m) + ' showed the wrong way. You don\'t need to call us back.') + thenNext();
    }
    known(on ? 'It still hasn\'t come on after the instruction was sent again' : 'It\'s still on after the instruction was sent again', 'c');
    if (!on) {
      return afterCard('Added to the P1', TKT, '<p class="after-line">Still on after sending it again. Added to the P1.</p>',
        'Thanks. If it\'s safe to, please switch ' + itThem(m) + ' off at the appliance itself. I\'ve added this to the urgent ticket, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; our team will pick it up as soon as they can.') + thenNext();
    }
    if (S.fuse === undefined) {
      return sayBox('<p>Thanks. As our end shows power going to ' + itThem(m) + ', something after our equipment may be stopping ' + itThem(m) + '. Could you check your main fuse board for me?</p>', 'has anything on the fuse board tripped?') +
        infoBox('Lighthouse is sending power, so the cut is likely after our equipment: usually a tripped switch on the fuse board. The P1 is already raised; this just adds what the customer finds.') +
        answers(chip('Something had tripped; resetting it fixed it', 'fuse:fixed') + chip('Nothing has tripped', 'fuse:no') + chip('Nothing in the kitchen has power, lights and sockets too', 'fuse:building') + chip('They can\'t check', 'fuse:cant'));
    }
    var fl = { fixed: 'A switch on the fuse board had tripped; resetting it fixed it', no: 'Nothing on the fuse board has tripped', building: 'Nothing in the kitchen has power, lights and sockets too', cant: 'The customer can\'t check the fuse board' }[S.fuse];
    known(fl, 'c');
    var say = S.fuse === 'fixed'
      ? 'Glad that\'s sorted. I\'ve added that to the urgent ticket, reference ' + dyn('#' + TKT) + ', so our team knows it\'s back on and can check why it tripped.'
      : 'Thanks for checking.' + (S.fuse === 'building' ? ' As the lights and sockets are off too, please also call your electrician through your usual route.' : '') +
        ' I\'ve added that to the urgent ticket, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; our team will pick it up as soon as they can.';
    return afterCard('Added to the P1', TKT, '<p class="after-line">' + fl + '. Added to the P1.</p>', say) + thenNext();
  }

  // Panel button (the existing OOHDASH-159 J1 script, plain words) for circuits we couldn't switch
  function panelPath(devs) {
    if (S.panel === undefined) {
      var nm = names(devs);
      var script = '<p>Let\'s get the ' + nm + ' on from the PowerPause panel.</p><p>There\'s a button for each piece of equipment on the PowerPause panel. The panel is usually by the kitchen distribution boards, behind the appliance, or on the ceiling. Every appliance we control has a Lighthouse label on it.</p>' +
        '<p>Find the button for ' + (one(devs) ? 'it' : 'each of them (' + nm + ')') + ' and press ' + (one(devs) ? 'it' : 'each one') + ' <b>once</b>. Please don\'t hold ' + itThem(devs) + ' down.</p>';
      return sayBox(script, (one(devs) ? 'has it' : 'have they') + ' come on?') +
        infoBox('Pressing the button once brings the circuit on until the next timetable change. Holding it down takes the circuit off the system, so ask them not to.<div style="margin-top:6px"><a href="#" onclick="return false">📘 Open the override guide</a></div>') +
        answers(chip(one(devs) ? 'Yes, it\'s come on' : 'Yes, they\'ve come on', 'panel:ok') + chip(one(devs) ? 'No, it hasn\'t come on' : 'No, they haven\'t come on', 'panel:fail') + chip('They can\'t find the panel', 'panel:nopanel'));
    }
    var p1 = isP1();
    if (S.panel === 'ok') {
      known('The rest came on with the button on the PowerPause panel', 'c');
      return addedToTicket(p1, 'Everything is on now; the rest came on from the PowerPause panel.',
        'Great, that\'s everything on. I\'ve added that to the ' + (p1 ? 'urgent ' : '') + 'ticket, reference ' + dyn('#' + TKT) + '.' + (p1 ? (gapDevs().length ? ' Our team will still check the equipment, as it should have been on already.' : ' Our team will still pick it up.') + ' You don\'t need to call us back.' : ''));
    }
    known(S.panel === 'fail' ? 'It didn\'t come on with the button on the PowerPause panel' : 'The customer can\'t find the PowerPause panel', 'c');
    if (p1) {
      return addedToTicket(true, 'Not everything is on. The P1 already raised has the panel result added to it.',
        'Thanks for trying. I\'ve added that to the urgent ticket, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; our team will pick it up as soon as they can.');
    }
    var later = devs.filter(function (d) { return d.sch === 'off' && d.nextOn < NIGHT; });
    return addedToTicket(false, 'Not everything is on. Nothing here should be on yet and there\'s no immediate risk, so it stays a P2 and the IoT team picks it up the <b>next working day</b>.',
      'Thanks for trying. It\'s logged, reference ' + dyn('#' + TKT) + ', and our IoT team picks it up the next working day.' +
      (later.length ? ' Your ' + names(later) + ' should still come on by ' + (one(later) ? 'itself' : 'themselves') + ' when the timetable turns ' + itThem(later) + ' on, ' + fromTo(later.map(function (d) { return d.nextOn; })) + '.' : ''));
  }
  function addedToTicket(p1, line, say) {
    return afterCard(p1 ? 'Added to the P1' : 'Added to the P2 ticket', TKT, '<p class="after-line">' + line + '</p>', say) +
      '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
  }

  // The customer doesn't want it on: still a P1 if something should be on or shows the wrong way
  function noOnOutcome() {
    if (isP1()) return p1Raise(' They don\'t want it switched now.');
    if (S.mode === 'keep') {
      var e = S.devs.filter(function (d) { return role(d) === 'ending'; });
      return outcomeTicket('P2: Kitchen equipment, customer asked about keeping it on later and decided not to',
        'Nothing was switched from here. The call is logged for the IoT team.',
        'That\'s fine. It goes off ' + fromTo(e.map(function (d) { return d.offAt; })) + ' as normal. I\'ve logged the call, reference ' + dyn('#' + TKT) + '.');
    }
    return outcomeTicket('P2: Kitchen equipment off and not due on; customer didn\'t want it turned on',
      'Nothing was switched from here. The IoT team is told now and picks it up the <b>next working day</b>.',
      'That\'s fine. Your kitchen equipment comes on by itself when it\'s due. I\'ve logged the call, reference ' + dyn('#' + TKT) + '.');
  }
  function outcomeTicket(subject, line, say) {
    return afterCard('P2 ticket created for the IoT team', TKT, '<p class="after-line">' + line + '</p><p class="after-line small">On the ticket: ' + subject + '</p>', say) +
      '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
  }
  // A P1 with nothing switched from here (nothing reachable, or the customer doesn't want it switched)
  function p1Raise(extraWhy) {
    if (!S.p1Sent) {
      var lead = misDevs().length && !gapDevs().length
        ? 'As your kitchen equipment shows as on at our end but you\'re telling me it\'s off, I\'m raising this as urgent with our team, so they can check it.'
        : S.risk && !gapDevs().length
          ? 'As there\'s an immediate risk to trade or to anyone\'s health and safety, I\'m raising this as urgent with our team.'
          : 'As your kitchen equipment should be on at this time, I\'m raising this as urgent with our team, so they can check it.';
      return sayBox(lead) + p1WarnBox() + p1Reason(p1Why() + (extraWhy || '')) +
        '<div class="outbtns"><button class="btn danger" onclick="P170.go(\'p1send\')">Raise P1</button></div>';
    }
    if (S.notOn && S.notOn.length && S.panel === undefined) {
      return afterCard('P1 raised', TKT, '<p class="after-line">The on-call agent has been sent a text message.</p>',
        'That\'s raised as urgent, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; our team will pick it up as soon as they can. While I\'ve got you, let\'s try the PowerPause panel.') +
        '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'topanel\')">Talk them through the panel button</button></div>';
    }
    return afterCard('P1 raised', TKT, '<p class="after-line">The on-call agent has been sent a text message.</p><p class="after-line small">On the ticket: P1: Kitchen equipment off. Should be on by its timetable, shows the wrong way, or risk to trade or health and safety</p>',
      'That\'s raised as urgent, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; our team will pick it up as soon as they can.') +
      '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
  }

  // ---- actions --------------------------------------------------------------------------------
  function runSend(targets) {
    S.step = 'sending'; S.results = []; S.targets = targets;
    var i = 0;
    function next() {
      if (!S || S.step !== 'sending') return;
      if (i >= targets.length) { S.step = 'sent'; render(); return; }
      S.results.push(targets[i].res); i++; render();
      setTimeout(next, 700);
    }
    render(); setTimeout(next, 700);
  }
  function resetPlan() {
    S.step = undefined; S.end = undefined; S.why = undefined; S.reg = undefined;
    S.known = S.known.filter(function (k) { return k.tag !== 'plan'; });
  }
  function afterEnd() { S.step = askWhy() ? 'why' : 'confirm'; }
  function go(a) {
    var p = a.split(':');
    if (p[0] === 'risk') { S.risk = p[1] === '1'; known('Immediate risk to trade or to anyone\'s health and safety: ' + (S.risk ? 'yes' : 'no'), 'c'); }
    else if (p[0] === 'end') {
      S.end = p[1] === 'bridge' || p[1] === 'next' ? p[1] : +p[1];
      known(S.end === 'bridge' ? 'The customer wants it on now, until the timetable takes over'
        : S.end === 'next' ? 'The customer needs it off until it\'s next due on'
        : 'The customer needs it ' + (S.mode === 'off' ? 'off' : 'on') + ' until ' + hm(S.end), 'c', 'plan');
      if (S.mode === 'off') S.step = 'confirm'; else afterEnd();
    }
    else if (a === 'part') { S.step = 'part'; }
    else if (a === 'yes') { known(misDevs().length && !ticked().some(function (d) { return role(d) !== 'mismatch'; }) ? 'The customer wants the instruction sent again' : 'The customer wants it turned on now', 'c', 'plan'); S.step = 'confirm'; }
    else if (p[0] === 'why') { S.why = p[1]; known('Why: ' + WHY[S.why], 'c', 'plan'); }
    else if (p[0] === 'reg') { S.reg = p[1]; known('Needed like this ' + REG[S.reg], 'c', 'plan'); S.step = 'confirm'; }
    else if (a === 'noon') { known(S.mode === 'keep' ? 'The customer doesn\'t need it kept on' : 'The customer doesn\'t want it turned on', 'c', 'plan'); S.step = 'noon'; }
    else if (a === 'back') { resetPlan(); }
    else if (a === 'send') { runSend(ticked()); return; }
    else if (a === 'topanel') { S.step = 'panel'; if (!S.notOn) S.notOn = S.devs.filter(function (d) { return d.st === 'offline'; }); }
    else if (a === 'p1only') { S.notOn = S.devs.filter(function (d) { return d.st === 'offline'; }); S.step = 'p1'; }
    else if (a === 'check') { S.step = 'check'; }
    else if (p[0] === 'chk') { S.chk = p[1]; }
    else if (p[0] === 'panel') { S.panel = p[1]; }
    else if (p[0] === 'fuse') { S.fuse = p[1]; }
    else if (a === 'p1send') { S.p1Sent = 1; }
    else if (p[0] === 'kmode') {
      var sc = SCEN[p[1] === 'keep' ? 's9' : 's10'];
      document.getElementById('p170-scen').value = p[1] === 'keep' ? 's9' : 's10';
      S.mode = sc.mode; S.now = sc.now; S.devs = sc.devs(); defaultSel();
    }
    else if (a === 'finish') {
      var p1 = isP1() && (S.p1Sent || S.results.length);
      S.step = 'done';
      S.doneHtml = '<div class="alert ok"><b>Issue finished.</b> ' + (p1 ? 'P1 ' : 'P2 ticket ') + tkt(TKT) + ' is with the IoT team. When a timed switch ends, the dashboard puts each circuit back to what its timetable says and adds a note to the same ticket.</div>' +
        '<div class="outbtns"><button class="btn" onclick="P170.home()">Back to the site</button></div>';
    }
    render();
  }
  function tick(n) {
    if (!S || S.step !== undefined) return;
    S.sel[n] = !S.sel[n];
    resetPlan();
    render();
  }
  function start(tile, key) {
    var sel = document.getElementById('p170-scen');
    var k = key || sel.value;
    var sc = SCEN[k];
    var scTile = sc.tile || 'allOff';
    if (scTile !== tile) { k = tile === 'kitchen' ? 's10' : 's1'; sc = SCEN[k]; }
    sel.value = k;
    S = { tile: tile, now: sc.now, devs: sc.devs(), known: [], results: [], sel: {} };
    if (tile === 'allOff') { S.mode = 'allOff'; defaultSel(); }
    else if (key) { S.mode = sc.mode; defaultSel(); }   // started from the bar: go straight to that answer
    render();
  }
  function home() { S = null; render(); }
  function pickScen() { var k = document.getElementById('p170-scen').value; start(SCEN[k].tile || 'allOff', SCEN[k].tile ? null : k); }
  window.P170 = { go: go, start: start, home: home, pickScen: pickScen, tick: tick };

  // ---- control bar ----------------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', function () {
    var sel = document.getElementById('p170-scen');
    Object.keys(SCEN).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = SCEN[k].label; sel.appendChild(o); });
    document.getElementById('p170-collapse').onclick = function () { document.body.classList.toggle('p170-collapsed'); };
  });
})();
