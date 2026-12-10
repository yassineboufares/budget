// ABRIDINO — app logic (phase 1: Today overview + Finance + Settings)
(() => {
'use strict';
const MON = ['يناير','فبراير','مارس','أبريل','ماي','يونيو','يوليوز','غشت','شتنبر','أكتوبر','نونبر','دجنبر'];
const DAYS = ['الحد','الثنين','الثلاثا','لاربع','الخميس','الجمعة','السبت'];
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => iso(new Date());
const curYM = () => today().slice(0, 7);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (n, sign) => { const v = Math.round(Math.abs(n) * 100) / 100; const s = v.toLocaleString('fr-FR', {maximumFractionDigits: 2}).replace(/ | /g, ' '); return (sign ? (n > 0 ? '+' : n < 0 ? '−' : '') : (n < 0 ? '−' : '')) + s + ' DH'; };
const parseAmt = v => parseFloat(String(v || '').replace(/\s/g, '').replace(',', '.'));
const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
const nextM = m => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) + 1; if (mo > 12) { mo = 1; y++; } return y + '-' + pad(mo); };
const prevM = m => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1; if (mo < 1) { mo = 12; y--; } return y + '-' + pad(mo); };
const mLabel = m => MON[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const dLabel = d => { const x = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)); return DAYS[x.getDay()] + ' ' + x.getDate() + ' ' + MON[x.getMonth()]; };

// ---------- data ----------
const TYPES = ['tx', 'cat', 'recurring', 'debt', 'goal', 'saving'];
let S = {};
const DEFAULT_CATS = [
  ['out','food','ماكلة وتقدية'],['out','rent','الكرا'],['out','bills','الما والضو'],['out','phone','تيليفون وأنترنيت'],['out','move','تنقل وليصانص'],
  ['out','gear','معدات الخدمة'],['out','clothes','حوايج'],['out','health','صحة'],['out','fun','خرجات وقهوة'],['out','family','العائلة'],
  ['out','debt','خلاص سلف'],['out','other','أخرى'],
  ['in','client','خدمة مع كليان'],['in','salary','خلصة'],['in','gift','هدية / مساعدة'],['in','debt','رجوع سلف'],['in','other','أخرى']];
const catId = (kind, code) => (kind === 'out' ? 'o-' : 'i-') + code;

async function load() {
  S = {meta: {}}; TYPES.forEach(t => S[t] = []);
  (await Store.all()).forEach(r => { if (r.type === 'meta') S.meta[r.key] = r.value; else if (S[r.type]) S[r.type].push(r); });
  S.cat.sort((a, b) => (a.order || 0) - (b.order || 0));
}
async function save(rec) {
  await Store.put(rec);
  const L = S[rec.type], i = L.findIndex(x => x.id === rec.id);
  i < 0 ? L.push(rec) : L[i] = rec;
  return rec;
}
async function remove(rec) { await Store.del(rec.id); S[rec.type] = S[rec.type].filter(x => x.id !== rec.id); }
async function setMeta(key, value) { await Store.put({id: 'meta:' + key, type: 'meta', key, value}); S.meta[key] = value; }

const oldValid = x => x && x.id && x.d && (x.t === 'in' || x.t === 'out') && +x.a > 0;
const fromOld = x => ({id: String(x.id), type: 'tx', kind: x.t, amount: Math.round(+x.a * 100) / 100, cat: catId(x.t, x.c || 'other'),
  date: String(x.d).slice(0, 10), desc: String(x.n || '').slice(0, 120), note: '', createdAt: +x.ts || Date.now(), updatedAt: Date.now()});

async function firstRun() {
  const now = Date.now();
  const recs = DEFAULT_CATS.map((c, i) => ({id: catId(c[0], c[1]), type: 'cat', kind: c[0], name: c[2], budget: 0, order: i, createdAt: now, updatedAt: now}));
  // Carry over data from the first version of the app (localStorage "budget-v1"). The old copy is left untouched.
  let old = [];
  try { old = JSON.parse(localStorage.getItem('budget-v1') || '[]'); } catch (e) {}
  const moved = (Array.isArray(old) ? old : []).filter(oldValid).map(fromOld);
  await Store.putMany(recs.concat(moved, [
    {id: 'meta:seeded', type: 'meta', key: 'seeded', value: true, createdAt: now, updatedAt: now},
    {id: 'meta:migrated', type: 'meta', key: 'migrated', value: moved.length, createdAt: now, updatedAt: now}]));
  await load();
  return moved.length;
}

async function runRecurring() {
  const cur = curYM(), d = new Date().getDate(), add = [], touched = [];
  for (const r of S.recurring) {
    if (!r.active) continue;
    let m = r.last ? nextM(r.last) : r.start, changed = false;
    while (m <= cur) {
      const day = Math.min(r.day, daysIn(m));
      if (m === cur && day > d) break;
      add.push({id: Store.uid('t'), type: 'tx', kind: r.kind, amount: r.amount, cat: r.cat, date: m + '-' + pad(day), desc: r.desc, note: '', recurringId: r.id, createdAt: Date.now(), updatedAt: Date.now()});
      r.last = m; changed = true; m = nextM(m);
    }
    if (changed) { r.updatedAt = Date.now(); touched.push(r); }
  }
  if (add.length) { await Store.putMany(add.concat(touched)); await load(); toast('تزادو ' + add.length + ' ديال الحركات المتكررة'); }
}

// ---------- helpers on data ----------
const cat = id => S.cat.find(c => c.id === id);
const catName = id => (cat(id) || {name: 'بدون نوع'}).name;
const cats = kind => S.cat.filter(c => c.kind === kind && !c.archived);
const monthTx = m => S.tx.filter(t => t.date.slice(0, 7) === m);
const sums = L => { let i = 0, o = 0; L.forEach(t => t.kind === 'in' ? i += t.amount : o += t.amount); return {inc: i, out: o, net: i - o}; };
const balance = () => (+S.meta.opening || 0) + sums(S.tx).net;
const savedTotal = () => S.saving.reduce((s, x) => s + x.amount, 0);
const debtPaid = id => S.tx.filter(t => t.debtId === id).reduce((s, t) => s + t.amount, 0);
const goalSaved = id => S.saving.filter(x => x.goalId === id).reduce((s, x) => s + x.amount, 0);
function budgetRows(m) {
  const by = {};
  monthTx(m).forEach(t => { if (t.kind === 'out') by[t.cat] = (by[t.cat] || 0) + t.amount; });
  return Object.keys(Object.assign({}, by, Object.fromEntries(cats('out').filter(c => c.budget > 0).map(c => [c.id, 0]))))
    .map(id => ({id, name: catName(id), spent: by[id] || 0, budget: (cat(id) || {}).budget || 0}))
    .sort((a, b) => b.spent - a.spent || b.budget - a.budget);
}
const meterCls = (v, max) => !max ? '' : v > max ? '' : v >= .8 * max ? 'warn' : 'ok';
function alertsHtml(m) {
  return budgetRows(m).filter(r => r.budget > 0 && r.spent >= .8 * r.budget).map(r =>
    '<div class="alert ' + (r.spent > r.budget ? 'bad' : '') + '">' + (r.spent > r.budget
      ? 'فتّي الميزانية ديال «' + esc(r.name) + '» ب<b class="num">' + fmt(r.spent - r.budget) + '</b>'
      : 'قربتي تسالي الميزانية ديال «' + esc(r.name) + '»: باقي <b class="num">' + fmt(r.budget - r.spent) + '</b>') + '</div>').join('');
}
function txRow(t) {
  return '<button class="row" data-tx="' + esc(t.id) + '"><span class="t"><span>' + esc(t.desc || catName(t.cat)) + '</span><small>' +
    esc(t.desc ? catName(t.cat) : '') + (t.recurringId ? ' · متكررة' : '') + (t.note ? ' · ' + esc(t.note) : '') +
    '</small></span><span class="num ' + t.kind + '">' + (t.kind === 'in' ? '+' : '−') + fmt(t.amount) + '</span></button>';
}
function groupedTx(L) {
  const g = {}; L.forEach(t => (g[t.date] = g[t.date] || []).push(t));
  return Object.keys(g).sort().reverse().map(d => {
    const items = g[d].sort((a, b) => b.createdAt - a.createdAt), n = sums(items).net;
    return '<div class="dh"><span>' + dLabel(d) + (d === today() ? ' · اليوم' : '') + '</span><span class="num">' + fmt(n, true) + '</span></div>' + items.map(txRow).join('');
  }).join('');
}

// ---------- views ----------
let view = 'today';
const F = {m: curYM(), sub: 'month', q: '', k: 'all'};

function renderToday() {
  const t = today(), L = S.tx.filter(x => x.date === t), s = sums(L), m = curYM(), ms = sums(monthTx(m)), bal = balance(), sv = savedTotal();
  const h = new Date().getHours();
  $('v-today').innerHTML =
    '<h1>' + (h < 12 ? 'صباح الخير' : h < 18 ? 'نهارك مبروك' : 'مساء الخير') + '</h1><p class="mut" style="margin-bottom:16px">' + dLabel(t) + '</p>' +
    '<div class="quick"><button class="o" data-add="out">− صرفت</button><button class="i" data-add="in">+ دخلت</button></div>' +
    '<h2>اليوم</h2><div class="grid2"><div class="card kpi"><span class="l">صرفت اليوم</span><b class="num out">' + fmt(s.out) + '</b></div><div class="card kpi"><span class="l">دخلت اليوم</span><b class="num in">' + fmt(s.inc) + '</b></div></div>' +
    (L.length ? '<div style="margin-top:6px">' + L.sort((a, b) => b.createdAt - a.createdAt).map(txRow).join('') + '</div>' : '<p class="note">مازال ما سجلتي حتى حركة اليوم.</p>') +
    '<h2>' + MON[+m.slice(5) - 1] + ' حتى لدابا</h2><button class="card" data-go="finance" style="width:100%;text-align:start;display:block">' +
    '<span class="mut" style="font-size:13px">الباقي هاد الشهر</span><div class="num" style="font-size:30px;font-weight:700;margin:2px 0 10px;' + (ms.net < 0 ? 'color:var(--coral)' : '') + '">' + fmt(ms.net, true) + '</div>' +
    '<div class="meter ' + (ms.inc && ms.out <= ms.inc ? 'ok' : '') + '"><i style="width:' + (ms.inc ? Math.min(100, ms.out / ms.inc * 100) : ms.out ? 100 : 0) + '%"></i></div>' +
    '<p class="note">صرفتي <b class="num">' + fmt(ms.out) + '</b> من <b class="num">' + fmt(ms.inc) + '</b> اللي دخلو</p></button>' +
    alertsHtml(m) +
    '<div class="grid2" style="margin-top:10px"><div class="card kpi"><span class="l">الرصيد ديالك</span><b class="num">' + fmt(bal) + '</b></div><div class="card kpi"><span class="l">' + (sv ? 'منو مخبي للأهداف' : 'الأهداف ديال الادخار') + '</span><b class="num in">' + fmt(sv) + '</b></div></div>';
}

function renderFinance() {
  const m = F.m;
  const subs = [['month', 'الشهر'], ['compare', 'المقارنة'], ['debts', 'الديون'], ['goals', 'الادخار']];
  let h = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:4px 0 10px"><h1>المالية</h1>' +
    (F.sub === 'month' ? '<div class="mnav"><button data-m="prev" aria-label="الشهر اللي فات">›</button><span>' + mLabel(m) + '</span><button data-m="next" aria-label="الشهر الجاي">‹</button></div>' : '') + '</div>' +
    '<div class="seg" role="tablist">' + subs.map(s => '<button data-sub="' + s[0] + '" aria-pressed="' + (F.sub === s[0]) + '">' + s[1] + '</button>').join('') + '</div>';
  if (F.sub === 'month') h += monthHtml(m);
  if (F.sub === 'compare') h += compareHtml();
  if (F.sub === 'debts') h += debtsHtml();
  if (F.sub === 'goals') h += goalsHtml();
  $('v-finance').innerHTML = h;
  if (F.sub === 'month') renderTxList();
}

function monthHtml(m) {
  const L = monthTx(m), s = sums(L), cur = curYM(), past = m < cur, isCur = m === cur, dim = daysIn(m);
  let ins = '', lbl = 'الباقي هاد الشهر';
  if (!L.length) ins = isCur || past ? 'ما كاين حتى حركة فهاد الشهر.' : 'هادا شهر مازال ماجاش.';
  else if (past) { lbl = 'النتيجة ديال ' + MON[+m.slice(5) - 1]; ins = s.net >= 0 ? 'وفّرتي <b class="num">' + fmt(s.net) + '</b>' + (s.inc ? '، يعني ' + Math.round(s.net / s.inc * 100) + '% من الدخل.' : '.') : 'صرفتي كثر من داكشي اللي دخل ب<b class="num">' + fmt(-s.net) + '</b>.'; }
  else if (isCur) { lbl = 'الباقي حتى لدابا'; const el = new Date().getDate(), fixed = L.filter(t => t.kind === 'out' && (t.recurringId || t.debtId)).reduce((a, t) => a + t.amount, 0), avg = (s.out - fixed) / el;
    const later = S.recurring.filter(r => r.active && r.kind === 'out' && r.last !== m && Math.min(r.day, dim) > el).reduce((a, r) => a + r.amount, 0);
    ins = 'كتصرف فالمتوسط <b class="num">' + fmt(avg) + '</b> فالنهار' + (fixed ? ' (بلا الكرا والحركات الثابتة)' : '') + '. إلا بقيتي هكا، آخر الشهر غادي يبقى ليك تقريبا <b class="num">' + fmt(s.inc - fixed - later - avg * dim, true) + '</b>.'; }
  const br = budgetRows(m), totB = br.reduce((a, r) => a + r.budget, 0), inB = br.filter(r => r.budget).reduce((a, r) => a + r.spent, 0);
  return '<div class="card" style="margin-top:10px"><span class="mut" style="font-size:13px">' + lbl + '</span><div class="big num" style="' + (s.net < 0 ? 'color:var(--coral)' : '') + '">' + fmt(s.net, true) + '</div>' +
    '<div class="grid2"><div class="kpi"><span class="l">دخلت</span><b class="num in">' + fmt(s.inc) + '</b></div><div class="kpi"><span class="l">صرفت</span><b class="num out">' + fmt(s.out) + '</b></div></div>' +
    (totB ? '<div style="margin-top:12px"><div class="s mut" style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><span>الأنواع اللي عندها ميزانية</span><span class="num">' + fmt(inB) + ' / ' + fmt(totB) + '</span></div><div class="meter ' + meterCls(inB, totB) + '"><i style="width:' + Math.min(100, inB / totB * 100) + '%"></i></div></div>' : '') +
    '<p class="note">' + ins + '</p></div>' + alertsHtml(m) +
    '<h2>المصاريف نهار بنهار</h2><div class="fig" dir="ltr"><svg data-chart="daily" role="img" aria-label="المصاريف اليومية"></svg></div>' +
    '<div class="legend"><span><i style="background:var(--coral)"></i>صرفت</span><span><i style="background:var(--teal);border-radius:50%"></i>دخلو فلوس</span></div>' +
    '<h2>فين مشات الفلوس</h2>' + (br.length ? br.map(r => '<div class="cat"><span>' + esc(r.name) + '</span><span class="num">' + fmt(r.spent) + (r.budget ? ' <small>/ ' + fmt(r.budget) + '</small>' : '') + '</span><div class="meter ' + meterCls(r.spent, r.budget) + '"><i style="width:' + (r.budget ? Math.min(100, r.spent / r.budget * 100) : (s.out ? r.spent / s.out * 100 : 0)) + '%"></i></div></div>').join('') + '<p class="note">تقدر تحط ميزانية لكل نوع من «الإعدادات».</p>' : '<div class="empty">ملي تسجل شي مصروف غادي يبان هنا.</div>') +
    '<h2>الحركات</h2><input class="search" id="q" type="search" placeholder="قلّب بالوصف، النوع ولا الملاحظة" value="' + esc(F.q) + '">' +
    '<div class="seg">' + [['all', 'الكل'], ['out', 'المصاريف'], ['in', 'الدخل']].map(k => '<button data-k="' + k[0] + '" aria-pressed="' + (F.k === k[0]) + '">' + k[1] + '</button>').join('') + '</div><div id="txlist"></div>';
}
function renderTxList() {
  const q = F.q.trim().toLowerCase();
  const L = monthTx(F.m).filter(t => (F.k === 'all' || t.kind === F.k) && (!q || (t.desc + ' ' + t.note + ' ' + catName(t.cat)).toLowerCase().includes(q)));
  $('txlist').innerHTML = L.length ? groupedTx(L) : '<div class="empty">' + (q || F.k !== 'all' ? 'ما لقيت حتى حركة.' : 'ورك على «صرفت» ولا «دخلت» فـ «اليوم» باش تبدا.') + '</div>';
}

function compareHtml() {
  const bal = balance(), sv = savedTotal(), months = []; let m = curYM();
  for (let i = 0; i < 6; i++) { months.unshift(m); m = prevM(m); }
  const all = {}; S.tx.forEach(t => { const k = t.date.slice(0, 7); (all[k] = all[k] || []).push(t); });
  const hist = Object.keys(all).sort().reverse();
  return '<div class="card" style="margin-top:10px"><span class="mut" style="font-size:13px">الرصيد ديالك دابا</span><div class="big num">' + fmt(bal) + '</div>' +
    (sv ? '<p class="note">منو <b class="num">' + fmt(sv) + '</b> مخبي للأهداف، يعني تقدر تصرف <b class="num">' + fmt(bal - sv) + '</b>.</p>' : '<p class="note">الرصيد = ' + (+S.meta.opening ? 'الرصيد اللي بديتي بيه + ' : '') + 'كاع الدخل ناقص كاع المصاريف.</p>') + '</div>' +
    '<h2>آخر 6 شهور</h2><div class="fig" dir="ltr" style="height:180px"><svg data-chart="months" data-months="' + months.join(',') + '" role="img" aria-label="الدخل والمصاريف ديال آخر 6 شهور"></svg></div>' +
    '<div class="legend"><span><i style="background:var(--teal)"></i>دخلت</span><span><i style="background:var(--coral)"></i>صرفت</span></div>' +
    '<h2>كل شهر</h2>' + (hist.length ? hist.map(k => { const s = sums(all[k]); return '<button class="row" data-month="' + k + '"><span class="t"><span>' + mLabel(k) + '</span><small class="num">+' + fmt(s.inc) + ' · −' + fmt(s.out) + '</small></span><span class="num ' + (s.net < 0 ? 'out' : 'in') + '">' + fmt(s.net, true) + '</span></button>'; }).join('') : '<div class="empty">مازال ما كاين حتى شهر.</div>');
}

function debtsHtml() {
  const L = S.debt.slice().sort((a, b) => (b.total - debtPaid(b.id) > 0) - (a.total - debtPaid(a.id) > 0) || b.createdAt - a.createdAt);
  const owe = L.filter(d => d.dir === 'owe').reduce((s, d) => s + Math.max(0, d.total - debtPaid(d.id)), 0);
  const owed = L.filter(d => d.dir === 'owed').reduce((s, d) => s + Math.max(0, d.total - debtPaid(d.id)), 0);
  return '<div class="grid2" style="margin-top:10px"><div class="card kpi"><span class="l">عليّا</span><b class="num out">' + fmt(owe) + '</b></div><div class="card kpi"><span class="l">ليّا عند الناس</span><b class="num in">' + fmt(owed) + '</b></div></div>' +
    '<div class="bar-actions"><button class="btn pri" data-new="debt">+ سلف جديد</button></div><h2>اللائحة</h2>' +
    (L.length ? L.map(d => { const p = debtPaid(d.id), r = Math.max(0, d.total - p); return '<button class="item" data-debt="' + esc(d.id) + '"><div class="h"><span>' + esc(d.name) + '</span><span class="num ' + (d.dir === 'owe' ? 'out' : 'in') + '">' + (r ? fmt(r) : 'تخلص') + '</span></div><div class="meter ok"><i style="width:' + (d.total ? Math.min(100, p / d.total * 100) : 0) + '%"></i></div><div class="s"><span>' + (d.dir === 'owe' ? 'كنسال' : 'كيسالني') + (d.due ? ' · قبل ' + dLabel(d.due) : '') + '</span><span class="num">' + fmt(p) + ' / ' + fmt(d.total) + '</span></div></button>'; }).join('')
      : '<div class="empty">ما كاين حتى سلف. إلا تسلفتي ولا سلفتي شي حد، سجلو هنا باش تتبع شحال باقي.</div>') +
    '<p class="note">ملي كتسجل خلاص ديال شي سلف، كيتحسب مرة وحدة فالمصاريف (ولا فالدخل إلا كان ليك).</p>';
}

function goalsHtml() {
  const L = S.goal.slice().sort((a, b) => a.createdAt - b.createdAt);
  return '<div class="card" style="margin-top:10px"><span class="mut" style="font-size:13px">مخبي فالمجموع</span><div class="big num in">' + fmt(savedTotal()) + '</div><p class="note">الفلوس اللي كتخبي ما كتحسبش مصروف: كتبقى فالرصيد ولكن كتنقص من «اللي تقدر تصرف».</p></div>' +
    '<div class="bar-actions"><button class="btn pri" data-new="goal">+ هدف جديد</button></div><h2>الأهداف</h2>' +
    (L.length ? L.map(g => { const s = goalSaved(g.id); return '<button class="item" data-goal="' + esc(g.id) + '"><div class="h"><span>' + esc(g.name) + '</span><span class="num">' + Math.round(g.target ? s / g.target * 100 : 0) + '%</span></div><div class="meter ok"><i style="width:' + (g.target ? Math.min(100, s / g.target * 100) : 0) + '%"></i></div><div class="s"><span>' + (g.deadline ? 'قبل ' + dLabel(g.deadline) : '') + '</span><span class="num">' + fmt(s) + ' / ' + fmt(g.target) + '</span></div></button>'; }).join('')
      : '<div class="empty">حط هدف (سفر، كاميرا، ستوك…) وتبع شحال خبيتي ليه.</div>');
}

async function renderSettings() {
  let est = '';
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); est = 'مستعمل ' + (e.usage / 1048576).toFixed(1) + ' MB'; } } catch (e) {}
  const catList = k => cats(k).map(c => '<button class="row" data-cat="' + esc(c.id) + '"><span>' + esc(c.name) + '</span><span class="num mut">' + (k === 'out' && c.budget ? fmt(c.budget) + ' / شهر' : '') + '</span></button>').join('');
  const bk = S.meta.lastBackup;
  $('v-settings').innerHTML = '<h1 style="margin-bottom:6px">الإعدادات</h1>' +
    '<h2>أنواع المصاريف والميزانية ديال الشهر</h2>' + catList('out') + '<div class="bar-actions"><button class="btn sm" data-newcat="out">+ نوع ديال المصاريف</button></div>' +
    '<h2>أنواع الدخل</h2>' + catList('in') + '<div class="bar-actions"><button class="btn sm" data-newcat="in">+ نوع ديال الدخل</button></div>' +
    '<h2>الحركات المتكررة</h2><p class="note" style="margin:-4px 0 6px">بحال الكرا ولا الأنترنيت: كتتزاد بوحدها كل شهر فالنهار اللي اخترتي.</p>' +
    (S.recurring.length ? S.recurring.map(r => '<button class="row" data-rec="' + esc(r.id) + '"><span class="t"><span>' + esc(r.desc || catName(r.cat)) + '</span><small>كل ' + r.day + ' فالشهر' + (r.active ? '' : ' · موقفة') + '</small></span><span class="num ' + r.kind + '">' + (r.kind === 'in' ? '+' : '−') + fmt(r.amount) + '</span></button>').join('') : '') +
    '<div class="bar-actions"><button class="btn sm" data-new="recurring">+ حركة متكررة</button></div>' +
    '<h2>الرصيد اللي بديتي بيه</h2><button class="row" data-opening><span>شحال كان عندك قبل ما تبدا</span><span class="num">' + fmt(+S.meta.opening || 0) + '</span></button>' +
    '<h2>النسخة الاحتياطية</h2><p class="note" style="margin:-4px 0 8px">' + (bk ? 'آخر نسخة: ' + dLabel(bk) + '.' : 'مازال ما درتي حتى نسخة.') + ' الحسابات كيتسجلو غير فهاد التيليفون؛ دير نسخة مرة فالشهر وسجلها فـ Fichiers ولا iCloud.</p>' +
    '<div class="bar-actions"><button class="btn pri" id="exp">خرّج نسخة</button><button class="btn" id="imp">رجّع من نسخة</button><button class="btn" id="csv">نسخ CSV</button></div>' +
    '<p class="note">' + (Store.backend === 'indexeddb' ? 'التخزين: IndexedDB' : 'التخزين: localStorage') + (est ? ' · ' + est : '') + ' · ABRIDINO 1.0</p>';
}

function render() {
  ['today', 'finance', 'settings'].forEach(v => $('v-' + v).hidden = v !== view);
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.v === view ? 'page' : 'false'));
  $('today-label').textContent = dLabel(today());
  if (view === 'today') renderToday();
  if (view === 'finance') renderFinance();
  if (view === 'settings') renderSettings();
  requestAnimationFrame(drawCharts);
}
function route() { const h = location.hash.slice(1); view = ['today', 'finance', 'settings'].includes(h) ? h : 'today'; render(); }

// ---------- charts ----------
function drawCharts() {
  document.querySelectorAll('svg[data-chart]').forEach(svg => {
    const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    let s = '';
    if (svg.dataset.chart === 'daily') {
      const m = F.m, dim = daysIn(m), sp = Array(dim + 1).fill(0), gi = Array(dim + 1).fill(0);
      monthTx(m).forEach(t => { const d = +t.date.slice(8); t.kind === 'out' ? sp[d] += t.amount : gi[d] += t.amount; });
      const mx = Math.max(...sp, 1), top = 18, bot = H - 30, bw = (W - 8) / dim;
      s = '<line x1="4" x2="' + (W - 4) + '" y1="' + bot + '" y2="' + bot + '" stroke="var(--line)"/>';
      const lab = W < 520 ? [1, 10, 20, dim] : [1, 5, 10, 15, 20, 25, dim];
      for (let d = 1; d <= dim; d++) {
        const x = 4 + (d - 1) * bw, h = sp[d] / mx * (bot - top);
        if (h > 0) s += '<rect x="' + (x + bw * .15) + '" y="' + (bot - h) + '" width="' + Math.max(bw * .7, 1.5) + '" height="' + h + '" rx="2" fill="var(--coral)"/>';
        if (gi[d] > 0) s += '<circle cx="' + (x + bw / 2) + '" cy="' + (bot + 8) + '" r="3" fill="var(--teal)"/>';
        if (lab.includes(d)) s += '<text x="' + (x + bw / 2) + '" y="' + (H - 4) + '" text-anchor="middle">' + d + '</text>';
      }
      if (m === curYM()) { const x = 4 + (new Date().getDate() - .5) * bw; s += '<line x1="' + x + '" x2="' + x + '" y1="' + top + '" y2="' + bot + '" stroke="var(--teal)" stroke-dasharray="3 3"/>'; }
      if (mx > 1) s += '<text x="4" y="11">max ' + esc(fmt(mx)) + '</text>';
    } else {
      const months = svg.dataset.months.split(','), vals = months.map(m => sums(monthTx(m)));
      const mx = Math.max(1, ...vals.map(v => Math.max(v.inc, v.out))), top = 16, bot = H - 24, gw = (W - 8) / months.length, bw = Math.min(26, gw * .32);
      s = '<line x1="4" x2="' + (W - 4) + '" y1="' + bot + '" y2="' + bot + '" stroke="var(--line)"/>';
      months.forEach((m, i) => {
        const cx = 4 + gw * i + gw / 2, hi = vals[i].inc / mx * (bot - top), ho = vals[i].out / mx * (bot - top);
        if (hi) s += '<rect x="' + (cx - bw - 1) + '" y="' + (bot - hi) + '" width="' + bw + '" height="' + hi + '" rx="3" fill="var(--teal)"/>';
        if (ho) s += '<rect x="' + (cx + 1) + '" y="' + (bot - ho) + '" width="' + bw + '" height="' + ho + '" rx="3" fill="var(--coral)"/>';
        s += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + (+m.slice(5)) + '/' + m.slice(2, 4) + '</text>';
      });
    }
    svg.innerHTML = s;
  });
}
window.addEventListener('resize', drawCharts);

// ---------- sheet: transaction quick entry ----------
const panel = $('panel'), sheet = $('sheet');
const openSheet = html => { panel.innerHTML = html; sheet.classList.add('open'); };
const closeSheet = () => { sheet.classList.remove('open'); panel.innerHTML = ''; };
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

let T = null; // transaction being edited
function openTx(kind, tx, preset) {
  T = tx ? Object.assign({}, tx) : Object.assign({kind, cat: (cats(kind)[0] || {}).id, date: F.m === curYM() || view !== 'finance' ? today() : F.m + '-01', desc: '', note: '', amount: ''}, preset || {});
  const draw = () => {
    openSheet('<form id="txf" novalidate><h3>' + (tx ? 'بدّل الحركة' : T.kind === 'out' ? 'صرفت' : 'دخلت') + '</h3>' +
      (T.debtId ? '' : '<div class="kseg"><button type="button" data-kind="out" aria-pressed="' + (T.kind === 'out') + '">صرفت</button><button type="button" data-kind="in" aria-pressed="' + (T.kind === 'in') + '">دخلت</button></div>') +
      '<input class="amt" id="f-amt" inputmode="decimal" placeholder="0 DH" autocomplete="off" aria-label="المبلغ" value="' + esc(T.amount) + '">' +
      '<div class="chips" id="f-chips">' + cats(T.kind).map(c => '<button type="button" data-c="' + esc(c.id) + '" aria-pressed="' + (c.id === T.cat) + '">' + esc(c.name) + '</button>').join('') + '<button type="button" class="add" data-c="+">+ نوع جديد</button></div>' +
      '<label class="fld"><span>الوصف</span><input id="f-desc" maxlength="120" value="' + esc(T.desc) + '" placeholder="' + (T.kind === 'out' ? 'مثلا: غدا مع الفريق' : 'مثلا: مونطاج فيديو') + '"></label>' +
      '<div class="two"><label class="fld"><span>النهار</span><input id="f-date" type="date" value="' + esc(T.date) + '"></label><label class="fld"><span>ملاحظة</span><input id="f-note" maxlength="200" value="' + esc(T.note) + '"></label></div>' +
      '<p class="err" id="f-err"></p><div class="acts">' + (tx ? '<button type="button" class="del" id="f-del">حيّد</button>' : '') + '<button type="button" id="f-x">رجع</button><button class="save">سجّل</button></div></form>');
    if (!tx) setTimeout(() => $('f-amt').focus(), 50);
  };
  const keep = () => { const a = $('f-amt'); if (a) { T.amount = a.value; T.desc = $('f-desc').value; T.note = $('f-note').value; T.date = $('f-date').value; } };
  draw();
  panel.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.kind) { keep(); T.kind = b.dataset.kind; T.cat = (cats(T.kind)[0] || {}).id; draw(); }
    else if (b.dataset.c === '+') {
      keep();
      $('f-chips').insertAdjacentHTML('beforeend', '<span style="display:flex;gap:6px;width:100%"><input id="f-newcat" class="search" style="margin:0" placeholder="سمية النوع" maxlength="40"><button type="button" class="btn sm" data-c="++">زيد</button></span>');
      b.remove(); $('f-newcat').focus();
    } else if (b.dataset.c === '++') {
      const n = $('f-newcat').value.trim(); if (!n) return; keep();
      const c = await save({id: Store.uid('c'), type: 'cat', kind: T.kind, name: n.slice(0, 40), budget: 0, order: S.cat.length});
      T.cat = c.id; draw();
    } else if (b.dataset.c) { T.cat = b.dataset.c; panel.querySelectorAll('#f-chips button').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === T.cat)); }
    else if (b.id === 'f-x') closeSheet();
    else if (b.id === 'f-del') { const old = tx; await remove(old); closeSheet(); render(); toast('تحيدات', async () => { await save(old); render(); }); }
  };
  panel.onsubmit = async e => {
    e.preventDefault(); keep();
    const a = parseAmt(T.amount);
    if (!(a > 0)) { $('f-err').textContent = 'كتب المبلغ (رقم كبر من 0).'; return; }
    if (!T.cat) { $('f-err').textContent = 'ختار النوع.'; return; }
    const rec = Object.assign({}, tx || {}, {id: tx ? tx.id : Store.uid('t'), type: 'tx', kind: T.kind, amount: Math.round(a * 100) / 100, cat: T.cat, date: T.date || today(), desc: T.desc.trim(), note: T.note.trim()});
    ['debtId'].forEach(k => { if (T[k]) rec[k] = T[k]; });
    await save(rec); closeSheet();
    if (view === 'finance' && F.sub === 'month' && rec.date.slice(0, 7) !== F.m) F.m = rec.date.slice(0, 7);
    render(); toast(tx ? 'تبدلات' : 'تسجلات');
  };
}

// ---------- sheet: generic form ----------
function openForm({title, fields, data = {}, onSave, onDelete, extra = []}) {
  const fh = f => {
    const v = data[f.k] != null ? data[f.k] : (f.def != null ? f.def : '');
    if (f.type === 'select') return '<label class="fld"><span>' + f.label + '</span><select id="g-' + f.k + '">' + f.options.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
    if (f.type === 'check') return '<label class="fld" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="g-' + f.k + '" style="width:22px;min-height:22px"' + (v ? ' checked' : '') + '><span style="margin:0;color:var(--ink)">' + f.label + '</span></label>';
    if (f.type === 'textarea') return '<label class="fld"><span>' + f.label + '</span><textarea id="g-' + f.k + '">' + esc(v) + '</textarea></label>';
    return '<label class="fld"><span>' + f.label + '</span><input id="g-' + f.k + '" ' + (f.type === 'amount' ? 'inputmode="decimal"' : 'type="' + (f.type || 'text') + '"') + (f.max ? ' maxlength="' + f.max + '"' : '') + ' value="' + esc(v) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + '></label>';
  };
  openSheet('<form novalidate><h3>' + title + '</h3>' + fields.map(fh).join('') +
    (extra.length ? '<div class="bar-actions" style="margin:4px 0 6px">' + extra.map((x, i) => '<button type="button" class="btn sm" data-ex="' + i + '">' + x.label + '</button>').join('') + '</div>' : '') +
    '<p class="err" id="g-err"></p><div class="acts">' + (onDelete ? '<button type="button" class="del" id="g-del">حيّد</button>' : '') + '<button type="button" id="g-x">رجع</button><button class="save">سجّل</button></div></form>');
  panel.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'g-x') closeSheet();
    else if (b.id === 'g-del') { closeSheet(); await onDelete(); render(); }
    else if (b.dataset.ex) { closeSheet(); extra[+b.dataset.ex].fn(); }
  };
  panel.onsubmit = async e => {
    e.preventDefault();
    const v = {};
    for (const f of fields) {
      const el = $('g-' + f.k);
      v[f.k] = f.type === 'check' ? el.checked : f.type === 'amount' || f.type === 'number' ? (el.value.trim() === '' ? 0 : parseAmt(el.value)) : el.value.trim();
      if (f.req && (v[f.k] === '' || ((f.type === 'amount') && !(v[f.k] > 0)))) { $('g-err').textContent = 'عمّر «' + f.label + '».'; return; }
      if ((f.type === 'amount' || f.type === 'number') && isNaN(v[f.k])) { $('g-err').textContent = '«' + f.label + '» خاصو يكون رقم.'; return; }
    }
    await onSave(v); closeSheet(); render();
  };
}

const catOptions = kind => cats(kind).map(c => [c.id, c.name]);
function editCat(c, kind) {
  kind = c ? c.kind : kind;
  const used = c && (S.tx.some(t => t.cat === c.id) || S.recurring.some(r => r.cat === c.id));
  openForm({title: c ? 'بدّل النوع' : 'نوع جديد', data: c || {},
    fields: [{k: 'name', label: 'السمية', req: 1, max: 40}].concat(kind === 'out' ? [{k: 'budget', label: 'الميزانية ديال الشهر (DH) — خليها 0 إلا ما بغيتيش', type: 'amount'}] : []),
    onSave: v => save(Object.assign({}, c || {id: Store.uid('c'), type: 'cat', kind, order: S.cat.length}, {name: v.name, budget: v.budget || 0})),
    onDelete: c ? async () => { if (used) { await save(Object.assign({}, c, {archived: true})); toast('تخبّى. الحركات القديمة ديالو باقيين.'); } else await remove(c); } : null});
}
function editRec(r) {
  openForm({title: r ? 'بدّل الحركة المتكررة' : 'حركة متكررة جديدة', data: r || {kind: 'out', day: new Date().getDate(), active: true},
    fields: [{k: 'kind', label: 'النوع', type: 'select', options: [['out', 'مصروف'], ['in', 'دخل']]}, {k: 'amount', label: 'المبلغ (DH)', type: 'amount', req: 1},
      {k: 'cat', label: 'الفئة', type: 'select', options: catOptions('out').concat(catOptions('in').map(o => [o[0], o[1] + ' (دخل)']))},
      {k: 'desc', label: 'الوصف', max: 120, ph: 'مثلا: الكرا'}, {k: 'day', label: 'النهار فالشهر (1–31)', type: 'number', req: 1}, {k: 'active', label: 'خدامة', type: 'check'}],
    onSave: async v => {
      const day = Math.max(1, Math.min(31, Math.round(v.day) || 1));
      const c = cat(v.cat), kind = c ? c.kind : v.kind;
      await save(Object.assign({}, r || {id: Store.uid('r'), type: 'recurring', start: curYM()}, {kind, amount: Math.round(v.amount * 100) / 100, cat: v.cat, desc: v.desc, day, active: v.active}));
      await runRecurring();
    },
    onDelete: r ? () => remove(r) : null});
}
function editDebt(d) {
  const extra = d ? [{label: d.dir === 'owe' ? 'سجّل خلاص' : 'سجّل اللي رجع ليك', fn: () => openTx(d.dir === 'owe' ? 'out' : 'in', null, {cat: catId(d.dir === 'owe' ? 'out' : 'in', 'debt'), debtId: d.id, desc: (d.dir === 'owe' ? 'خلاص: ' : 'رجوع: ') + d.name, amount: Math.max(0, d.total - debtPaid(d.id)) || ''})}] : [];
  openForm({title: d ? esc(d.name) : 'سلف جديد', data: d || {dir: 'owe'}, extra,
    fields: [{k: 'dir', label: 'شكون عند شكون', type: 'select', options: [['owe', 'أنا كنسال (عليّا)'], ['owed', 'شي حد كيسالني (ليّا)']]}, {k: 'name', label: 'الشخص ولا الجهة', req: 1, max: 60},
      {k: 'total', label: 'المبلغ الكامل (DH)', type: 'amount', req: 1}, {k: 'due', label: 'آخر أجل (اختياري)', type: 'date'}, {k: 'note', label: 'ملاحظة', type: 'textarea'}],
    onSave: v => save(Object.assign({}, d || {id: Store.uid('d'), type: 'debt'}, v)),
    onDelete: d ? async () => { await remove(d); toast('تحيد السلف. الخلاصات اللي تسجلو باقيين فالحركات.'); } : null});
}
function editGoal(g) {
  const extra = g ? [{label: '+ زيد للادخار', fn: () => addSaving(g, 1)}, {label: '− سحب', fn: () => addSaving(g, -1)}] : [];
  openForm({title: g ? esc(g.name) : 'هدف جديد', data: g || {}, extra,
    fields: [{k: 'name', label: 'الهدف', req: 1, max: 60, ph: 'مثلا: كاميرا جديدة'}, {k: 'target', label: 'المبلغ اللي بغيتي (DH)', type: 'amount', req: 1}, {k: 'deadline', label: 'قبل (اختياري)', type: 'date'}],
    onSave: v => save(Object.assign({}, g || {id: Store.uid('g'), type: 'goal'}, v)),
    onDelete: g ? async () => { for (const x of S.saving.filter(x => x.goalId === g.id)) await remove(x); await remove(g); } : null});
}
function addSaving(g, sign) {
  openForm({title: (sign > 0 ? 'زيد ل«' : 'سحب من «') + esc(g.name) + '»', data: {date: today()},
    fields: [{k: 'amount', label: 'المبلغ (DH)', type: 'amount', req: 1}, {k: 'date', label: 'النهار', type: 'date'}],
    onSave: v => save({id: Store.uid('s'), type: 'saving', goalId: g.id, amount: sign * Math.round(v.amount * 100) / 100, date: v.date || today()})});
}

// ---------- backup ----------
async function exportData() {
  const name = 'abridino-' + today() + '.json';
  const blob = new Blob([JSON.stringify({app: 'abridino', v: 1, exportedAt: new Date().toISOString(), records: await Store.all()})], {type: 'application/json'});
  try {
    const f = new File([blob], name, {type: 'application/json'});
    if (navigator.canShare && navigator.canShare({files: [f]})) await navigator.share({files: [f]});
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    await setMeta('lastBackup', today()); render(); toast('النسخة واجدة');
  } catch (e) { if (e.name !== 'AbortError') toast('ماقدرتش نخرج النسخة'); }
}
$('file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    let recs = [];
    if (j && Array.isArray(j.records)) recs = j.records.filter(r => r && r.id && r.type && (TYPES.includes(r.type) || r.type === 'meta'));
    else recs = (Array.isArray(j) ? j : (j.items || [])).filter(oldValid).map(fromOld); // old "budget-v1" backup
    if (!recs.length) throw 0;
    const have = Object.fromEntries((await Store.all()).map(r => [r.id, r]));
    const newer = recs.filter(r => !have[r.id] || (r.updatedAt || 0) > (have[r.id].updatedAt || 0));
    await Store.putMany(newer); await load(); render(); toast('ترجعو ' + newer.length + ' عنصر');
  } catch (err) { toast('هاد الفيشي ماشي نسخة صحيحة'); }
});
async function copyCsv() {
  const q = s => '"' + String(s || '').replace(/"/g, '""') + '"';
  const rows = [['date', 'type', 'category', 'amount', 'description', 'note']].concat(S.tx.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(t => [t.date, t.kind === 'in' ? 'دخل' : 'صرف', q(catName(t.cat)), t.amount, q(t.desc), q(t.note)]));
  try { await navigator.clipboard.writeText(rows.map(r => r.join(',')).join('\n')); toast('تنسخات'); } catch (e) { toast('ماقدرتش ننسخ'); }
}

// ---------- toast ----------
let tt;
function toast(msg, undo) {
  $('tmsg').textContent = msg; $('undo').hidden = !undo; $('undo').onclick = async () => { $('toast').classList.remove('show'); if (undo) await undo(); };
  $('toast').classList.add('show'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('show'), undo ? 5000 : 2500);
}

// ---------- events ----------
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) location.hash = b.dataset.v; });
window.addEventListener('hashchange', route);
document.querySelector('main').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.add) openTx(d.add);
  else if (d.go) location.hash = d.go;
  else if (d.tx) { const t = S.tx.find(x => x.id === d.tx); if (t) openTx(t.kind, t); }
  else if (d.sub) { F.sub = d.sub; render(); }
  else if (d.m) { F.m = d.m === 'prev' ? prevM(F.m) : nextM(F.m); render(); }
  else if (d.k) { F.k = d.k; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderTxList(); }
  else if (d.month) { F.m = d.month; F.sub = 'month'; render(); scrollTo(0, 0); }
  else if (d.new === 'debt') editDebt();
  else if (d.new === 'goal') editGoal();
  else if (d.new === 'recurring') editRec();
  else if (d.debt) editDebt(S.debt.find(x => x.id === d.debt));
  else if (d.goal) editGoal(S.goal.find(x => x.id === d.goal));
  else if (d.cat) editCat(cat(d.cat));
  else if (d.newcat) editCat(null, d.newcat);
  else if (d.rec) editRec(S.recurring.find(x => x.id === d.rec));
  else if ('opening' in d) openForm({title: 'الرصيد اللي بديتي بيه', data: {v: S.meta.opening || 0}, fields: [{k: 'v', label: 'المبلغ (DH)', type: 'amount'}], onSave: v => setMeta('opening', v.v || 0)});
  else if (b.id === 'exp') exportData();
  else if (b.id === 'imp') $('file').click();
  else if (b.id === 'csv') copyCsv();
});
document.querySelector('main').addEventListener('input', e => { if (e.target.id === 'q') { F.q = e.target.value; renderTxList(); } });

// ---------- boot ----------
(async () => {
  await Store.init();
  await load();
  if (!S.meta.seeded) { const n = await firstRun(); if (n) setTimeout(() => toast('تنقلو ' + n + ' ديال الحركات من النسخة القديمة'), 400); }
  await runRecurring();
  route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
})();
