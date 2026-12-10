// ABRIDINO Finance (carried over from phase 1) + Settings & data management
(() => {
'use strict';
const {$, esc, fmt, pad, today, curYM, daysIn, nextM, prevM, mLabel, dLabel, dShort, MON} = A;
const S = () => A.S;

const DEFAULT_CATS = [
  ['out','food','ماكلة وتقدية'],['out','rent','الكرا'],['out','bills','الما والضو'],['out','phone','تيليفون وأنترنيت'],['out','move','تنقل وليصانص'],
  ['out','gear','معدات الخدمة'],['out','clothes','حوايج'],['out','health','صحة'],['out','fun','خرجات وقهوة'],['out','family','العائلة'],
  ['out','debt','خلاص سلف'],['out','travel','سفر'],['out','other','أخرى'],
  ['in','client','خدمة مع كليان'],['in','salary','خلصة'],['in','youtube','يوتيوب'],['in','gift','هدية / مساعدة'],['in','debt','رجوع سلف'],['in','other','أخرى']];
const catId = A.catId = (kind, code) => (kind === 'out' ? 'o-' : 'i-') + code;
const oldValid = x => x && x.id && x.d && (x.t === 'in' || x.t === 'out') && +x.a > 0;
const fromOld = A.fromOld = x => ({id: String(x.id), type: 'tx', kind: x.t, amount: Math.round(+x.a * 100) / 100, cat: catId(x.t, x.c || 'other'),
  date: String(x.d).slice(0, 10), desc: String(x.n || '').slice(0, 120), note: '', createdAt: +x.ts || Date.now(), updatedAt: Date.now()});
A.oldValid = oldValid;

A.firstRun = async () => {
  const now = Date.now();
  const recs = DEFAULT_CATS.map((c, i) => ({id: catId(c[0], c[1]), type: 'cat', kind: c[0], name: c[2], budget: 0, order: i, createdAt: now, updatedAt: now}));
  let old = [];
  try { old = JSON.parse(localStorage.getItem('budget-v1') || '[]'); } catch (e) {}
  const moved = (Array.isArray(old) ? old : []).filter(oldValid).map(fromOld);
  await Store.putMany(recs.concat(moved, [{id: 'meta:seeded', type: 'meta', key: 'seeded', value: true}, {id: 'meta:migrated', type: 'meta', key: 'migrated', value: moved.length}]));
  await A.load();
  return moved.length;
};
// categories added in later versions
A.ensureCats = async () => {
  const add = DEFAULT_CATS.map((c, i) => [c, i]).filter(([c]) => !A.get('cat', catId(c[0], c[1]))).map(([c, i]) => ({id: catId(c[0], c[1]), type: 'cat', kind: c[0], name: c[2], budget: 0, order: i, createdAt: Date.now(), updatedAt: Date.now()}));
  if (add.length) { await Store.putMany(add); await A.load(); }
};

A.runRecurring = async () => {
  const cur = curYM(), d = new Date().getDate(), add = [], touched = [];
  for (const r of S().recurring) {
    if (!r.active) continue;
    let m = r.last ? nextM(r.last) : r.start, changed = false;
    while (m <= cur) {
      const day = Math.min(r.day, daysIn(m));
      if (m === cur && day > d) break;
      add.push({id: A.uid('t'), type: 'tx', kind: r.kind, amount: r.amount, cat: r.cat, date: m + '-' + pad(day), desc: r.desc, note: '', recurringId: r.id, createdAt: Date.now(), updatedAt: Date.now()});
      r.last = m; changed = true; m = nextM(m);
    }
    if (changed) { r.updatedAt = Date.now(); touched.push(r); }
  }
  if (add.length) { await Store.putMany(add.concat(touched)); await A.load(); A.toast('تزادو ' + add.length + ' ديال الحركات المتكررة'); }
};

// ---------- finance helpers (shared with other modules) ----------
const cat = id => A.get('cat', id);
const catName = A.catName = id => (cat(id) || {name: 'بدون نوع'}).name;
const cats = A.cats = kind => S().cat.filter(c => c.kind === kind && !c.archived);
const monthTx = A.monthTx = m => S().tx.filter(t => t.date.slice(0, 7) === m);
const sums = A.sums = L => { let i = 0, o = 0; L.forEach(t => t.kind === 'in' ? i += t.amount : o += t.amount); return {inc: i, out: o, net: i - o}; };
A.balance = () => (+S().meta.opening || 0) + sums(S().tx).net;
A.savedTotal = () => S().saving.reduce((s, x) => s + x.amount, 0);
const debtPaid = id => S().tx.filter(t => t.debtId === id).reduce((s, t) => s + t.amount, 0);
const goalSaved = id => S().saving.filter(x => x.goalId === id).reduce((s, x) => s + x.amount, 0);
A.relTx = rel => S().tx.filter(t => t.rel === rel);
function budgetRows(m) {
  const by = {};
  monthTx(m).forEach(t => { if (t.kind === 'out') by[t.cat] = (by[t.cat] || 0) + t.amount; });
  cats('out').filter(c => c.budget > 0).forEach(c => { if (!(c.id in by)) by[c.id] = 0; });
  return Object.keys(by).map(id => ({id, name: catName(id), spent: by[id], budget: (cat(id) || {}).budget || 0})).sort((a, b) => b.spent - a.spent || b.budget - a.budget);
}
const meterCls = (v, max) => !max ? '' : v > max ? '' : v >= .8 * max ? 'warn' : 'ok';
A.alertsHtml = m => budgetRows(m).filter(r => r.budget > 0 && r.spent >= .8 * r.budget).map(r =>
  '<div class="alert ' + (r.spent > r.budget ? 'bad' : '') + '">' + (r.spent > r.budget
    ? 'فتّي الميزانية ديال «' + esc(r.name) + '» ب<b class="num">' + fmt(r.spent - r.budget) + '</b>'
    : 'قربتي تسالي الميزانية ديال «' + esc(r.name) + '»: باقي <b class="num">' + fmt(r.budget - r.spent) + '</b>') + '</div>').join('');
const txRow = A.txRow = t => '<button class="row" data-tx="' + esc(t.id) + '"><span class="t"><span>' + esc(t.desc || catName(t.cat)) + '</span><small>' +
  esc(t.desc ? catName(t.cat) : '') + (t.recurringId ? ' · متكررة' : '') + (t.rel ? ' · ' + esc(A.relLabel(t.rel)) : '') + (t.note ? ' · ' + esc(t.note) : '') +
  '</small></span><span class="num ' + t.kind + '">' + (t.kind === 'in' ? '+' : '−') + fmt(t.amount) + '</span></button>';
A.groupedTx = L => {
  const g = {}; L.forEach(t => (g[t.date] = g[t.date] || []).push(t));
  return Object.keys(g).sort().reverse().map(d => {
    const items = g[d].sort((a, b) => b.createdAt - a.createdAt), n = sums(items).net;
    return '<div class="dh"><span>' + dLabel(d) + (d === today() ? ' · اليوم' : '') + '</span><span class="num">' + fmt(n, true) + '</span></div>' + items.map(txRow).join('');
  }).join('');
};
document.addEventListener('click', e => { const b = e.target.closest('[data-tx]'); if (b) { const t = A.get('tx', b.dataset.tx); if (t) A.openTx(t.kind, t); } });

// ---------- transaction quick entry ----------
const REL_TYPES = ['trip', 'job', 'project', 'video', 'lgoal'];
A.openTx = (kind, tx, preset) => {
  const F = A.fin;
  let T = tx ? Object.assign({}, tx) : Object.assign({kind, cat: (cats(kind)[0] || {}).id, date: A.current().name === 'finance' && F.m !== curYM() ? F.m + '-01' : today(), desc: '', note: '', amount: '', rel: ''}, Object.fromEntries(Object.entries(preset || {}).filter(([, v]) => v !== undefined && v !== null)));
  if (preset && preset.rel && preset.rel.startsWith('trip:') && !preset.cat && kind === 'out') T.cat = catId('out', 'travel');
  const P = $('panel');
  const draw = () => {
    A.openSheet('<form id="txf" novalidate><h3>' + (tx ? 'بدّل الحركة' : T.kind === 'out' ? 'صرفت' : 'دخلت') + '</h3>' +
      (T.debtId ? '' : '<div class="kseg"><button type="button" data-kind="out" aria-pressed="' + (T.kind === 'out') + '">صرفت</button><button type="button" data-kind="in" aria-pressed="' + (T.kind === 'in') + '">دخلت</button></div>') +
      '<input class="amt" id="f-amt" inputmode="decimal" placeholder="0 DH" autocomplete="off" aria-label="المبلغ" value="' + esc(T.amount) + '">' +
      '<div class="chips" id="f-chips">' + cats(T.kind).map(c => '<button type="button" data-c="' + esc(c.id) + '" aria-pressed="' + (c.id === T.cat) + '">' + esc(c.name) + '</button>').join('') + '<button type="button" class="add" data-c="+">+ نوع جديد</button></div>' +
      '<label class="fld"><span>الوصف</span><input id="f-desc" maxlength="120" value="' + esc(T.desc) + '" placeholder="' + (T.kind === 'out' ? 'مثلا: غدا مع الفريق' : 'مثلا: مونطاج فيديو') + '"></label>' +
      '<div class="two"><label class="fld"><span>النهار</span><input id="f-date" type="date" value="' + esc(T.date) + '"></label><label class="fld"><span>ملاحظة</span><input id="f-note" maxlength="200" value="' + esc(T.note) + '"></label></div>' +
      (T.debtId ? '' : '<label class="fld"><span>مرتبطة ب (سفر، خدمة، مشروع…)</span><select id="f-rel">' + A.relOptions(REL_TYPES).map(o => '<option value="' + esc(o[0]) + '"' + (o[0] === (T.rel || '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>') + tripBlock() +
      '<p class="err" id="f-err"></p><div class="acts">' + (tx ? '<button type="button" class="del" id="f-del">حيّد</button>' : '') + '<button type="button" id="f-x">رجع</button><button class="save">سجّل</button></div></form>');
    if (!tx) setTimeout(() => $('f-amt') && $('f-amt').focus(), 50);
    P.onclick = click; P.onsubmit = submit;
    P.onchange = e => { if (e.target.id === 'f-rel') { keep(); draw(); } };
    P.oninput = e => { if (e.target.id === 'f-fx') { const t = trip(), v = A.parseAmt(e.target.value); if (t && +t.rate && v > 0) $('f-amt').value = Math.round(v * t.rate * 100) / 100; } };
  };
  const trip = () => (T.rel || '').startsWith('trip:') ? A.get('trip', T.rel.slice(5)) : null;
  const tripBlock = () => { const t = trip(); if (!t) return ''; const cur = t.cur && t.cur !== 'MAD' ? t.cur : '', fx = T.fx || {};
    return '<div class="tripx"><div class="chips" id="f-tcat">' + A.TCAT.map(c => '<button type="button" data-tc="' + c[0] + '" aria-pressed="' + ((T.tcat || '') === c[0]) + '">' + c[1] + '</button>').join('') + '</div>' +
      '<div class="two"><label class="fld"><span>المدينة</span><select id="f-city"><option value="">—</option>' + A.cityOpts(t.id).map(o => '<option value="' + esc(o[0]) + '"' + (o[0] === T.city ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>' +
      (cur ? '<label class="fld"><span>المبلغ ب' + cur + (t.rate ? ' (1 = ' + t.rate + ' DH)' : '') + '</span><input id="f-fx" inputmode="decimal" value="' + esc(fx.amt || '') + '" placeholder="0 ' + cur + '"></label>' : '') + '</div></div>'; };
  const keep = () => { const a = $('f-amt'); if (a) { T.amount = a.value; T.desc = $('f-desc').value; T.note = $('f-note').value; T.date = $('f-date').value; if ($('f-rel')) T.rel = $('f-rel').value; if ($('f-city')) T.city = $('f-city').value; const t = trip(); if ($('f-fx') && t) { const v = A.parseAmt($('f-fx').value); T.fx = v > 0 ? {cur: t.cur, amt: v, rate: +t.rate || 0} : null; } } };
  const click = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tc) { T.tcat = T.tcat === b.dataset.tc ? '' : b.dataset.tc; P.querySelectorAll('#f-tcat button').forEach(x => x.setAttribute('aria-pressed', x.dataset.tc === T.tcat)); return; }
    if (b.dataset.kind) { keep(); T.kind = b.dataset.kind; T.cat = (cats(T.kind)[0] || {}).id; draw(); }
    else if (b.dataset.c === '+') {
      keep();
      $('f-chips').insertAdjacentHTML('beforeend', '<span style="display:flex;gap:6px;width:100%"><input id="f-newcat" class="search" style="margin:0" placeholder="سمية النوع" maxlength="40"><button type="button" class="btn sm" data-c="++">زيد</button></span>');
      b.remove(); $('f-newcat').focus();
    } else if (b.dataset.c === '++') {
      const n = $('f-newcat').value.trim(); if (!n) return; keep();
      const c = await A.save({id: A.uid('c'), type: 'cat', kind: T.kind, name: n.slice(0, 40), budget: 0, order: S().cat.length});
      T.cat = c.id; draw();
    } else if (b.dataset.c) { T.cat = b.dataset.c; P.querySelectorAll('#f-chips button').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === T.cat)); }
    else if (b.id === 'f-x') A.closeSheet();
    else if (b.id === 'f-del') { A.closeSheet(); A.delUndo(tx); }
  };
  const submit = async e => {
    e.preventDefault(); keep();
    const a = A.parseAmt(T.amount);
    if (!(a > 0)) { $('f-err').textContent = 'كتب المبلغ (رقم كبر من 0).'; return; }
    if (!T.cat) { $('f-err').textContent = 'ختار النوع.'; return; }
    const rec = Object.assign({}, tx || {}, {id: tx ? tx.id : A.uid('t'), type: 'tx', kind: T.kind, amount: Math.round(a * 100) / 100, cat: T.cat, date: T.date || today(), desc: T.desc.trim(), note: T.note.trim(), rel: T.rel || ''});
    if (T.debtId) rec.debtId = T.debtId;
    if (trip()) { rec.tcat = T.tcat || ''; rec.city = T.city || ''; rec.fx = T.fx || null; } else { delete rec.tcat; delete rec.city; delete rec.fx; }
    await A.save(rec); A.closeSheet();
    if (A.current().name === 'finance' && F.sub === 'month' && rec.date.slice(0, 7) !== F.m) F.m = rec.date.slice(0, 7);
    A.render(); A.toast(tx ? 'تبدلات' : 'تسجلات');
  };
  draw();
};

// ---------- Finance page ----------
const F = A.fin = {m: curYM(), sub: 'month', q: '', k: 'all'};
A.page('finance', {title: 'المالية', render(arg) {
  if (arg && arg.startsWith('m:') && F._arg !== arg) { F.m = arg.slice(2); F.sub = 'month'; } F._arg = arg;
  const m = F.m, subs = [['month', 'الشهر'], ['compare', 'المقارنة'], ['debts', 'الديون'], ['goals', 'الادخار']];
  let h = A.head('المالية', F.sub === 'month' ? '<div class="mnav"><button data-fm="prev" aria-label="الشهر اللي فات">→</button><span>' + mLabel(m) + '</span><button data-fm="next" aria-label="الشهر الجاي">←</button></div>' : '') +
    '<div class="quick" style="margin-bottom:10px"><button class="o" data-addtx="out">− صرفت</button><button class="i" data-addtx="in">+ دخلت</button></div>' +
    '<div class="seg">' + subs.map(s => '<button data-fsub="' + s[0] + '" aria-pressed="' + (F.sub === s[0]) + '">' + s[1] + '</button>').join('') + '</div>';
  if (F.sub === 'month') h += monthHtml(m);
  if (F.sub === 'compare') h += compareHtml();
  if (F.sub === 'debts') h += debtsHtml();
  if (F.sub === 'goals') h += goalsHtml();
  $('view').innerHTML = h;
  if (F.sub === 'month') renderTxList();
  A.after.push(drawCharts);
}});

function monthHtml(m) {
  const L = monthTx(m), s = sums(L), cur = curYM(), past = m < cur, isCur = m === cur, dim = daysIn(m);
  let ins = '', lbl = 'الباقي هاد الشهر';
  if (!L.length) ins = isCur || past ? 'ما كاين حتى حركة فهاد الشهر.' : 'هادا شهر مازال ماجاش.';
  else if (past) { lbl = 'النتيجة ديال ' + MON[+m.slice(5) - 1]; ins = s.net >= 0 ? 'وفّرتي <b class="num">' + fmt(s.net) + '</b>' + (s.inc ? '، يعني ' + Math.round(s.net / s.inc * 100) + '% من الدخل.' : '.') : 'صرفتي كثر من داكشي اللي دخل ب<b class="num">' + fmt(-s.net) + '</b>.'; }
  else if (isCur) {
    lbl = 'الباقي حتى لدابا';
    const el = new Date().getDate(), fixed = L.filter(t => t.kind === 'out' && (t.recurringId || t.debtId)).reduce((a, t) => a + t.amount, 0), avg = (s.out - fixed) / el;
    const later = S().recurring.filter(r => r.active && r.kind === 'out' && r.last !== m && Math.min(r.day, dim) > el).reduce((a, r) => a + r.amount, 0);
    ins = 'كتصرف فالمتوسط <b class="num">' + fmt(avg) + '</b> فالنهار' + (fixed ? ' (بلا الحركات الثابتة)' : '') + '. إلا بقيتي هكا، آخر الشهر غادي يبقى ليك تقريبا <b class="num">' + fmt(s.inc - fixed - later - avg * dim, true) + '</b>.';
  }
  const br = budgetRows(m), totB = br.reduce((a, r) => a + r.budget, 0), inB = br.filter(r => r.budget).reduce((a, r) => a + r.spent, 0);
  return '<div class="card" style="margin-top:10px"><span class="mut sm">' + lbl + '</span><div class="big num' + (s.net < 0 ? ' out' : '') + '">' + fmt(s.net, true) + '</div>' +
    '<div class="grid2"><div class="kpi"><span class="l">دخلت</span><b class="num in">' + fmt(s.inc) + '</b></div><div class="kpi"><span class="l">صرفت</span><b class="num out">' + fmt(s.out) + '</b></div></div>' +
    (totB ? '<div style="margin-top:12px"><div class="spread mut sm"><span>الأنواع اللي عندها ميزانية</span><span class="num">' + fmt(inB) + ' / ' + fmt(totB) + '</span></div>' + A.meter(inB / totB * 100, meterCls(inB, totB)) + '</div>' : '') +
    '<p class="note">' + ins + '</p></div>' + A.alertsHtml(m) + insightsHtml(m) +
    (L.some(t => t.kind === 'out') ? '<h2>المصاريف المتراكمة مقابل الشهر اللي فات</h2><div class="fig" dir="ltr"><svg data-chart="cum" role="img" aria-label="المصاريف المتراكمة"></svg></div><div class="legend"><span><i style="background:var(--coral)"></i>' + MON[+m.slice(5) - 1] + '</span><span><i style="background:var(--mut)"></i>' + MON[+prevM(m).slice(5) - 1] + '</span></div>' : '') +
    '<h2>المصاريف نهار بنهار</h2><div class="fig" dir="ltr"><svg data-chart="daily" role="img" aria-label="المصاريف اليومية"></svg></div>' +
    '<div class="legend"><span><i style="background:var(--coral)"></i>صرفت</span><span><i style="background:var(--teal);border-radius:50%"></i>دخلو فلوس</span></div>' +
    '<h2>فين مشات الفلوس</h2>' + (br.length ? br.map(r => '<div class="cat lnk" data-fcat="' + esc(r.id) + '" role="button" tabindex="0"><span>' + esc(r.name) + '</span><span class="num">' + fmt(r.spent) + (r.budget ? ' <small>/ ' + fmt(r.budget) + '</small>' : '') + '</span>' + A.meter(r.budget ? r.spent / r.budget * 100 : (s.out ? r.spent / s.out * 100 : 0), r.budget ? meterCls(r.spent, r.budget) : '') + '</div>').join('') + '<p class="note">تقدر تحط ميزانية لكل نوع من «الإعدادات».</p>' : A.empty('ملي تسجل شي مصروف غادي يبان هنا.')) +
    '<h2>الحركات</h2><input class="search" id="fq" type="search" placeholder="قلّب بالوصف، النوع ولا الملاحظة" value="' + esc(F.q) + '">' +
    '<div class="seg">' + [['all', 'الكل'], ['out', 'المصاريف'], ['in', 'الدخل']].map(k => '<button data-fk="' + k[0] + '" aria-pressed="' + (F.k === k[0]) + '">' + k[1] + '</button>').join('') + '</div><div id="txlist"></div>';
}
function renderTxList() {
  const q = F.q.trim().toLowerCase();
  const L = monthTx(F.m).filter(t => (F.k === 'all' || t.kind === F.k) && (!q || (t.desc + ' ' + t.note + ' ' + catName(t.cat) + ' ' + A.relLabel(t.rel)).toLowerCase().includes(q)));
  $('txlist').innerHTML = L.length ? A.groupedTx(L) : A.empty(q || F.k !== 'all' ? 'ما لقيت حتى حركة.' : 'ورك على «صرفت» ولا «دخلت» باش تبدا.');
}
function compareHtml() {
  const bal = A.balance(), sv = A.savedTotal(), months = []; let m = curYM();
  for (let i = 0; i < 6; i++) { months.unshift(m); m = prevM(m); }
  const all = {}; S().tx.forEach(t => { const k = t.date.slice(0, 7); (all[k] = all[k] || []).push(t); });
  const hist = Object.keys(all).sort().reverse();
  return '<div class="card" style="margin-top:10px"><span class="mut sm">الرصيد ديالك دابا</span><div class="big num">' + fmt(bal) + '</div>' +
    (sv ? '<p class="note">منو <b class="num">' + fmt(sv) + '</b> مخبي للأهداف، يعني تقدر تصرف <b class="num">' + fmt(bal - sv) + '</b>.</p>' : '<p class="note">الرصيد = ' + (+S().meta.opening ? 'الرصيد اللي بديتي بيه + ' : '') + 'كاع الدخل ناقص كاع المصاريف.</p>') + '</div>' +
    '<h2>آخر 6 شهور</h2><div class="fig" dir="ltr" style="height:180px"><svg data-chart="months" data-months="' + months.join(',') + '" role="img" aria-label="الدخل والمصاريف ديال آخر 6 شهور"></svg></div>' +
    '<div class="legend"><span><i style="background:var(--teal)"></i>دخلت</span><span><i style="background:var(--coral)"></i>صرفت</span></div>' +
    '<h2>كل شهر</h2>' + (hist.length ? hist.map(k => { const s = sums(all[k]); return '<button class="row" data-fmonth="' + k + '"><span class="t"><span>' + mLabel(k) + '</span><small class="num">+' + fmt(s.inc) + ' · −' + fmt(s.out) + '</small></span><span class="num ' + (s.net < 0 ? 'out' : 'in') + '">' + fmt(s.net, true) + '</span></button>'; }).join('') : A.empty('مازال ما كاين حتى شهر.'));
}
function debtsHtml() {
  const L = S().debt.slice().sort((a, b) => ((b.total - debtPaid(b.id)) > 0) - ((a.total - debtPaid(a.id)) > 0) || b.createdAt - a.createdAt);
  const owe = L.filter(d => d.dir === 'owe').reduce((s, d) => s + Math.max(0, d.total - debtPaid(d.id)), 0);
  const owed = L.filter(d => d.dir === 'owed').reduce((s, d) => s + Math.max(0, d.total - debtPaid(d.id)), 0);
  return '<div class="grid2" style="margin-top:10px"><div class="card kpi"><span class="l">عليّا</span><b class="num out">' + fmt(owe) + '</b></div><div class="card kpi"><span class="l">ليّا عند الناس</span><b class="num in">' + fmt(owed) + '</b></div></div>' +
    '<div class="bar-actions"><button class="btn pri" data-fnew="debt">+ سلف جديد</button></div><h2>اللائحة</h2>' +
    (L.length ? L.map(d => { const p = debtPaid(d.id), r = Math.max(0, d.total - p); return '<button class="item" data-fdebt="' + esc(d.id) + '"><div class="h"><span>' + esc(d.name) + '</span><span class="num ' + (d.dir === 'owe' ? 'out' : 'in') + '">' + (r ? fmt(r) : 'تخلص') + '</span></div>' + A.meter(d.total ? p / d.total * 100 : 0) + '<div class="s"><span>' + (d.dir === 'owe' ? 'كنسال' : 'كيسالني') + (d.due ? ' · قبل ' + dLabel(d.due) : '') + '</span><span class="num">' + fmt(p) + ' / ' + fmt(d.total) + '</span></div></button>'; }).join('')
      : A.empty('ما كاين حتى سلف. إلا تسلفتي ولا سلفتي شي حد، سجلو هنا باش تتبع شحال باقي.')) +
    '<p class="note">ملي كتسجل خلاص ديال شي سلف، كيتحسب مرة وحدة فالمصاريف (ولا فالدخل إلا كان ليك).</p>';
}
function goalsHtml() {
  const L = S().goal.slice().sort((a, b) => a.createdAt - b.createdAt);
  return '<div class="card" style="margin-top:10px"><span class="mut sm">مخبي فالمجموع</span><div class="big num in">' + fmt(A.savedTotal()) + '</div><p class="note">الفلوس اللي كتخبي ما كتحسبش مصروف: كتبقى فالرصيد ولكن كتنقص من «اللي تقدر تصرف».</p></div>' +
    '<div class="bar-actions"><button class="btn pri" data-fnew="goal">+ هدف ديال الادخار</button></div><h2>أهداف الادخار</h2>' +
    (L.length ? L.map(g => { const s = goalSaved(g.id); return '<button class="item" data-fgoal="' + esc(g.id) + '"><div class="h"><span>' + esc(g.name) + '</span><span class="num">' + Math.round(g.target ? s / g.target * 100 : 0) + '%</span></div>' + A.meter(g.target ? s / g.target * 100 : 0) + '<div class="s"><span>' + (g.deadline ? 'قبل ' + dLabel(g.deadline) : '') + '</span><span class="num">' + fmt(s) + ' / ' + fmt(g.target) + '</span></div></button>'; }).join('')
      : A.empty('حط هدف (سفر، كاميرا، ستوك…) وتبع شحال خبيتي ليه.'));
}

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
        if (sp[d] || gi[d]) { const dd = m + '-' + pad(d), top3 = monthTx(m).filter(t => t.date === dd && t.kind === 'out').sort((a, b) => b.amount - a.amount).slice(0, 3).map(t => (t.desc || catName(t.cat)) + ' ' + fmt(t.amount)); s += '<rect class="hit" x="' + x + '" y="' + top + '" width="' + bw + '" height="' + (bot - top + 14) + '" fill="transparent" data-tip="' + esc(dLabel(dd) + '|صرفت ' + fmt(sp[d]) + (gi[d] ? ' · دخلت ' + fmt(gi[d]) : '') + (top3.length ? '|' + top3.join('|') : '')) + '"/>'; }
        if (gi[d] > 0) s += '<circle cx="' + (x + bw / 2) + '" cy="' + (bot + 8) + '" r="3" fill="var(--teal)"/>';
        if (lab.includes(d)) s += '<text x="' + (x + bw / 2) + '" y="' + (H - 4) + '" text-anchor="middle">' + d + '</text>';
      }
      if (m === curYM()) { const x = 4 + (new Date().getDate() - .5) * bw; s += '<line x1="' + x + '" x2="' + x + '" y1="' + top + '" y2="' + bot + '" stroke="var(--teal)" stroke-dasharray="3 3"/>'; }
      if (mx > 1) s += '<text x="4" y="11">max ' + esc(fmt(mx)) + '</text>';
      svg.innerHTML = s;
    } else if (svg.dataset.chart === 'months') {
      A.groupBars(svg, svg.dataset.months.split(',').map(m => { const v = sums(monthTx(m)); return {label: (+m.slice(5)) + '/' + m.slice(2, 4), a: v.inc, b: v.out, money: 1, tip: mLabel(m) + '|دخلت ' + fmt(v.inc) + '|صرفت ' + fmt(v.out) + '|الصافي ' + fmt(v.net, true), go: 'finance/m:' + m}; }));
    } else if (svg.dataset.chart === 'cum') {
      const m = F.m, pm = prevM(m), dim = daysIn(m), lim = m === curYM() ? new Date().getDate() : dim;
      const cum = (mm, n) => { const L = monthTx(mm).filter(t => t.kind === 'out'); let acc = 0; return Array.from({length: n}, (_, i) => { acc += L.filter(t => +t.date.slice(8) === i + 1).reduce((a, t) => a + t.amount, 0); return acc; }); };
      A.multiLine(svg, Array.from({length: dim}, (_, i) => i + 1), [{vals: cum(pm, daysIn(pm)).slice(0, dim), color: 'var(--mut)', dash: 1, name: MON[+pm.slice(5) - 1]}, {vals: cum(m, lim), color: 'var(--coral)', name: MON[+m.slice(5) - 1]}]);
    }
  });
}
// grouped bars: [{label,a,b}] a=teal b=coral (b optional)
A.groupBars = (svg, data) => {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const mx = Math.max(1, ...data.map(v => Math.max(v.a || 0, v.b || 0))), top = 16, bot = H - 24, gw = (W - 8) / data.length, two = data.some(v => v.b != null), bw = Math.min(26, gw * (two ? .32 : .5));
  let s = '<line x1="4" x2="' + (W - 4) + '" y1="' + bot + '" y2="' + bot + '" stroke="var(--line)"/>';
  data.forEach((v, i) => {
    const cx = 4 + gw * i + gw / 2, ha = (v.a || 0) / mx * (bot - top), hb = (v.b || 0) / mx * (bot - top);
    if (ha) s += '<rect x="' + (two ? cx - bw - 1 : cx - bw / 2) + '" y="' + (bot - ha) + '" width="' + bw + '" height="' + ha + '" rx="3" fill="var(--teal)"/>';
    if (hb) s += '<rect x="' + (cx + 1) + '" y="' + (bot - hb) + '" width="' + bw + '" height="' + hb + '" rx="3" fill="var(--coral)"/>';
    s += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(v.label) + '</text>';
    if (v.tip) s += '<rect class="hit" x="' + (cx - gw / 2) + '" y="' + top + '" width="' + gw + '" height="' + (bot - top) + '" fill="transparent" data-tip="' + esc(v.tip) + '"' + (v.go ? ' data-goto="' + esc(v.go) + '"' : '') + '/>';
  });
  s += '<text x="4" y="11">max ' + esc(Number.isInteger(mx) && mx < 1000 && !data.some(v => v.money) ? mx : fmt(mx)) + '</text>';
  svg.innerHTML = s;
};

A.multiLine = (svg, labels, series) => {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const mx = Math.max(1, ...series.flatMap(s => s.vals)), top = 16, bot = H - 22, gw = (W - 40) / Math.max(1, labels.length - 1), x = i => 20 + i * gw, y = v => bot - v / mx * (bot - top);
  let s = '<line x1="4" x2="' + (W - 4) + '" y1="' + bot + '" y2="' + bot + '" stroke="var(--line)"/>';
  series.forEach(se => { if (se.vals.length) s += '<path d="' + se.vals.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join('') + '" fill="none" stroke="' + se.color + '" stroke-width="2.4" stroke-linejoin="round"' + (se.dash ? ' stroke-dasharray="4 4"' : '') + '/>'; });
  labels.forEach((l, i) => { if (i === 0 || i === labels.length - 1 || (labels.length > 12 ? i % 5 === 4 : true)) s += '<text x="' + x(i) + '" y="' + (H - 4) + '" text-anchor="middle">' + esc(l) + '</text>';
    s += '<rect class="hit" x="' + (x(i) - gw / 2) + '" y="' + top + '" width="' + gw + '" height="' + (bot - top) + '" fill="transparent" data-tip="' + esc(labels[i] + '|' + series.map(se => se.name + ': ' + (se.vals[i] != null ? fmt(se.vals[i]) : '—')).join('|')) + '"/>'; });
  s += '<text x="4" y="11">' + esc(fmt(mx)) + '</text>';
  svg.innerHTML = s;
};
// insights computed only from stored data
function insightsHtml(m) {
  const L = monthTx(m), pm = prevM(m), PL = monthTx(pm), s = sums(L), ps = sums(PL), out = [], cur = m === curYM();
  const by = {}, pby = {}; L.filter(t => t.kind === 'out').forEach(t => by[t.cat] = (by[t.cat] || 0) + t.amount); PL.filter(t => t.kind === 'out').forEach(t => pby[t.cat] = (pby[t.cat] || 0) + t.amount);
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  if (top && s.out) out.push('أكثر نوع صرفتي فيه: <b>' + esc(catName(top[0])) + '</b> (' + Math.round(top[1] / s.out * 100) + '% من المصاريف)' + (pby[top[0]] ? ' · ' + (top[1] >= pby[top[0]] ? 'زاد ب ' : 'نقص ب ') + '<b class="num">' + fmt(Math.abs(top[1] - pby[top[0]])) + '</b> على ' + MON[+pm.slice(5) - 1] : ''));
  const big = L.filter(t => t.kind === 'out').sort((a, b) => b.amount - a.amount)[0];
  if (big) out.push('أكبر مصروف: <b>' + esc(big.desc || catName(big.cat)) + '</b> <b class="num">' + fmt(big.amount) + '</b> (' + dShort(big.date) + ')');
  if (ps.out && s.out) { const el = cur ? new Date().getDate() : daysIn(m), pace = s.out / el, ppace = ps.out / daysIn(pm); out.push('المتوسط اليومي: <b class="num">' + fmt(pace) + '</b> مقابل <b class="num">' + fmt(ppace) + '</b> فالشهر اللي فات' + (pace > ppace * 1.1 ? ' <span class="out">(كتصرف كثر)</span>' : pace < ppace * .9 ? ' <span class="in">(كتصرف قل)</span>' : '')); }
  const totB = cats('out').reduce((a, c) => a + (c.budget || 0), 0);
  if (cur && totB) { const inB = L.filter(t => t.kind === 'out' && (cat(t.cat) || {}).budget).reduce((a, t) => a + t.amount, 0), left = daysIn(m) - new Date().getDate() + 1; out.push('باقي ليك فالميزانية <b class="num">' + fmt(Math.max(0, totB - inB)) + '</b>، يعني تقريبا <b class="num">' + fmt(Math.max(0, totB - inB) / left) + '</b> فالنهار حتى آخر الشهر.'); }
  const ins = {}; L.filter(t => t.kind === 'in').forEach(t => { const k = t.rel ? A.relLabel(t.rel) || catName(t.cat) : catName(t.cat); ins[k] = (ins[k] || 0) + t.amount; });
  const I = Object.entries(ins).sort((a, b) => b[1] - a[1]); if (I.length > 1) out.push('الدخل جا من: ' + I.slice(0, 3).map(([k, v]) => esc(k) + ' <b class="num">' + fmt(v) + '</b>').join('، '));
  const fixed = L.filter(t => t.recurringId && t.kind === 'out').reduce((a, t) => a + t.amount, 0); if (fixed) out.push('المصاريف الثابتة (متكررة): <b class="num">' + fmt(fixed) + '</b>');
  return out.length ? '<div class="card insights"><span class="mut sm">ملاحظات على ' + MON[+m.slice(5) - 1] + '</span><ul>' + out.map(x => '<li>' + x + '</li>').join('') + '</ul></div>' : '';
}
// ---------- finance forms ----------
const catOptions = kind => cats(kind).map(c => [c.id, c.name]);
function editCat(c, kind) {
  kind = c ? c.kind : kind;
  const used = c && (S().tx.some(t => t.cat === c.id) || S().recurring.some(r => r.cat === c.id));
  A.openForm({title: c ? 'بدّل النوع' : 'نوع جديد', data: c || {},
    fields: [{k: 'name', label: 'السمية', req: 1, max: 40}].concat(kind === 'out' ? [{k: 'budget', label: 'الميزانية ديال الشهر (DH)', type: 'amount', hint: 'خليها 0 إلا ما بغيتيش ميزانية'}] : []),
    onSave: v => A.save(Object.assign({}, c || {id: A.uid('c'), type: 'cat', kind, order: S().cat.length}, {name: v.name, budget: v.budget || 0})),
    onDelete: c ? async () => { if (used) { await A.save(Object.assign({}, c, {archived: true})); A.toast('تخبّى. الحركات القديمة ديالو باقيين.'); } else await A.remove(c); } : null});
}
function editRec(r) {
  A.openForm({title: r ? 'بدّل الحركة المتكررة' : 'حركة متكررة جديدة', data: r || {day: new Date().getDate(), active: true},
    fields: [{k: 'amount', label: 'المبلغ (DH)', type: 'amount', req: 1},
      {k: 'cat', label: 'النوع', type: 'select', options: catOptions('out').concat(catOptions('in').map(o => [o[0], o[1] + ' (دخل)']))},
      {k: 'desc', label: 'الوصف', max: 120, ph: 'مثلا: الكرا'}, {k: 'day', label: 'النهار فالشهر (1–31)', type: 'number', req: 1}, {k: 'active', label: 'خدامة', type: 'check'}],
    onSave: async v => {
      const day = Math.max(1, Math.min(31, Math.round(v.day) || 1)), c = cat(v.cat);
      await A.save(Object.assign({}, r || {id: A.uid('r'), type: 'recurring', start: curYM()}, {kind: c ? c.kind : 'out', amount: Math.round(v.amount * 100) / 100, cat: v.cat, desc: v.desc, day, active: v.active}));
      await A.runRecurring();
    },
    onDelete: r ? () => A.remove(r) : null});
}
function editDebt(d) {
  const extra = d ? [{label: d.dir === 'owe' ? 'سجّل خلاص' : 'سجّل اللي رجع ليك', fn: () => A.openTx(d.dir === 'owe' ? 'out' : 'in', null, {cat: catId(d.dir === 'owe' ? 'out' : 'in', 'debt'), debtId: d.id, desc: (d.dir === 'owe' ? 'خلاص: ' : 'رجوع: ') + d.name, amount: Math.max(0, d.total - debtPaid(d.id)) || ''})}] : [];
  A.openForm({title: d ? esc(d.name) : 'سلف جديد', data: d || {dir: 'owe'}, extra,
    fields: [{k: 'dir', label: 'شكون عند شكون', type: 'select', options: [['owe', 'أنا كنسال (عليّا)'], ['owed', 'شي حد كيسالني (ليّا)']]}, {k: 'name', label: 'الشخص ولا الجهة', req: 1, max: 60},
      {k: 'total', label: 'المبلغ الكامل (DH)', type: 'amount', req: 1}, {k: 'due', label: 'آخر أجل', type: 'date'}, {k: 'note', label: 'ملاحظة', type: 'textarea'}],
    onSave: v => A.save(Object.assign({}, d || {id: A.uid('d'), type: 'debt'}, v)),
    onDelete: d ? async () => { await A.remove(d); A.toast('تحيد السلف. الخلاصات باقيين فالحركات.'); } : null});
}
function editSGoal(g) {
  const extra = g ? [{label: '+ زيد للادخار', fn: () => addSaving(g, 1)}, {label: '− سحب', fn: () => addSaving(g, -1)}] : [];
  A.openForm({title: g ? esc(g.name) : 'هدف ديال الادخار', data: g || {}, extra,
    fields: [{k: 'name', label: 'الهدف', req: 1, max: 60, ph: 'مثلا: كاميرا جديدة'}, {k: 'target', label: 'المبلغ اللي بغيتي (DH)', type: 'amount', req: 1}, {k: 'deadline', label: 'قبل', type: 'date'}],
    onSave: v => A.save(Object.assign({}, g || {id: A.uid('g'), type: 'goal'}, v)),
    onDelete: g ? async () => { for (const x of S().saving.filter(x => x.goalId === g.id)) await A.remove(x); await A.remove(g); } : null});
}
function addSaving(g, sign) {
  A.openForm({title: (sign > 0 ? 'زيد ل«' : 'سحب من «') + esc(g.name) + '»', data: {date: today()},
    fields: [{k: 'amount', label: 'المبلغ (DH)', type: 'amount', req: 1}, {k: 'date', label: 'النهار', type: 'date'}],
    onSave: v => A.save({id: A.uid('s'), type: 'saving', goalId: g.id, amount: sign * Math.round(v.amount * 100) / 100, date: v.date || today()})});
}

// ---------- Settings & data ----------
A.page('settings', {title: 'الإعدادات', render() {
  const catList = k => cats(k).map(c => '<button class="row" data-scat="' + esc(c.id) + '"><span>' + esc(c.name) + '</span><span class="num mut">' + (k === 'out' && c.budget ? fmt(c.budget) + ' / شهر' : '') + '</span></button>').join('');
  const bk = S().meta.lastBackup, counts = A.TYPES.reduce((a, t) => a + S()[t].length, 0);
  $('view').innerHTML = A.head('الإعدادات والبيانات') +
    '<h2>النسخة الاحتياطية</h2><div class="card"><p class="note" style="margin:0 0 10px">' + (bk ? 'آخر نسخة: ' + dLabel(bk) + '.' : 'مازال ما درتي حتى نسخة.') + ' كلشي كيتسجل غير فهاد الجهاز. دير نسخة مرة فالأسبوع وسجلها فـ Fichiers ولا iCloud.</p>' +
    '<div class="bar-actions" style="margin:0"><button class="btn pri" id="s-exp">خرّج نسخة كاملة</button><button class="btn" id="s-imp">رجّع من نسخة</button><button class="btn" id="s-csv">نسخ الحركات CSV</button></div>' +
    '<p class="note" id="s-store">' + counts + ' عنصر محفوظ · ' + (Store.backend === 'indexeddb' ? 'IndexedDB' : 'localStorage') + '</p>' +
    '<p class="note">الصور كتصغّر قبل ما تتسجل، ولكن المساحة ديال المتصفح محدودة (كتختالف من تيليفون لآخر). إلا كترت الصور، دير نسخة وحيد القديم.</p></div>' +
    '<h2>أنواع المصاريف والميزانية ديال الشهر</h2>' + catList('out') + '<div class="bar-actions"><button class="btn sm" data-snewcat="out">+ نوع ديال المصاريف</button></div>' +
    '<h2>أنواع الدخل</h2>' + catList('in') + '<div class="bar-actions"><button class="btn sm" data-snewcat="in">+ نوع ديال الدخل</button></div>' +
    '<h2>الحركات المتكررة</h2><p class="note" style="margin:-4px 0 6px">بحال الكرا ولا الأنترنيت: كتتزاد بوحدها كل شهر فالنهار اللي اخترتي.</p>' +
    S().recurring.map(r => '<button class="row" data-srec="' + esc(r.id) + '"><span class="t"><span>' + esc(r.desc || catName(r.cat)) + '</span><small>كل ' + r.day + ' فالشهر' + (r.active ? '' : ' · موقفة') + '</small></span><span class="num ' + r.kind + '">' + (r.kind === 'in' ? '+' : '−') + fmt(r.amount) + '</span></button>').join('') +
    '<div class="bar-actions"><button class="btn sm" data-snewrec>+ حركة متكررة</button></div>' +
    '<h2>الرصيد اللي بديتي بيه</h2><button class="row" data-sopening><span>شحال كان عندك قبل ما تبدا</span><span class="num">' + fmt(+S().meta.opening || 0) + '</span></button>' +
    '<h2>الخدمات اللي كتقدم</h2>' + S().service.map(x => '<button class="row" data-sserv="' + esc(x.id) + '"><span>' + esc(x.name) + '</span><span class="num mut">' + (x.price ? fmt(x.price) : '') + '</span></button>').join('') +
    '<div class="bar-actions"><button class="btn sm" data-snewserv>+ خدمة</button></div>' +
    '<p class="note" style="margin-top:24px">ABRIDINO 2.0 · PLAN YOUR PATH</p>';
  try { if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { const el = $('s-store'); if (el) el.textContent += ' · مستعمل ' + (e.usage / 1048576).toFixed(1) + ' MB'; }); } catch (e) {}
}});
A.editService = x => A.openForm({title: x ? 'بدّل الخدمة' : 'خدمة جديدة', data: x || {},
  fields: [{k: 'name', label: 'السمية', req: 1, max: 60, ph: 'مثلا: موشن غرافيك'}, {k: 'price', label: 'الثمن العادي (DH)', type: 'amount'}, {k: 'desc', label: 'وصف', type: 'textarea'}],
  onSave: v => A.save(Object.assign({}, x || {id: A.uid('sv'), type: 'service'}, v)), onDelete: x ? () => A.remove(x) : null});

async function exportData() {
  const name = 'abridino-' + today() + '.json';
  const blob = new Blob([JSON.stringify({app: 'abridino', v: 2, exportedAt: new Date().toISOString(), records: await Store.all()})], {type: 'application/json'});
  try {
    const f = new File([blob], name, {type: 'application/json'});
    if (navigator.canShare && navigator.canShare({files: [f]})) await navigator.share({files: [f]});
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    await A.setMeta('lastBackup', today()); A.render(); A.toast('النسخة واجدة');
  } catch (e) { if (e.name !== 'AbortError') A.toast('ماقدرتش نخرج النسخة'); }
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'file') return;
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    let recs = [];
    if (j && Array.isArray(j.records)) recs = j.records.filter(r => r && r.id && r.type && (A.TYPES.includes(r.type) || r.type === 'meta'));
    else recs = (Array.isArray(j) ? j : (j.items || [])).filter(oldValid).map(fromOld);
    if (!recs.length) throw 0;
    const have = Object.fromEntries((await Store.all()).map(r => [r.id, r]));
    const newer = recs.filter(r => !have[r.id] || (r.updatedAt || 0) > (have[r.id].updatedAt || 0));
    await Store.putMany(newer); await A.load(); A.render(); A.toast('ترجعو ' + newer.length + ' عنصر');
  } catch (err) { A.toast('هاد الفيشي ماشي نسخة صحيحة'); }
});
async function copyCsv() {
  const q = s => '"' + String(s || '').replace(/"/g, '""') + '"';
  const rows = [['date', 'type', 'category', 'amount', 'description', 'note', 'linked']].concat(S().tx.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(t => [t.date, t.kind === 'in' ? 'دخل' : 'صرف', q(catName(t.cat)), t.amount, q(t.desc), q(t.note), q(A.relLabel(t.rel))]));
  try { await navigator.clipboard.writeText(rows.map(r => r.join(',')).join('\n')); A.toast('تنسخات'); } catch (e) { A.toast('ماقدرتش ننسخ'); }
}

// ---------- events ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !$('view').contains(b)) return;
  const d = b.dataset;
  if (d.addtx) A.openTx(d.addtx);
  else if (d.fsub) { F.sub = d.fsub; A.render(); }
  else if (d.fm) { F.m = d.fm === 'prev' ? prevM(F.m) : nextM(F.m); A.render(); }
  else if (d.fk) { F.k = d.fk; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderTxList(); }
  else if (d.fmonth) { F.m = d.fmonth; F.sub = 'month'; A.render(); scrollTo(0, 0); }
  else if (d.fnew === 'debt') editDebt();
  else if (d.fnew === 'goal') editSGoal();
  else if (d.fdebt) editDebt(A.get('debt', d.fdebt));
  else if (d.fgoal) editSGoal(A.get('goal', d.fgoal));
  else if (d.scat) editCat(cat(d.scat));
  else if (d.snewcat) editCat(null, d.snewcat);
  else if (d.srec) editRec(A.get('recurring', d.srec));
  else if ('snewrec' in d) editRec();
  else if ('sopening' in d) A.openForm({title: 'الرصيد اللي بديتي بيه', data: {v: S().meta.opening || 0}, fields: [{k: 'v', label: 'المبلغ (DH)', type: 'amount'}], onSave: v => A.setMeta('opening', v.v || 0)});
  else if (d.sserv) A.editService(A.get('service', d.sserv));
  else if ('snewserv' in d) A.editService();
  else if (b.id === 's-exp') exportData();
  else if (b.id === 's-imp') $('file').click();
  else if (b.id === 's-csv') copyCsv();
});
document.addEventListener('click', e => { const c = e.target.closest('[data-fcat]'); if (!c) return; F.q = catName(c.dataset.fcat); F.k = 'out'; A.render(); setTimeout(() => { const l = $('fq'); if (l) l.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 50); });
document.addEventListener('input', e => { if (e.target.id === 'fq') { F.q = e.target.value; renderTxList(); } });
})();
