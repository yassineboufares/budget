// ABRIDINO Today (command center), Analytics, Weekly Review + boot
(() => {
'use strict';
const {$, esc, fmt, today, dLabel, dShort, addDays} = A;
const S = () => A.S;
const isDone = t => t.status === 'done';
const hm = m => m >= 60 ? Math.floor(m / 60) + 'س' + (m % 60 ? ' ' + m % 60 + 'د' : '') : m + 'د';
const VST = [['idea', 'فكرة'], ['research', 'بحث'], ['script', 'سكريبت'], ['production', 'تصوير'], ['editing', 'مونطاج'], ['published', 'تنشر'], ['analytics', 'تحليل']];

// ================= TODAY =================
function upcoming(days) {
  const t0 = today(), t1 = addDays(t0, days), ev = [];
  S().task.filter(t => !isDone(t) && t.due > t0 && t.due <= t1).forEach(t => ev.push([t.due, 'مهمة', t.title, 'task:' + t.id]));
  S().project.filter(p => p.due >= t0 && p.due <= t1 && p.status !== 'done').forEach(p => ev.push([p.due, 'مشروع', p.title, 'project:' + p.id]));
  S().job.filter(j => j.deadline >= t0 && j.deadline <= t1 && !['completed', 'paid'].includes(j.status)).forEach(j => ev.push([j.deadline, 'كليان', j.title, 'job:' + j.id]));
  S().trip.filter(x => x.start >= t0 && x.start <= t1).forEach(x => ev.push([x.start, 'سفر', x.title, 'trip:' + x.id]));
  S().video.filter(v => v.pubDate >= t0 && v.pubDate <= t1 && !['published', 'analytics'].includes(v.status)).forEach(v => ev.push([v.pubDate, 'نشر', v.title, 'video:' + v.id]));
  S().lgoal.filter(g => g.target >= t0 && g.target <= t1 && g.status !== 'done').forEach(g => ev.push([g.target, 'هدف', g.title, 'lgoal:' + g.id]));
  S().debt.filter(d => d.due >= t0 && d.due <= t1).forEach(d => ev.push([d.due, 'سلف', d.name, '']));
  return ev.sort((a, b) => a[0] < b[0] ? -1 : 1);
}
const timedToday = () => { const t = today(), ev = [];
  S().task.filter(x => x.due === t && x.time).forEach(x => ev.push({time: x.time, task: x}));
  S().card.filter(c => c.date === t && c.time).forEach(c => ev.push({time: c.time, label: c.title, tag: 'تنقل', go: 'trip/' + c.tripId}));
  return ev; };
A.page('today', {title: 'اليوم', render() {
  const t = today(), h = new Date().getHours(), T = S().task;
  const dueToday = T.filter(x => x.due === t), doneToday = T.filter(x => x.doneAt === t), pct = dueToday.length ? Math.round(dueToday.filter(isDone).length / dueToday.length * 100) : (doneToday.length ? 100 : 0);
  const overdue = T.filter(A.isOverdue), top = T.filter(x => x.top && !isDone(x)).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1).slice(0, 3);
  const unsched = dueToday.filter(x => !x.time && !isDone(x)), timed = timedToday();
  const L = S().tx.filter(x => x.date === t), s = A.sums(L), m = A.curYM(), ms = A.sums(A.monthTx(m));
  const projects = S().project.filter(p => p.status === 'active' || p.status === 'planning').sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1).slice(0, 4);
  const goals = S().lgoal.filter(g => g.status === 'active').slice(0, 3), ev = upcoming(7);
  const learnMin = S().session.filter(x => x.date === t).reduce((a, x) => a + (+x.minutes || 0), 0), wrote = S().journal.some(j => j.date === t);
  const moved = S().video.filter(v => (v.hist || []).some(x => x.d === t)).length + S().job.filter(j => (j.hist || []).some(x => x.d === t)).length;
  const hours = timed.map(e => +e.time.slice(0, 2)), from = Math.max(0, Math.min(h, ...hours)), to = Math.max(Math.min(23, h + 6), ...hours);
  const slots = []; for (let i = from; i <= to; i++) slots.push(i);
  const tl = '<div class="tl" id="tl">' + slots.map(i => { const E = timed.filter(e => +e.time.slice(0, 2) === i).sort((a, b) => a.time < b.time ? -1 : 1);
    return '<div class="tslot' + (i === h ? ' now' : i < h ? ' past' : '') + '" data-zone="' + A.pad(i) + ':00"><span class="th num">' + A.pad(i) + ':00</span><div class="tc">' + E.map(e => e.task ? A.taskRow(e.task) : '<a class="tev" href="#' + esc(e.go) + '"><span class="num">' + esc(e.time) + '</span> <span class="pill">' + e.tag + '</span> ' + esc(e.label) + '</a>').join('') + '</div></div>'; }).join('') + '</div>';
  A.after.push(() => A.dnd($('tday'), {item: '.task', zone: '.tslot, .unsched', scroll: 'none', onDrop: async (el, z) => {
    const x = A.get('task', el.dataset.id); if (!x) return; const v = z.dataset.zone || '';
    const patch = {time: v}; if (v && x.due !== t) patch.due = t;
    if (x.time !== v || patch.due) await A.setTask(x, patch, v ? 'مبرمجة ' + v : 'بلا ساعة');
  }}));
  $('view').innerHTML =
    '<div class="hello"><div class="hello-r">' + A.ring(pct, 72) + '</div><div><h1>' + (h < 12 ? 'صباح الخير' : h < 18 ? 'نهارك مبروك' : 'مساء الخير') + '</h1><p class="mut">' + dLabel(t) + ' · ' + (dueToday.length ? dueToday.filter(isDone).length + ' من ' + dueToday.length + ' مهام سالاو' : 'ما كاين حتى مهمة مبرمجة اليوم') + '</p></div></div>' +
    '<div class="qa"><button data-addtx="out" class="o">− صرفت</button><button data-addtx="in" class="i">+ دخلت</button><button data-cnew="task">+ مهمة</button><button data-cnew="note">+ فكرة</button><button data-cnew="journal">' + (wrote ? '✎ الجورنال' : '+ جورنال') + '</button><button data-palette>⌕ قلّب</button></div>' +
    '<form class="qadd" data-qadd="task"><input placeholder="شنو خاصك دير؟ (مثلا: مونطاج الإعلان 15:00 !)" maxlength="160" aria-label="مهمة جديدة"><button class="btn pri">زيد</button></form>' +
    (top.length ? '<h2>الأولويات الثلاثة</h2><div class="prio">' + top.map(A.taskRow).join('') + '</div>' : '') +
    (overdue.length ? A.sec('od', '<span class="out">فاتهم الأجل</span> <span class="mut num">' + overdue.length + '</span>', overdue.map(A.taskRow).join('') + '<div class="bar-actions"><button class="btn sm" data-alltoday>حولهم كاملين لليوم</button></div>', true) : '') +
    '<div id="tday">' + A.sec('tl', 'برنامج اليوم', '<div class="unsched" data-zone=""><span class="mut sm">بلا ساعة · جرّهم للساعة المناسبة</span>' + (unsched.length ? unsched.map(A.taskRow).join('') : '<p class="note" style="margin:4px 0">ما كاين والو.</p>') + '</div>' + tl, true) + '</div>' +
    (doneToday.length ? A.sec('dt', 'سالاو اليوم <span class="mut num">' + doneToday.length + '</span>', doneToday.map(A.taskRow).join(''), false) : '') +
    '<h2>شنو دار اليوم</h2><div class="act">' + [[doneToday.length, 'مهام سالاو'], [fmt(s.out), 'صرفت', 'out'], [fmt(s.inc), 'دخلت', 'in'], [learnMin ? hm(learnMin) : '0', 'تعلم'], [moved, 'تحركات فالمحتوى والخدمة'], [wrote ? '✓' : '—', 'الجورنال']].map(x => '<div><b class="num ' + (x[2] || '') + '">' + x[0] + '</b><span>' + x[1] + '</span></div>').join('') + '</div>' +
    A.sec('up', 'الآجال ديال 7 أيام الجاية', ev.length ? '<div class="card evl">' + ev.slice(0, 10).map(e => '<button class="ev"' + (e[3] ? ' data-open="' + esc(e[3]) + '"' : '') + '><span class="evd">' + dShort(e[0]) + '</span><span class="pill">' + e[1] + '</span><span class="evt">' + esc(e[2]) + '</span></button>').join('') + '</div>' : '<p class="note">ما كاين حتى أجل فالأيام الجاية.</p>', true) +
    (projects.length ? A.sec('pj', 'المشاريع اللي خدام عليها', '<div class="cards">' + projects.map(A.cardHtml).join('') + '</div>', true) : '') +
    A.sec('mn', 'الفلوس', '<div class="grid3"><div class="card kpi"><span class="l">صرفت اليوم</span><b class="num out">' + fmt(s.out) + '</b></div><div class="card kpi"><span class="l">الباقي هاد الشهر</span><b class="num' + (ms.net < 0 ? ' out' : '') + '">' + fmt(ms.net, true) + '</b></div><div class="card kpi"><span class="l">الرصيد</span><b class="num">' + fmt(A.balance()) + '</b></div></div>' + A.alertsHtml(m) + (L.length ? L.sort((a, b) => b.createdAt - a.createdAt).map(A.txRow).join('') : ''), true) +
    (goals.length ? A.sec('gl', 'الأهداف', '<div class="cards">' + goals.map(A.cardHtml).join('') + '</div>', true) : '');
}});

// ================= charts =================
A.lineChart = (svg, pts) => A.multiLine(svg, pts.map(p => p.label), [{vals: pts.map(p => p.v), color: 'var(--teal)', name: 'الرصيد'}]);
const lastMonths = n => { const ms = []; let m = A.curYM(); for (let i = 0; i < n; i++) { ms.unshift(m); m = A.prevM(m); } return ms; };
const mlab = m => (+m.slice(5)) + '/' + m.slice(2, 4);

// ================= ANALYTICS =================
const AN = {n: 6};
A.page('analytics', {title: 'التحليلات', render() {
  const tx = S().tx, T = S().task, ms = lastMonths(AN.n), from = ms[0] + '-01';
  const P = tx.filter(t => t.date >= from), ps = A.sums(P), avgOut = ps.out / AN.n;
  const byCat = {}; P.filter(t => t.kind === 'out').forEach(t => byCat[t.cat] = (byCat[t.cat] || 0) + t.amount);
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const doneP = T.filter(t => t.doneAt >= from), withDue = doneP.filter(t => t.due), onTime = withDue.filter(t => t.doneAt <= t.due).length;
  const projDone = S().project.filter(p => p.doneAt >= from), pub = S().video.filter(v => ['published', 'analytics'].includes(v.status) && v.pubDate >= from);
  const jobsIn = tx.filter(t => t.kind === 'in' && t.rel && t.rel.startsWith('job:') && t.date >= from), byClient = {};
  jobsIn.forEach(t => { const j = A.relRec(t.rel), c = j && A.get('client', j.client); const k = c ? c.name : (j ? j.title : '—'); byClient[k] = (byClient[k] || 0) + t.amount; });
  const learn = S().session.filter(s => s.date >= from), J = S().journal.filter(j => j.date >= from);
  let h = A.head('التحليلات', '<div class="vt">' + [3, 6, 12].map(n => '<button data-an="' + n + '" aria-pressed="' + (AN.n === n) + '">' + n + ' شهور</button>').join('') + '</div>') +
    '<p class="note" style="margin:-6px 0 10px">كلشي محسوب من البيانات اللي سجلتي. ورك على أي عمود باش تشوف التفاصيل.</p>';
  h += '<h2>المالية</h2>' + (tx.length ? '<div class="grid3"><div class="card kpi"><span class="l">الدخل</span><b class="num in">' + fmt(ps.inc) + '</b></div><div class="card kpi"><span class="l">المصاريف</span><b class="num out">' + fmt(ps.out) + '</b><small class="mut">' + fmt(avgOut) + ' / شهر</small></div><div class="card kpi"><span class="l">نسبة الادخار</span><b class="num">' + (ps.inc ? Math.round(ps.net / ps.inc * 100) + '%' : '—') + '</b></div></div>' +
    '<div class="fig" dir="ltr"><svg data-an="io"></svg></div><div class="legend"><span><i style="background:var(--teal)"></i>دخل</span><span><i style="background:var(--coral)"></i>مصاريف</span></div>' +
    '<h2>تطور الرصيد</h2><div class="fig" dir="ltr"><svg data-an="bal"></svg></div>' +
    (cats.length ? '<h2>المصاريف حسب النوع</h2>' + cats.map(([c, v]) => '<div class="cat lnk" data-fcat="' + esc(c) + '" role="button" tabindex="0"><span>' + esc(A.catName(c)) + '</span><span class="num">' + fmt(v) + ' · ' + Math.round(v / ps.out * 100) + '%</span>' + A.meter(v / cats[0][1] * 100, '') + '</div>').join('') : '') : A.empty('ملي تسجل حركات فالمالية غادي تبان هنا.'));
  h += '<h2>الإنتاجية</h2>' + (T.some(t => t.doneAt) ? '<div class="grid3"><div class="card kpi"><span class="l">مهام سالاو</span><b class="num in">' + doneP.length + '</b></div><div class="card kpi"><span class="l">سالاو فالوقت</span><b class="num">' + (withDue.length ? Math.round(onTime / withDue.length * 100) + '%' : '—') + '</b></div><div class="card kpi"><span class="l">فاتهم الأجل دابا</span><b class="num' + (T.filter(A.isOverdue).length ? ' out' : '') + '">' + T.filter(A.isOverdue).length + '</b></div></div><div class="fig" dir="ltr"><svg data-an="tasks"></svg></div>' : A.empty('ملي تسالي مهام غادي يبان الإنتاج ديالك هنا.'));
  h += '<h2>الأهداف والمشاريع</h2>' + (S().lgoal.length + S().project.length ? S().lgoal.filter(g => g.status !== 'done').concat(S().project.filter(p => p.status !== 'done')).map(r => { const p = r.type === 'lgoal' ? A.goalProgress(r) : A.projectProgress(r); return '<a class="cat lnk" href="#item/' + r.type + '/' + esc(r.id) + '"><span>' + (r.type === 'lgoal' ? '◎ ' : '▤ ') + esc(r.title) + '</span><span class="num">' + p + '%</span>' + A.meter(p) + '</a>'; }).join('') + '<p class="note">مشاريع سالاو فهاد الفترة: <b>' + projDone.length + '</b>' + (projDone.length ? ' (' + projDone.map(p => esc(p.title)).join('، ') + ')' : '') + '</p>' : A.empty('زيد أهداف ومشاريع باش تتبع التقدم ديالهم.'));
  h += '<h2>المحتوى</h2>' + (S().video.length ? '<div class="grid3"><div class="card kpi"><span class="l">تنشرو</span><b class="num in">' + pub.length + '</b></div><div class="card kpi"><span class="l">المشاهدات</span><b class="num">' + pub.reduce((a, v) => a + (+v.views || 0), 0).toLocaleString('fr-FR') + '</b></div><div class="card kpi"><span class="l">فالإنتاج</span><b class="num">' + S().video.filter(v => !['idea', 'published', 'analytics'].includes(v.status)).length + '</b></div></div><div class="fig" dir="ltr"><svg data-an="content"></svg></div>' : A.empty('زيد فيديوهات فالمحتوى.'));
  h += '<h2>الخدمة</h2>' + (jobsIn.length ? '<div class="fig" dir="ltr"><svg data-an="work"></svg></div>' + Object.entries(byClient).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => '<div class="cat"><span>' + esc(k) + '</span><span class="num in">' + fmt(v) + '</span>' + A.meter(v / Math.max(...Object.values(byClient)) * 100) + '</div>').join('') : A.empty('سجّل الخلاص ديال الكليان من صفحة الخدمة باش يبان هنا.'));
  h += '<h2>التعلم والجورنال</h2>' + (learn.length || J.length ? '<div class="grid3"><div class="card kpi"><span class="l">وقت التعلم</span><b class="num">' + hm(learn.reduce((a, s) => a + (+s.minutes || 0), 0)) + '</b></div><div class="card kpi"><span class="l">جلسات</span><b class="num">' + learn.length + '</b></div><div class="card kpi"><span class="l">تدوينات</span><b class="num">' + J.length + '</b></div></div>' : A.empty('سجّل جلسات التعلم والتدوينات باش تبان هنا.'));
  $('view').innerHTML = h;
  A.after.push(() => {
    const q = k => document.querySelector('svg[data-an="' + k + '"]');
    if (q('io')) A.groupBars(q('io'), ms.map(m => { const v = A.sums(A.monthTx(m)); return {label: mlab(m), a: v.inc, b: v.out, money: 1, tip: A.mLabel(m) + '|دخل ' + fmt(v.inc) + '|مصاريف ' + fmt(v.out) + '|الصافي ' + fmt(v.net, true), go: 'finance/m:' + m}; }));
    if (q('bal')) { const base = +S().meta.opening || 0; A.lineChart(q('bal'), ms.map(m => ({label: mlab(m), v: base + A.sums(tx.filter(t => t.date.slice(0, 7) <= m)).net}))); }
    if (q('tasks')) { const n = AN.n === 3 ? 12 : AN.n === 6 ? 16 : 26, ws = A.weekStart(today()), W = Array.from({length: n}, (_, i) => addDays(ws, -7 * (n - 1 - i))); A.groupBars(q('tasks'), W.map(w => { const L = T.filter(t => t.doneAt >= w && t.doneAt < addDays(w, 7)); return {label: A.toDate(w).getDate() + '/' + (A.toDate(w).getMonth() + 1), a: L.length, tip: 'سيمانة ' + dShort(w) + '|' + L.length + ' مهام سالاو'}; })); }
    if (q('content')) A.groupBars(q('content'), ms.map(m => { const L = S().video.filter(v => ['published', 'analytics'].includes(v.status) && (v.pubDate || '').startsWith(m)); return {label: mlab(m), a: L.length, tip: A.mLabel(m) + '|' + (L.map(v => v.title).join('|') || 'والو')}; }));
    if (q('work')) A.groupBars(q('work'), ms.map(m => { const v = jobsIn.filter(t => t.date.startsWith(m)).reduce((a, t) => a + t.amount, 0); return {label: mlab(m), a: v, money: 1, tip: A.mLabel(m) + '|' + fmt(v)}; }));
  });
}});

// ================= WEEKLY REVIEW =================
const RV = {ws: ''};
A.page('review', {title: 'مراجعة الأسبوع', render() {
  const ws = RV.ws || A.weekStart(today()), we = addDays(ws, 6), inW = d => d && d >= ws && d <= we, T = S().task;
  const doneT = T.filter(t => inW(t.doneAt));
  const missed = T.filter(t => !isDone(t) && t.due && t.due >= ws && t.due <= we && t.due < today());
  const rate = doneT.length + missed.length ? Math.round(doneT.length / (doneT.length + missed.length) * 100) : 0;
  const tx = S().tx.filter(t => inW(t.date)), s = A.sums(tx), by = {};
  tx.filter(t => t.kind === 'out').forEach(t => by[t.cat] = (by[t.cat] || 0) + t.amount);
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const projDone = S().project.filter(p => inW(p.doneAt)), goalsDone = S().lgoal.filter(g => inW(g.doneAt)), hi = doneT.filter(t => t.priority === 'high' || t.top);
  const vids = S().video.filter(v => (v.hist || []).some(h => inW(h.d))), pubW = S().video.filter(v => ['published', 'analytics'].includes(v.status) && inW(v.pubDate));
  const jobsW = S().job.filter(j => inW(j.doneAt)), paid = tx.filter(t => t.kind === 'in' && t.rel && t.rel.startsWith('job:')), learnW = S().session.filter(x => inW(x.date)).reduce((a, x) => a + (+x.minutes || 0), 0);
  const rec = A.get('review', 'rv-' + ws) || {}, isCur = ws === A.weekStart(today());
  const ach = [].concat(projDone.map(p => ['مشروع سالا', p.title, 'item/project/' + p.id]), goalsDone.map(g => ['هدف تحقق', g.title, 'item/lgoal/' + g.id]), pubW.map(v => ['فيديو تنشر', v.title, 'item/video/' + v.id]), jobsW.map(j => ['خدمة سالات', j.title, 'item/job/' + j.id]), hi.map(t => ['مهمة مهمة', t.title, '']));
  $('view').innerHTML = A.head('مراجعة الأسبوع') +
    '<div class="spread" style="margin:0 0 12px"><button class="btn sm" data-rw="-7">→ اللي فات</button><b>' + dShort(ws) + ' – ' + dShort(we) + (isCur ? ' · هاد السيمانة' : '') + '</b><button class="btn sm" data-rw="7">الجاي ←</button></div>' +
    '<div class="card gx">' + A.ring(rate, 84) + '<div><b>' + doneT.length + ' مهام سالاو · ' + missed.length + ' فاتو</b><p class="note" style="margin:4px 0 0">الصافي ديال الفلوس: <span class="num ' + (s.net < 0 ? 'out' : 'in') + '">' + fmt(s.net, true) + '</span>' + (learnW ? ' · تعلم ' + hm(learnW) : '') + '</p></div></div>' +
    '<h2>الإنجازات</h2>' + (ach.length ? '<ol class="tline">' + ach.map(a => '<li><span class="pill">' + a[0] + '</span>' + (a[2] ? '<a href="#' + esc(a[2]) + '">' + esc(a[1]) + '</a>' : '<span>' + esc(a[1]) + '</span>') + '</li>').join('') + '</ol>' : '<p class="note">ملي تسالي مشاريع، تنشر فيديوهات ولا تسالي مهام مهمة غادي يبانو هنا.</p>') +
    A.sec('rv-done', 'المهام اللي سالاو <span class="mut num">' + doneT.length + '</span>', doneT.length ? doneT.map(A.taskRow).join('') : '<p class="note">والو.</p>', false) +
    A.sec('rv-miss', '<span class="out">اللي فاتو</span> <span class="mut num">' + missed.length + '</span>', missed.length ? missed.map(A.taskRow).join('') + '<div class="bar-actions"><button class="btn sm" data-rvmove="' + addDays(we, 1) + '" data-from="' + ws + '">حولهم كاملين للسيمانة الجاية</button></div>' : '<p class="note">ما فات والو. برافو.</p>', true) +
    '<h2>التقدم فالأهداف</h2>' + (S().lgoal.filter(g => g.status === 'active').map(g => '<a class="cat lnk" href="#item/lgoal/' + esc(g.id) + '"><span>' + esc(g.title) + '</span><span class="num">' + A.goalProgress(g) + '%</span>' + A.meter(A.goalProgress(g)) + '</a>').join('') || '<p class="note">ما كاين حتى هدف خدام عليه.</p>') +
    '<h2>الفلوس</h2><div class="grid3"><div class="card kpi"><span class="l">دخلت</span><b class="num in">' + fmt(s.inc) + '</b></div><div class="card kpi"><span class="l">صرفت</span><b class="num out">' + fmt(s.out) + '</b></div><div class="card kpi"><span class="l">من الكليان</span><b class="num">' + fmt(A.sums(paid).inc) + '</b></div></div>' +
    cats.map(([c, v]) => '<div class="cat"><span>' + esc(A.catName(c)) + '</span><span class="num">' + fmt(v) + '</span>' + A.meter(v / cats[0][1] * 100, '') + '</div>').join('') +
    '<h2>المحتوى</h2>' + (vids.length ? vids.map(v => { const H = (v.hist || []).filter(x => inW(x.d)); return '<a class="cat lnk" href="#item/video/' + esc(v.id) + '"><span>' + esc(v.title) + '</span><span class="mut sm">' + H.map(x => A.label(VST, x.s)).join(' ← ') + '</span></a>'; }).join('') : '<p class="note">ما تحرك حتى فيديو هاد السيمانة.</p>') +
    '<h2>التأمل والسيمانة الجاية</h2><form id="rvf" data-ws="' + ws + '">' +
    '<label class="fld"><span>أهم حاجة درت هاد السيمانة</span><textarea id="rv-wins" rows="3">' + esc(rec.wins || '') + '</textarea></label>' +
    '<label class="fld"><span>شنو تعلمت / شنو نبدل</span><textarea id="rv-lessons" rows="3">' + esc(rec.lessons || '') + '</textarea></label>' +
    '<label class="fld"><span>الأولويات ديال السيمانة الجاية (كل وحدة فسطر)</span><textarea id="rv-next" rows="4">' + esc(rec.next || '') + '</textarea></label>' +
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
  else if (b.dataset.an) { AN.n = +b.dataset.an; A.render(); }
  else if ('palette' in b.dataset) A.palette();
  else if (b.dataset.rvmove) { const ws = b.dataset.from, d = b.dataset.rvmove, L = S().task.filter(t => !isDone(t) && t.due && t.due >= ws && t.due < d && t.due < today()); for (const t of L) await A.save(Object.assign({}, t, {due: d})); A.render(); A.toast(L.length + ' مهام تأجلو', async () => { for (const t of L) await A.save(t); }); }
  else if (b.id === 'rv-tasks') {
    const ws = $('rvf').dataset.ws, L = A.lines($('rv-next').value), nw = addDays(ws, 7);
    if (!L.length) return A.toast('كتب الأولويات أولا');
    for (const [i, t] of L.entries()) await A.save({id: A.uid('t'), type: 'task', title: t.slice(0, 140), status: 'todo', priority: i < 3 ? 'high' : 'med', due: nw, top: i < 3});
    const old = A.get('review', 'rv-' + ws) || {id: 'rv-' + ws, type: 'review', week: ws};
    await A.save(Object.assign({}, old, {wins: $('rv-wins').value, lessons: $('rv-lessons').value, next: $('rv-next').value}));
    A.toast('تزادو ' + L.length + ' مهام للسيمانة الجاية');
  }
});

// ================= boot =================
(async () => {
  await Store.init();
  await A.load();
  if (!S().meta.seeded) { const n = await A.firstRun(); if (n) setTimeout(() => A.toast('تنقلو ' + n + ' ديال الحركات من النسخة القديمة'), 400); }
  await A.ensureCats();
  await A.migrateCities();
  await A.runRecurring();
  document.body.classList.add('ready');
  A.route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
})();
