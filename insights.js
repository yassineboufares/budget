// ABRIDINO Dashboard (Today), Analytics, Weekly Review + boot
(() => {
'use strict';
const {$, esc, fmt, today, dLabel, dShort, addDays, MON} = A;
const S = () => A.S;
const isDone = t => t.status === 'done';

// ---------- DASHBOARD / TODAY ----------
function upcoming(days) {
  const t0 = today(), t1 = addDays(t0, days), ev = [];
  S().task.filter(t => !isDone(t) && t.due > t0 && t.due <= t1).forEach(t => ev.push([t.due, 'مهمة', t.title, 'task:' + t.id]));
  S().job.filter(j => j.deadline >= t0 && j.deadline <= t1 && !['completed', 'paid'].includes(j.status)).forEach(j => ev.push([j.deadline, 'آخر أجل', j.title, 'job:' + j.id]));
  S().trip.filter(x => x.start >= t0 && x.start <= t1).forEach(x => ev.push([x.start, 'سفر', x.title, 'trip:' + x.id]));
  S().video.filter(v => v.pubDate >= t0 && v.pubDate <= t1 && v.status !== 'published').forEach(v => ev.push([v.pubDate, 'نشر', v.title, 'video:' + v.id]));
  S().lgoal.filter(g => g.target >= t0 && g.target <= t1 && g.status !== 'done').forEach(g => ev.push([g.target, 'هدف', g.title, 'lgoal:' + g.id]));
  S().debt.filter(d => d.due >= t0 && d.due <= t1).forEach(d => ev.push([d.due, 'سلف', d.name, '']));
  S().card.filter(c => (c.kind === 'transport' || c.kind === 'stay') && c.date >= t0 && c.date <= t1).forEach(c => ev.push([c.date, c.kind === 'stay' ? 'سكن' : 'تنقل', c.title, 'trip:' + c.tripId]));
  return ev.sort((a, b) => a[0] < b[0] ? -1 : 1);
}
A.page('today', {title: 'اليوم', render() {
  const t = today(), h = new Date().getHours(), T = S().task;
  const todays = T.filter(x => (x.due === t) || A.isOverdue(x) || (isDone(x) && x.doneAt === t && x.due !== t));
  const dueToday = T.filter(x => x.due === t), pct = dueToday.length ? Math.round(dueToday.filter(isDone).length / dueToday.length * 100) : null;
  const top = T.filter(x => x.top && !isDone(x)).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1).slice(0, 3);
  const L = S().tx.filter(x => x.date === t), s = A.sums(L), m = A.curYM(), ms = A.sums(A.monthTx(m));
  const goals = S().lgoal.filter(g => g.status === 'active').slice(0, 3), ev = upcoming(7);
  const open = todays.filter(x => !isDone(x)).sort((a, b) => (a.due || '') < (b.due || '') ? -1 : 1), done = todays.filter(isDone);
  $('view').innerHTML =
    '<div class="hello"><h1>' + (h < 12 ? 'صباح الخير' : h < 18 ? 'نهارك مبروك' : 'مساء الخير') + '</h1><p class="mut">' + dLabel(t) + (pct != null ? ' · سالاو ' + pct + '% من مهام اليوم' : '') + '</p></div>' +
    '<div class="qa"><button data-addtx="out" class="o">− صرفت</button><button data-addtx="in" class="i">+ دخلت</button><button data-cnew="task">+ مهمة</button><button data-cnew="note">+ فكرة</button><button data-cnew="journal">+ جورنال</button></div>' +
    '<form class="qadd" data-qadd="task"><input placeholder="شنو خاصك دير اليوم؟" maxlength="140" aria-label="مهمة جديدة"><button class="btn pri">زيد</button></form>' +
    (pct != null ? A.meter(pct) : '') +
    '<h2>الأولويات الثلاثة</h2>' + (top.length ? top.map(A.taskRow).join('') : '<p class="note">علّم حتى 3 مهام بـ «من الأولويات» باش يبانو هنا.</p>') +
    '<h2 class="spread"><span>مهام اليوم <span class="mut num">' + done.length + '/' + todays.length + '</span></span><button class="btn sm" data-go="tasks">كل المهام ‹</button></h2>' +
    (todays.length ? open.map(A.taskRow).join('') + done.map(A.taskRow).join('') : A.empty('ما عندك حتى مهمة اليوم. زيدها من الخانة لفوق.')) +
    '<h2>هاد السيمانة</h2>' + (ev.length ? '<div class="card evl">' + ev.slice(0, 8).map(e => '<button class="ev"' + (e[3] ? ' data-open="' + esc(e[3]) + '"' : '') + '><span class="evd">' + dShort(e[0]) + '</span><span class="pill">' + e[1] + '</span><span class="evt">' + esc(e[2]) + '</span></button>').join('') + '</div>' : '<p class="note">ما كاين حتى حاجة مبرمجة فالأيام الجاية.</p>') +
    '<h2 class="spread"><span>الفلوس</span><button class="btn sm" data-go="finance">المالية ‹</button></h2>' +
    '<div class="grid3"><div class="card kpi"><span class="l">صرفت اليوم</span><b class="num out">' + fmt(s.out) + '</b></div><div class="card kpi"><span class="l">الباقي هاد الشهر</span><b class="num' + (ms.net < 0 ? ' out' : '') + '">' + fmt(ms.net, true) + '</b></div><div class="card kpi"><span class="l">الرصيد</span><b class="num">' + fmt(A.balance()) + '</b></div></div>' +
    A.alertsHtml(m) + (L.length ? '<div style="margin-top:6px">' + L.sort((a, b) => b.createdAt - a.createdAt).map(A.txRow).join('') + '</div>' : '') +
    '<h2 class="spread"><span>الأهداف</span><button class="btn sm" data-go="goals">كلهم ‹</button></h2>' + (goals.length ? '<div class="cards">' + goals.map(A.cardHtml).join('') + '</div>' : '<p class="note">ما عندك حتى هدف خدام عليه. <a href="#goals">زيد هدف</a>.</p>');
}});

// ---------- charts ----------
A.lineChart = (svg, pts) => {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W || !pts.length) return;
  const vals = pts.map(p => p.v), mn = Math.min(0, ...vals), mx = Math.max(1, ...vals), top = 18, bot = H - 24, gw = (W - 48) / Math.max(1, pts.length - 1);
  const y = v => bot - (v - mn) / (mx - mn || 1) * (bot - top), x = i => 24 + i * gw;
  let s = '<line x1="4" x2="' + (W - 4) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="var(--line)"/>';
  s += '<path d="' + pts.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.v)).join('') + '" fill="none" stroke="var(--teal)" stroke-width="2.5" stroke-linejoin="round"/>';
  pts.forEach((p, i) => { s += '<circle cx="' + x(i) + '" cy="' + y(p.v) + '" r="3" fill="' + (p.v < 0 ? 'var(--coral)' : 'var(--teal)') + '"/>'; if (pts.length <= 8 || i % 2 === 0 || i === pts.length - 1) s += '<text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(p.label) + '</text>'; });
  s += '<text x="4" y="11">' + esc(fmt(mx)) + '</text>';
  svg.innerHTML = s;
};
const lastMonths = n => { const ms = []; let m = A.curYM(); for (let i = 0; i < n; i++) { ms.unshift(m); m = A.prevM(m); } return ms; };
const mlab = m => (+m.slice(5)) + '/' + m.slice(2, 4);

// ---------- ANALYTICS ----------
A.page('analytics', {title: 'التحليلات', render() {
  const tx = S().tx, T = S().task;
  const has = {money: tx.length > 0, tasks: T.some(t => t.doneAt), goals: S().lgoal.length + S().project.length > 0, content: S().video.some(v => v.status === 'published'), work: tx.some(t => t.rel && t.rel.startsWith('job:'))};
  const m = A.curYM(), pm = A.prevM(m), cur = {}, prev = {};
  tx.filter(t => t.kind === 'out').forEach(t => { if (t.date.startsWith(m)) cur[t.cat] = (cur[t.cat] || 0) + t.amount; if (t.date.startsWith(pm)) prev[t.cat] = (prev[t.cat] || 0) + t.amount; });
  const topCats = Object.keys(Object.assign({}, cur, prev)).sort((a, b) => (cur[b] || 0) - (cur[a] || 0)).slice(0, 6);
  const sm = A.sums(A.monthTx(m)), sp = A.sums(A.monthTx(pm));
  const rate = sm.inc ? Math.round(sm.net / sm.inc * 100) : null;
  let h = A.head('التحليلات') + '<p class="note" style="margin-top:-6px">كلشي محسوب من البيانات اللي سجلتي، بلا تخمين.</p>';
  h += '<h2>المالية</h2>' + (has.money ?
    '<div class="grid3"><div class="card kpi"><span class="l">صرفت هاد الشهر</span><b class="num out">' + fmt(sm.out) + '</b><small class="mut">' + (sp.out ? (sm.out >= sp.out ? '+' : '−') + Math.abs(Math.round((sm.out - sp.out) / sp.out * 100)) + '% على الشهر اللي فات' : '') + '</small></div><div class="card kpi"><span class="l">دخلت هاد الشهر</span><b class="num in">' + fmt(sm.inc) + '</b></div><div class="card kpi"><span class="l">نسبة الادخار</span><b class="num">' + (rate != null ? rate + '%' : '—') + '</b></div></div>' +
    '<h2>الدخل والمصاريف (6 شهور)</h2><div class="fig" dir="ltr"><svg data-an="io"></svg></div><div class="legend"><span><i style="background:var(--teal)"></i>دخلت</span><span><i style="background:var(--coral)"></i>صرفت</span></div>' +
    '<h2>تطور الرصيد (12 شهر)</h2><div class="fig" dir="ltr"><svg data-an="bal"></svg></div>' +
    '<h2>المصاريف حسب النوع: هاد الشهر مقابل اللي فات</h2>' + topCats.map(c => { const a = cur[c] || 0, b = prev[c] || 0, mx = Math.max(...topCats.map(k => Math.max(cur[k] || 0, prev[k] || 0)), 1); return '<div class="cat"><span>' + esc(A.catName(c)) + '</span><span class="num">' + fmt(a) + ' <small>/ ' + fmt(b) + '</small></span>' + A.meter(a / mx * 100, '') + '</div>'; }).join('')
    : A.empty('ملي تسجل حركات فالمالية غادي تبان هنا.'));
  h += '<h2>المهام المنجزة (8 أسابيع)</h2>' + (has.tasks ? '<div class="fig" dir="ltr"><svg data-an="tasks"></svg></div><p class="note">المجموع: ' + T.filter(isDone).length + ' مهمة سالات · مفتوحة دابا: ' + T.filter(t => !isDone(t)).length + ' · فاتهم الأجل: <span class="out">' + T.filter(A.isOverdue).length + '</span></p>' : A.empty('ملي تسالي مهام غادي يبان الإنتاج ديالك هنا.'));
  h += '<h2>الأهداف والمشاريع</h2>' + (has.goals ? S().lgoal.filter(g => g.status !== 'done').concat(S().project.filter(p => p.status !== 'done')).map(r => { const p = r.type === 'lgoal' ? A.goalProgress(r) : A.projectProgress(r); return '<div class="cat"><span>' + (r.type === 'lgoal' ? '◎ ' : '') + esc(r.title) + '</span><span class="num">' + p + '%</span>' + A.meter(p) + '</div>'; }).join('') || '<p class="note">كلشي سالا.</p>' : A.empty('زيد أهداف ومشاريع باش تتبع التقدم ديالهم.'));
  h += '<h2>المحتوى المنشور (6 شهور)</h2>' + (has.content ? '<div class="fig" dir="ltr"><svg data-an="content"></svg></div>' : A.empty('مازال ما نشرتي حتى فيديو.'));
  h += '<h2>المداخيل من الخدمة (6 شهور)</h2>' + (has.work ? '<div class="fig" dir="ltr"><svg data-an="work"></svg></div>' : A.empty('سجّل الخلاص ديال الكليان من صفحة الخدمة باش يبان هنا.'));
  $('view').innerHTML = h;
  A.after.push(() => {
    const q = k => document.querySelector('svg[data-an="' + k + '"]');
    if (q('io')) A.groupBars(q('io'), lastMonths(6).map(m => { const v = A.sums(A.monthTx(m)); return {label: mlab(m), a: v.inc, b: v.out, money: 1}; }));
    if (q('bal')) { const ms = lastMonths(12), base = +S().meta.opening || 0; A.lineChart(q('bal'), ms.map(m => ({label: mlab(m), v: base + A.sums(S().tx.filter(t => t.date.slice(0, 7) <= m)).net}))); }
    if (q('tasks')) { const ws = A.weekStart(today()), W = Array.from({length: 8}, (_, i) => addDays(ws, -7 * (7 - i))); A.groupBars(q('tasks'), W.map(w => ({label: dShort(w).split(' ')[0] + '/' + (A.toDate(w).getMonth() + 1), a: T.filter(t => t.doneAt >= w && t.doneAt < addDays(w, 7)).length}))); }
    if (q('content')) A.groupBars(q('content'), lastMonths(6).map(m => ({label: mlab(m), a: S().video.filter(v => v.status === 'published' && (v.pubDate || '').startsWith(m)).length})));
    if (q('work')) A.groupBars(q('work'), lastMonths(6).map(m => ({label: mlab(m), a: S().tx.filter(t => t.kind === 'in' && t.rel && t.rel.startsWith('job:') && t.date.startsWith(m)).reduce((a, t) => a + t.amount, 0), money: 1})));
  });
}});

// ---------- WEEKLY REVIEW ----------
const RV = {ws: ''};
A.page('review', {title: 'مراجعة الأسبوع', render() {
  const ws = RV.ws || A.weekStart(today()), we = addDays(ws, 6), inW = d => d && d >= ws && d <= we, T = S().task;
  const doneT = T.filter(t => inW(t.doneAt)), unfinished = T.filter(t => !isDone(t) && t.due && t.due <= we);
  const tx = S().tx.filter(t => inW(t.date)), s = A.sums(tx), by = {};
  tx.filter(t => t.kind === 'out').forEach(t => by[t.cat] = (by[t.cat] || 0) + t.amount);
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const vids = S().video.filter(v => v.status === 'published' && inW(v.pubDate)), jn = S().journal.filter(j => inW(j.date)), paid = tx.filter(t => t.kind === 'in' && t.rel && t.rel.startsWith('job:'));
  const rec = A.get('review', 'rv-' + ws) || {};
  $('view').innerHTML = A.head('مراجعة الأسبوع') +
    '<div class="spread" style="margin:0 0 12px"><button class="btn sm" data-rw="-7">› اللي فات</button><b>' + dShort(ws) + ' – ' + dShort(we) + '</b><button class="btn sm" data-rw="7">الجاي ‹</button></div>' +
    '<div class="grid3"><div class="card kpi"><span class="l">مهام سالاو</span><b class="num in">' + doneT.length + '</b></div><div class="card kpi"><span class="l">باقيين</span><b class="num out">' + unfinished.length + '</b></div><div class="card kpi"><span class="l">الصافي ديال الأسبوع</span><b class="num' + (s.net < 0 ? ' out' : '') + '">' + fmt(s.net, true) + '</b></div></div>' +
    '<h2>شنو سالا</h2>' + (doneT.length ? doneT.map(A.taskRow).join('') : '<p class="note">ما سالات حتى مهمة هاد الأسبوع.</p>') +
    (vids.length ? '<p class="note">نشرتي ' + vids.length + ' فيديو: ' + vids.map(v => esc(v.title)).join('، ') + '</p>' : '') +
    (paid.length ? '<p class="note">تخلصتي من الخدمة: <b class="num">' + fmt(A.sums(paid).inc) + '</b></p>' : '') +
    (jn.length ? '<p class="note">كتبتي ' + jn.length + ' فالجورنال.</p>' : '') +
    '<h2>شنو باقي</h2>' + (unfinished.length ? unfinished.sort((a, b) => a.due < b.due ? -1 : 1).map(A.taskRow).join('') : '<p class="note">ما بقا والو. برافو.</p>') +
    '<h2>الفلوس ديال الأسبوع</h2><div class="grid2"><div class="card kpi"><span class="l">دخلت</span><b class="num in">' + fmt(s.inc) + '</b></div><div class="card kpi"><span class="l">صرفت</span><b class="num out">' + fmt(s.out) + '</b></div></div>' +
    cats.map(([c, v]) => '<div class="cat"><span>' + esc(A.catName(c)) + '</span><span class="num">' + fmt(v) + '</span>' + A.meter(v / cats[0][1] * 100, '') + '</div>').join('') +
    '<h2>التقدم فالأهداف</h2>' + (S().lgoal.filter(g => g.status === 'active').map(g => '<div class="cat"><span>' + esc(g.title) + '</span><span class="num">' + A.goalProgress(g) + '%</span>' + A.meter(A.goalProgress(g)) + '</div>').join('') || '<p class="note">ما كاين حتى هدف خدام عليه.</p>') +
    '<h2>التأمل</h2><form id="rvf" data-ws="' + ws + '">' +
    '<label class="fld"><span>أهم إنجازات الأسبوع</span><textarea id="rv-wins" rows="3">' + esc(rec.wins || '') + '</textarea></label>' +
    '<label class="fld"><span>شنو تعلمت / شنو نبدل</span><textarea id="rv-lessons" rows="3">' + esc(rec.lessons || '') + '</textarea></label>' +
    '<label class="fld"><span>الأولويات ديال الأسبوع الجاي (كل وحدة فسطر)</span><textarea id="rv-next" rows="4">' + esc(rec.next || '') + '</textarea></label>' +
    '<div class="bar-actions"><button class="btn pri">سجّل المراجعة</button><button type="button" class="btn" id="rv-tasks">حوّل الأولويات لمهام</button></div></form>';
}});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'rvf') return; e.preventDefault();
  const ws = e.target.dataset.ws, old = A.get('review', 'rv-' + ws) || {id: 'rv-' + ws, type: 'review', week: ws};
  await A.save(Object.assign({}, old, {wins: $('rv-wins').value, lessons: $('rv-lessons').value, next: $('rv-next').value})); A.toast('تسجلات المراجعة');
});
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.rw) { RV.ws = addDays(RV.ws || A.weekStart(today()), +b.dataset.rw); A.render(); }
  if (b.id === 'rv-tasks') {
    const ws = $('rvf').dataset.ws, L = A.lines($('rv-next').value), nw = addDays(ws, 7);
    if (!L.length) return A.toast('كتب الأولويات أولا');
    for (const [i, t] of L.entries()) await A.save({id: A.uid('t'), type: 'task', title: t.slice(0, 140), status: 'todo', priority: i < 3 ? 'high' : 'med', due: nw, top: i < 3});
    const old = A.get('review', 'rv-' + ws) || {id: 'rv-' + ws, type: 'review', week: ws};
    await A.save(Object.assign({}, old, {wins: $('rv-wins').value, lessons: $('rv-lessons').value, next: $('rv-next').value}));
    A.toast('تزادو ' + L.length + ' مهام للأسبوع الجاي');
  }
});

// ---------- boot ----------
(async () => {
  await Store.init();
  await A.load();
  if (!S().meta.seeded) { const n = await A.firstRun(); if (n) setTimeout(() => A.toast('تنقلو ' + n + ' ديال الحركات من النسخة القديمة'), 400); }
  await A.ensureCats();
  await A.runRecurring();
  A.route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
})();
