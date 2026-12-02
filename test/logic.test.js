'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GT = require('../src/logic.js');

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _map: m
  };
}

const EN = { beggeVeier: false };
const BEGGE = { beggeVeier: true };
const par = (x) => Math.min(x.a, x.b) + 'x' + Math.max(x.a, x.b);

test('én vei, alle tabeller: 66 stykker, hvert par nøyaktig én gang', () => {
  const p = GT.generateProblems(GT.ALL_TABLES, EN, seeded(1));
  assert.equal(p.length, 66);
  assert.equal(new Set(p.map(par)).size, 66);
  assert.ok(p.every((x) => x.svar === x.a * x.b && x.a >= 0 && x.a <= 10 && x.b >= 0 && x.b <= 10));
  assert.ok(p.some((x) => x.a > x.b) && p.some((x) => x.a < x.b), 'faktorene vises i begge rekkefølger');
});

test('begge veier, alle tabeller: 121 stykker, 5×6 og 6×5 hver for seg', () => {
  const p = GT.generateProblems(GT.ALL_TABLES, BEGGE, seeded(1));
  assert.equal(p.length, 121);
  const keys = new Set(p.map((x) => x.a + 'x' + x.b));
  assert.equal(keys.size, 121);
  assert.ok(keys.has('5x6') && keys.has('6x5'));
});

test('én tabell: 11 (én vei) eller 21 (begge veier), alltid med tabellen som faktor', () => {
  const en = GT.generateProblems([7], EN, seeded(2));
  assert.equal(en.length, 11);
  assert.ok(en.every((x) => x.a === 7 || x.b === 7));
  assert.deepEqual(en.map((x) => (x.a === 7 ? x.b : x.a)).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const begge = GT.generateProblems([7], BEGGE, seeded(2));
  assert.equal(begge.length, 21);
  assert.ok(begge.every((x) => x.a === 7 || x.b === 7));
  assert.equal(begge.filter((x) => x.a === 7 && x.b === 7).length, 1);
});

test('flere tabeller: overlapp telles én gang', () => {
  const en = GT.generateProblems([6, 7, 8], EN, seeded(3));
  assert.equal(en.length, 30);
  assert.equal(new Set(en.map(par)).size, 30);
  assert.equal(GT.generateProblems([6, 7, 8], BEGGE, seeded(3)).length, 57);
});

test('antall stykker stemmer med genereringen for alle kombinasjoner av antall tabeller', () => {
  for (let k = 0; k <= 11; k++) {
    const sel = GT.ALL_TABLES.slice(0, k);
    assert.equal(GT.problemCount(sel, EN), GT.generateProblems(sel, EN).length, 'én vei k=' + k);
    assert.equal(GT.problemCount(sel, BEGGE), GT.generateProblems(sel, BEGGE).length, 'begge veier k=' + k);
  }
  assert.equal(GT.problemCount(GT.ALL_TABLES), 66, 'standard er én vei');
});

test('tabell 0 gir bare svar 0', () => {
  const p = GT.generateProblems([0], seeded(3));
  assert.equal(p.length, 11);
  assert.ok(p.every((x) => x.svar === 0));
});

test('ugyldige tabellverdier ignoreres', () => {
  assert.equal(GT.generateProblems([6, 6, '7', 11, -1, 2.5]).length, GT.problemCount([6, 7]));
  assert.equal(GT.problemCount([]), 0);
});

test('rekkefølgen blandes', () => {
  const a = GT.generateProblems(GT.ALL_TABLES, BEGGE, seeded(10)).map((x) => x.a + 'x' + x.b).join();
  const b = GT.generateProblems(GT.ALL_TABLES, BEGGE, seeded(11)).map((x) => x.a + 'x' + x.b).join();
  assert.notEqual(a, b);
});

test('uten Enter: venter til riktig antall siffer', () => {
  assert.equal(GT.autoCheck({ a: 9, b: 1 }, ''), 'vent');
  assert.equal(GT.autoCheck({ a: 9, b: 1 }, '9'), 'riktig');
  assert.equal(GT.autoCheck({ a: 9, b: 1 }, '8'), 'feil');
  assert.equal(GT.autoCheck({ a: 10, b: 10 }, '9'), 'vent');
  assert.equal(GT.autoCheck({ a: 10, b: 10 }, '99'), 'vent');
  assert.equal(GT.autoCheck({ a: 10, b: 10 }, '999'), 'feil');
  assert.equal(GT.autoCheck({ a: 10, b: 10 }, '100'), 'riktig');
  assert.equal(GT.autoCheck({ a: 0, b: 7 }, '0'), 'riktig');
  assert.equal(GT.autoCheck({ a: 0, b: 7 }, '5'), 'feil');
  assert.equal(GT.autoCheck({ a: 7, b: 8 }, '5'), 'vent');
  assert.equal(GT.autoCheck({ a: 7, b: 8 }, '54'), 'feil');
});

test('modus og listenøkler', () => {
  assert.equal(GT.modeKey({}), 'b0e1');
  assert.equal(GT.modeKey({ beggeVeier: true, medEnter: false }), 'b1e0');
  assert.equal(GT.listKey([8, 6, 7], { medEnter: false }), '6,7,8#b0e0');
  assert.deepEqual(GT.parseListKey('6,7,8#b1e0'), { tabeller: [6, 7, 8], opts: { beggeVeier: true, medEnter: false } });
  assert.equal(GT.parseListKey('6,7,8#v0'), null);
  assert.equal(GT.parseListKey('#b0e1'), null);
  assert.equal(GT.modeLabel({}), 'Én vei · med Enter');
  assert.equal(GT.modeLabel({ beggeVeier: true, medEnter: false }), 'Begge veier · uten Enter');
});

test('svarsjekk', () => {
  assert.equal(GT.checkAnswer({ a: 7, b: 8 }, '56'), true);
  assert.equal(GT.checkAnswer({ a: 7, b: 8 }, ' 56 '), true);
  assert.equal(GT.checkAnswer({ a: 7, b: 8 }, '54'), false);
  assert.equal(GT.checkAnswer({ a: 0, b: 9 }, '0'), true);
  assert.equal(GT.checkAnswer({ a: 0, b: 9 }, ''), false);
  assert.equal(GT.checkAnswer({ a: 0, b: 9 }, null), false);
  assert.equal(GT.checkAnswer({ a: 3, b: 3 }, '09'), true);
  assert.equal(GT.checkAnswer({ a: 3, b: 3 }, '9a'), false);
  assert.equal(GT.checkAnswer({ a: 3, b: 3 }, '-9'), false);
});

test('tabellnøkkel er lik uansett klikkrekkefølge', () => {
  assert.equal(GT.tableKey([8, 6, 7]), '6,7,8');
  assert.equal(GT.tableKey([6, 7, 8, 7]), '6,7,8');
  assert.equal(GT.tableKey(GT.ALL_TABLES), '0,1,2,3,4,5,6,7,8,9,10');
  assert.deepEqual(GT.tablesFromKey('6,7,8'), [6, 7, 8]);
  assert.deepEqual(GT.tablesFromKey(''), []);
});

test('tabelltekst', () => {
  assert.equal(GT.tableLabel(GT.ALL_TABLES), 'Alle tabeller');
  assert.equal(GT.tableLabel([]), 'Ingen valgt');
  assert.equal(GT.tableLabel([7]), 'Tabell 7');
  assert.equal(GT.tableLabel([8, 6, 7]), 'Tabellene 6, 7 og 8');
});

test('tidsformat', () => {
  assert.equal(GT.formatTime(0), '0:00.0');
  assert.equal(GT.formatTime(232449), '3:52.4');
  assert.equal(GT.formatTime(59999), '0:59.9');
  assert.equal(GT.formatTime(60000), '1:00.0');
  assert.equal(GT.formatTime(605000), '10:05.0');
  assert.equal(GT.formatClock(157400), '02:37.4');
  assert.equal(GT.formatClock(5000), '00:05.0');
  assert.equal(GT.formatSeconds(4000), '4,0 s');
  assert.equal(GT.formatSeconds(12345), '12,3 s');
});

function makeResults() {
  const k = GT.listKey(GT.ALL_TABLES, {});
  const r = (id, spillerId, tidMs, feil, dato, key) => ({ id, spillerId, tidMs, feil, dato: dato || '2026-01-01T00:00:00.000Z', liste: key || k });
  return [
    r('a', 'p1', 221800, 0), r('b', 'p2', 235200, 1), r('c', 'p1', 253500, 2),
    r('d', 'p3', 242600, 0), r('e', 'p4', 250100, 3), r('f', 'p2', 261000, 0),
    r('g', 'p4', 267900, 1), r('h', 'p3', 273400, 0), r('i', 'p2', 280700, 0),
    r('j', 'p1', 288300, 0), r('k', 'p4', 292000, 0), r('l', 'p3', 295800, 0),
    r('x', 'p1', 100000, 0, null, '7#b0e1'), r('y', 'p1', 90000, 0, null, GT.listKey(GT.ALL_TABLES, { medEnter: false }))
  ];
}

test('topp 10 og topp 5: sortering, samme spiller flere ganger, egen nøkkel', () => {
  const res = makeResults();
  const k = GT.listKey(GT.ALL_TABLES, {});
  const t10 = GT.topN(res, k, 10);
  assert.equal(t10.length, 10);
  assert.deepEqual(t10.map((x) => x.id), ['a', 'b', 'd', 'e', 'c', 'f', 'g', 'h', 'i', 'j']);
  assert.equal(t10.filter((x) => x.spillerId === 'p1').length, 3);
  assert.deepEqual(GT.topN(res, k, 5, 'p1').map((x) => x.id), ['a', 'c', 'j']);
  assert.deepEqual(GT.topN(res, '7#b0e1', 10).map((x) => x.id), ['x']);
  assert.deepEqual(GT.topN(res, GT.listKey(GT.ALL_TABLES, { medEnter: false }), 10).map((x) => x.id), ['y'], 'uten Enter er egen liste');
  assert.deepEqual(GT.topN(res, GT.listKey(GT.ALL_TABLES, { beggeVeier: true }), 10), [], 'begge veier er egen liste');
});

test('likhet: tid, så feil, så dato', () => {
  const k = '5#b0e1';
  const res = [
    { id: 'a', spillerId: 'p', tidMs: 1000, feil: 2, dato: '2026-01-01', liste: k },
    { id: 'b', spillerId: 'p', tidMs: 1000, feil: 1, dato: '2026-01-03', liste: k },
    { id: 'c', spillerId: 'p', tidMs: 1000, feil: 1, dato: '2026-01-02', liste: k },
    { id: 'd', spillerId: 'p', tidMs: 999, feil: 9, dato: '2026-01-09', liste: k }
  ];
  assert.deepEqual(GT.topN(res, k, 10).map((x) => x.id), ['d', 'c', 'b', 'a']);
});

test('plassering og avstand til plass 5', () => {
  const res = makeResults();
  const k = GT.listKey(GT.ALL_TABLES, {});
  const fast = { id: 'n1', spillerId: 'p4', tidMs: 230000, feil: 4, dato: '2026-12-02T00:00:00.000Z', liste: k };
  const all = res.concat([fast]);
  assert.equal(GT.placementOf(all, 'n1', k, 10), 2);
  assert.equal(GT.placementOf(all, 'n1', k, 5, 'p4'), 1);
  assert.equal(GT.behindPlace(all, fast, 5, 'p4'), null);

  const slow = { id: 'n2', spillerId: 'p2', tidMs: 400000, feil: 0, dato: '2026-12-02T00:00:00.000Z', liste: k };
  const all2 = res.concat([slow]);
  assert.equal(GT.placementOf(all2, 'n2', k, 10), 0);
  // p2 har bare 3 tider fra før, så den nye kommer inn på topp 5 som nr. 4
  assert.equal(GT.placementOf(all2, 'n2', k, 5, 'p2'), 4);
  assert.equal(GT.behindPlace(all2, slow, 5, 'p2'), null);
  // topp 10 er full: 400000 - 288300
  assert.equal(GT.behindPlace(all2, slow, 10), 111700);

  // full topp 5 for p9 og et tregt resultat
  const p9 = [1, 2, 3, 4, 5].map((i) => ({ id: 'q' + i, spillerId: 'p9', tidMs: 10000 * i, feil: 0, dato: '2026-01-01', liste: k }));
  const slow9 = { id: 'q9', spillerId: 'p9', tidMs: 54000, feil: 0, dato: '2026-12-02', liste: k };
  const all3 = p9.concat([slow9]);
  assert.equal(GT.placementOf(all3, 'q9', k, 5, 'p9'), 0);
  assert.equal(GT.behindPlace(all3, slow9, 5, 'p9'), 4000);
});

test('spillere: legg til, finn uten store/små bokstaver, endre, slett', () => {
  const d = GT.emptyData();
  const a = GT.addPlayer(d, '  Ola ', '#FF7EB6');
  assert.equal(a.navn, 'Ola');
  assert.equal(GT.findPlayerByName(d, 'OLA').id, a.id);
  assert.equal(GT.findPlayerByName(d, 'ola ').id, a.id);
  assert.throws(() => GT.addPlayer(d, 'ola'), /finnes/);
  assert.throws(() => GT.addPlayer(d, '   '), /mangler/);
  const b = GT.addPlayer(d, 'Ærlig Øystein');
  assert.equal(GT.findPlayerByName(d, 'ÆRLIG ØYSTEIN').id, b.id);
  assert.throws(() => GT.updatePlayer(d, b.id, { navn: 'Ola' }), /finnes/);
  GT.updatePlayer(d, b.id, { farge: '#5BD68A' });
  assert.equal(b.farge, '#5BD68A');
  GT.addResult(d, b.id, [7], {}, 5000, 0);
  GT.addResult(d, a.id, [7], {}, 6000, 0);
  d.sist.spillerId = b.id;
  GT.removePlayer(d, b.id);
  assert.equal(d.spillere.length, 1);
  assert.equal(d.resultater.length, 1);
  assert.equal(d.sist.spillerId, null);
});

test('lagring: lagre og laste, korrupt JSON, manglende eller blokkert lagring', () => {
  const st = memoryStorage();
  const store = GT.createStore(st);
  assert.equal(store.available, true);
  const d = GT.emptyData();
  const p = GT.addPlayer(d, 'Kari', '#5AA9FF');
  GT.addResult(d, p.id, [3, 4], { beggeVeier: true, medEnter: false }, 61234.4, 2, new Date('2026-12-02T10:00:00Z'));
  d.sist = { spillerId: p.id, tabeller: [3, 4], beggeVeier: true, medEnter: false };
  assert.equal(store.save(d), true);
  const back = store.load();
  assert.equal(back.spillere[0].navn, 'Kari');
  assert.equal(back.resultater[0].tidMs, 61234);
  assert.equal(back.resultater[0].tabellNokkel, '3,4');
  assert.equal(back.resultater[0].liste, '3,4#b1e0');
  assert.deepEqual(back.sist, { spillerId: p.id, tabeller: [3, 4], beggeVeier: true, medEnter: false });

  st.setItem(GT.STORAGE_KEY, '{ikke json');
  assert.deepEqual(store.load(), GT.emptyData());

  const none = GT.createStore(null);
  assert.equal(none.available, false);
  assert.deepEqual(none.load(), GT.emptyData());
  assert.equal(none.save(d), false);

  const blocked = GT.createStore({ getItem() { throw new Error('x'); }, setItem() { throw new Error('SecurityError'); }, removeItem() {} });
  assert.equal(blocked.available, false);
  assert.deepEqual(blocked.load(), GT.emptyData());
});

test('normalisering forkaster ugyldige data', () => {
  const d = GT.normalizeData({
    spillere: [{ id: 'p1', navn: 'Per', farge: 'gul' }, { id: 'p1', navn: 'Dup' }, { id: 'p2', navn: '' }, null],
    resultater: [
      { id: 'r1', spillerId: 'p1', tabellNokkel: '7,6', tidMs: 1000, feil: 1, dato: '2026-01-01' },
      { id: 'r2', spillerId: 'ukjent', tabellNokkel: '7', tidMs: 1000 },
      { id: 'r3', spillerId: 'p1', tabellNokkel: '', tidMs: 1000 },
      { id: 'r4', spillerId: 'p1', tabellNokkel: '7', tidMs: 'fort' }
    ],
    sist: { spillerId: 'p1', tabeller: [99, 3] }
  });
  assert.equal(d.spillere.length, 1);
  assert.equal(d.spillere[0].farge, GT.PALETTE[0].farge);
  assert.equal(d.resultater.length, 1);
  assert.equal(d.resultater[0].tabellNokkel, '6,7');
  assert.equal(d.resultater[0].liste, '6,7#v0', 'gamle resultater uten modus havner i en skjult liste');
  assert.deepEqual(d.sist.tabeller, [3]);
  assert.equal(d.sist.beggeVeier, false);
  assert.equal(d.sist.medEnter, true);
});

test('import fletter inn uten duplikater og matcher spillere på navn', () => {
  const cur = GT.emptyData();
  const a = GT.addPlayer(cur, 'Ola', '#FF7EB6');
  const r1 = GT.addResult(cur, a.id, [2], {}, 9000, 0);

  const other = GT.emptyData();
  const a2 = GT.addPlayer(other, 'ola', '#FF7EB6');
  const b2 = GT.addPlayer(other, 'Per', '#E6B422');
  GT.addResult(other, a2.id, [2], {}, 8000, 0);
  GT.addResult(other, b2.id, [2], {}, 7000, 1);
  other.resultater.push(Object.assign({}, r1));

  const m = GT.mergeData(cur, JSON.parse(JSON.stringify(other)));
  assert.equal(m.nyeSpillere, 1);
  assert.equal(m.nyeResultater, 2);
  assert.equal(m.data.spillere.length, 2);
  assert.equal(m.data.resultater.length, 3);
  assert.ok(m.data.resultater.every((r) => GT.getPlayer(m.data, r.spillerId)));
  assert.ok(m.data.resultater.every((r) => r.liste === '2#b0e1'));
  assert.equal(cur.resultater.length, 1, 'originalen endres ikke');
});
