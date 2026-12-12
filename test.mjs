// Έλεγχοι λογικής: node test.mjs  (φορτώνει το <script id="logic"> από το index.html)
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const m = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
assert.ok(m, 'λείπει το <script id="logic">');
const mod = { exports: {} };
new Function('module', 'exports', m[1])(mod, mod.exports);
const L = mod.exports;

let n = 0, bridges = 0;
const ok = (c, msg) => { n++; assert.ok(c, msg); };
const eq = (a, b, msg) => { n++; assert.equal(a, b, msg); };

function clean(v, where) {
  if (v === undefined || v === null) throw new Error('undefined/null στο ' + where);
  if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('NaN/Inf στο ' + where);
  if (typeof v === 'string' && /undefined|NaN|\[object|null/.test(v)) throw new Error('κακό κείμενο στο ' + where + ': ' + v);
  if (Array.isArray(v)) v.forEach((x, i) => clean(x, where + '[' + i + ']'));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) if (k !== 'trap' && k !== 'st') clean(v[k], where + '.' + k);
}

// ---- ανεξάρτητη αριθμητική με BigInt (δεν χρησιμοποιεί τις συναρτήσεις του παιχνιδιού) ----
const bg = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
function bsum(list) { // [{n,d}] -> [num, den] ανάγωγο
  let N = 0n, D = 1n;
  for (const p of list) { N = N * BigInt(p.d) + BigInt(p.n) * D; D = D * BigInt(p.d); const g = bg(N, D) || 1n; N /= g; D /= g; }
  return [N, D];
}
const bcmp = (a, b) => { const x = a[0] * b[1], y = b[0] * a[1]; return x < y ? -1 : x > y ? 1 : 0; };
const bf = f => [BigInt(f.n), BigInt(f.d)];

// ---- βασικά ----
eq(L.gcd(12, 18), 6); eq(L.lcm(4, 6), 12);
eq(L.fmt({ n: 5, d: 4 }), '1 1/4', 'fmt 5/4');
eq(L.fmt({ n: 9, d: 4 }), '2 1/4'); eq(L.fmt({ n: 3, d: 4 }), '3/4'); eq(L.fmt({ n: 8, d: 4 }), '2'); eq(L.fmt({ n: 4, d: 8 }), '4/8');
eq(L.fmt({ n: 13, d: 6 }), '2 1/6'); eq(L.fmt({ n: 7, d: 1 }), '7');
eq(L.lab({ n: 5, d: 4, st: 'imp' }), '5/4'); eq(L.lab({ n: 6, d: 4, st: 'mix' }), '1 2/4'); eq(L.lab({ n: 3, d: 1, st: 'whole' }), '3');
ok(L.eq(L.add({ n: 1, d: 2 }, { n: 1, d: 4 }), { n: 3, d: 4 }), 'add');
ok(L.eq(L.sub({ n: 5, d: 6 }, { n: 1, d: 3 }), { n: 1, d: 2 }), 'sub');
ok(L.eq(L.mul({ n: 3, d: 1 }, { n: 2, d: 3 }), { n: 2, d: 1 }), 'mul');
eq(L.cmp({ n: 1, d: 2 }, { n: 2, d: 4 }), 0); eq(L.cmp({ n: 1, d: 3 }, { n: 1, d: 2 }), -1);
{ const t = L.toMixed({ n: 13, d: 4 }); eq(t.w, 3); eq(t.n, 1); eq(t.d, 4); }
eq(L.points(true, 3), 160); eq(L.points(false, 5), 50);
eq(L.starsFor(0), 3); eq(L.starsFor(1), 2); eq(L.starsFor(2), 1); eq(L.starsFor(3), 0);
// χωρίς floats στη λογική: gap/tray/options είναι ακέραιοι
const isInt = x => Number.isInteger(x);

// ---- γεννήτριες ----
const PER = 2000;
const stats = {};
for (let world = 1; world <= 5; world++) {
  const rng = L.mkRng(1000 + world * 7919);
  const st = stats[world] = { traps: 0, long: 0, byIdx: [0, 0, 0, 0, 0, 0] };
  for (let i = 0; i < PER; i++) {
    const idx = i % 6;
    const b = L.genBridge(world, idx, rng);
    bridges++; st.byIdx[idx]++;
    clean(b, `w${world}#${i}`);
    eq(b.world, world); eq(b.index, idx);
    ok(['build', 'bite', 'copies'].includes(b.kind), 'kind');
    eq(b.kind, world === 4 ? 'bite' : world === 5 ? 'copies' : 'build');
    ok(isInt(b.gap.n) && isInt(b.gap.d) && b.gap.n > 0 && b.gap.d > 0, 'gap ακέραιος');
    ok(b.gap.d <= 12 && b.gap.n <= 30, `όρια gap ${b.gap.n}/${b.gap.d}`);
    ok(b.tray.length >= 4 && b.tray.length <= 6 || (world === 5 && b.tray.length >= 1 && b.tray.length <= 3), 'μέγεθος ραφιού w' + world);
    eq(b.fog, world === 4 ? false : idx >= 4, 'fog');
    eq(b.ticks, idx < 2, 'ticks');
    const labels = new Set();
    for (const p of b.tray) {
      ok(isInt(p.n) && isInt(p.d) && p.n > 0 && p.d > 0, 'plank > 0');
      ok(p.d <= 12 && p.n <= 30, `όρια σανίδας ${p.n}/${p.d} w${world}`);
      ok(typeof p.label === 'string' && p.label.length > 0 && !/NaN|undefined/.test(p.label), 'label');
      eq(p.label, L.lab(p), 'label=lab');
      ok(!labels.has(p.label), 'διπλό label ' + p.label); labels.add(p.label);
    }
    const G = bf(b.gap);

    if (world <= 3) {
      // κάποιο υποσύνολο του ραφιού κάνει ακριβώς το gap (brute force) και η solution είναι ένα από αυτά
      const N = b.tray.length; let found = 0;
      for (let mask = 1; mask < (1 << N); mask++) {
        const sel = []; for (let k = 0; k < N; k++) if (mask & (1 << k)) sel.push(b.tray[k]);
        if (bcmp(bsum(sel), G) === 0) found++;
      }
      ok(found >= 1, `δεν υπάρχει λύση w${world}#${i}`);
      ok(b.solution.length >= 2 && b.solution.length <= 3, 'λύση 2–3 σανίδες');
      ok(new Set(b.solution).size === b.solution.length, 'λύση χωρίς επανάληψη');
      ok(bcmp(bsum(b.solution.map(k => b.tray[k])), G) === 0, 'η solution δεν κάνει το gap');
      const dens = new Set(b.solution.map(k => b.tray[k].d));
      if (world === 1) { eq(new Set(b.tray.map(p => p.d)).size, 1, 'w1 ένας παρονομαστής'); eq(dens.size, 1); ok(b.gap.n < b.gap.d, 'w1 gap<1'); ok([4, 5, 6, 8, 10].includes(b.gap.d), 'w1 d'); }
      if (world === 2) {
        ok(dens.size >= 2, 'w2: ≥2 παρονομαστές στη λύση');
        ok(b.gap.n < b.gap.d, 'w2 gap<1'); eq(L.gcd(b.gap.n, b.gap.d), 1, 'w2 gap ανάγωγο');
        ok(b.tray.every(p => p.n < p.d), 'w2 γνήσια κλάσματα');
      }
      if (world === 3) {
        ok(bcmp(G, [1n, 1n]) > 0 && bcmp(G, [5n, 2n]) <= 0, 'w3 gap ∈ (1, 2½]');
        ok(b.gap.n % b.gap.d !== 0, 'w3 μεικτός gap');
        eq(L.gcd(b.gap.n, b.gap.d), 1);
        ok(b.tray.some(p => p.n >= p.d), 'w3: υπάρχει ακέραιη/υπερβολική/μεικτή σανίδα');
        for (const p of b.tray) if (p.st === 'mix') ok(/^\d+ \d+\/\d+$/.test(p.label), 'mix label ' + p.label);
        for (const p of b.tray) if (p.st === 'imp') ok(/^\d+\/\d+$/.test(p.label), 'imp label ' + p.label);
      }
      // καμία σανίδα ίση με το gap · το πολύ μία μακρύτερη (w1–2)
      const longer = b.tray.filter(p => bcmp(bf(p), G) > 0).length;
      if (world <= 2) { ok(longer <= 1, 'πάνω από ένα μακρύτερο'); }
      else ok(longer <= 1, 'w3 πάνω από ένα μακρύτερο');
      if (longer) st.long++;
      for (const p of b.tray) {
        if (world === 2 || (world === 3)) ok(bcmp(bf(p), G) !== 0, `w${world}: σανίδα ίση με gap`);
        if (world === 1 && bcmp(bf(p), G) === 0) ok(b.tray.length === 4, 'w1 ίση σανίδα μόνο ως fallback');
      }
      if (b.trap) {
        st.traps++;
        eq(b.trap.kind, 'num-den-separately');
        const [a, c] = b.trap.indices.map(k => b.tray[k]);
        ok((a.n + c.n) * b.gap.d === b.gap.n * (a.d + c.d), 'trap αριθμητική');
        ok(bcmp(bsum([a, c]), G) !== 0, 'trap δεν είναι λύση');
      }
    }

    if (world === 4) {
      ok(b.A && b.B && b.R && Array.isArray(b.options), 'bite πεδία');
      ok(L.cmp(b.A, b.B) > 0, 'A > B');
      eq(b.options.length, 4); eq(b.tray.length, 4);
      const R = bsum([{ n: b.A.n * 1, d: b.A.d }, { n: -b.B.n, d: b.B.d }]);
      let hit = 0; const vals = [];
      b.options.forEach(o => { if (bcmp(bf(o), R) === 0) hit++; vals.push(bf(o)); });
      eq(hit, 1, 'ακριβώς μία σωστή επιλογή');
      ok(bcmp(bf(b.options[b.answerIndex]), R) === 0, 'answerIndex');
      for (let x = 0; x < 4; x++) for (let y = x + 1; y < 4; y++) ok(bcmp(vals[x], vals[y]) !== 0, 'επιλογές ίδιας τιμής');
      eq(b.solution[0], b.answerIndex);
      b.options.forEach(o => ok(o.kind, 'kind επιλογής'));
      if (idx >= 2) ok(b.A.d !== b.B.d, 'bite: ετερώνυμα από 3η γέφυρα');
      if (idx >= 4) {
        ok(b.A.st === 'mix', 'A μεικτός'); ok(b.A.n > b.A.d, 'A > 1');
        ok((b.A.n % b.A.d) * b.B.d < (b.B.n % b.B.d) * b.A.d, 'χρειάζεται ανάλυση μονάδας');
      }
      if (idx < 2) eq(b.A.d, b.B.d, 'bite: ομώνυμα στις 2 πρώτες');
      eq(bcmp(bf(b.gap), bf(b.A)), 0, 'gap = A');
    }

    if (world === 5) {
      ok(b.gap.n >= b.gap.d, 'w5 gap ≥ 1');
      let pairs = 0, which = null;
      b.tray.forEach((p, k) => { for (let c = 1; c <= 8; c++) if (bcmp(bsum(Array(c).fill(p)), G) === 0) { pairs++; which = [k, c]; } });
      eq(pairs, 1, 'ακριβώς ένα ζεύγος (σανίδα, πλήθος)');
      eq(which[0], b.answerPlankIndex); eq(which[1], b.answerCount);
      ok(b.answerCount >= 2 && b.answerCount <= 8, 'count');
      eq(b.solution.length, b.answerCount);
      eq(b.tray.length, idx === 0 ? 1 : idx < 3 ? 2 : 3, 'w5: 1/2/3 σανίδες ανά δείκτη');
    }

    // ---- εξηγήσεις: σωστή απάντηση + τυχαίες λάθος απαντήσεις ----
    const good = L.solutionAnswer(b);
    ok(L.judge(b, good).ok, 'η solutionAnswer πρέπει να περνά');
    const exOk = L.explain(b, good);
    ok(exOk.ok && exOk.lines.length === 1 && exOk.lines[0].length > 3, 'γραμμή επιβεβαίωσης');
    clean(exOk, 'exOk');
    const wrongs = [];
    if (b.kind === 'build') {
      for (let t = 0; t < 4; t++) {
        const k = 1 + Math.floor(rng() * b.tray.length);
        const idxs = L.mkRng(i * 31 + t); const pool = b.tray.map((_, q) => q);
        const sel = []; for (let q = 0; q < k; q++) sel.push(pool.splice(Math.floor(idxs() * pool.length), 1)[0]);
        wrongs.push(sel);
      }
      if (b.trap) wrongs.push(b.trap.indices.slice());
    } else if (b.kind === 'bite') {
      b.options.forEach((o, k) => { if (k !== b.answerIndex) wrongs.push(k); });
    } else {
      b.tray.forEach((p, k) => { for (const c of [1, 3, 8, b.answerCount - 1, b.answerCount + 1]) if (c >= 1 && c <= 8) wrongs.push({ plank: k, count: c }); });
    }
    for (const w of wrongs) {
      const j = L.judge(b, w);
      if (j.ok) continue; // το τυχαίο υποσύνολο έτυχε να είναι σωστό
      const ex = L.explain(b, w);
      ok(!ex.ok && Array.isArray(ex.lines) && ex.lines.length >= 3, 'λίγα βήματα εξήγησης');
      ex.lines.forEach(l => ok(typeof l === 'string' && l.length > 3, 'κενή γραμμή'));
      ok(ex.rule && ex.rule.length > 20, 'λείπει ο κανόνας 📒');
      clean(ex, 'ex');
      // ανεξάρτητος έλεγχος αριθμητικής
      if (b.kind === 'build') {
        const sum = bsum(w.map(k => b.tray[k]));
        const c = bcmp(sum, G);
        eq(bcmp(bf(ex.builtSum), sum), 0, 'builtSum λάθος');
        eq(ex.dir, c < 0 ? 'short' : 'long');
        const diff = bsum([{ n: Number(sum[0]), d: Number(sum[1]) }, { n: -b.gap.n, d: b.gap.d }]);
        const absd = [diff[0] < 0n ? -diff[0] : diff[0], diff[1]];
        eq(bcmp(bf(ex.diff), absd), 0, 'diff λάθος');
        // το κείμενο «Έλειπε/Περίσσευε» περιέχει τη σωστή διαφορά (σε μορφή n/d πάνω από Ε.Κ.Π.)
        const lastCalc = ex.lines.find(l => /^(Έλειπε|Περίσσευε):/.test(l));
        ok(lastCalc, 'γραμμή διαφοράς');
        ok(lastCalc.startsWith(c < 0 ? 'Έλειπε' : 'Περίσσευε'), 'λάθος διατύπωση διαφοράς');
        // η γραμμή «Μια σωστή λύση» τελειώνει σε μορφή ίση με το gap
        const solLine = ex.lines.find(l => l.startsWith('Μια σωστή λύση'));
        ok(solLine && solLine.includes(L.fmt(b.gap)), 'λύση στην εξήγηση');
        // misconception: προσθήκη αριθμητή+αριθμητή / παρονομαστή+παρονομαστή
        if (w.length >= 2 && !!ex.note && /αριθμητή με αριθμητή/.test(ex.note)) {
          const sn = w.reduce((a, k) => a + b.tray[k].n, 0), sd = w.reduce((a, k) => a + b.tray[k].d, 0);
          ok(sn * b.gap.d === b.gap.n * sd, 'ψευδές misconception note');
        }
      } else if (b.kind === 'bite') {
        const R = bsum([{ n: b.A.n, d: b.A.d }, { n: -b.B.n, d: b.B.d }]);
        eq(bcmp(bf(ex.need), R), 0, 'need=R'); eq(ex.dir, 'wrong');
        ok(ex.lines.some(l => l.includes('Ε.Κ.Π.') || b.A.d === b.B.d), 'Ε.Κ.Π. στη δαγκωνιά');
      } else {
        const p = b.tray[w.plank], sum = bsum(Array(w.count).fill(p));
        eq(bcmp(bf(ex.builtSum), sum), 0, 'copies sum'); eq(ex.dir, bcmp(sum, G) < 0 ? 'short' : 'long');
      }
    }
  }
  console.log(`κόσμος ${world}: ${PER} γέφυρες OK (trap=${st.traps}, με «πολύ μακρύ» distractor=${st.long})`);
}
// στο w2 πρέπει να εμφανίζονται όντως «παγίδες»
ok(stats[2].traps > PER * 0.15, 'λίγες παγίδες w2: ' + stats[2].traps);

// ---- αναλλοίωτο: ποτέ γέφυρα με ένα μόνο κλάσμα ----
{
  let cnt = 0;
  const chk = (b, tag) => {
    cnt++;
    if (b.kind === 'build') {
      b.tray.forEach((p, i) => {
        ok(bcmp(bf(p), bf(b.gap)) !== 0, tag + ': μία σανίδα ίση με το κενό (' + p.n + '/' + p.d + ' = ' + b.gap.n + '/' + b.gap.d + ')');
        ok(!L.judge(b, [i]).ok, tag + ': η judge δέχεται μία σανίδα');
      });
      ok(b.solution.length >= 2, tag + ': λύση με <2 σανίδες');
      ok(new Set(b.solution).size === b.solution.length, tag + ': διπλή σανίδα στη λύση');
      ok(L.judge(b, L.solutionAnswer(b)).ok, tag + ': λύση');
    } else if (b.kind === 'copies') {
      ok(b.answerCount >= 2, tag + ': answerCount<2');
      ok(L.solutionAnswer(b).count >= 2, tag + ': solution count<2');
      b.tray.forEach((p, i) => {
        ok(!L.judge(b, { plank: i, count: 1 }).ok, tag + ': 1× δεκτό');
        ok(bcmp(bf(p), bf(b.gap)) !== 0, tag + ': σανίδα ίση με το κενό');
      });
    }
  };
  for (let seed = 1; seed <= 300; seed++) {
    for (let w = 1; w <= 5; w++) for (let i = 0; i < 6; i++) chk(L.genBridge(w, i, L.mkRng(seed * 977 + w * 31 + i)), 'w' + w + 'i' + i + 's' + seed);
    const r = L.mkRng(seed);
    for (let k = 0; k < 20; k++) chk(L.genEndless(k, r), 'endless s' + seed + ' k' + k);
  }
  console.log('αναλλοίωτο «όχι μία σανίδα»: ' + cnt + ' γέφυρες');
}
// endless
{
  const r = L.mkRng(42);
  for (let k = 0; k < 600; k++) { const b = L.genEndless(k % 40, r); clean(b, 'endless'); ok(b.world >= 1 && b.world <= 5, 'endless world'); ok(L.judge(b, L.solutionAnswer(b)).ok, 'endless λύση'); bridges++; }
}
// ντετερμινισμός με seed
{
  const a = JSON.stringify(L.genBridge(2, 3, L.mkRng(5))), c = JSON.stringify(L.genBridge(2, 3, L.mkRng(5)));
  eq(a, c, 'ίδιο seed → ίδια γέφυρα');
}
// όλα τα 17 αρχεία ήχου υπάρχουν και αναφέρονται σε index.html και sw.js
// ---- ετερώνυμα: αναγκαστικά διαφορετικοί παρονομαστές ----
{
  const chk = (b, w) => {
    const N = b.tray.length, G = bf(b.gap); let acc = 0;
    for (let mask = 1; mask < (1 << N); mask++) {
      const idxs = []; for (let k = 0; k < N; k++) if (mask & (1 << k)) idxs.push(k);
      if (L.judge(b, idxs).ok) {
        acc++;
        ok(bcmp(bsum(idxs.map(k => b.tray[k])), G) === 0, 'judge/bigint ασυμφωνία');
        ok(new Set(idxs.map(k => b.tray[k].d)).size >= 2, `w2: λύση με έναν παρονομαστή (${w})`);
      }
    }
    ok(acc >= 1, 'w2: καμία λύση ' + w);
    ok(new Set(b.solution.map(k => b.tray[k].d)).size >= 2, 'w2: solution με έναν παρονομαστή ' + w);
  };
  for (let idx = 0; idx < 6; idx++) {
    const rng = L.mkRng(5150 + idx);
    for (let i = 0; i < 400; i++) chk(L.genBridge(2, idx, rng), `idx${idx}#${i}`);
  }
  const rngE = L.mkRng(8675309); let w2e = 0;
  for (let k = 0; k < 3000; k++) { const b = L.genEndless(k % 14, rngE); if (b.world === 2) { w2e++; chk(b, 'endless#' + k); } }
  ok(w2e > 300, 'endless: αρκετές w2 γέφυρες');
}

// ---- εξάλειψη τετριμμένων λύσεων στους κόσμους 3, 4, 5 ----
{
  const nonWhole = p => p.n % p.d !== 0;
  const chk3 = (b, w) => {
    const N = b.tray.length; let acc = 0;
    for (let mask = 1; mask < (1 << N); mask++) {
      const idxs = []; for (let k = 0; k < N; k++) if (mask & (1 << k)) idxs.push(k);
      if (!L.judge(b, idxs).ok) continue;
      acc++;
      const nw = idxs.map(k => b.tray[k]).filter(nonWhole);
      ok(nw.length >= 2, `w3: λύση με <2 μη ακέραιες σανίδες (${w})`);
      ok(nw.some(p => p.n > p.d), `w3: λύση χωρίς μεικτό/υπερβολικό (${w})`);
    }
    ok(acc >= 1, 'w3: καμία λύση ' + w);
    const ns = b.solution.map(k => b.tray[k]).filter(nonWhole);
    ok(ns.length >= 2 && ns.some(p => p.n > p.d), 'w3: η solution παραβιάζει τους κανόνες ' + w);
  };
  const chk4 = (b, w) => {
    const below = b.options.filter((o, k) => k !== b.answerIndex && bcmp(bf(o), bf(b.A)) < 0).length;
    ok(below >= 2, `w4: <2 παραπλανητικές μικρότερες από την A (${w})`);
    const a = b.options[b.answerIndex];
    if (b.index >= 2 && a.d !== 1) ok(b.options.some((o, k) => k !== b.answerIndex && o.d === a.d), `w4: η σωστή έχει μοναδικό παρονομαστή (${w})`);
  };
  const chk5 = (b, w) => {
    const want = b.index === 0 ? 1 : b.index < 3 ? 2 : 3;
    eq(b.tray.length, want, 'w5 πλήθος σανίδων ' + w);
    for (let x = 0; x < b.tray.length; x++) for (let y = x + 1; y < b.tray.length; y++) ok(bcmp(bf(b.tray[x]), bf(b.tray[y])) !== 0, 'w5: ίδια τιμή σανίδων ' + w);
    b.tray.forEach((p, k) => {
      if (k === b.answerPlankIndex) return;
      for (let c = 1; c <= 8; c++) ok(bcmp(bsum(Array(c).fill(p)), bf(b.gap)) !== 0, `w5: η παραπλανητική διαιρεί το κενό (${w})`);
    });
  };
  const rule = (b, w) => { if (b.world === 3) chk3(b, w); else if (b.world === 4) chk4(b, w); else if (b.world === 5) chk5(b, w); };
  for (const world of [3, 4, 5]) for (let idx = 0; idx < 6; idx++) {
    const rng = L.mkRng(7700 + world * 10 + idx);
    for (let i = 0; i < 400; i++) rule(L.genBridge(world, idx, rng), `w${world} idx${idx}#${i}`);
  }
  const rngE = L.mkRng(31337); const seen = { 3: 0, 4: 0, 5: 0 };
  for (let k = 0; k < 3000; k++) { const b = L.genEndless(k % 14, rngE); if (seen[b.world] !== undefined) seen[b.world]++; rule(b, 'endless#' + k); }
  ok(seen[3] > 200 && seen[4] > 200 && seen[5] > 200, 'endless: αρκετές γέφυρες w3–5');
}

{
  const names = fs.readdirSync(path.join(dir, 'audio')).filter(f => f.endsWith('.mp3')).sort();
  eq(names.length, 17, '17 αρχεία ήχου');
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  for (const f of names) {
    ok(sw.includes('./audio/' + f), 'sw.js δεν έχει ' + f);
    ok(html.includes("'" + f.replace('.mp3', '') + "'"), 'index.html δεν αναφέρει ' + f);
  }
  ok(/const CACHE = 'troll-bridge-v4'/.test(sw), 'CACHE');
  ok(!/https?:\/\//.test(html.replace(/xmlns="[^"]*"/g, '')), 'δεν πρέπει να υπάρχουν εξωτερικές διευθύνσεις στο index.html');
}
console.log(`\nΟΛΑ ΟΚ — ${bridges} γέφυρες, ${n} έλεγχοι, 0 αποτυχίες`);
