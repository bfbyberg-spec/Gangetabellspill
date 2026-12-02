/* Gangetabellen – ren spillogikk (ingen DOM). Brukes både i nettleseren og i Node-testene. */
(function (root) {
  'use strict';

  var ALL_TABLES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  var STORAGE_KEY = 'gangetabell.v1';
  var SCHEMA_VERSION = 1;

  var PALETTE = [
    { navn: 'Rosa', farge: '#FF7EB6' },
    { navn: 'Blå', farge: '#5AA9FF' },
    { navn: 'Grønn', farge: '#5BD68A' },
    { navn: 'Gul', farge: '#E6B422' },
    { navn: 'Oransje', farge: '#FF9F43' },
    { navn: 'Lilla', farge: '#B98CFF' },
    { navn: 'Lime', farge: '#B6E35A' },
    { navn: 'Hvit', farge: '#F1F2FF' }
  ];

  /* ---------- Tabeller og stykker ---------- */

  function normalizeTables(sel) {
    var seen = {};
    var out = [];
    (sel || []).forEach(function (t) {
      var n = Number(t);
      if (Number.isInteger(n) && n >= 0 && n <= 10 && !seen[n]) {
        seen[n] = true;
        out.push(n);
      }
    });
    return out.sort(function (a, b) { return a - b; });
  }

  function tableKey(sel) {
    return normalizeTables(sel).join(',');
  }

  function tablesFromKey(key) {
    if (typeof key !== 'string' || key === '') return [];
    return normalizeTables(key.split(','));
  }

  function tableLabel(sel) {
    var t = normalizeTables(sel);
    if (t.length === ALL_TABLES.length) return 'Alle tabeller';
    if (t.length === 0) return 'Ingen valgt';
    if (t.length === 1) return 'Tabell ' + t[0];
    return 'Tabellene ' + t.slice(0, -1).join(', ') + ' og ' + t[t.length - 1];
  }

  /* ---------- Spillmodus ---------- */
  /* beggeVeier: 5×6 og 6×5 er to stykker. medEnter: svaret sendes med Enter/OK (ellers automatisk). */

  function normalizeOptions(opts) {
    opts = opts || {};
    return { beggeVeier: opts.beggeVeier === true, medEnter: opts.medEnter !== false };
  }

  function modeKey(opts) {
    var o = normalizeOptions(opts);
    return 'b' + (o.beggeVeier ? 1 : 0) + 'e' + (o.medEnter ? 1 : 0);
  }

  function optionsFromMode(mode) {
    var m = /^b([01])e([01])$/.exec(mode || '');
    return m ? { beggeVeier: m[1] === '1', medEnter: m[2] === '1' } : null;
  }

  /* Én highscore-liste per kombinasjon av tabeller og modus, f.eks. "6,7,8#b0e1". */
  function listKey(sel, opts) {
    return tableKey(sel) + '#' + modeKey(opts);
  }

  function parseListKey(key) {
    var m = /^([\d,]*)#(b[01]e[01])$/.exec(key || '');
    if (!m) return null;
    var t = normalizeTables(m[1].split(',').filter(function (x) { return x !== ''; }));
    if (!t.length) return null;
    return { tabeller: t, opts: optionsFromMode(m[2]) };
  }

  function modeLabel(opts) {
    var o = normalizeOptions(opts);
    return (o.beggeVeier ? 'Begge veier' : 'Én vei') + ' · ' + (o.medEnter ? 'med Enter' : 'uten Enter');
  }

  /* k tabeller: én vei = 11k − k(k−1)/2 stykker, begge veier = 22k − k² */
  function problemCount(sel, opts) {
    var k = normalizeTables(sel).length;
    return normalizeOptions(opts).beggeVeier ? 22 * k - k * k : 11 * k - (k * (k - 1)) / 2;
  }

  function shuffle(arr, rng) {
    var r = rng || Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /* Alle stykker der minst én faktor er en valgt tabell (0–10).
     Én vei: 5×6 og 6×5 er samme stykke, vist i tilfeldig rekkefølge.
     Begge veier: 5×6 og 6×5 er to stykker. */
  function generateProblems(sel, opts, rng) {
    if (typeof opts === 'function') { rng = opts; opts = null; }
    var r = rng || Math.random;
    var o = normalizeOptions(opts);
    var tables = normalizeTables(sel);
    var seen = {};
    var list = [];
    function add(a, b) {
      var key = o.beggeVeier ? a + 'x' + b : Math.min(a, b) + 'x' + Math.max(a, b);
      if (seen[key]) return;
      seen[key] = true;
      if (!o.beggeVeier && r() < 0.5) { var tmp = a; a = b; b = tmp; }
      list.push({ a: a, b: b, svar: a * b });
    }
    tables.forEach(function (t) {
      for (var n = 0; n <= 10; n++) {
        add(t, n);
        if (o.beggeVeier) add(n, t);
      }
    });
    return shuffle(list, r);
  }

  function checkAnswer(problem, input) {
    var s = String(input == null ? '' : input).trim();
    if (!/^\d{1,4}$/.test(s)) return false;
    return Number(s) === problem.a * problem.b;
  }

  /* Uten Enter: svaret vurderes når det har like mange siffer som fasiten.
     Gir 'vent', 'riktig' eller 'feil'. */
  function autoCheck(problem, input) {
    var s = String(input == null ? '' : input);
    var len = String(problem.a * problem.b).length;
    if (s.length < len) return 'vent';
    return checkAnswer(problem, s) ? 'riktig' : 'feil';
  }

  /* ---------- Tid ---------- */

  function splitTime(ms) {
    var tenths = Math.floor(Math.max(0, ms) / 100);
    var m = Math.floor(tenths / 600);
    var s = Math.floor((tenths % 600) / 10);
    var t = tenths % 10;
    return { m: m, s: s, t: t };
  }

  /* Til lister og resultat: 3:52.4 */
  function formatTime(ms) {
    var p = splitTime(ms);
    return p.m + ':' + (p.s < 10 ? '0' : '') + p.s + '.' + p.t;
  }

  /* Til klokken under spill: 02:37.4 */
  function formatClock(ms) {
    var p = splitTime(ms);
    return (p.m < 10 ? '0' : '') + p.m + ':' + (p.s < 10 ? '0' : '') + p.s + '.' + p.t;
  }

  function formatSeconds(ms) {
    return (Math.round(ms / 100) / 10).toFixed(1).replace('.', ',') + ' s';
  }

  /* ---------- Highscore ---------- */

  function compareResults(a, b) {
    if (a.tidMs !== b.tidMs) return a.tidMs - b.tidMs;
    if (a.feil !== b.feil) return a.feil - b.feil;
    if (a.dato < b.dato) return -1;
    if (a.dato > b.dato) return 1;
    return 0;
  }

  function listFor(results, key, spillerId) {
    return (results || []).filter(function (r) {
      return r.liste === key && (spillerId == null || r.spillerId === spillerId);
    }).slice().sort(compareResults);
  }

  function topN(results, key, n, spillerId) {
    return listFor(results, key, spillerId).slice(0, n);
  }

  /* Plass (1-basert) for et resultat som allerede ligger i results, eller 0 om det ikke er på topp n. */
  function placementOf(results, resultId, key, n, spillerId) {
    var list = topN(results, key, n, spillerId);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === resultId) return i + 1;
    }
    return 0;
  }

  /* Hvor mye tregere enn plass n (ms), når resultatet ikke kom inn og listen er full. Ellers null. */
  function behindPlace(results, result, n, spillerId) {
    var others = listFor(results, result.liste, spillerId).filter(function (r) { return r.id !== result.id; });
    if (others.length < n) return null;
    var nth = others[n - 1];
    if (compareResults(result, nth) < 0) return null;
    return result.tidMs - nth.tidMs;
  }

  /* ---------- Data og lagring ---------- */

  function emptyData() {
    return { v: SCHEMA_VERSION, spillere: [], resultater: [], sist: { spillerId: null, tabeller: ALL_TABLES.slice(), beggeVeier: false, medEnter: true } };
  }

  function makeId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function isColor(c) {
    return typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c);
  }

  function cleanName(navn) {
    return String(navn == null ? '' : navn).replace(/\s+/g, ' ').trim().slice(0, 20);
  }

  function normalizeData(raw) {
    var d = emptyData();
    if (!raw || typeof raw !== 'object') return d;
    var ids = {};
    (Array.isArray(raw.spillere) ? raw.spillere : []).forEach(function (p) {
      if (!p || typeof p.id !== 'string' || ids[p.id]) return;
      var navn = cleanName(p.navn);
      if (!navn) return;
      ids[p.id] = true;
      d.spillere.push({ id: p.id, navn: navn, farge: isColor(p.farge) ? p.farge : PALETTE[0].farge });
    });
    var rids = {};
    (Array.isArray(raw.resultater) ? raw.resultater : []).forEach(function (r) {
      if (!r || typeof r.id !== 'string' || rids[r.id] || !ids[r.spillerId]) return;
      if (typeof r.tidMs !== 'number' || !isFinite(r.tidMs) || r.tidMs < 0) return;
      var key = tableKey(tablesFromKey(r.tabellNokkel));
      if (!key) return;
      // Resultater fra før spillmodusene fantes, får en egen liste som ikke vises ("#v0").
      var parsed = parseListKey(r.liste);
      var liste = parsed ? listKey(parsed.tabeller, parsed.opts) : key + '#v0';
      rids[r.id] = true;
      d.resultater.push({
        id: r.id, spillerId: r.spillerId, tabellNokkel: key, liste: liste,
        tidMs: Math.round(r.tidMs), feil: Math.max(0, Math.floor(Number(r.feil) || 0)),
        dato: typeof r.dato === 'string' ? r.dato : new Date(0).toISOString()
      });
    });
    if (raw.sist && typeof raw.sist === 'object') {
      if (ids[raw.sist.spillerId]) d.sist.spillerId = raw.sist.spillerId;
      if (Array.isArray(raw.sist.tabeller)) d.sist.tabeller = normalizeTables(raw.sist.tabeller);
      var o = normalizeOptions(raw.sist);
      d.sist.beggeVeier = o.beggeVeier;
      d.sist.medEnter = o.medEnter;
    }
    return d;
  }

  /* storage: et objekt med getItem/setItem (localStorage) eller null. Feiler aldri. */
  function createStore(storage) {
    var ok = false;
    try {
      if (storage) {
        storage.setItem(STORAGE_KEY + '.probe', '1');
        storage.removeItem(STORAGE_KEY + '.probe');
        ok = true;
      }
    } catch (e) { ok = false; }

    return {
      available: ok,
      load: function () {
        if (!ok) return emptyData();
        try {
          var s = storage.getItem(STORAGE_KEY);
          return s ? normalizeData(JSON.parse(s)) : emptyData();
        } catch (e) {
          return emptyData();
        }
      },
      save: function (data) {
        if (!ok) return false;
        try {
          storage.setItem(STORAGE_KEY, JSON.stringify(data));
          return true;
        } catch (e) {
          return false;
        }
      }
    };
  }

  function findPlayerByName(data, navn) {
    var n = cleanName(navn).toLocaleLowerCase('nb');
    if (!n) return null;
    for (var i = 0; i < data.spillere.length; i++) {
      if (data.spillere[i].navn.toLocaleLowerCase('nb') === n) return data.spillere[i];
    }
    return null;
  }

  function getPlayer(data, id) {
    for (var i = 0; i < data.spillere.length; i++) {
      if (data.spillere[i].id === id) return data.spillere[i];
    }
    return null;
  }

  function addPlayer(data, navn, farge) {
    var clean = cleanName(navn);
    if (!clean) throw new Error('Navn mangler');
    if (findPlayerByName(data, clean)) throw new Error('Navnet finnes allerede');
    var p = { id: makeId('p'), navn: clean, farge: isColor(farge) ? farge : PALETTE[data.spillere.length % PALETTE.length].farge };
    data.spillere.push(p);
    return p;
  }

  function updatePlayer(data, id, changes) {
    var p = getPlayer(data, id);
    if (!p) throw new Error('Fant ikke spilleren');
    if (changes.navn != null) {
      var clean = cleanName(changes.navn);
      if (!clean) throw new Error('Navn mangler');
      var other = findPlayerByName(data, clean);
      if (other && other.id !== id) throw new Error('Navnet finnes allerede');
      p.navn = clean;
    }
    if (changes.farge != null && isColor(changes.farge)) p.farge = changes.farge;
    return p;
  }

  function removePlayer(data, id) {
    data.spillere = data.spillere.filter(function (p) { return p.id !== id; });
    data.resultater = data.resultater.filter(function (r) { return r.spillerId !== id; });
    if (data.sist.spillerId === id) data.sist.spillerId = null;
  }

  function addResult(data, spillerId, sel, opts, tidMs, feil, now) {
    var r = {
      id: makeId('r'), spillerId: spillerId, tabellNokkel: tableKey(sel), liste: listKey(sel, opts),
      tidMs: Math.round(tidMs), feil: feil, dato: (now || new Date()).toISOString()
    };
    data.resultater.push(r);
    return r;
  }

  /* Fletter inn en eksportfil. Spillere matches på id, deretter navn. Resultater på id. */
  function mergeData(current, incomingRaw) {
    var incoming = normalizeData(incomingRaw);
    var out = normalizeData(JSON.parse(JSON.stringify(current)));
    var idMap = {};
    incoming.spillere.forEach(function (p) {
      var match = getPlayer(out, p.id) || findPlayerByName(out, p.navn);
      if (match) {
        idMap[p.id] = match.id;
      } else {
        out.spillere.push({ id: p.id, navn: p.navn, farge: p.farge });
        idMap[p.id] = p.id;
      }
    });
    var have = {};
    out.resultater.forEach(function (r) { have[r.id] = true; });
    var added = 0;
    incoming.resultater.forEach(function (r) {
      if (have[r.id]) return;
      out.resultater.push({ id: r.id, spillerId: idMap[r.spillerId], tabellNokkel: r.tabellNokkel, liste: r.liste, tidMs: r.tidMs, feil: r.feil, dato: r.dato });
      have[r.id] = true;
      added++;
    });
    return { data: out, nyeSpillere: out.spillere.length - current.spillere.length, nyeResultater: added };
  }

  var api = {
    ALL_TABLES: ALL_TABLES, STORAGE_KEY: STORAGE_KEY, PALETTE: PALETTE,
    normalizeTables: normalizeTables, tableKey: tableKey, tablesFromKey: tablesFromKey,
    tableLabel: tableLabel, problemCount: problemCount, generateProblems: generateProblems,
    checkAnswer: checkAnswer, autoCheck: autoCheck,
    normalizeOptions: normalizeOptions, modeKey: modeKey, listKey: listKey, parseListKey: parseListKey, modeLabel: modeLabel, formatTime: formatTime, formatClock: formatClock, formatSeconds: formatSeconds,
    compareResults: compareResults, topN: topN, placementOf: placementOf, behindPlace: behindPlace,
    emptyData: emptyData, normalizeData: normalizeData, createStore: createStore,
    findPlayerByName: findPlayerByName, getPlayer: getPlayer, addPlayer: addPlayer,
    updatePlayer: updatePlayer, removePlayer: removePlayer, addResult: addResult, mergeData: mergeData,
    cleanName: cleanName
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.GT = api;
  }
})(typeof window !== 'undefined' ? window : this);
