/* Gangetabellen – brukergrensesnitt */
(function () {
  'use strict';

  var GT = window.GT;
  var $ = function (id) { return document.getElementById(id); };

  var DEBUG = /[?&]debug=1\b/.test(location.search);
  var DEBUG_STYKKER = 3;

  var storage = null;
  try { storage = window.localStorage; } catch (e) { storage = null; }
  var store = GT.createStore(storage);
  var data = store.load();

  var state = {
    skjerm: null,
    valgtSpillerId: data.sist.spillerId,
    tabeller: data.sist.tabeller.slice(),
    beggeVeier: data.sist.beggeVeier,
    medEnter: data.sist.medEnter,
    spill: null,
    resultatVistTid: 0,
    dialogAapen: false,
    dialogLukk: null,
    tastatur: false
  };

  function lagre() {
    store.save(data);
  }

  /* ---------- Hjelpere ---------- */

  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'style') e.setAttribute('style', v);
        else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  function tom(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function spillerFarge(id) {
    var p = GT.getPlayer(data, id);
    return p ? p.farge : '#3FE0D0';
  }

  function settSpillerFarge(farge) {
    document.documentElement.style.setProperty('--spiller', farge || '#3FE0D0');
  }

  function visSkjerm(navn) {
    ['oppsett', 'start', 'spill', 'resultat'].forEach(function (s) {
      $('skjerm-' + s).hidden = s !== navn;
    });
    state.skjerm = navn;
    window.scrollTo(0, 0);
  }

  /* ---------- Dialog ---------- */

  function visDialog(opts) {
    var d = $('dialog');
    $('dialog-tittel').textContent = opts.tittel || '';
    var innhold = $('dialog-innhold');
    tom(innhold);
    (opts.innhold || []).forEach(function (n) {
      innhold.appendChild(typeof n === 'string' ? el('p', { text: n }) : n);
    });
    var knapper = $('dialog-knapper');
    tom(knapper);
    var forste = null;
    (opts.knapper || [{ tekst: 'OK' }]).forEach(function (k) {
      var b = el('button', {
        type: 'button',
        class: k.hoved ? 'knapp-start' : (k.fare ? 'knapp-kant knapp-fare' : 'knapp-kant'),
        onclick: function () {
          if (k.handling && k.handling() === false) return;
          lukkDialog();
        }
      }, [k.hoved ? el('span', { class: 'pixel', text: k.tekst }) : k.tekst]);
      knapper.appendChild(b);
      if (k.fokus || (!forste && k.hoved)) forste = b;
    });
    d.querySelector('.dialog').classList.toggle('bred', !!opts.bred);
    state.dialogLukk = opts.vedLukk || null;
    state.dialogAapen = true;
    d.hidden = false;
    var fokus = opts.fokus || forste || knapper.lastChild;
    if (fokus) setTimeout(function () { fokus.focus(); }, 0);
  }

  function lukkDialog() {
    if (!state.dialogAapen) return;
    $('dialog').hidden = true;
    state.dialogAapen = false;
    var f = state.dialogLukk;
    state.dialogLukk = null;
    if (f) f();
  }

  $('dialog').addEventListener('click', function (e) {
    if (e.target === $('dialog')) lukkDialog();
  });

  function fargevelger(valgt, vedValg) {
    var box = el('div', { class: 'fargevelger', role: 'radiogroup', 'aria-label': 'Farge' });
    var gjeldende = valgt;
    function tegn() {
      Array.prototype.forEach.call(box.children, function (b) {
        b.setAttribute('aria-checked', b.getAttribute('data-farge') === gjeldende ? 'true' : 'false');
      });
    }
    GT.PALETTE.forEach(function (f) {
      box.appendChild(el('button', {
        type: 'button', role: 'radio', 'aria-label': f.navn, title: f.navn, 'data-farge': f.farge,
        style: 'background:' + f.farge,
        onclick: function () { gjeldende = f.farge; tegn(); if (vedValg) vedValg(f.farge); }
      }));
    });
    tegn();
    box.hentFarge = function () { return gjeldende; };
    return box;
  }

  function nesteLedigeFarge() {
    var brukt = data.spillere.map(function (p) { return p.farge; });
    for (var i = 0; i < GT.PALETTE.length; i++) {
      if (brukt.indexOf(GT.PALETTE[i].farge) < 0) return GT.PALETTE[i].farge;
    }
    return GT.PALETTE[0].farge;
  }

  /* ---------- Oppsett (første gang) ---------- */

  var oppsettFarge = null;

  function visOppsett() {
    visSkjerm('oppsett');
    settSpillerFarge(null);
    tegnOppsett();
    setTimeout(function () { $('oppsett-navn').focus(); }, 0);
  }

  function tegnOppsett() {
    var liste = $('oppsett-liste');
    tom(liste);
    data.spillere.forEach(function (p) {
      liste.appendChild(el('li', { style: 'color:' + p.farge }, [
        p.navn,
        el('button', {
          type: 'button', 'aria-label': 'Fjern ' + p.navn,
          onclick: function () { GT.removePlayer(data, p.id); lagre(); tegnOppsett(); }
        }, ['×'])
      ]));
    });
    oppsettFarge = nesteLedigeFarge();
    var holder = $('oppsett-farger');
    var ny = fargevelger(oppsettFarge, function (f) { oppsettFarge = f; });
    ny.id = 'oppsett-farger';
    holder.parentNode.replaceChild(ny, holder);
    $('oppsett-ferdig').disabled = data.spillere.length === 0;
  }

  $('oppsett-skjema').addEventListener('submit', function (e) {
    e.preventDefault();
    var navn = $('oppsett-navn').value;
    try {
      GT.addPlayer(data, navn, oppsettFarge);
      lagre();
      $('oppsett-navn').value = '';
      $('oppsett-feil').textContent = '';
      tegnOppsett();
      $('oppsett-navn').focus();
    } catch (err) {
      $('oppsett-feil').textContent = err.message === 'Navn mangler' ? 'Skriv inn et navn.' : 'Det navnet finnes allerede.';
    }
  });

  $('oppsett-ferdig').addEventListener('click', function () {
    if (!data.spillere.length) return;
    if (!state.valgtSpillerId) state.valgtSpillerId = data.spillere[0].id;
    visStart();
  });

  /* ---------- Startskjerm ---------- */

  function visStart() {
    if (!data.spillere.length) { visOppsett(); return; }
    if (!GT.getPlayer(data, state.valgtSpillerId)) state.valgtSpillerId = null;
    visSkjerm('start');
    var p = GT.getPlayer(data, state.valgtSpillerId);
    $('navn').value = p ? p.navn : '';
    $('start-feil').textContent = '';
    tegnStart();
  }

  function navneSpiller() {
    return GT.findPlayerByName(data, $('navn').value);
  }

  function tegnStart() {
    var p = navneSpiller();
    state.valgtSpillerId = p ? p.id : null;
    settSpillerFarge(p ? p.farge : null);
    $('navn').classList.toggle('ukjent', !p);
    $('navn').style.color = p ? p.farge : '';
    $('navn').style.borderColor = p ? p.farge : '';

    var knapper = $('spillerknapper');
    tom(knapper);
    data.spillere.forEach(function (sp) {
      knapper.appendChild(el('button', {
        type: 'button', class: 'spillerknapp', style: 'color:' + sp.farge,
        'aria-pressed': p && p.id === sp.id ? 'true' : 'false',
        onclick: function () { $('navn').value = sp.navn; $('start-feil').textContent = ''; tegnStart(); lagreSist(); }
      }, [sp.navn]));
    });

    var tk = $('tabellknapper');
    tom(tk);
    var alle = state.tabeller.length === GT.ALL_TABLES.length;
    tk.appendChild(el('button', {
      type: 'button', class: 'tabellknapp alle', 'aria-pressed': alle ? 'true' : 'false',
      onclick: function () { state.tabeller = alle ? [] : GT.ALL_TABLES.slice(); tegnStart(); lagreSist(); }
    }, ['Alle']));
    GT.ALL_TABLES.forEach(function (t) {
      var paa = state.tabeller.indexOf(t) >= 0;
      tk.appendChild(el('button', {
        type: 'button', class: 'tabellknapp', 'aria-pressed': paa ? 'true' : 'false',
        'aria-label': 'Tabell ' + t,
        onclick: function () {
          state.tabeller = paa ? state.tabeller.filter(function (x) { return x !== t; }) : GT.normalizeTables(state.tabeller.concat([t]));
          tegnStart();
          lagreSist();
        }
      }, [String(t)]));
    });
    $('bryter-begge').setAttribute('aria-checked', state.beggeVeier ? 'true' : 'false');
    $('bryter-enter').setAttribute('aria-checked', state.medEnter ? 'true' : 'false');
    $('enter-forklaring').textContent = state.medEnter ? '' : '– svaret sendes når det har nok siffer';

    var antall = GT.problemCount(state.tabeller, valg());
    $('antall-stykker').textContent = antall + ' stykker';
    $('knapp-start').disabled = antall === 0;

    $('hs-tabeller').textContent = GT.tableLabel(state.tabeller) + ' · ' + GT.modeLabel(valg());
    var key = antall ? GT.listKey(state.tabeller, valg()) : '';
    var tomTekst = antall === 0 ? 'Velg minst én tabell.' : 'Ingen tider ennå – bli den første!';
    tegnListe($('hs-topp10'), key ? GT.topN(data.resultater, key, 10) : [], { navn: true, tom: tomTekst });
    $('hs-navn').textContent = p ? p.navn : '';
    $('hs-navn').style.color = p ? p.farge : '';
    tegnListe($('hs-topp5'), key && p ? GT.topN(data.resultater, key, 5, p.id) : [], {
      navn: false, farge: p ? p.farge : null,
      tom: !p ? 'Velg en spiller.' : tomTekst
    });
  }

  function lagreSist() {
    data.sist = { spillerId: state.valgtSpillerId, tabeller: state.tabeller.slice(), beggeVeier: state.beggeVeier, medEnter: state.medEnter };
    lagre();
  }

  function valg() {
    return { beggeVeier: state.beggeVeier, medEnter: state.medEnter };
  }

  $('bryter-begge').addEventListener('click', function () { state.beggeVeier = !state.beggeVeier; tegnStart(); lagreSist(); });
  $('bryter-enter').addEventListener('click', function () { state.medEnter = !state.medEnter; tegnStart(); lagreSist(); });

  function tegnListe(ol, rader, opts) {
    tom(ol);
    if (!rader.length) {
      ol.appendChild(el('li', { class: 'tom', text: opts.tom || '' }));
      return;
    }
    rader.forEach(function (r, i) {
      var sp = GT.getPlayer(data, r.spillerId);
      var ny = opts.nyId && r.id === opts.nyId;
      var barn = [el('span', { class: 'plass', text: (i + 1) + '.' })];
      if (opts.navn) {
        barn.push(el('span', { class: 'navn', style: ny ? null : 'color:' + (sp ? sp.farge : '#F1F2FF'), text: sp ? sp.navn : '?' }));
        if (ny) barn.push(el('span', { class: 'ny-merke blink', text: 'NY' }));
        barn.push(el('span', { class: 'tid', text: GT.formatTime(r.tidMs) }));
      } else {
        barn.push(el('span', { class: 'navn', style: ny ? null : 'color:' + (opts.farge || '#F1F2FF'), text: GT.formatTime(r.tidMs) }));
        if (ny) barn.push(el('span', { class: 'ny-merke blink', text: 'NY' }));
      }
      ol.appendChild(el('li', { class: ny ? 'ny' : null }, barn));
    });
  }

  $('navn').addEventListener('input', function () {
    $('start-feil').textContent = '';
    tegnStart();
    if (state.valgtSpillerId) lagreSist();
  });
  $('navn').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); forsokStart(); }
  });
  $('knapp-start').addEventListener('click', forsokStart);

  function forsokStart() {
    if (GT.problemCount(state.tabeller) === 0) {
      $('start-feil').textContent = 'Velg minst én gangetabell.';
      return;
    }
    var navn = GT.cleanName($('navn').value);
    if (!navn) {
      $('start-feil').textContent = 'Skriv navnet ditt eller trykk på et navn.';
      $('navn').focus();
      return;
    }
    var p = GT.findPlayerByName(data, navn);
    if (p) {
      state.valgtSpillerId = p.id;
      lagreSist();
      startSpill();
      return;
    }
    // Ny spiller: velg farge
    var velger = fargevelger(nesteLedigeFarge());
    visDialog({
      tittel: 'Ny spiller: ' + navn,
      innhold: ['Velg en farge til ' + navn + '.', velger],
      knapper: [
        { tekst: 'Avbryt' },
        {
          tekst: 'LAGRE OG START', hoved: true, handling: function () {
            var ny = GT.addPlayer(data, navn, velger.hentFarge());
            state.valgtSpillerId = ny.id;
            $('navn').value = ny.navn;
            lagreSist();
            setTimeout(startSpill, 0);
          }
        }
      ]
    });
  }

  /* ---------- Spill ---------- */

  function brukTastatur(paa) {
    state.tastatur = paa;
    $('talltastatur').hidden = !paa;
  }

  function startSpill() {
    var p = GT.getPlayer(data, state.valgtSpillerId);
    if (!p) { visStart(); return; }
    var opts = valg();
    var stykker = GT.generateProblems(state.tabeller, opts);
    if (DEBUG) stykker = stykker.slice(0, DEBUG_STYKKER);
    state.spill = {
      spillerId: p.id,
      tabeller: state.tabeller.slice(),
      opts: opts,
      stykker: stykker,
      indeks: 0,
      svar: '',
      feil: 0,
      start: 0,
      raf: 0,
      ferdig: false
    };
    settSpillerFarge(p.farge);
    brukTastatur(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    document.querySelector('#talltastatur .tast-ok').style.visibility = opts.medEnter ? '' : 'hidden';
    visSkjerm('spill');
    try { history.pushState({ spill: true }, ''); } catch (e) { /* ignorer */ }
    var rot = document.documentElement;
    if (rot.requestFullscreen && !document.fullscreenElement) {
      rot.requestFullscreen().catch(function () { /* ignorer */ });
    }
    visStykke();
    $('spill-melding').className = 'spill-melding hint';
    $('spill-melding').textContent = hintTekst();
    state.spill.start = performance.now();
    oppdaterKlokke();
  }

  function oppdaterKlokke() {
    var s = state.spill;
    if (!s || s.ferdig) return;
    $('klokke').textContent = GT.formatClock(performance.now() - s.start);
    s.raf = requestAnimationFrame(oppdaterKlokke);
  }

  function visStykke() {
    var s = state.spill;
    var st = s.stykker[s.indeks];
    var stykke = $('stykke');
    tom(stykke);
    stykke.setAttribute('aria-label', st.a + ' ganger ' + st.b);
    stykke.appendChild(el('span', { text: String(st.a) }));
    stykke.appendChild(el('span', { class: 'gange', 'aria-hidden': 'true', text: '×' }));
    stykke.appendChild(el('span', { text: String(st.b) }));
    s.svar = '';
    tegnSvar();
  }

  function hintTekst() {
    var medEnter = state.spill ? state.spill.opts.medEnter : state.medEnter;
    if (state.tastatur) return medEnter ? 'Trykk på tallene og OK' : 'Trykk på tallene';
    return medEnter ? 'Skriv svaret og trykk Enter' : 'Skriv svaret';
  }

  function tegnSvar() {
    $('svar').textContent = state.spill.svar;
  }

  function skrivSiffer(d) {
    var s = state.spill;
    if (!s || s.ferdig) return;
    if (s.svar.length >= 3) return;
    s.svar += d;
    $('svar').classList.remove('feil');
    tegnSvar();
    if (!s.opts.medEnter) {
      var status = GT.autoCheck(s.stykker[s.indeks], s.svar);
      if (status !== 'vent') vurder(status === 'riktig');
    }
  }

  function slett() {
    var s = state.spill;
    if (!s || s.ferdig) return;
    s.svar = s.svar.slice(0, -1);
    tegnSvar();
  }

  function sendSvar() {
    var s = state.spill;
    if (!s || s.ferdig || s.svar === '' || !s.opts.medEnter) return;
    vurder(GT.checkAnswer(s.stykker[s.indeks], s.svar));
  }

  function vurder(riktig) {
    var s = state.spill;
    var felt = $('svar');
    if (riktig) {
      felt.classList.remove('feil');
      felt.classList.add('riktig');
      setTimeout(function () { felt.classList.remove('riktig'); }, 180);
      $('spill-melding').textContent = '';
      s.indeks++;
      if (s.indeks >= s.stykker.length) {
        ferdigSpill();
        return;
      }
      visStykke();
    } else {
      s.feil++;
      s.svar = '';
      tegnSvar();
      felt.classList.remove('feil');
      void felt.offsetWidth; // start animasjonen på nytt
      felt.classList.add('feil');
      $('spill-melding').className = 'spill-melding';
      $('spill-melding').textContent = 'Ikke helt – prøv igjen!';
    }
  }

  function avbrytSpill() {
    var s = state.spill;
    if (!s) return;
    s.ferdig = true;
    cancelAnimationFrame(s.raf);
    state.spill = null;
    visStart();
  }

  function sporAvbryt() {
    if (!state.spill || state.dialogAapen) return;
    visDialog({
      tittel: 'Avbryte spillet?',
      innhold: ['Tiden blir ikke lagret.'],
      knapper: [
        { tekst: 'Avbryt spillet', fare: true, handling: function () { setTimeout(avbrytSpill, 0); } },
        { tekst: 'FORTSETT', hoved: true, fokus: true }
      ]
    });
  }

  function ferdigSpill() {
    var s = state.spill;
    var tidMs = performance.now() - s.start;
    s.ferdig = true;
    cancelAnimationFrame(s.raf);
    $('klokke').textContent = GT.formatClock(tidMs);
    var r = GT.addResult(data, s.spillerId, s.tabeller, s.opts, tidMs, s.feil);
    lagre();
    state.spill = null;
    visResultat(r, s.stykker.length);
  }

  $('talltastatur').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tast]');
    if (!b) return;
    var t = b.getAttribute('data-tast');
    if (t === 'slett') slett();
    else if (t === 'ok') sendSvar();
    else skrivSiffer(t);
  });

  // Hvis noen trykker på skjermen under spill, vis talltastaturet.
  $('skjerm-spill').addEventListener('touchstart', function () {
    if (!state.tastatur) {
      brukTastatur(true);
      $('spill-melding').className = 'spill-melding hint';
      $('spill-melding').textContent = hintTekst();
    }
  }, { passive: true });

  window.addEventListener('popstate', function () {
    if (state.skjerm === 'spill' && state.spill) {
      try { history.pushState({ spill: true }, ''); } catch (e) { /* ignorer */ }
      sporAvbryt();
    } else if (state.skjerm === 'resultat') {
      visStart();
    }
  });

  /* ---------- Resultat ---------- */

  function visResultat(r, antall) {
    var p = GT.getPlayer(data, r.spillerId);
    settSpillerFarge(p.farge);
    visSkjerm('resultat');
    state.resultatVistTid = performance.now();
    $('res-navn').textContent = p.navn;
    $('res-tid').textContent = GT.formatTime(r.tidMs);
    $('res-info').textContent = antall + ' stykker · ' + (r.feil === 0 ? 'ingen feil' : r.feil + (r.feil === 1 ? ' feil' : ' feil') + ' underveis');
    var liste = GT.parseListKey(r.liste);
    $('res-tabeller').textContent = GT.tableLabel(liste.tabeller) + ' · ' + GT.modeLabel(liste.opts);

    var p10 = GT.placementOf(data.resultater, r.id, r.liste, 10);
    var p5 = GT.placementOf(data.resultater, r.id, r.liste, 5, p.id);
    var merker = $('res-merker');
    tom(merker);
    if (p10) {
      merker.appendChild(el('div', { class: 'merke pa', style: 'background:#3FE0D0' }, [
        el('span', { class: 'pixel blink', text: p10 === 1 ? 'REKORD!' : 'NY!' }),
        'Plass ' + p10 + ' på topp 10'
      ]));
    } else {
      var b10 = GT.behindPlace(data.resultater, r, 10);
      merker.appendChild(el('div', { class: 'merke av', text: 'Ikke på topp 10 denne gangen' + (b10 != null ? ' – ' + GT.formatSeconds(b10) + ' fra plass 10' : '') }));
    }
    if (p5) {
      merker.appendChild(el('div', { class: 'merke pa', style: 'background:' + p.farge }, [
        el('span', { class: 'pixel blink', text: 'NY!' }),
        'Plass ' + p5 + ' på din topp 5'
      ]));
    } else {
      var b5 = GT.behindPlace(data.resultater, r, 5, p.id);
      merker.appendChild(el('div', { class: 'merke av', text: 'Ikke på din topp 5' + (b5 != null ? ' – ' + GT.formatSeconds(b5) + ' fra plass 5' : '') }));
    }

    tegnListe($('res-topp10'), GT.topN(data.resultater, r.liste, 10), { navn: true, nyId: r.id, tom: '' });
    $('res-navn-liste').textContent = p.navn;
    $('res-navn-liste').style.color = p.farge;
    tegnListe($('res-topp5'), GT.topN(data.resultater, r.liste, 5, p.id), { navn: false, farge: p.farge, nyId: r.id, tom: '' });
    setTimeout(function () { $('knapp-igjen').focus({ preventScroll: true }); }, 0);
  }

  $('knapp-igjen').addEventListener('click', function () {
    if (performance.now() - state.resultatVistTid < 600) return;
    startSpill();
  });
  $('knapp-til-start').addEventListener('click', visStart);

  /* ---------- Tastatur ---------- */

  document.addEventListener('keydown', function (e) {
    if (state.dialogAapen) {
      if (e.key === 'Escape') { e.preventDefault(); lukkDialog(); }
      return;
    }
    if (state.skjerm === 'spill' && state.spill) {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); skrivSiffer(e.key); }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); slett(); }
      else if (e.key === 'Enter') { e.preventDefault(); sendSvar(); }
      else if (e.key === 'Escape') { e.preventDefault(); sporAvbryt(); }
      return;
    }
    if (state.skjerm === 'resultat') {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (performance.now() - state.resultatVistTid > 800) startSpill();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        visStart();
      }
    }
  });

  /* ---------- Innstillinger ---------- */

  $('knapp-innstillinger').addEventListener('click', visInnstillinger);

  function visInnstillinger() {
    var spillerBoks = el('div', { class: 'innst-seksjon' }, [el('h3', { text: 'Spillere' })]);
    data.spillere.forEach(function (p) {
      var navnFelt = el('input', { class: 'tekstfelt', value: p.navn, maxlength: '20', 'aria-label': 'Navn', style: 'color:' + p.farge, spellcheck: 'false' });
      var feil = el('p', { class: 'feiltekst' });
      navnFelt.addEventListener('change', function () {
        try {
          GT.updatePlayer(data, p.id, { navn: navnFelt.value });
          lagre();
          feil.textContent = '';
        } catch (err) {
          feil.textContent = err.message === 'Navn mangler' ? 'Navnet kan ikke være tomt.' : 'Det navnet finnes allerede.';
          navnFelt.value = p.navn;
        }
      });
      var velger = fargevelger(p.farge, function (f) {
        GT.updatePlayer(data, p.id, { farge: f });
        navnFelt.style.color = f;
        lagre();
      });
      var slettKnapp = el('button', {
        type: 'button', class: 'knapp-kant knapp-fare', text: 'Slett',
        onclick: function () {
          var antall = data.resultater.filter(function (r) { return r.spillerId === p.id; }).length;
          visDialog({
            tittel: 'Slette ' + p.navn + '?',
            innhold: [p.navn + ' og ' + antall + (antall === 1 ? ' tid' : ' tider') + ' på highscore-listene blir slettet.'],
            knapper: [
              { tekst: 'Avbryt', handling: function () { setTimeout(visInnstillinger, 0); return true; } },
              { tekst: 'Slett', fare: true, handling: function () { GT.removePlayer(data, p.id); lagre(); setTimeout(visInnstillinger, 0); } }
            ]
          });
        }
      });
      spillerBoks.appendChild(el('div', { class: 'innst-spiller' }, [navnFelt, slettKnapp, velger, feil]));
    });

    var nyNavn = el('input', { class: 'tekstfelt', maxlength: '20', placeholder: 'Ny spiller', 'aria-label': 'Navn på ny spiller', spellcheck: 'false' });
    var nyVelger = fargevelger(nesteLedigeFarge());
    var nyFeil = el('p', { class: 'feiltekst' });
    var leggTil = el('button', {
      type: 'button', class: 'knapp-kant', text: 'Legg til',
      onclick: function () {
        try {
          GT.addPlayer(data, nyNavn.value, nyVelger.hentFarge());
          lagre();
          visInnstillinger();
        } catch (err) {
          nyFeil.textContent = err.message === 'Navn mangler' ? 'Skriv inn et navn.' : 'Det navnet finnes allerede.';
        }
      }
    });
    spillerBoks.appendChild(el('div', { class: 'innst-spiller' }, [nyNavn, leggTil, nyVelger, nyFeil]));

    var filInput = el('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    filInput.addEventListener('change', function () {
      var f = filInput.files && filInput.files[0];
      if (!f) return;
      var les = new FileReader();
      les.onload = function () {
        var melding;
        try {
          var m = GT.mergeData(data, JSON.parse(String(les.result)));
          data = m.data;
          lagre();
          melding = 'Importert: ' + m.nyeSpillere + ' nye spillere og ' + m.nyeResultater + ' nye tider.';
        } catch (err) {
          melding = 'Klarte ikke å lese filen. Er det en sikkerhetskopi fra Gangetabellen?';
        }
        visDialog({ tittel: 'Import', innhold: [melding], knapper: [{ tekst: 'OK', hoved: true, handling: function () { setTimeout(visInnstillinger, 0); } }] });
      };
      les.readAsText(f);
    });

    var dataBoks = el('div', { class: 'innst-seksjon' }, [
      el('h3', { text: 'Highscore og sikkerhetskopi' }),
      el('p', { class: 'liten-tekst', text: 'Highscore lagres bare på denne enheten. Ta gjerne en sikkerhetskopi innimellom. Hver kombinasjon av tabeller, «begge veier» og «Enter» har egne lister.' }),
      el('div', { class: 'innst-rad' }, [
        el('button', { type: 'button', class: 'knapp-kant', text: 'Eksporter', onclick: eksporter }),
        el('button', { type: 'button', class: 'knapp-kant', text: 'Importer', onclick: function () { filInput.click(); } }),
        el('button', {
          type: 'button', class: 'knapp-kant knapp-fare', text: 'Nullstill highscore',
          onclick: function () {
            visDialog({
              tittel: 'Nullstille highscore?',
              innhold: ['Alle ' + data.resultater.length + ' tider slettes. Spillerne beholdes. Dette kan ikke angres.'],
              knapper: [
                { tekst: 'Avbryt', handling: function () { setTimeout(visInnstillinger, 0); } },
                { tekst: 'Nullstill', fare: true, handling: function () { data.resultater = []; lagre(); setTimeout(visInnstillinger, 0); } }
              ]
            });
          }
        }),
        filInput
      ]),
      el('p', { class: 'liten-tekst', text: 'Installer som app: PC – trykk på installer-ikonet i adressefeltet i Chrome eller Edge. Android – Chrome-menyen → «Legg til på startsiden».' })
    ]);

    visDialog({
      tittel: 'Innstillinger',
      bred: true,
      innhold: [spillerBoks, dataBoks],
      knapper: [{ tekst: 'FERDIG', hoved: true }],
      vedLukk: function () { if (state.skjerm === 'start') visStart(); }
    });
  }

  function eksporter() {
    var dato = new Date();
    var navn = 'gangetabell-backup-' + dato.getFullYear() + '-' + String(dato.getMonth() + 1).padStart(2, '0') + '-' + String(dato.getDate()).padStart(2, '0') + '.json';
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: navn });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  /* ---------- Oppstart ---------- */

  if (!store.available) $('lagring-varsel').hidden = false;
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(function () { /* ignorer */ });
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* ignorer */ });
  }

  if (data.spillere.length) visStart(); else visOppsett();
})();
