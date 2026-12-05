/* OOHDASH-170 design prototype — bulk kitchen on/off. Mounted into the REAL captured OOH page
   (fixture mode capture, styles.css inlined). Fictional site and ticket numbers. No network calls. */
(function () {
  'use strict';
  var NOW = '16:20';
  var TKT = '48213';
  var SITE = 'The Coach &amp; Horses';

  // ---- scenarios ------------------------------------------------------------------------------
  // st: on | off | offline ; why: plain reason ; cap: the device's next timetable "on" time if today
  // res: what the dispatch returns (ok | wait | fail) ; offEnd: next due on for the OFF path
  var BASE = [
    { n: 'Fryer', st: 'off', why: 'it should have come on at 16:00', nextOn: null, res: 'ok', offNext: '11:00 tomorrow' },
    { n: 'Grill', st: 'off', why: 'it should have come on at 16:00', nextOn: null, res: 'ok', offNext: '11:00 tomorrow' },
    { n: 'Dishwasher', st: 'off', why: 'it has no timetable, so it\'s meant to stay on', nextOn: null, res: 'ok', offNext: '07:00 tomorrow' },
    { n: 'Bain-marie', st: 'off', why: 'its timetable has it off until 17:00', nextOn: '17:00', res: 'ok', offNext: '17:00' },
    { n: 'Glass washer', st: 'off', why: 'it should have come on at 16:00', nextOn: null, res: 'ok', offNext: '11:00 tomorrow' }
  ];
  function clone(a) { return a.map(function (d) { return Object.assign({}, d); }); }
  var SCEN = {
    s1: { label: '1 · All off → turn all on (all confirmed)', tile: 'allOff', devs: function () { return clone(BASE); } },
    s2: { label: '2 · All off → turn on, 2 don\'t confirm (in service → P1)', tile: 'allOff', devs: function () {
      var d = clone(BASE); d[2].res = 'wait'; d[4].res = 'fail'; return d; } },
    s3: { label: '3 · Lighthouse says all on, customer says all off', tile: 'allOff', devs: function () {
      return clone(BASE).map(function (x) { x.st = 'on'; x.why = x.n === 'Dishwasher' ? 'it has no timetable, so it stays on' : 'its timetable has it on until 22:00'; return x; }); } },
    s4: { label: '4 · Some not connecting (mixed)', tile: 'allOff', devs: function () {
      var d = clone(BASE); d[2].st = 'offline'; d[4].st = 'offline'; return d; } },
    s5: { label: '5 · Turn it all off (from Kitchen equipment)', tile: 'kitchen', devs: function () {
      return clone(BASE).map(function (x) { x.st = 'on'; x.why = x.n === 'Dishwasher' ? 'no timetable, stays on' : 'timetable has it on until 22:00'; return x; }); } }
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
  function chip(label, act, cls) { return '<button class="chip ans' + (cls ? ' ' + cls : '') + '" onclick="P170.go(\'' + act + '\')">' + label + '</button>'; }
  function warnBox(t) { return '<div class="warnbox"><b>Before you press:</b> ' + t + '</div>'; }
  function p1WarnBox() { return '<div class="p1warn"><div class="p1warn-head">🚨 This raises a P1</div><div class="p1warn-body">It sends a text message to the on-call agent straight away.</div></div>'; }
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
  function isAre(a) { return a.length === 1 ? 'is' : 'are'; }
  function itThem(a) { return a.length === 1 ? 'it' : 'them'; }
  function known(t, k) { if (!S.known.some(function (x) { return x.t === t; })) S.known.push({ t: t, k: k }); }
  function knownHtml() {
    if (!S.known.length) return '';
    return '<div class="known"><div class="known-title">What we know so far</div><ul>' + S.known.map(function (d) {
      return '<li class="stepdone"><span class="kicon">' + (d.k === 'c' ? '👤' : '🔎') + '</span><span>' + d.t + '</span></li>'; }).join('') + '</ul></div>';
  }
  function endTime(mins) { var h = 16, m = 20 + mins; h += Math.floor(m / 60); m = m % 60; return ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2); }
  function before(a, b) { return a < b; } // HH:MM strings, same day

  // ---- the state list ("what Lighthouse can see right now") -----------------------------------
  function stateWord(d) {
    if (d.st === 'on') return '<span class="tag green">On</span>';
    if (d.st === 'off') return '<span class="tag amber">Off</span>';
    return '<span class="tag grey">Not connecting</span>';
  }
  function stateList(title) {
    return '<div class="p170-list"><div class="p170-list-h">' + title + '</div>' + S.devs.map(function (d) {
      return '<div class="p170-row"><span class="p170-name">' + dyn(d.n) + '</span>' + stateWord(d) +
        '<span class="p170-why">' + (d.st === 'offline' ? 'can\'t see or switch it from here' : d.why) + '</span></div>'; }).join('') +
      '<div class="small" style="margin-top:6px">Checked at ' + dyn(NOW) + ' from this site\'s equipment list.</div></div>';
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
    var col = document.querySelector('.wsgrid > div');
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
    if (S.after) { var f = S.after; S.after = null; f(); }
  }

  // ---- "My kitchen equipment is all off" ------------------------------------------------------
  function allOffFlow() {
    var off = S.devs.filter(function (d) { return d.st === 'off'; });
    var on = S.devs.filter(function (d) { return d.st === 'on'; });
    var offline = S.devs.filter(function (d) { return d.st === 'offline'; });

    // Step 1 — the risk question, before any equipment detail (OOHDASH-159 / 146 D13 wording)
    if (S.risk === undefined) {
      return infoBox('<p>Trade means the site cannot serve customers or cannot open. Health and safety means anything that could hurt someone.</p><p>We ask this first so the dashboard knows how urgent it is if anything can\'t be switched back on from here.</p>') +
        sayBox('', 'Is there an immediate risk to trade or to anyone\'s health and safety?') +
        answers(chip('Yes', 'risk:1') + chip('No', 'risk:0'));
    }

    // Step 2 — what we found (the outcome of the check), then the next step
    if (!S._checked) {
      if (off.length) known(list(off.map(function (d) { return dyn(d.n); })) + ' ' + isAre(off) + ' switched off', 'k');
      if (on.length) known(list(on.map(function (d) { return dyn(d.n); })) + ' ' + (on.length === 1 ? 'is on and has' : 'are on and have') + ' power', 'k');
      if (offline.length) known(list(offline.map(function (d) { return dyn(d.n); })) + ' ' + (offline.length === 1 ? 'isn\'t' : 'aren\'t') + ' connecting to us', 'k');
      S._checked = 1;
    }

    // 2a. Lighthouse says everything is on → the two diagnostic questions
    if (!off.length && !offline.length) return conflictPath();

    // 2b. Nothing we can switch (everything that's off is not connecting) → panel button path
    if (!off.length) return panelPath(offline, 'none-reachable');

    // 2c. Some or all off and reachable → offer to turn them on
    if (S.step === undefined) {
      var lead = 'I can see your ' + list(off.map(function (d) { return dyn(lc(d.n)); })) + ' ' + isAre(off) + ' switched off at the moment. I can turn ' + itThem(off) + ' on from here.';
      if (offline.length) lead += ' Your ' + list(offline.map(function (d) { return dyn(lc(d.n)); })) + ' ' + (offline.length === 1 ? 'isn\'t' : 'aren\'t') + ' connecting to us, so I\'ll talk you through ' + itThem(offline) + ' after.';
      var capped = off.filter(function (d) { return d.nextOn; });
      var gtk = '<p>Turning on lasts for the time the customer picks. Each circuit then goes back to its normal timetable. Nothing in the timetable is changed.</p>' +
        (capped.length ? '<p>' + capped.map(function (d) { return 'The ' + dyn(lc(d.n)) + '\'s timetable turns it on at ' + dyn(d.nextOn) + ' anyway, so it stays on from then as normal.'; }).join(' ') + '</p>' : '');
      return stateList('What Lighthouse can see at ' + SITE + ' right now') +
        sayBox(lead, 'how long do you need ' + itThem(off) + ' on for?') + infoBox(gtk) +
        answers(chip('30 minutes', 'dur:30') + chip('1 hour', 'dur:60') + chip('2 hours', 'dur:120') + chip('They don\'t want it on', 'noon'));
    }
    if (S.step === 'noon') {
      return outcomeTicket('Kitchen equipment off — customer didn\'t want it turned on',
        'Nothing was switched from here. The IoT team checks why it went off the <b>next working day</b>.',
        'That\'s fine. I\'ve logged it, reference ' + dyn('#' + TKT) + ', so our IoT team can check why it went off the next working day.');
    }
    if (S.step === 'confirm') {
      var end = endTime(S.dur);
      var rows = off.map(function (d) {
        var e = d.nextOn && before(d.nextOn, end) ? d.nextOn : end;
        return '<li>' + dyn(d.n) + ': on until ' + dyn(e) + (e !== end ? ' (then its timetable keeps it on)' : '') + '</li>'; }).join('');
      return '<div class="reco"><b class="hd">Turn on ' + off.length + ' kitchen circuit' + (off.length > 1 ? 's' : '') + ' for ' + durLabel(S.dur) + '</b>' +
        '<ul style="margin:4px 0 0 18px">' + rows + '</ul>' +
        warnBox('this turns the equipment on at the site straight away. Make sure the customer is happy for it to come on.') +
        '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'send\')">Turn on ' + off.length + ' circuit' + (off.length > 1 ? 's' : '') + '</button><button class="btn" onclick="P170.go(\'back\')">Back</button></div></div>';
    }
    if (S.step === 'sending' || S.step === 'sent') return resultCard(off, offline, 'on');
    if (S.step === 'panel') return panelPath(S.notOn, 'after-send');
    if (S.step === 'p1') return p1Outcome();
    if (S.step === 'done') return S.doneHtml;
    return '';
  }
  function durLabel(m) { return m === 30 ? '30 minutes' : m === 60 ? '1 hour' : '2 hours'; }

  // Live per-circuit result: rows fill in as each circuit answers (one command per circuit, in turn)
  function resultCard(targets, offline, dir) {
    var end = dir === 'on' ? endTime(S.dur) : null;
    var rows = targets.map(function (d, i) {
      var r = S.results[i];
      var until = dir === 'on' ? (d.nextOn && before(d.nextOn, end) ? d.nextOn : end) : offUntil(d);
      var txt;
      if (!r) txt = '<span class="p170-ic">◌</span>' + dyn(d.n) + ': sending…';
      else if (r === 'ok') txt = '<span class="p170-ic">✅</span>' + dyn(d.n) + ': ' + dir + ' until ' + dyn(until);
      else if (r === 'wait') txt = '<span class="p170-ic">⏳</span>' + dyn(d.n) + ': sent, but it hasn\'t confirmed yet. We keep checking for 2 minutes.';
      else txt = '<span class="p170-ic">❌</span>' + dyn(d.n) + ': we couldn\'t reach it, so it wasn\'t turned ' + dir + '.';
      return '<div class="p170-res">' + txt + '</div>'; }).join('') +
      offline.map(function (d) { return '<div class="p170-res"><span class="p170-ic">—</span>' + dyn(d.n) + ': not connecting to us, so nothing was sent.</div>'; }).join('');
    var done = S.results.length === targets.length;
    if (!done) {
      return '<div class="reco"><b class="hd">Turning ' + dir + ' ' + targets.length + ' circuits, one at a time</b>' + rows +
        '<div class="small" style="margin-top:8px">You can keep talking to the customer while this runs. It usually takes a few seconds per circuit.</div></div>';
    }
    var ok = targets.filter(function (d, i) { return S.results[i] === 'ok'; });
    var unconf = targets.filter(function (d, i) { return S.results[i] !== 'ok'; });
    var notOn = unconf.concat(offline);
    S.notOn = notOn;
    var summary = ok.length + ' of ' + (targets.length + offline.length) + ' confirmed ' + dir + '.' +
      (unconf.length ? ' ' + unconf.length + ' not confirmed.' : '') + (offline.length ? ' ' + offline.length + ' not connecting, so nothing was sent.' : '') +
      (notOn.length ? ' The IoT team has been told on the ticket.' : '');
    var head = ok.length === 0 ? 'We couldn\'t turn the kitchen equipment ' + dir : 'Kitchen equipment turned ' + dir;
    var say;
    if (dir === 'on') {
      say = ok.length ? 'That\'s done for your ' + list(ok.map(function (d) { return dyn(lc(d.n)); })) + '. ' + (ok.length === 1 ? 'It' : 'They') + '\'ll be on until ' + dyn(end) + ', and then go back to the normal timetable.' : 'I\'m sorry, I couldn\'t turn your kitchen equipment on from here.';
      var capd = ok.filter(function (d) { return d.nextOn && before(d.nextOn, end); });
      if (capd.length) say += ' Your ' + list(capd.map(function (d) { return dyn(lc(d.n)); })) + ' carries on as normal from ' + dyn(capd[0].nextOn) + ', when the timetable turns it on.';
      if (unconf.length) say += ' I couldn\'t confirm your ' + list(unconf.map(function (d) { return dyn(lc(d.n)); })) + '.';
      if (offline.length) say += ' Your ' + list(offline.map(function (d) { return dyn(lc(d.n)); })) + (offline.length === 1 ? ' isn\'t' : ' aren\'t') + ' connecting to us, so I couldn\'t switch ' + itThem(offline) + '.';
      if (notOn.length) say += ' Let\'s try the button on the PowerPause panel for ' + itThem(notOn) + '.';
      say += ' I\'ve logged this for our IoT team, reference ' + dyn('#' + TKT) + ', so they can find out why it went off.';
    } else {
      say = 'That\'s done. Your ' + list(ok.map(function (d) { return dyn(lc(d.n)); })) + ' ' + (ok.length === 1 ? 'is' : 'are') + ' off now. Each one comes back on when it\'s next due on its timetable' + (S.offDur === 'next' ? '' : ', or at ' + dyn(offEnd()) + ' if that\'s sooner') + '.' +
        (notOn.length ? ' I couldn\'t confirm your ' + list(notOn.map(function (d) { return dyn(lc(d.n)); })) + ', so ' + (notOn.length === 1 ? 'it' : 'they') + ' may still be on.' : '') +
        ' I\'ve logged it, reference ' + dyn('#' + TKT) + '.';
    }
    var autolog = notOn.length
      ? '<div class="autolog">📋 We\'ve logged this automatically to the IoT helpdesk as ticket ' + tkt(TKT) + '. Some circuits didn\'t confirm or aren\'t connecting, so there may be a problem with the equipment or its internet connection.</div>'
      : '<div class="autolog">📋 We\'ve logged this automatically to the IoT helpdesk as ticket ' + tkt(TKT) + ', because we switched the kitchen equipment at the pub. You can add notes before you finish.</div>';
    var card = afterCard(head, TKT, '<div style="margin:0 0 6px">' + rows + '</div><p class="after-line"><b>' + summary + '</b></p>', say, autolog);
    var next = (dir === 'on' && notOn.length)
      ? '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'topanel\')">Talk them through the panel button</button></div>'
      : '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
    return card + next;
  }

  // Panel button (the existing OOHDASH-159 J1 script, plain words) for circuits we couldn't switch
  function panelPath(devs, mode) {
    if (S.panel === undefined) {
      var names = list(devs.map(function (d) { return dyn(lc(d.n)); }));
      var lead = mode === 'none-reachable'
        ? 'I can see your ' + names + ' ' + (devs.length === 1 ? 'isn\'t' : 'aren\'t') + ' connecting to us at the moment, so I can\'t see or switch ' + itThem(devs) + ' from here.'
        : 'Let\'s get the ' + names + ' on from the PowerPause panel.';
      var script = '<p>' + lead + '</p><p>There\'s a button for each piece of equipment on the PowerPause panel. The panel is usually by the kitchen distribution boards, behind the appliance, or on the ceiling. Every appliance we control has a Lighthouse label on it.</p>' +
        '<p>Find the button for each of them (' + names + ') and press each one <b>once</b>. Please don\'t hold them down.</p>' +
        '<p>Our team checks it automatically the next working day. It stays on until the next timetable change.</p>';
      return (mode === 'none-reachable' ? stateList('What Lighthouse can see at ' + SITE + ' right now') : '') +
        sayBox(script, 'have they come on?') +
        infoBox('Pressing the button once brings the circuit on until the next timetable change. Holding it down takes the circuit off the system, so ask them not to.<div style="margin-top:6px"><a href="#" onclick="return false">📘 Open the override guide</a></div>') +
        answers(chip('Yes, they\'ve come on', 'panel:ok') + chip('No, they haven\'t come on', 'panel:fail') + chip('They can\'t find the panel', 'panel:nopanel'));
    }
    if (S.panel === 'ok') {
      known('The rest came on with the button on the PowerPause panel', 'c');
      return outcomeTicket('Kitchen equipment on — some from the dashboard, the rest from the PowerPause panel',
        'The IoT team checks why it went off the <b>next working day</b>.',
        'Great, that\'s everything on. It\'s logged, reference ' + dyn('#' + TKT) + ', and our team checks it the next working day.');
    }
    known(S.panel === 'fail' ? 'It didn\'t come on with the button on the PowerPause panel' : 'The customer can\'t find the PowerPause panel', 'c');
    return S.risk ? p1Outcome() : outcomeTicket('Kitchen equipment off — no immediate risk',
      'Not everything came on. No immediate risk, so the IoT team picks it up the <b>next working day</b>.',
      'Thanks. It\'s logged, reference ' + dyn('#' + TKT) + '. Our IoT team picks it up the next working day and will be in touch.');
  }

  // System says on, customer says off → two customer-answerable questions, then P1 or ticket
  function conflictPath() {
    if (S.fuse === undefined) {
      return stateList('What Lighthouse can see at ' + SITE + ' right now') +
        sayBox('I can see power is reaching all your kitchen equipment from our end, so Lighthouse isn\'t switching it off. Could you check your main fuse board for me?', 'has anything on the fuse board tripped?') +
        infoBox('Lighthouse is sending power to every circuit, so the cut is somewhere after our equipment: usually a tripped switch on the fuse board.') +
        answers(chip('Something had tripped; resetting it fixed it', 'fuse:fixed') + chip('Nothing has tripped', 'fuse:no') + chip('They can\'t check', 'fuse:cant'));
    }
    if (S.fuse === 'fixed') {
      known('A switch on the fuse board had tripped; resetting it fixed it', 'c');
      return outcomeTicket('Kitchen equipment off — fuse board tripped, fixed on site',
        'Nothing was switched from here; the customer reset the fuse board. The IoT team checks why it tripped the <b>next working day</b>.',
        'Glad that\'s sorted. It\'s logged, reference ' + dyn('#' + TKT) + ', so our team can check why it tripped the next working day.');
    }
    known(S.fuse === 'no' ? 'Nothing on the fuse board has tripped' : 'The customer can\'t check the fuse board', 'c');
    if (S.how === undefined) {
      return sayBox('Thanks.', 'how can you tell it\'s all off?') +
        answers(chip('The appliances won\'t switch on', 'how:appl') + chip('The lights on the PowerPause panel are off', 'how:panel') + chip('Nothing in the kitchen has power, lights and sockets too', 'how:building'));
    }
    var howText = { appl: 'The appliances won\'t switch on', panel: 'The lights on the PowerPause panel are off', building: 'Nothing in the kitchen has power, lights and sockets too' }[S.how];
    known(howText, 'c');
    var extraSay = S.how === 'building' ? ' As the lights and sockets are off too, please also call your electrician through your usual route.' : '';
    if (S.risk) return p1Outcome(extraSay);
    return outcomeTicket('Kitchen equipment off — Lighthouse shows power on, no immediate risk',
      'Lighthouse shows power on to every circuit, so nothing could be switched from here. The IoT team picks it up the <b>next working day</b>.',
      'Thanks. Our equipment is showing power on, so I can\'t fix it from here.' + extraSay + ' It\'s logged, reference ' + dyn('#' + TKT) + ', and our IoT team picks it up the next working day.');
  }

  function outcomeTicket(subject, line, say) {
    return afterCard('Ticket created for the IoT team', TKT, '<p class="after-line">' + line + '</p><p class="after-line small">On the ticket: ' + subject + '</p>', say) +
      '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
  }
  function p1Outcome(extraSay) {
    if (!S.p1Sent) {
      return sayBox('Thanks. As there\'s an immediate risk to trade or to anyone\'s health and safety, I\'m going to raise this as urgent with our on-call team.' + (extraSay || '')) +
        infoBox('The customer said there is an immediate risk to trade or health and safety, and the kitchen equipment isn\'t all on. Lighthouse can\'t fix it from here.') +
        p1WarnBox() + '<div class="outbtns"><button class="btn danger" onclick="P170.go(\'p1send\')">Raise P1</button></div>';
    }
    return afterCard('P1 raised', TKT, '<p class="after-line">The on-call agent has been sent a text message and will call the site back.</p><p class="after-line small">On the ticket: Kitchen equipment off — risk to trade or health and safety — P1</p>',
      'That\'s raised as urgent, reference ' + dyn('#' + TKT) + '. Someone from our on-call team will call you back shortly.') +
      '<div class="outbtns"><button class="btn primary" onclick="P170.go(\'finish\')">Finish this issue</button></div>';
  }

  // ---- Kitchen equipment tile: picker with the new "Turn all of it off" chip -------------------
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
        infoBox('<p>Off never runs past each circuit\'s next timetable "on" time, so the next service isn\'t affected. The ' + dyn('dishwasher') + ' has no timetable, so if they pick "Until it\'s next due on" it comes back on at ' + dyn('07:00 tomorrow') + '.</p><p>Nothing in the timetable is changed.</p>') +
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
    else if (a === 'noon') { known('The customer doesn\'t want it turned on', 'c'); S.step = 'noon'; }
    else if (a === 'back') { S.step = undefined; S.known = S.known.filter(function (k) { return k.t.indexOf('needs it on for') < 0; }); }
    else if (a === 'send') { runSend(S.devs.filter(function (d) { return d.st === 'off'; })); return; }
    else if (a === 'topanel') { S.step = 'panel'; }
    else if (p[0] === 'panel') { S.panel = p[1]; }
    else if (p[0] === 'fuse') { S.fuse = p[1]; }
    else if (p[0] === 'how') { S.how = p[1]; }
    else if (a === 'p1send') { S.p1Sent = 1; }
    else if (a === 'kall-off') { S.kSel = '__alloff__'; }
    else if (p[0] === 'off') { S.offDur = p[1] === 'next' ? 'next' : +p[1]; known('The customer needs it off ' + (S.offDur === 'next' ? 'until it\'s next due on' : 'for ' + (S.offDur === 60 ? '1 hour' : '2 hours')), 'c'); }
    else if (a === 'offback') { S.offDur = undefined; S.known = S.known.filter(function (k) { return k.t.indexOf('needs it off') < 0; }); }
    else if (a === 'sendoff') { runSend(S.devs.filter(function (d) { return d.st === 'on'; })); return; }
    else if (a === 'finish') {
      S.step = 'done';
      S.doneHtml = '<div class="alert ok"><b>Issue finished.</b> Ticket ' + tkt(TKT) + ' is with the IoT team. When the time is up, the dashboard puts each circuit back to what its timetable says and adds a note to the same ticket.</div>' +
        '<div class="outbtns"><button class="btn" onclick="P170.home()">Back to the site</button></div>';
    }
    render();
  }
  function start(tile) {
    var sc = SCEN[document.getElementById('p170-scen').value];
    if (sc.tile !== tile) {
      // the tile clicked doesn't match the scenario: pick the first scenario for that tile
      var k = Object.keys(SCEN).find(function (x) { return SCEN[x].tile === tile; });
      document.getElementById('p170-scen').value = k; sc = SCEN[k];
    }
    S = { tile: tile, devs: sc.devs(), known: [], results: [] };
    render();
  }
  function home() { S = null; render(); }
  function pickScen() { var sc = SCEN[document.getElementById('p170-scen').value]; start(sc.tile); }
  window.P170 = { go: go, start: start, home: home, pickScen: pickScen };

  // ---- control bar ----------------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', function () {
    var bar = document.getElementById('p170-bar');
    var sel = document.getElementById('p170-scen');
    Object.keys(SCEN).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = SCEN[k].label; sel.appendChild(o); });
    document.getElementById('p170-collapse').onclick = function () { document.body.classList.toggle('p170-collapsed'); };
  });
})();
