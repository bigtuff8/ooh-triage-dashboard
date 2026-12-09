/* OOHDASH-170 design prototype, rev 2: bulk kitchen on/off, timetable-aware.
   Mounted into the REAL captured OOH page (fixture-mode capture, styles.css inlined).
   Fictional site and ticket numbers. No network calls.
   Rev 2 (James, PR #227, 9 Dec 2026): D1 = B (risk yes → P1 straight away, switch as well), D2 = A, D3 = A.
   Every circuit is checked against its timetable. If any circuit should already be on, that gap
   raises a P1 in parallel with the switch-on. If nothing is due on yet, it's a P2 ticket (the same as
   turning on one piece of equipment), and the IoT team is always told. */
(function () {
  'use strict';
  var NOW = '16:20';
  var TKT = '48213';
  var SITE = 'The Coach &amp; Horses';

  // ---- scenarios ------------------------------------------------------------------------------
  // st:  on | off | offline                 (what Lighthouse reads now)
  // exp: due  = the timetable has it on now (at = when it came on, offAt = when it goes off)
  //      none = no timetable, so it's meant to be on all the time
  //      notdue = the timetable has it off now (at = next on time)
  //      cant = the timetable can't be read
  //      hold = we turned it off from the dashboard earlier (at = until when)
  // res: what the dispatch returns (ok | wait | fail); offNext: next due on, for the OFF path
  function D(n, st, exp, at, offAt, res, offNext) { return { n: n, st: st, exp: exp, at: at, offAt: offAt, res: res || 'ok', offNext: offNext }; }
  var SCEN = {
    s1: { label: '1 · All off, none due on yet → turn on, P2', tile: 'allOff', devs: function () { return [
      D('Fryer', 'off', 'notdue', '18:00'), D('Grill', 'off', 'notdue', '18:00'), D('Dishwasher', 'off', 'notdue', '17:00'),
      D('Bain-marie', 'off', 'notdue', '17:30'), D('Glass washer', 'off', 'notdue', '18:00')]; } },
    s2: { label: '2 · All off, all should be on → turn on + P1 in parallel', tile: 'allOff', devs: function () { return [
      D('Fryer', 'off', 'due', '16:00', '23:00'), D('Grill', 'off', 'due', '16:00', '23:00'), D('Dishwasher', 'off', 'none'),
      D('Bain-marie', 'off', 'due', '16:00', '21:00'), D('Glass washer', 'off', 'due', '16:00', '23:00')]; } },
    s3: { label: '3 · Split: some should be on, some not due → P1; 2 don\'t confirm', tile: 'allOff', devs: function () { return [
      D('Fryer', 'off', 'due', '16:00', '23:00'), D('Grill', 'off', 'due', '16:00', '23:00'), D('Dishwasher', 'off', 'none', null, null, 'wait'),
      D('Bain-marie', 'off', 'notdue', '17:30'), D('Glass washer', 'off', 'notdue', '18:00', null, 'fail')]; } },
    s4: { label: '4 · Lighthouse says on, customer says off → fuse board, then P1', tile: 'allOff', devs: function () { return [
      D('Fryer', 'on', 'due', '16:00', '23:00'), D('Grill', 'on', 'due', '16:00', '23:00'), D('Dishwasher', 'on', 'none'),
      D('Bain-marie', 'on', 'due', '16:00', '21:00'), D('Glass washer', 'on', 'due', '16:00', '23:00')]; } },
    s5: { label: '5 · Two not connecting, one of them should be on → P1 + panel', tile: 'allOff', devs: function () { return [
      D('Fryer', 'offline', 'due', '16:00', '23:00'), D('Grill', 'offline', 'notdue', '18:00'), D('Dishwasher', 'off', 'notdue', '17:00'),
      D('Bain-marie', 'off', 'notdue', '17:30'), D('Glass washer', 'off', 'notdue', '18:00')]; } },
    s6: { label: '6 · We turned it off from here earlier → put it back, P2', tile: 'allOff', devs: function () { return [
      D('Fryer', 'off', 'hold', '18:00', '23:00'), D('Grill', 'off', 'hold', '18:00', '23:00'), D('Dishwasher', 'off', 'hold', '18:00'),
      D('Bain-marie', 'off', 'notdue', '17:30'), D('Glass washer', 'off', 'hold', '18:00', '23:00')]; } },
    s7: { label: '7 · Turn it all off (from Kitchen equipment)', tile: 'kitchen', devs: function () { return [
      D('Fryer', 'on', 'due', '16:00', '23:00', 'ok', '11:00 tomorrow'), D('Grill', 'on', 'due', '16:00', '23:00', 'ok', '11:00 tomorrow'),
      D('Dishwasher', 'on', 'none', null, null, 'ok', '07:00 tomorrow'), D('Bain-marie', 'on', 'due', '16:00', '21:00', 'ok', '17:00'),
      D('Glass washer', 'on', 'due', '16:00', '23:00', 'ok', '11:00 tomorrow')]; } }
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
  function list(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }
  function lc(n) { return n.toLowerCase(); }
  function names(a) { return list(a.map(function (d) { return dyn(lc(d.n)); })); }
  function isAre(a) { return a.length === 1 ? 'is' : 'are'; }
  function isntArent(a) { return a.length === 1 ? 'isn\'t' : 'aren\'t'; }
  function itThem(a) { return a.length === 1 ? 'it' : 'them'; }
  function itThey(a) { return a.length === 1 ? 'it' : 'they'; }
  function known(t, k) { if (!S.known.some(function (x) { return x.t === t; })) S.known.push({ t: t, k: k }); }
  function knownHtml() {
    if (!S.known.length) return '';
    return '<div class="known"><div class="known-title">What we know so far</div><ul>' + S.known.map(function (d) {
      return '<li class="stepdone"><span class="kicon">' + (d.k === 'c' ? '👤' : '🔎') + '</span><span>' + d.t + '</span></li>'; }).join('') + '</ul></div>';
  }
  function endTime(mins) { var h = 16, m = 20 + mins; h += Math.floor(m / 60); m = m % 60; return ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2); }
  function before(a, b) { return a < b; } // HH:MM strings, same day
  function durLabel(m) { return m === 30 ? '30 minutes' : m === 60 ? '1 hour' : '2 hours'; }

  // ---- the timetable check: which circuits should already be on? ------------------------------
  function shouldBeOn(d) { return d.exp === 'due' || d.exp === 'none'; }
  function gapDevs() { return S.devs.filter(shouldBeOn); }           // the customer says it's all off
  function isP1() { return S.risk || gapDevs().length > 0; }
  function p1Why() {
    var g = gapDevs(), parts = [];
    var due = g.filter(function (d) { return d.exp === 'due'; }), none = g.filter(function (d) { return d.exp === 'none'; });
    if (due.length) parts.push(list(due.map(function (d) { return d.n; })) + ' should be on by ' + (due.length === 1 ? 'its' : 'their') + ' timetable (since ' + due[0].at + ')');
    if (none.length) parts.push(list(none.map(function (d) { return d.n; })) + ' ' + (none.length === 1 ? 'has' : 'have') + ' no timetable and should be on all the time');
    var s = parts.length ? parts.join('; ') + ', but the customer says ' + (g.length === 1 ? 'it is' : 'they are') + ' off' + (g.every(function (d) { return d.st === 'on'; }) ? ' although Lighthouse shows power on.' : '.') : '';
    if (S.risk) s += (s ? ' ' : '') + 'The customer says there is an immediate risk to trade or health and safety.';
    return s;
  }
  function why(d) {
    if (d.st === 'on') return d.exp === 'none' ? 'it has no timetable, so it stays on' : 'its timetable has it on until ' + dyn(d.offAt);
    var w = {
      due: 'it should have come on at ' + dyn(d.at),
      none: 'it has no timetable, so it\'s meant to be on all the time',
      notdue: 'its timetable has it off until ' + dyn(d.at),
      cant: 'its timetable can\'t be read right now',
      hold: 'we turned it off from here earlier, until ' + dyn(d.at)
    }[d.exp];
    return d.st === 'offline' ? 'not connecting to us, so we can\'t switch it; ' + w : w;
  }
  function stateTag(d) {
    if (d.st === 'on') return '<span class="tag green">On</span>';
    if (d.st === 'off') return '<span class="tag amber">Off</span>';
    return '<span class="tag grey">Not connecting</span>';
  }
  function expTag(d) {
    if (shouldBeOn(d)) return d.st === 'on' ? '<span class="tag green">Should be on</span>' : '<span class="tag red">Should be on</span>';
    if (d.exp === 'notdue') return '<span class="tag grey">Not due on yet</span>';
    if (d.exp === 'hold') return '<span class="tag violet">Off from here</span>';
    return '<span class="tag amber">Can\'t tell</span>';
  }
  function stateList(title) {
    var row = 'display:grid;grid-template-columns:120px 115px 115px 1fr;gap:8px;align-items:center;padding:4px 0;border-top:1px solid #F1F5F9;font-size:13.5px';
    return '<div class="p170-list"><div class="p170-list-h">' + title + '</div>' +
      '<div style="' + row + ';border-top:none;font-size:12px;color:var(--text-secondary)"><span>Equipment</span><span>Now</span><span>Timetable</span><span>Why</span></div>' +
      S.devs.map(function (d) {
        return '<div style="' + row + '"><span>' + dyn(d.n) + '</span>' + stateTag(d) + expTag(d) + '<span class="p170-why">' + why(d) + '</span></div>'; }).join('') +
      '<div class="small" style="margin-top:6px">Checked at ' + dyn(NOW) + ' from this site\'s equipment list and each circuit\'s timetable.</div></div>';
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
    var body = S.tile === 'kitchen' ? kitchenFlow() : allOffFlow();
    var head = S.tile === 'kitchen' ? ['🍳', 'Kitchen equipment'] : ['🔌', 'My kitchen equipment is all off'];
    mount(flowPanel(head[0], head[1], body));
  }

  // ---- "My kitchen equipment is all off" ------------------------------------------------------
  function allOffFlow() {
    var off = S.devs.filter(function (d) { return d.st === 'off'; });
    var on = S.devs.filter(function (d) { return d.st === 'on'; });
    var offline = S.devs.filter(function (d) { return d.st === 'offline'; });
    var gap = gapDevs();

    // Step 1: the risk question, before any equipment detail (live OOHDASH-159 wording)
    if (S.risk === undefined) {
      return infoBox('<p>Trade means the site cannot serve customers or cannot open. Health and safety means anything that could hurt someone.</p>' +
        '<p>Yes raises a P1 straight away, and you can still turn the equipment on while you\'re on the call. The dashboard also raises a P1 by itself if any circuit should already be on by its timetable.</p>') +
        sayBox('', 'Is there an immediate risk to trade or to anyone\'s health and safety?') +
        answers(chip('Yes', 'risk:1') + chip('No', 'risk:0'));
    }

    // Step 2: what the check found, as known-so-far lines
    if (!S._checked) {
      var g2 = gap.filter(function (d) { return d.st !== 'on'; });
      if (g2.length) known(list(g2.map(function (d) { return dyn(d.n); })) + ' should be on by ' + (g2.length === 1 ? 'its' : 'their') + ' timetable but ' + (g2.length === 1 ? 'isn\'t' : 'aren\'t'), 'k');
      var nd = off.filter(function (d) { return d.exp === 'notdue'; });
      if (nd.length) known(list(nd.map(function (d) { return dyn(d.n); })) + ' ' + isAre(nd) + ' off and not due on yet', 'k');
      var hd = off.filter(function (d) { return d.exp === 'hold'; });
      if (hd.length) known(list(hd.map(function (d) { return dyn(d.n); })) + ' ' + isAre(hd) + ' off because we turned ' + itThem(hd) + ' off from here earlier', 'k');
      if (on.length) known(list(on.map(function (d) { return dyn(d.n); })) + ' ' + (on.length === 1 ? 'shows' : 'show') + ' power on at our end', 'k');
      if (offline.length) known(list(offline.map(function (d) { return dyn(d.n); })) + ' ' + isntArent(offline) + ' connecting to us', 'k');
      S._checked = 1;
    }

    // 2a. Lighthouse says everything is on: the two customer questions, then P1 or P2
    if (!off.length && !offline.length) return conflictPath();

    // 2b. Off and reachable, or not connecting: one plan, then a confirm
    if (S.step === undefined) return planStep(off, offline, gap);
    if (S.step === 'noon') return noOnOutcome();
    if (S.step === 'confirm') return confirmCard(off, offline);
    if (S.step === 'sending' || S.step === 'sent') return resultCard(off, offline, 'on');
    if (S.step === 'panel') return panelPath(S.notOn);
    if (S.step === 'p1') return p1Raise(S.p1Extra);
    if (S.step === 'done') return S.doneHtml;
    return '';
  }

  // What Lighthouse can see, the script for this mix of circuits, and the one question
  function planStep(off, offline, gap) {
    var gapOff = gap.filter(function (d) { return d.st === 'off'; });
    var gapOffline = gap.filter(function (d) { return d.st === 'offline'; });
    var notDue = off.filter(function (d) { return d.exp === 'notdue' || d.exp === 'cant'; });
    var held = off.filter(function (d) { return d.exp === 'hold'; });
    var p = [];
    if (gap.length) {
      var due = gap.filter(function (d) { return d.exp === 'due'; }), none = gap.filter(function (d) { return d.exp === 'none'; });
      var bits = [];
      if (due.length) bits.push('your ' + names(due) + ' should already be on: the timetable turned ' + itThem(due) + ' on at ' + dyn(due[0].at));
      if (none.length) bits.push('your ' + names(none) + ' ' + isAre(none) + ' meant to be on all the time');
      p.push('I can see ' + bits.join(', and ') + '. As ' + itThey(gap) + ' ' + (gap.length === 1 ? 'isn\'t' : 'aren\'t') + ' on, there may be a fault with that equipment.');
      p.push((gapOff.length ? 'I\'d like to try turning ' + (gapOff.length === gap.length ? itThem(gap) : 'your ' + names(gapOff)) + ' on from here now. At the same time, I\'m' : 'I\'m') + ' raising it as urgent with our team, so they can check the equipment. You don\'t need to call us back; they\'ll pick it up as soon as they can.');
    } else if (S.risk) {
      p.push('As there\'s an immediate risk to trade or to anyone\'s health and safety, I\'m raising this as urgent with our team as well.');
    }
    if (held.length) p.push('We turned your ' + names(held) + ' off from here earlier, until ' + dyn(held[0].at) + '. I can put ' + itThem(held) + ' back to normal now, so ' + itThey(held) + ' follow' + (held.length === 1 ? 's' : '') + ' the timetable again.');
    if (notDue.length) {
      var lead = gap.length || held.length ? 'Your ' + names(notDue) + ' ' + isntArent(notDue) + ' due on yet, so it\'s normal that ' + (notDue.length === 1 ? 'it\'s' : 'they\'re') + ' off. ' : 'Your kitchen equipment is off because it isn\'t due on yet. ';
      var first = notDue.slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; })[0];
      lead += 'The timetable turns ' + (notDue.length === 1 ? 'it' : 'the first of them') + ' on at ' + dyn(first.at) + '. I can turn ' + itThem(notDue) + ' on early from here, for a set time.';
      p.push(lead);
    }
    if (offline.length) p.push('Your ' + names(offline) + ' ' + isntArent(offline) + ' connecting to us, so I can\'t switch ' + itThem(offline) + ' from here. I\'ll talk you through ' + itThem(offline) + ' after, on the PowerPause panel.');

    var info = [];
    if (gap.length) info.push('<p><b>This will be a P1.</b> ' + list(gap.map(function (d) { return dyn(d.n); })) + ' should be on by ' + (gap.length === 1 ? 'its' : 'their') + ' timetable, so being off points to a fault Lighthouse can see. The P1 is raised when you press the button, at the same time as the switch-on.</p>');
    else if (S.risk) info.push('<p><b>This will be a P1</b>, because the customer said there is an immediate risk to trade or health and safety.</p>');
    else info.push('<p><b>This is a P2.</b> Nothing here should be on yet, so it\'s the low-risk case. The IoT team is told on a ticket, the same as turning on one piece of equipment.</p>');
    if (gapOff.length) info.push('<p>Circuits that should already be on are turned on and then follow their timetable, so there\'s no time to choose for them.</p>');
    if (notDue.length) info.push('<p>For circuits that aren\'t due on yet, turning on lasts for the time the customer picks, or until the timetable turns them on, if that\'s sooner. Nothing in the timetable is changed.</p>');

    var ask, chips;
    if (notDue.length) {
      ask = 'how long do you need the ' + names(notDue) + ' on for?';
      chips = chip('30 minutes', 'dur:30') + chip('1 hour', 'dur:60') + chip('2 hours', 'dur:120') + chip('They don\'t want it on', 'noon');
    } else if (off.length) {
      ask = 'is it OK if I turn ' + itThem(off) + ' on now?';
      chips = chip('Yes, turn ' + itThem(off) + ' on', 'yes') + chip('They don\'t want it on', 'noon');
    } else { // nothing reachable: straight to the P1 (if any) and the panel button
      ask = null;
      chips = null;
    }
    var body = stateList('What Lighthouse can see at ' + SITE + ' right now') + sayBox(p.map(function (x) { return '<p>' + x + '</p>'; }).join(''), ask) + infoBox(info.join(''));
    if (chips) return body + answers(chips);
    S.step = undefined;
    return body + '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'' + (isP1() ? 'p1only' : 'topanel') + '\')">' + (isP1() ? 'Raise P1, then the panel button' : 'Talk them through the panel button') + '</button></div>';
  }

  function untilOn(d) {
    if (d.exp === 'due') return { t: 'on, then follows its timetable (off at ' + dyn(d.offAt) + ')', capped: false };
    if (d.exp === 'none') return { t: 'on (it has no timetable, so it stays on)', capped: false };
    if (d.exp === 'hold') return { t: 'back to normal, so on' + (d.offAt ? ' until ' + dyn(d.offAt) + ' as its timetable says' : ''), capped: false };
    var end = endTime(S.dur || 60);
    if (d.at && before(d.at, end)) return { t: 'on until ' + dyn(d.at) + ', then its timetable keeps it on', capped: true };
    return { t: 'on until ' + dyn(end), capped: false };
  }
  function confirmCard(off, offline) {
    var rows = off.map(function (d) { return '<li>' + dyn(d.n) + ': ' + untilOn(d).t + '</li>'; }).join('') +
      offline.map(function (d) { return '<li>' + dyn(d.n) + ': not connecting, so nothing can be sent. Panel button after.</li>'; }).join('');
    var p1 = isP1();
    return '<div class="reco"><b class="hd">Turn on ' + off.length + ' kitchen circuit' + (off.length > 1 ? 's' : '') + (p1 ? ' and raise a P1' : '') + '</b>' +
      '<ul style="margin:4px 0 0 18px">' + rows + '</ul>' +
      warnBox('this turns the equipment on at the site straight away. Make sure the customer is happy for it to come on.') +
      (p1 ? p1WarnBox() + p1Reason(p1Why()) : '<div class="small" style="margin-top:6px">A P2 ticket is raised for the IoT team when you press the button.</div>') +
      '<div class="outbtns"><button class="btn ' + (p1 ? 'danger' : 'primary') + '" onclick="P170.go(\'send\')">Turn on ' + off.length + ' circuit' + (off.length > 1 ? 's' : '') + (p1 ? ' and raise P1' : '') + '</button><button class="btn" onclick="P170.go(\'back\')">Back</button></div></div>';
  }

  // Live per-circuit result: rows fill in as each circuit answers (one command per circuit, in turn)
  function resultCard(targets, offline, dir) {
    var p1 = dir === 'on' && isP1();
    var rows = targets.map(function (d, i) {
      var r = S.results[i];
      var until = dir === 'on' ? untilOn(d).t : 'off until ' + dyn(offUntil(d));
      var txt;
      if (!r) txt = '<span class="p170-ic">◌</span>' + dyn(d.n) + ': sending…';
      else if (r === 'ok') txt = '<span class="p170-ic">✅</span>' + dyn(d.n) + ': ' + until;
      else if (r === 'wait') txt = '<span class="p170-ic">⏳</span>' + dyn(d.n) + ': sent, but it hasn\'t confirmed yet. We keep checking for 2 minutes.';
      else txt = '<span class="p170-ic">❌</span>' + dyn(d.n) + ': we couldn\'t reach it, so it wasn\'t turned ' + dir + '.';
      return '<div class="p170-res">' + txt + '</div>'; }).join('') +
      offline.map(function (d) { return '<div class="p170-res"><span class="p170-ic">—</span>' + dyn(d.n) + ': not connecting to us, so nothing was sent.</div>'; }).join('');
    var done = S.results.length === targets.length;
    if (!done) {
      return '<div class="reco"><b class="hd">Turning ' + dir + ' ' + targets.length + ' circuits, one at a time' + (p1 ? '. P1 raised.' : '') + '</b>' + rows +
        '<div class="small" style="margin-top:8px">You can keep talking to the customer while this runs. It usually takes a few seconds per circuit.</div></div>';
    }
    var ok = targets.filter(function (d, i) { return S.results[i] === 'ok'; });
    var unconf = targets.filter(function (d, i) { return S.results[i] !== 'ok'; });
    var notOn = unconf.concat(offline);
    S.notOn = notOn;
    var summary = ok.length + ' of ' + (targets.length + offline.length) + ' confirmed ' + dir + '.' +
      (unconf.length ? ' ' + unconf.length + ' not confirmed.' : '') + (offline.length ? ' ' + offline.length + ' not connecting, so nothing was sent.' : '') +
      (notOn.length ? ' The IoT team can see this on the ticket.' : '');
    var head = (p1 ? 'P1 raised. ' : '') + (ok.length === 0 ? 'We couldn\'t turn the kitchen equipment ' + dir : 'Kitchen equipment turned ' + dir);
    var say;
    if (dir === 'on') {
      say = ok.length ? 'That\'s done for your ' + names(ok) + '.' : 'I\'m sorry, I couldn\'t turn your kitchen equipment on from here.';
      var capd = ok.filter(function (d) { return untilOn(d).capped; });
      var timed = ok.filter(function (d) { return (d.exp === 'notdue' || d.exp === 'cant') && !untilOn(d).capped; });
      if (timed.length) say += ' Your ' + names(timed) + ' will be on until ' + dyn(endTime(S.dur)) + ', and then go' + (timed.length === 1 ? 'es' : '') + ' back to the normal timetable.';
      var ats = capd.map(function (d) { return d.at; }).sort();
      if (capd.length > 2) say += ' Each one stays on until its timetable turns it on, between ' + dyn(ats[0]) + ' and ' + dyn(ats[ats.length - 1]) + ', and then carries on as normal.';
      else if (capd.length) say += ' The timetable takes over from ' + list(capd.map(function (d) { return 'the ' + dyn(lc(d.n)) + ' at ' + dyn(d.at); })) + ', and keeps ' + itThem(capd) + ' on.';
      if (unconf.length) say += ' I couldn\'t confirm your ' + names(unconf) + '.';
      if (offline.length) say += ' Your ' + names(offline) + ' ' + isntArent(offline) + ' connecting to us, so I couldn\'t switch ' + itThem(offline) + '.';
      if (notOn.length) say += ' Let\'s try the button on the PowerPause panel for ' + itThem(notOn) + '.';
      say += p1 ? ' It\'s raised as urgent with our team, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; they\'ll pick it up as soon as they can.'
        : ' I\'ve let our IoT team know, reference ' + dyn('#' + TKT) + '.';
    } else {
      say = 'That\'s done. Your ' + names(ok) + ' ' + (ok.length === 1 ? 'is' : 'are') + ' off now. Each one comes back on when it\'s next due on its timetable' + (S.offDur === 'next' ? '' : ', or at ' + dyn(offEnd()) + ' if that\'s sooner') + '.' +
        (notOn.length ? ' I couldn\'t confirm your ' + names(notOn) + ', so ' + itThey(notOn) + ' may still be on.' : '') +
        ' I\'ve logged it, reference ' + dyn('#' + TKT) + '.';
    }
    var autolog = p1
      ? '<div class="autolog">🚨 P1 raised as ticket ' + tkt(TKT) + ', and the on-call agent has been sent a text. The results above are on the ticket, and any late confirmation is added to it.</div>'
      : '<div class="autolog">📋 P2 ticket ' + tkt(TKT) + ' raised for the IoT team, because we switched the kitchen equipment at the pub. The team is told now and picks it up the next working day. You can add notes before you finish.</div>';
    var card = afterCard(head, TKT, '<div style="margin:0 0 6px">' + rows + '</div><p class="after-line"><b>' + summary + '</b></p>', say, autolog);
    var next = (dir === 'on' && notOn.length)
      ? '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'topanel\')">Talk them through the panel button</button></div>'
      : '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
    return card + next;
  }

  // Panel button (the existing OOHDASH-159 J1 script, plain words) for circuits we couldn't switch
  function panelPath(devs) {
    if (S.panel === undefined) {
      var nm = names(devs);
      var script = '<p>Let\'s get the ' + nm + ' on from the PowerPause panel.</p><p>There\'s a button for each piece of equipment on the PowerPause panel. The panel is usually by the kitchen distribution boards, behind the appliance, or on the ceiling. Every appliance we control has a Lighthouse label on it.</p>' +
        '<p>Find the button for each of them (' + nm + ') and press each one <b>once</b>. Please don\'t hold them down.</p>';
      return sayBox(script, 'have they come on?') +
        infoBox('Pressing the button once brings the circuit on until the next timetable change. Holding it down takes the circuit off the system, so ask them not to.<div style="margin-top:6px"><a href="#" onclick="return false">📘 Open the override guide</a></div>') +
        answers(chip('Yes, they\'ve come on', 'panel:ok') + chip('No, they haven\'t come on', 'panel:fail') + chip('They can\'t find the panel', 'panel:nopanel'));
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
    var later = devs.filter(function (d) { return d.exp === 'notdue'; });
    return addedToTicket(false, 'Not everything is on. Nothing here should be on yet and there\'s no immediate risk, so it stays a P2 and the IoT team picks it up the <b>next working day</b>.',
      'Thanks for trying. It\'s logged, reference ' + dyn('#' + TKT) + ', and our IoT team picks it up the next working day.' +
      (later.length ? ' Your ' + names(later) + ' should still come on by ' + (later.length === 1 ? 'itself' : 'themselves') + ' when the timetable turns ' + itThem(later) + ' on' + (later.length === 1 ? ', at ' + dyn(later[0].at) : '') + '.' : ''));
  }
  function addedToTicket(p1, line, say) {
    return afterCard(p1 ? 'Added to the P1' : 'Added to the P2 ticket', TKT, '<p class="after-line">' + line + '</p>', say) +
      '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
  }

  // The customer doesn't want it on: still a P1 if something should be on (the fault is visible)
  function noOnOutcome() {
    if (isP1()) return p1Raise(' They don\'t want it turned on now.');
    return outcomeTicket('P2: Kitchen equipment off and not due on yet; customer didn\'t want it turned on',
      'Nothing was switched from here. The IoT team is told now and picks it up the <b>next working day</b>.',
      'That\'s fine. Your kitchen equipment comes on by itself when it\'s due. I\'ve logged the call, reference ' + dyn('#' + TKT) + '.');
  }

  // System says on, customer says off → two customer-answerable questions, then P1 or P2
  function conflictPath() {
    if (S.fuse === undefined) {
      var gap = gapDevs();
      return stateList('What Lighthouse can see at ' + SITE + ' right now') +
        sayBox('I can see power is reaching all your kitchen equipment from our end, and ' + (gap.length ? 'it should be on at this time' : 'Lighthouse isn\'t switching it off') + '. So something after our equipment is stopping it. Could you check your main fuse board for me?', 'has anything on the fuse board tripped?') +
        infoBox('Lighthouse is sending power to every circuit, so the cut is somewhere after our equipment: usually a tripped switch on the fuse board.' +
          (gap.length ? ' If the fuse board doesn\'t fix it, this is a P1: the timetable says it should be on, and the customer says it\'s off.' : '')) +
        answers(chip('Something had tripped; resetting it fixed it', 'fuse:fixed') + chip('Nothing has tripped', 'fuse:no') + chip('They can\'t check', 'fuse:cant'));
    }
    if (S.fuse === 'fixed') {
      known('A switch on the fuse board had tripped; resetting it fixed it', 'c');
      return outcomeTicket('P2: Kitchen equipment off — fuse board tripped, fixed on site',
        'Nothing was switched from here; the customer reset the fuse board. The IoT team is told now and checks why it tripped the <b>next working day</b>.',
        'Glad that\'s sorted. It\'s logged, reference ' + dyn('#' + TKT) + ', so our team can check why it tripped.');
    }
    known(S.fuse === 'no' ? 'Nothing on the fuse board has tripped' : 'The customer can\'t check the fuse board', 'c');
    if (S.how === undefined) {
      return sayBox('Thanks.', 'how can you tell it\'s all off?') +
        answers(chip('The appliances won\'t switch on', 'how:appl') + chip('The lights on the PowerPause panel are off', 'how:panel') + chip('Nothing in the kitchen has power, lights and sockets too', 'how:building'));
    }
    var howText = { appl: 'The appliances won\'t switch on', panel: 'The lights on the PowerPause panel are off', building: 'Nothing in the kitchen has power, lights and sockets too' }[S.how];
    known(howText, 'c');
    var extraSay = S.how === 'building' ? ' As the lights and sockets are off too, please also call your electrician through your usual route.' : '';
    if (isP1()) return p1Raise('', extraSay);
    return outcomeTicket('P2: Kitchen equipment off — Lighthouse shows power on, nothing due on',
      'Lighthouse shows power on to every circuit, so nothing could be switched from here. The IoT team is told now and picks it up the <b>next working day</b>.',
      'Thanks. Our equipment is showing power on, so I can\'t fix it from here.' + extraSay + ' It\'s logged, reference ' + dyn('#' + TKT) + ', and our IoT team picks it up the next working day.');
  }

  function outcomeTicket(subject, line, say) {
    return afterCard('P2 ticket created for the IoT team', TKT, '<p class="after-line">' + line + '</p><p class="after-line small">On the ticket: ' + subject + '</p>', say) +
      '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
  }
  // A P1 with nothing to switch from here (Lighthouse says on, or the customer doesn't want it on)
  function p1Raise(extraWhy, extraSay) {
    if (!S.p1Sent) {
      var lead = S.risk && !gapDevs().length
        ? 'As there\'s an immediate risk to trade or to anyone\'s health and safety, I\'m raising this as urgent with our team.'
        : 'As your kitchen equipment should be on at this time, I\'m raising this as urgent with our team, so they can check it.';
      return sayBox(lead + (extraSay || '')) + p1WarnBox() + p1Reason(p1Why() + (extraWhy || '')) +
        '<div class="outbtns"><button class="btn danger" onclick="P170.go(\'p1send\')">Raise P1</button></div>';
    }
    if (S.notOn && S.notOn.length && S.step === 'p1' && S.panel === undefined) {
      return afterCard('P1 raised', TKT, '<p class="after-line">The on-call agent has been sent a text message.</p>',
        'That\'s raised as urgent, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; our team will pick it up as soon as they can. While I\'ve got you, let\'s try the PowerPause panel.') +
        '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'topanel\')">Talk them through the panel button</button></div>';
    }
    return afterCard('P1 raised', TKT, '<p class="after-line">The on-call agent has been sent a text message.</p><p class="after-line small">On the ticket: P1: Kitchen equipment off — should be on by its timetable, or risk to trade or health and safety</p>',
      'That\'s raised as urgent, reference ' + dyn('#' + TKT) + '. You don\'t need to call us back; our team will pick it up as soon as they can.' + (extraSay || '')) +
      '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
  }

  // ---- Kitchen equipment tile: picker with the new "They want it all turned off" chip ----------
  function offEnd() { return S.offDur === 60 ? '17:20' : S.offDur === 120 ? '18:20' : null; }
  function offUntil(d) {
    if (S.offDur === 'next') return d.offNext || '07:00 tomorrow';
    var e = offEnd();
    return d.offNext === '17:00' && before('17:00', e) ? '17:00' : e;
  }
  function kitchenFlow() {
    var on = S.devs.filter(function (d) { return d.st === 'on'; });
    if (S.kSel === undefined) {
      return sayBox('', 'which piece of kitchen equipment is the problem?') +
        '<div class="fromlist">📋 <b>From this site\'s equipment list.</b> These are the kitchen circuits Lighthouse controls here; the names come from this site, not a fixed list.</div>' +
        answers(S.devs.map(function (d) { return '<button class="chip ans">' + d.n + '</button>'; }).join('') +
          '<button class="chip ans">Several / all of it</button>' + chip('<span class="p170-new">NEW</span> They want it all turned off', 'kall-off') + '<button class="chip ans">Something not on this list</button>');
    }
    if (!S._kOffLine) { known('The customer wants all the kitchen equipment turned off', 'c'); S._kOffLine = 1; }
    if (S.offDur === undefined) {
      return stateList('What Lighthouse can see at ' + SITE + ' right now') +
        sayBox('I can turn your kitchen equipment off from here. Each piece comes back on by itself when it\'s next due on its timetable, so it\'s ready for your next service.', 'until when do you need it off?') +
        infoBox('<p>Off never runs past each circuit\'s next timetable "on" time, so the next service isn\'t affected. The ' + dyn('dishwasher') + ' has no timetable, so if they pick "Until it\'s next due on" it comes back on at ' + dyn('07:00 tomorrow') + '.</p><p>Nothing in the timetable is changed. This raises a P2 ticket, so the IoT team knows.</p>') +
        answers(chip('1 hour', 'off:60') + chip('2 hours', 'off:120') + chip('Until it\'s next due on', 'off:next'));
    }
    if (S.step === undefined) {
      var rows = on.map(function (d) { return '<li>' + dyn(d.n) + ': off until ' + dyn(offUntil(d)) + '</li>'; }).join('');
      return '<div class="reco"><b class="hd">Turn off ' + on.length + ' kitchen circuits</b><ul style="margin:4px 0 0 18px">' + rows + '</ul>' +
        warnBox('this turns all the kitchen equipment off at the site straight away, including anything that\'s cooking or washing. Make sure the customer is ready.') +
        '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'sendoff\')">Turn off ' + on.length + ' circuits</button><button class="btn" onclick="P170.go(\'offback\')">Back</button></div></div>';
    }
    if (S.step === 'sending' || S.step === 'sent') return resultCard(on, [], 'off');
    if (S.step === 'done') return S.doneHtml;
    return '';
  }

  // ---- actions --------------------------------------------------------------------------------
  function runSend(targets) {
    S.step = 'sending'; S.results = [];
    var i = 0;
    function next() {
      if (!S || S.step !== 'sending') return;
      if (i >= targets.length) { S.step = 'sent'; render(); return; }
      S.results.push(targets[i].res); i++; render();
      setTimeout(next, 700);
    }
    render(); setTimeout(next, 700);
  }
  function go(a) {
    var p = a.split(':');
    if (p[0] === 'risk') { S.risk = p[1] === '1'; known('Immediate risk to trade or to anyone\'s health and safety: ' + (S.risk ? 'yes' : 'no'), 'c'); }
    else if (p[0] === 'dur') { S.dur = +p[1]; known('The customer needs it on for ' + durLabel(S.dur), 'c'); S.step = 'confirm'; }
    else if (a === 'yes') { known('The customer wants it turned on now', 'c'); S.step = 'confirm'; }
    else if (a === 'noon') { known('The customer doesn\'t want it turned on', 'c'); S.step = 'noon'; }
    else if (a === 'back') { S.step = undefined; S.known = S.known.filter(function (k) { return k.t.indexOf('needs it on for') < 0 && k.t.indexOf('wants it turned on now') < 0; }); }
    else if (a === 'send') { runSend(S.devs.filter(function (d) { return d.st === 'off'; })); return; }
    else if (a === 'topanel') { S.step = 'panel'; if (!S.notOn) S.notOn = S.devs.filter(function (d) { return d.st !== 'on'; }); }
    else if (a === 'p1only') { S.notOn = S.devs.filter(function (d) { return d.st !== 'on'; }); S.step = 'p1'; }
    else if (p[0] === 'panel') { S.panel = p[1]; }
    else if (p[0] === 'fuse') { S.fuse = p[1]; }
    else if (p[0] === 'how') { S.how = p[1]; }
    else if (a === 'p1send') { S.p1Sent = 1; }
    else if (a === 'kall-off') { S.kSel = '__alloff__'; }
    else if (p[0] === 'off') { S.offDur = p[1] === 'next' ? 'next' : +p[1]; known('The customer needs it off ' + (S.offDur === 'next' ? 'until it\'s next due on' : 'for ' + (S.offDur === 60 ? '1 hour' : '2 hours')), 'c'); }
    else if (a === 'offback') { S.offDur = undefined; S.known = S.known.filter(function (k) { return k.t.indexOf('needs it off') < 0; }); }
    else if (a === 'sendoff') { runSend(S.devs.filter(function (d) { return d.st === 'on'; })); return; }
    else if (a === 'finish') {
      var p1 = S.tile !== 'kitchen' && isP1() && (S.p1Sent || S.results.length);
      S.step = 'done';
      S.doneHtml = '<div class="alert ok"><b>Issue finished.</b> ' + (p1 ? 'P1 ' : 'P2 ticket ') + tkt(TKT) + ' is with the IoT team. When a timed switch ends, the dashboard puts each circuit back to what its timetable says and adds a note to the same ticket.</div>' +
        '<div class="outbtns"><button class="btn" onclick="P170.home()">Back to the site</button></div>';
    }
    render();
  }
  function start(tile) {
    var sel = document.getElementById('p170-scen');
    var sc = SCEN[sel.value];
    if (sc.tile !== tile) {
      var k = Object.keys(SCEN).find(function (x) { return SCEN[x].tile === tile; });
      sel.value = k; sc = SCEN[k];
    }
    S = { tile: tile, devs: sc.devs(), known: [], results: [] };
    render();
  }
  function home() { S = null; render(); }
  function pickScen() { var sc = SCEN[document.getElementById('p170-scen').value]; start(sc.tile); }
  window.P170 = { go: go, start: start, home: home, pickScen: pickScen };

  // ---- control bar ----------------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', function () {
    var sel = document.getElementById('p170-scen');
    Object.keys(SCEN).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = SCEN[k].label; sel.appendChild(o); });
    document.getElementById('p170-collapse').onclick = function () { document.body.classList.toggle('p170-collapsed'); };
  });
})();
