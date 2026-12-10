// ABRIDINO workspaces: shared collection engine + Tasks, Goals & Projects, Journal, Ideas & Library, Content, Work, Learning
(() => {
'use strict';
const {$, esc, fmt, today, dLabel, dShort, addDays, mLabel} = A;
const S = () => A.S;
A.coll = {};
A.ui = A.ui || {};
const ui = A.uiOf = key => A.ui[key] = A.ui[key] || {q: '', f: 'all', view: ''};
const label = A.label = (list, v) => (list.find(x => x[0] === v) || [v, v || ''])[1];
const tagList = r => (r.tags || []).length ? ' · ' + r.tags.map(t => '#' + t).join(' ') : '';
const isDone = A.isDone = t => t.status === 'done';
const byOrd = (a, b) => (a.ord ?? 1e9) - (b.ord ?? 1e9) || b.createdAt - a.createdAt;

// ================= engine =================
A.collection = cfg => { A.coll[cfg.type] = cfg; return cfg; };
const fieldsOf = (cfg, r) => typeof cfg.fields === 'function' ? cfg.fields(r) : cfg.fields;
// save with status history + hooks (used by forms, boards, menus)
A.commit = async (rec, old) => {
  const cfg = A.coll[rec.type] || {}, key = cfg.statusKey || 'status';
  if (cfg.beforeSave) rec = cfg.beforeSave(rec, old) || rec;
  if (cfg.statuses && (!old || old[key] !== rec[key])) rec.hist = (old && old.hist || []).concat([{s: rec[key], d: today()}]).slice(-40);
  await A.save(rec);
  if (cfg.afterSave) await cfg.afterSave(rec, old);
  return rec;
};
A.setStatus = async (r, v) => { if (!r) return; const cfg = A.coll[r.type]; const rec = await A.commit(Object.assign({}, r, {[cfg.statusKey || 'status']: v}), r); A.render(); A.toast(label(cfg.statuses, v), async () => { await A.save(r); }); return rec; };
A.edit = (type, r, preset) => {
  const cfg = A.coll[type];
  const data = r ? r : Object.assign({}, cfg.defaults ? cfg.defaults() : {}, preset || {});
  A.openForm({title: r ? 'بدّل ' + cfg.single : cfg.single + ' جديد' + (cfg.fem ? 'ة' : ''), data, fields: fieldsOf(cfg, r),
    extra: r && cfg.actions ? cfg.actions(r).filter(x => !x.detailOnly) : [],
    onSave: async v => {
      const rec = await A.commit(Object.assign({}, r || Object.assign({id: A.uid(type[0]), type}, preset || {}), v), r);
      if (!r && cfg.afterCreate) cfg.afterCreate(rec);
      A.toast(r ? 'تبدلات' : 'تسجلات');
      return rec;
    },
    onDelete: r ? async () => { const kids = cfg.children ? cfg.children(r) : []; await A.delUndo([r].concat(kids), kids.length ? 'تحيد مع ' + kids.length + ' عنصر مرتبط' : 'تحيدات'); } : null});
};
A.open = r => {
  if (!r) return;
  if (r.type === 'trip') return A.go('trip/' + r.id);
  if (r.type === 'board') return A.go('board/' + r.id);
  if (r.type === 'tx') return A.openTx(r.kind, r);
  if (r.type === 'card') return A.go(r.tripId ? 'trip/' + r.tripId : 'board/' + r.boardId);
  const cfg = A.coll[r.type];
  if (cfg && cfg.detail) A.go('item/' + r.type + '/' + r.id); else A.edit(r.type, r);
};
A.cardHtml = r => {
  if (r.type === 'task') return taskRow(r);
  if (r.type === 'tx') return A.txRow(r);
  const cfg = A.coll[r.type];
  const c = cfg ? cfg.card(r) : {title: r.title || r.name};
  return '<button class="item" data-open="' + r.type + ':' + esc(r.id) + '" data-id="' + esc(r.id) + '"' + (cfg && cfg.statuses ? ' data-ctx="' + r.type + ':' + esc(r.id) + '"' : '') + '>' +
    (c.img ? '<img class="cimg" src="' + esc(c.img) + '" alt="" loading="lazy" draggable="false">' : '') +
    '<div class="h"><span>' + esc(c.title) + '</span>' + (c.right ? '<span class="' + (c.rightCls || 'mut') + ' num">' + c.right + '</span>' : '') + '</div>' +
    (c.sub ? '<div class="csub">' + c.sub + '</div>' : '') +
    (c.progress != null ? A.meter(c.progress, c.progressCls) : '') +
    (c.meta ? '<div class="s"><span>' + c.meta + '</span>' + (c.meta2 ? '<span class="num">' + c.meta2 + '</span>' : '') + '</div>' : '') + '</button>';
};
// generic status menu for any record with statuses
const statusMenu = (r, el) => { const cfg = A.coll[r.type], key = cfg.statusKey || 'status';
  A.menu(cfg.statuses.map(([v, l]) => ({label: l, sel: r[key] === v, fn: () => A.setStatus(r, v)})).concat([{sep: 1}, {label: 'فتح', fn: () => A.open(r)}, {label: 'بدّل', fn: () => A.edit(r.type, r)}, {label: 'حيّد', danger: 1, fn: () => A.delUndo([r].concat(cfg.children ? cfg.children(r) : []))}]), el, r.title || r.name); };

const VL = {list: 'لائحة', board: 'كانبان', cal: 'كاليندريي', week: 'الأسبوع', archive: 'الأرشيف', stats: 'الأداء', timeline: 'الخط الزمني', history: 'السجل', table: 'جدول'};
A.listView = (cfg, opts = {}) => {
  const u = ui(cfg.type);
  const views = (cfg.views || ['list']).concat(opts.extraViews || []);
  if (!u.view || !views.includes(u.view)) u.view = cfg.defaultView || views[0];
  let L = S()[cfg.type].slice();
  if (opts.filter) L = L.filter(opts.filter);
  const filters = [['all', 'الكل']].concat(cfg.filters ? cfg.filters.map(f => [f[0], f[1]]) : []);
  const fn = cfg.filters && (cfg.filters.find(f => f[0] === u.f) || [])[2];
  if (fn) L = L.filter(fn);
  const q = u.q.trim().toLowerCase();
  if (q) L = L.filter(r => cfg.search(r).toLowerCase().includes(q));
  L.sort(cfg.sort || ((a, b) => b.createdAt - a.createdAt));
  let h = '<div class="tools"><input class="search" type="search" data-cq="' + cfg.type + '" placeholder="' + (cfg.ph || 'قلّب…') + '" value="' + esc(u.q) + '">' +
    (views.length > 1 ? '<div class="vt" role="tablist">' + views.map(v => '<button role="tab" data-cview="' + cfg.type + ':' + v + '" aria-pressed="' + (u.view === v) + '">' + VL[v] + '</button>').join('') + '</div>' : '') + '</div>' +
    (filters.length > 1 && !['board', 'timeline', 'cal'].includes(u.view) ? '<div class="seg">' + filters.map(f => '<button data-cfilter="' + cfg.type + ':' + esc(f[0]) + '" aria-pressed="' + (u.f === f[0]) + '">' + esc(f[1]) + '</button>').join('') + '</div>' : '');
  if (opts.custom && opts.custom[u.view]) return h + opts.custom[u.view](L);
  if (u.view === 'board' && cfg.statuses) return h + A.boardHtml(cfg, L);
  return h + (L.length ? '<div class="cards">' + L.map(A.cardHtml).join('') + '</div>' : A.empty(q || u.f !== 'all' ? 'ما لقيت والو.' : cfg.emptyText || 'مازال خاوي.'));
};
A.boardHtml = (cfg, L) => {
  const key = cfg.statusKey || 'status';
  A.after.push(() => A.dnd(document.querySelector('.board[data-type="' + cfg.type + '"]'), {item: '.bcard', zone: '.col', onDrop: async (el, zone, idx) => {
    const r = A.get(cfg.type, el.dataset.id); if (!r) return;
    const v = zone.dataset.zone, col = S()[cfg.type].filter(x => (x[key] || cfg.statuses[0][0]) === v).sort(byOrd);
    let moved = Object.assign({}, r, {[key]: v});
    if (r[key] !== v) moved = await A.commit(moved, r);
    await A.reorder(col, moved, idx); A.render();
    if (r[key] !== v) A.toast(label(cfg.statuses, v), async () => { await A.save(r); });
  }}));
  return '<div class="board" data-type="' + cfg.type + '">' + cfg.statuses.map(([v, l], i) => {
    const col = L.filter(r => (r[key] || cfg.statuses[0][0]) === v).sort(byOrd);
    return '<div class="col" data-zone="' + v + '"><div class="colh"><span>' + l + '</span><span class="mut num">' + col.length + '</span></div>' +
      col.map(r => '<div class="bcard" data-id="' + esc(r.id) + '">' + A.cardHtml(r) + '<div class="mv">' + (i > 0 ? '<button data-mv="' + r.type + ':' + esc(r.id) + ':-1" aria-label="المرحلة اللي قبل">→</button>' : '<span></span>') + (i < cfg.statuses.length - 1 ? '<button data-mv="' + r.type + ':' + esc(r.id) + ':1" aria-label="المرحلة الجاية">←</button>' : '') + '</div></div>').join('') +
      '<button class="addcol" data-cnew="' + cfg.type + '" data-preset=\'' + esc(JSON.stringify({[key]: v})) + '\'>+ زيد</button></div>';
  }).join('') + '</div><p class="note">جرّ البطاقات بين الأعمدة (فالتيليفون: ضغطة طويلة ومن بعد جرّ).</p>';
};
async function moveStatus(r, dir) {
  const cfg = A.coll[r.type], key = cfg.statusKey || 'status', L = cfg.statuses, i = Math.max(0, L.findIndex(x => x[0] === r[key]));
  const j = Math.max(0, Math.min(L.length - 1, i + dir)); if (j !== i) await A.setStatus(r, L[j][0]);
}
A.moveStatus = moveStatus;

// detail page: #item/type/id
A.page('item', {render(arg) {
  const [type, id] = arg.split('/'), cfg = A.coll[type], r = cfg && A.get(type, id);
  this.nav = cfg ? cfg.nav : 'today';
  if (!r) { $('view').innerHTML = A.empty('هاد العنصر ما بقاش.') + '<div class="bar-actions"><button class="btn" data-go="' + (cfg ? cfg.nav : 'today') + '">رجع</button></div>'; return; }
  const acts = cfg.actions ? cfg.actions(r) : [];
  $('view').innerHTML = '<div class="crumb"><a href="#' + (cfg.crumb ? cfg.crumb(r) : cfg.nav) + '">→ ' + (cfg.crumbLabel ? cfg.crumbLabel(r) : cfg.navLabel) + '</a></div>' +
    '<div class="phead"><h1 class="inl" contenteditable="true" spellcheck="false" data-inl="' + type + ':' + esc(r.id) + ':' + (r.title != null ? 'title' : 'name') + '">' + esc(r.title || r.name) + '</h1><div class="pacts">' + (cfg.statuses ? '<button class="btn sm" data-ctxbtn="' + type + ':' + esc(r.id) + '">' + esc(label(cfg.statuses, r[cfg.statusKey || 'status'])) + ' ▾</button>' : '') + '<button class="btn sm" data-edit="' + type + ':' + esc(r.id) + '">بدّل</button></div></div>' +
    cfg.detail(r) + (acts.length ? '<div class="bar-actions">' + acts.map((x, i) => '<button class="btn sm' + (i === 0 ? ' pri' : '') + '" data-dact="' + i + '">' + x.label + '</button>').join('') + '</div>' : '');
  A._dacts = acts;
}});
// inline title editing on detail pages
document.addEventListener('keydown', e => { if (e.target.dataset && e.target.dataset.inl && e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
document.addEventListener('focusout', async e => {
  const el = e.target; if (!el.dataset || !el.dataset.inl) return;
  const [type, id, k] = el.dataset.inl.split(':'), r = A.get(type, id), v = el.textContent.trim().slice(0, 140);
  if (r && v && v !== r[k]) { await A.save(Object.assign({}, r, {[k]: v})); A.toast('تبدل العنوان'); }
  else if (r) el.textContent = r[k];
});
A.relSection = (title, recs, addBtn) => '<h2 class="spread"><span>' + title + ' <span class="mut num">' + recs.length + '</span></span>' + (addBtn || '') + '</h2>' + (recs.length ? '<div class="cards">' + recs.map(A.cardHtml).join('') + '</div>' : '<p class="note" style="margin:0">ما كاين والو.</p>');
A.fieldsHtml = rows => { const R = rows.filter(x => x && x[1] !== '' && x[1] != null && x[1] !== false); return R.length ? '<div class="card dl">' + R.map(x => '<div><span>' + x[0] + '</span><div>' + x[1] + '</div></div>').join('') + '</div>' : ''; };
A.textBlock = t => t ? '<div class="card prose">' + esc(t).replace(/\n/g, '<br>') + '</div>' : '';
A.linksBlock = t => { const L = A.lines(t).map(A.safeUrl).filter(Boolean); return L.length ? '<div class="links">' + L.map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)) + '</a>').join('') + '</div>' : ''; };
A.checklistBlock = (L, key) => (L || []).length ? '<div class="card">' + L.map((x, i) => '<label class="clv ' + (x.d ? 'done' : '') + '"><input type="checkbox" ' + (key ? 'data-clk="' + key + ':' + i + '"' : 'disabled') + (x.d ? ' checked' : '') + '><span>' + esc(x.t) + '</span></label>').join('') + '</div>' : '';
A.relLink = rel => { const r = A.relRec(rel); return r ? '<a href="#' + A.routeOf(r) + '">' + esc(A.relLabel(rel)) + '</a>' : ''; };
// checklists on detail pages toggle directly: data-clk="type:id:field:index"
document.addEventListener('change', async e => {
  const k = e.target.dataset && e.target.dataset.clk; if (!k) return;
  const [type, id, f, i] = k.split(':'), r = A.get(type, id); if (!r) return;
  const L = (r[f] || []).map((x, j) => j === +i ? {t: x.t, d: e.target.checked} : x);
  await A.commit(Object.assign({}, r, {[f]: L}), r); A.render();
});
const ring = A.ring = (p, size = 64, lbl) => { const r = size / 2 - 5, c = 2 * Math.PI * r; return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + p + '%"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" stroke="var(--line)" stroke-width="6" fill="none"/><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" stroke="var(--teal)" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="' + (c * p / 100) + ' ' + c + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/><text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" fill="var(--ink)" font-size="' + (size / 4.2) + '" font-weight="700">' + (lbl != null ? lbl : p + '%') + '</text></svg>'; };
// month grid used by tasks, journal and content calendars: cell(d) returns inner html
A.monthGrid = (m, nav, cell, zone) => {
  const first = A.toDate(m + '-01'), off = (first.getDay() + 6) % 7, dim = A.daysIn(m);
  return '<div class="spread" style="margin:6px 0"><button class="btn sm" data-' + nav + '="-1" aria-label="الشهر اللي فات">→</button><b>' + mLabel(m) + '</b><button class="btn sm" data-' + nav + '="1" aria-label="الشهر الجاي">←</button></div><div class="calg">' +
    ['ن', 'ث', 'ر', 'خ', 'ج', 'س', 'ح'].map(d => '<div class="cwd">' + d + '</div>').join('') + Array(off).fill('<div></div>').join('') +
    Array.from({length: dim}, (_, i) => { const d = m + '-' + A.pad(i + 1); return '<div class="cday' + (d === today() ? ' now' : '') + '"' + (zone ? ' data-zone="' + d + '"' : '') + ' data-day="' + d + '"><span class="dn">' + (i + 1) + '</span>' + cell(d) + '</div>'; }).join('') + '</div>';
};

// ================= TASKS =================
const PRI = [['high', 'عالية'], ['med', 'متوسطة'], ['low', 'عادية']];
const TST = [['todo', 'باقية'], ['doing', 'كنخدم عليها'], ['done', 'سالات']];
const REP = [['', 'بلا تكرار'], ['daily', 'كل نهار'], ['weekdays', 'أيام الخدمة'], ['weekly', 'كل سيمانة'], ['monthly', 'كل شهر']];
A.isOverdue = t => !isDone(t) && t.due && t.due < today();
const nextDue = (t) => { const d = t.due || today(); if (t.repeat === 'daily') return addDays(d, 1); if (t.repeat === 'weekly') return addDays(d, 7);
  if (t.repeat === 'weekdays') { let n = addDays(d, 1); while ([5, 6].includes((A.toDate(n).getDay() + 6) % 7)) n = addDays(n, 1); return n; }
  if (t.repeat === 'monthly') { const x = A.toDate(d); x.setMonth(x.getMonth() + 1); return A.iso(x); } return ''; };
const subTxt = t => (t.sub || []).length ? (t.sub.filter(x => x.d).length + '/' + t.sub.length) : '';
const taskRow = A.taskRow = t => '<div class="task' + (isDone(t) ? ' done' : '') + (t.priority === 'high' && !isDone(t) ? ' hi' : '') + '" data-id="' + esc(t.id) + '" data-ctx="task:' + esc(t.id) + '"><button class="tck" data-tdone="' + esc(t.id) + '" aria-pressed="' + isDone(t) + '" aria-label="سالات">' + (isDone(t) ? '✓' : '') + '</button>' +
  '<button class="tb" data-open="task:' + esc(t.id) + '"><span>' + (t.top ? '<b class="star">★</b> ' : '') + esc(t.title) + '</span><small>' +
  [t.time ? '<span class="num">' + esc(t.time) + '</span>' : '', t.due ? (A.isOverdue(t) ? '<span class="out">فات: ' + dShort(t.due) + '</span>' : t.due === today() ? 'اليوم' : t.due === addDays(today(), 1) ? 'غدا' : dShort(t.due)) : '', t.repeat ? '↻ ' + label(REP, t.repeat) : '', subTxt(t) ? '☑ ' + subTxt(t) : '', t.status === 'doing' ? '<span class="in">كنخدم عليها</span>' : '', esc(t.category || ''), esc(A.relLabel(t.rel))].filter(Boolean).join(' · ') + '</small></button>' +
  '<button class="more" data-ctxbtn="task:' + esc(t.id) + '" aria-label="خيارات">⋯</button></div>';
A.collection({type: 'task', single: 'مهمة', fem: 1, nav: 'tasks', navLabel: 'المهام', statuses: TST,
  defaults: () => ({status: 'todo', priority: 'med', due: today()}),
  fields: [{k: 'title', label: 'المهمة', req: 1, max: 140}, {k: 'desc', label: 'الوصف', type: 'textarea'},
    {k: 'due', label: 'النهار', type: 'date', half: 1}, {k: 'time', label: 'الساعة', type: 'time', half: 1},
    {k: 'priority', label: 'الأهمية', type: 'select', options: PRI, half: 1}, {k: 'status', label: 'الحالة', type: 'select', options: TST, half: 1},
    {k: 'repeat', label: 'التكرار', type: 'select', options: REP, half: 1}, {k: 'category', label: 'الفئة', max: 40, half: 1, list: () => [...new Set(S().task.map(t => t.category).filter(Boolean).concat(['خدمة', 'شخصي', 'محتوى', 'دار', 'تعلم']))]},
    {k: 'top', label: '★ من الأولويات الثلاثة ديال النهار', type: 'check'},
    {k: 'sub', label: 'مهام فرعية / خطوات', type: 'checklist'},
    {k: 'rel', label: 'كتساهم ف', type: 'rel', types: ['project', 'lgoal', 'job', 'video', 'trip', 'learn']},
    {k: 'notes', label: 'ملاحظات', type: 'textarea'}],
  beforeSave: (t, old) => { if (t.status === 'done' && (!old || old.status !== 'done')) t.doneAt = today(); if (t.status !== 'done') t.doneAt = ''; return t; },
  afterSave: async (t, old) => { if (t.status === 'done' && (!old || old.status !== 'done') && t.repeat && !t.spawned) {
    await A.save(Object.assign({}, t, {spawned: true}));
    await A.save(Object.assign({}, t, {id: A.uid('t'), status: 'todo', doneAt: '', due: nextDue(t), sub: (t.sub || []).map(x => ({t: x.t, d: false})), hist: [], spawned: false, ord: null, createdAt: Date.now()}));
  } },
  search: t => t.title + ' ' + (t.desc || '') + ' ' + (t.notes || '') + ' ' + (t.category || ''),
  card: t => ({title: t.title})});
A.toggleTask = async id => {
  const t = A.get('task', id); if (!t) return;
  const done = !isDone(t);
  await A.commit(Object.assign({}, t, {status: done ? 'done' : 'todo'}), t);
  A.render(); if (done) A.toast(t.repeat ? 'سالات · تزادت المرة الجاية' : 'مزيان! سالات', async () => { await A.save(t); });
};
A.setTask = async (t, patch, msg) => { await A.commit(Object.assign({}, t, patch), t); A.render(); A.toast(msg || 'تبدلات', async () => { await A.save(t); }); };
const nextMonday = () => { let d = addDays(today(), 1); while (A.toDate(d).getDay() !== 1) d = addDays(d, 1); return d; };
A.ctxHandlers.task = (t, el) => A.menu([
  {label: isDone(t) ? 'رجعها باقية' : '✓ سالات', fn: () => A.toggleTask(t.id)},
  {label: t.status === 'doing' ? 'وقف الخدمة عليها' : '▶ بديت فيها', fn: () => A.setTask(t, {status: t.status === 'doing' ? 'todo' : 'doing'})},
  {sep: 1},
  {label: 'دير اليوم', sel: t.due === today(), fn: () => A.setTask(t, {due: today()}, 'ولات اليوم')},
  {label: 'أجّل لغدا', fn: () => A.setTask(t, {due: addDays(t.due && t.due > today() ? t.due : today(), 1)}, 'تأجلات')},
  {label: 'للسيمانة الجاية', fn: () => A.setTask(t, {due: nextMonday()}, 'تأجلات للسيمانة الجاية')},
  {label: 'اختار نهار', input: 'date', value: t.due, fn: v => A.setTask(t, {due: v}, 'تبدل النهار')},
  {sep: 1},
  ...PRI.map(([v, l]) => ({label: 'الأهمية: ' + l, sel: t.priority === v, fn: () => A.setTask(t, {priority: v})})),
  {label: t.top ? 'حيدها من الأولويات' : '★ دير من الأولويات', fn: () => A.setTask(t, {top: !t.top})},
  {sep: 1},
  {label: 'بدّل', fn: () => A.edit('task', t)},
  {label: 'حيّد', danger: 1, fn: () => A.delUndo(t)}], el, t.title);
['lgoal', 'project', 'video', 'job', 'trip', 'learn'].forEach(k => { A.ctxHandlers[k] = (r, el) => statusMenu(r, el); });

// quick add with light parsing: "غدا", "بعد غدا", "!" (important), "#فئة", "14:30", "★"
A.parseQuick = s => {
  let t = ' ' + s.trim() + ' ', o = {due: today(), priority: 'med'};
  if (/\sبعد غدا\s/.test(t)) { o.due = addDays(today(), 2); t = t.replace(/\sبعد غدا\s/, ' '); }
  else if (/\s(غدا|غدّا)\s/.test(t)) { o.due = addDays(today(), 1); t = t.replace(/\s(غدا|غدّا)\s/, ' '); }
  if (/\sالسيمانة الجاية\s/.test(t)) { o.due = nextMonday(); t = t.replace(/\sالسيمانة الجاية\s/, ' '); }
  const tm = t.match(/\s(\d{1,2})[:h](\d{2})\s/); if (tm) { o.time = A.pad(+tm[1]) + ':' + tm[2]; t = t.replace(tm[0], ' '); }
  if (/!/.test(t)) { o.priority = 'high'; t = t.replace(/!/g, ''); }
  if (/★/.test(t)) { o.top = true; t = t.replace(/★/g, ''); }
  const c = t.match(/#([^\s#]+)/); if (c) { o.category = c[1]; t = t.replace(c[0], ''); }
  o.title = t.replace(/\s+/g, ' ').trim(); return o;
};
A.addQuickTask = async (s, preset) => { const o = A.parseQuick(s); if (!o.title) return; await A.save(Object.assign({id: A.uid('t'), type: 'task', status: 'todo'}, o, preset || {})); A.render(); A.toast('تزادت' + (o.due !== today() ? ' · ' + dShort(o.due) : '') + (o.time ? ' · ' + o.time : '')); };

const TV = A.TV = {view: 'list', f: 'open', wk: '', m: '', sel: ''};
const taskZoneDrop = attr => async (el, zone) => { const t = A.get('task', el.dataset.id), v = zone.dataset.zone; if (t && v && t[attr] !== v) await A.setTask(t, {[attr]: v}, attr === 'due' ? 'تبدل النهار: ' + dShort(v) : 'تبدلات'); };
A.page('tasks', {title: 'المهام', render() {
  const all = S().task, q = (ui('task').q || '').toLowerCase();
  let L = all.filter(t => !q || (t.title + ' ' + (t.desc || '') + ' ' + (t.category || '')).toLowerCase().includes(q));
  const F = [['open', 'المفتوحة'], ['today', 'اليوم'], ['high', 'المهمة'], ['rep', 'المتكررة'], ['done', 'سالات'], ['all', 'الكل']];
  const cats = [...new Set(all.map(t => t.category).filter(Boolean))];
  const fl = {open: t => !isDone(t), today: t => t.due === today() || A.isOverdue(t), high: t => t.priority === 'high' && !isDone(t), rep: t => t.repeat && !isDone(t), done: isDone, all: () => true};
  const LF = TV.f.startsWith('c:') ? L.filter(t => t.category === TV.f.slice(2)) : L.filter(fl[TV.f] || fl.all);
  const views = [['list', 'لائحة'], ['board', 'كانبان'], ['week', 'الأسبوع'], ['cal', 'الشهر'], ['history', 'السجل']];
  let h = A.head('المهام', '<button class="btn pri sm" data-cnew="task">+ مهمة</button>') +
    '<form class="qadd" data-qadd="task"><input placeholder="مثلا: نصيفط الفيديو للكليان غدا 10:00 !" maxlength="160" aria-label="مهمة جديدة"><button class="btn pri">زيد</button></form>' +
    '<p class="note qhint">«غدا»، «بعد غدا»، الساعة 14:30، «!» = مهمة، «#خدمة» = فئة، «★» = أولوية</p>' +
    '<div class="tools"><input class="search" type="search" data-cq="task" placeholder="قلّب فالمهام" value="' + esc(ui('task').q) + '"><div class="vt">' + views.map(v => '<button data-tview="' + v[0] + '" aria-pressed="' + (TV.view === v[0]) + '">' + v[1] + '</button>').join('') + '</div></div>';
  if (TV.view === 'list') {
    h += '<div class="seg">' + F.concat(cats.map(c => ['c:' + c, '#' + c])).map(f => '<button data-tf="' + esc(f[0]) + '" aria-pressed="' + (TV.f === f[0]) + '">' + esc(f[1]) + '</button>').join('') + '</div>';
    const pr = t => PRI.findIndex(p => p[0] === t.priority);
    const sorter = (a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : (a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : pr(a) - pr(b);
    const overdue = LF.filter(A.isOverdue);
    const groups = [['فاتو', overdue, overdue.length ? '<button class="btn sm" data-allToday>حولهم كاملين لليوم</button>' : ''], ['اليوم', LF.filter(t => !isDone(t) && t.due === today())], ['غدا', LF.filter(t => !isDone(t) && t.due === addDays(today(), 1))], ['الجايين', LF.filter(t => !isDone(t) && t.due > addDays(today(), 1))], ['بلا تاريخ', LF.filter(t => !t.due && !isDone(t))], ['سالات', LF.filter(isDone).sort((a, b) => (b.doneAt || '') < (a.doneAt || '') ? -1 : 1)]];
    const body = groups.filter(g => g[1].length).map(g => A.sec('t-' + g[0], g[0] + ' <span class="mut num">' + g[1].length + '</span>' + (g[2] || ''), '<div class="tlist">' + (g[0] === 'سالات' ? g[1].slice(0, 30) : g[1].sort(sorter)).map(taskRow).join('') + '</div>', g[0] !== 'سالات')).join('');
    h += body || A.empty(all.length ? 'ما كاين حتى مهمة هنا.' : 'زيد أول مهمة من الخانة لفوق.');
  } else if (TV.view === 'board') {
    h += A.boardHtml(A.coll.task, LF.filter(t => !isDone(t) || t.doneAt >= addDays(today(), -7)));
  } else if (TV.view === 'week') {
    const ws = TV.wk || A.weekStart(today());
    h += '<div class="spread" style="margin:6px 0"><button class="btn sm" data-twk="-7">→ اللي فات</button><b>' + dShort(ws) + ' – ' + dShort(addDays(ws, 6)) + '</b><button class="btn sm" data-twk="7">الجاي ←</button></div><div class="week" id="tweek">' +
      [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(ws, i), T = L.filter(t => t.due === d).sort((a, b) => (a.time || '99') < (b.time || '99') ? -1 : 1); return '<div class="wday' + (d === today() ? ' now' : '') + '" data-zone="' + d + '"><div class="colh"><span>' + dLabel(d) + '</span><span class="mut num">' + T.filter(isDone).length + '/' + T.length + '</span></div>' + T.map(taskRow).join('') + '<button class="addcol" data-cnew="task" data-preset=\'{"due":"' + d + '"}\'>+ مهمة</button></div>'; }).join('') + '</div><p class="note">جرّ المهمة لنهار آخر باش تبدل التاريخ.</p>';
    A.after.push(() => A.dnd($('tweek'), {item: '.task', zone: '.wday', scroll: '.week', onDrop: taskZoneDrop('due')}));
  } else if (TV.view === 'cal') {
    const m = TV.m || A.curYM(), sd = TV.sel || today();
    h += '<div id="tcal">' + A.monthGrid(m, 'tm', d => { const T = L.filter(t => t.due === d), open = T.filter(t => !isDone(t)).length; return '<button class="cdb' + (sd === d ? ' sel' : '') + '" data-tsel="' + d + '" aria-label="' + dLabel(d) + '"></button>' + (T.length ? '<i class="' + (open ? (d < today() ? 'bad' : '') : 'ok') + '">' + T.length + '</i>' : ''); }, true) + '</div>';
    const T = L.filter(t => t.due === sd);
    h += '<h2 class="spread"><span>' + dLabel(sd) + '</span><button class="btn sm" data-cnew="task" data-preset=\'{"due":"' + sd + '"}\'>+ مهمة</button></h2><div id="tcallist">' + (T.length ? T.map(taskRow).join('') : '<p class="note">ما كاين حتى مهمة. جرّ مهمة من هنا لشي نهار فالكاليندريي.</p>') + '</div>';
    A.after.push(() => A.dnd($('view'), {item: '#tcallist .task', zone: '.cday', scroll: 'none', onDrop: taskZoneDrop('due')}));
  } else {
    const D = all.filter(t => t.doneAt).sort((a, b) => a.doneAt < b.doneAt ? 1 : -1), g = {};
    D.forEach(t => (g[t.doneAt] = g[t.doneAt] || []).push(t));
    const days = Array.from({length: 28}, (_, i) => addDays(today(), -27 + i));
    const mx = Math.max(1, ...days.map(d => (g[d] || []).length));
    h += '<div class="card"><div class="spread mut sm"><span>آخر 4 سيمانات</span><span>' + D.filter(t => t.doneAt >= days[0]).length + ' مهمة سالات</span></div><div class="heat">' + days.map(d => { const n = (g[d] || []).length; return '<span data-tip="' + dShort(d) + ': ' + n + ' مهمة" style="opacity:' + (n ? .25 + .75 * n / mx : 1) + '" class="' + (n ? 'on' : '') + '"></span>'; }).join('') + '</div></div>' +
      (Object.keys(g).length ? Object.keys(g).slice(0, 30).map(d => '<h2>' + dLabel(d) + ' <span class="mut num">' + g[d].length + '</span></h2>' + g[d].map(taskRow).join('')).join('') : A.empty('ملي تسالي مهام غادي يبان السجل ديالك هنا.'));
  }
  $('view').innerHTML = h;
}});

// ================= GOALS & PROJECTS =================
const GST = [['active', 'خدام عليه'], ['paused', 'موقف'], ['done', 'تحقق']];
const PST = [['planning', 'تخطيط'], ['active', 'فالخدمة'], ['review', 'مراجعة'], ['done', 'سالا']];
const projTasks = p => A.related('project', p.id, 'task');
A.projectProgress = p => { if (p.status === 'done') return 100; const T = projTasks(p), C = p.steps || []; const n = T.length + C.length; return n ? Math.round((T.filter(isDone).length + C.filter(x => x.d).length) / n * 100) : 0; };
A.goalProgress = g => {
  if (g.status === 'done') return 100;
  const parts = [], M = g.milestones || [], P = A.related('lgoal', g.id, 'project'), T = A.related('lgoal', g.id, 'task');
  if (M.length) parts.push(M.filter(x => x.d).length / M.length * 100);
  if (P.length) parts.push(P.reduce((a, p) => a + A.projectProgress(p), 0) / P.length);
  if (T.length) parts.push(T.filter(isDone).length / T.length * 100);
  if (g.money > 0) parts.push(Math.min(100, A.relTx('lgoal:' + g.id).reduce((a, t) => a + (t.kind === 'in' ? t.amount : 0), 0) / g.money * 100));
  return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0;
};
// every completed task that feeds a goal (directly or through its projects)
const goalEvents = g => { const P = A.related('lgoal', g.id, 'project'); const T = A.related('lgoal', g.id, 'task').concat(...P.map(projTasks)); return T.filter(t => t.doneAt).map(t => [t.doneAt, 'مهمة سالات', t.title]).concat(P.filter(p => p.doneAt).map(p => [p.doneAt, 'مشروع سالا', p.title])).concat((g.hist || []).map(h => [h.d, 'الحالة', label(GST, h.s)])).sort((a, b) => a[0] < b[0] ? 1 : -1); };
const histTimeline = ev => ev.length ? '<ol class="tline">' + ev.slice(0, 25).map(e => '<li><span class="num mut">' + dShort(e[0]) + '</span><span class="pill">' + e[1] + '</span><span>' + esc(e[2]) + '</span></li>').join('') + '</ol>' : '<p class="note">ملي تسالي مهام مرتبطة غادي يبان السجل هنا.</p>';
const addTaskBtn = rel => '<button class="btn sm" data-cnew="task" data-preset=\'' + esc(JSON.stringify({rel})) + '\'>+ مهمة</button>';
const quickTaskForm = rel => '<form class="qadd sm" data-qadd="task" data-rel="' + esc(rel) + '"><input placeholder="زيد مهمة بسرعة…" maxlength="160" aria-label="مهمة جديدة"><button class="btn sm pri">زيد</button></form>';
A.collection({type: 'lgoal', single: 'هدف', nav: 'goals', navLabel: 'الأهداف والمشاريع', statuses: GST, detail: 1, views: ['list', 'board'],
  defaults: () => ({status: 'active', start: today()}),
  fields: [{k: 'title', label: 'الهدف (النتيجة اللي بغيتي)', req: 1, max: 100}, {k: 'desc', label: 'علاش هاد الهدف؟', type: 'textarea'},
    {k: 'start', label: 'البداية', type: 'date', half: 1}, {k: 'target', label: 'التاريخ المستهدف', type: 'date', half: 1},
    {k: 'status', label: 'الحالة', type: 'select', options: GST, half: 1}, {k: 'money', label: 'هدف مالي (DH)', type: 'amount', half: 1, hint: 'اختياري: الدخل المرتبط بهاد الهدف كيتحسب'},
    {k: 'milestones', label: 'المراحل الكبار', type: 'checklist'}],
  beforeSave: (g, o) => { if (g.status === 'done' && (!o || o.status !== 'done')) g.doneAt = today(); return g; },
  filters: GST.map(s => [s[0], s[1], g => g.status === s[0]]),
  search: g => g.title + ' ' + (g.desc || ''),
  card: g => { const P = A.related('lgoal', g.id, 'project'); return {title: g.title, right: A.goalProgress(g) + '%', progress: A.goalProgress(g), meta: label(GST, g.status) + (g.target ? ' · قبل ' + dShort(g.target) : '') + (P.length ? ' · ' + P.length + ' مشاريع' : ''), meta2: (g.milestones || []).length ? (g.milestones.filter(x => x.d).length + '/' + g.milestones.length + ' مراحل') : ''}; },
  detail: g => {
    const P = A.related('lgoal', g.id, 'project'), T = A.related('lgoal', g.id, 'task'), V = A.related('lgoal', g.id, 'video'), J = A.related('lgoal', g.id, 'job'), Lr = A.related('lgoal', g.id, 'learn'), N = A.related('lgoal', g.id, 'journal').concat(A.related('lgoal', g.id, 'note')), tx = A.relTx('lgoal:' + g.id);
    const left = g.target ? Math.round((A.toDate(g.target) - A.toDate(today())) / 864e5) : null;
    return '<div class="card gx">' + ring(A.goalProgress(g), 84) + '<div><b>' + label(GST, g.status) + '</b><p class="note" style="margin:4px 0 0">' + (g.start ? 'من ' + dShort(g.start) : '') + (g.target ? ' · حتى ' + dLabel(g.target) + (left != null && g.status !== 'done' ? (left >= 0 ? ' (باقي ' + left + ' يوم)' : ' <span class="out">(فات ب' + (-left) + ' يوم)</span>') : '') : '') + (g.money ? ' · الهدف المالي ' + fmt(g.money) : '') + '</p></div></div>' +
      (g.desc ? A.textBlock(g.desc) : '') + ((g.milestones || []).length ? '<h2>المراحل</h2>' + A.checklistBlock(g.milestones, 'lgoal:' + g.id + ':milestones') : '') +
      A.relSection('المشاريع (الخدمة العملية)', P, '<button class="btn sm" data-cnew="project" data-preset=\'' + esc(JSON.stringify({rel: 'lgoal:' + g.id})) + '\'>+ مشروع</button>') +
      (P.length ? timelineHtml(P) : '') +
      A.relSection('مهام مباشرة', T, addTaskBtn('lgoal:' + g.id)) + quickTaskForm('lgoal:' + g.id) +
      (V.length ? A.relSection('الفيديوهات', V) : '') + (J.length ? A.relSection('الخدمات', J) : '') + (Lr.length ? A.relSection('التعلم', Lr) : '') + (N.length ? A.relSection('الملاحظات والجورنال', N) : '') +
      (tx.length ? '<h2>الفلوس المرتبطة</h2>' + tx.map(A.txRow).join('') : '') + A.sec('gh-' + g.id, 'سجل التقدم', histTimeline(goalEvents(g)), false);
  },
  actions: g => [{label: 'حوّل لمشروع', fn: () => A.edit('project', null, {title: g.title, desc: g.desc || '', rel: 'lgoal:' + g.id, status: 'planning', start: today(), due: g.target || ''})},
    (g.milestones || []).some(m => !m.d) ? {label: 'حوّل المراحل لمشاريع', fn: async () => { const M = g.milestones.filter(m => !m.d); for (const m of M) await A.save({id: A.uid('p'), type: 'project', title: m.t, rel: 'lgoal:' + g.id, status: 'planning', start: today()}); A.render(); A.toast('تزادو ' + M.length + ' مشاريع'); }} : null].filter(Boolean)});
A.collection({type: 'project', single: 'مشروع', nav: 'goals', navLabel: 'الأهداف والمشاريع', statuses: PST, detail: 1, views: ['list', 'board', 'timeline'],
  defaults: () => ({status: 'planning', start: today()}),
  fields: [{k: 'title', label: 'المشروع', req: 1, max: 100}, {k: 'desc', label: 'الوصف', type: 'textarea'},
    {k: 'rel', label: 'كيخدم الهدف', type: 'rel', types: ['lgoal']},
    {k: 'start', label: 'البداية', type: 'date', half: 1}, {k: 'due', label: 'آخر أجل', type: 'date', half: 1},
    {k: 'status', label: 'الحالة', type: 'select', options: PST, half: 1}, {k: 'budget', label: 'الميزانية (DH)', type: 'amount', half: 1},
    {k: 'steps', label: 'الخطوات / المراحل', type: 'checklist'}, {k: 'links', label: 'روابط (كل رابط فسطر)', type: 'textarea'}],
  beforeSave: (p, o) => { if (p.status === 'done' && (!o || o.status !== 'done')) p.doneAt = today(); if (p.status !== 'done') p.doneAt = ''; return p; },
  filters: [['open', 'المفتوحة', p => p.status !== 'done'], ['late', 'فاتهم الأجل', p => p.status !== 'done' && p.due && p.due < today()], ['done', 'الأرشيف', p => p.status === 'done']],
  search: p => p.title + ' ' + (p.desc || ''),
  card: p => { const T = projTasks(p), nx = T.filter(t => !isDone(t)).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1)[0]; return {title: p.title, right: A.projectProgress(p) + '%', progress: A.projectProgress(p), sub: nx ? 'الجاي: ' + esc(nx.title) : '', meta: label(PST, p.status) + (p.rel ? ' · ' + esc(A.relLabel(p.rel)) : ''), meta2: p.due ? (p.due < today() && p.status !== 'done' ? '<span class="out">' + dShort(p.due) + '</span>' : dShort(p.due)) : ''}; },
  detail: p => {
    const T = projTasks(p), N = A.related('project', p.id, 'note').concat(A.related('project', p.id, 'journal')), tx = A.relTx('project:' + p.id), s = A.sums(tx), V = A.related('project', p.id, 'video');
    return '<div class="card gx">' + ring(A.projectProgress(p), 84) + '<div><b>' + label(PST, p.status) + '</b><p class="note" style="margin:4px 0 0">' + (p.start ? dShort(p.start) : '') + (p.due ? ' → ' + dLabel(p.due) : '') + (p.rel ? ' · ' + A.relLink(p.rel) : '') + '</p>' +
      '<p class="note" style="margin:2px 0 0">' + T.filter(isDone).length + '/' + T.length + ' مهام' + ((p.steps || []).length ? ' · ' + p.steps.filter(x => x.d).length + '/' + p.steps.length + ' خطوات' : '') + '</p></div></div>' +
      (p.budget ? '<div class="card"><div class="spread mut sm"><span>المصاريف مقابل الميزانية</span><span class="num">' + fmt(s.out) + ' / ' + fmt(p.budget) + '</span></div>' + A.meter(s.out / p.budget * 100, s.out > p.budget ? 'bad' : 'ok') + '</div>' : '') +
      A.textBlock(p.desc) + ((p.steps || []).length ? '<h2>الخطوات</h2>' + A.checklistBlock(p.steps, 'project:' + p.id + ':steps') : '') + A.linksBlock(p.links) +
      A.relSection('المهام', T.sort((a, b) => isDone(a) - isDone(b) || ((a.due || '9') < (b.due || '9') ? -1 : 1)), addTaskBtn('project:' + p.id)) + quickTaskForm('project:' + p.id) +
      (V.length ? A.relSection('الفيديوهات', V) : '') + (N.length ? A.relSection('ملاحظات', N) : '') +
      '<h2 class="spread"><span>الفلوس <span class="mut num">' + (s.inc ? '+' + fmt(s.inc) + ' ' : '') + (s.out ? '−' + fmt(s.out) : '') + '</span></span><span><button class="btn sm" data-addrel="out:project:' + esc(p.id) + '">+ مصروف</button> <button class="btn sm" data-addrel="in:project:' + esc(p.id) + '">+ دخل</button></span></h2>' + (tx.length ? tx.map(A.txRow).join('') : '<p class="note">المداخيل والمصاريف ديال المشروع كيتسجلو فالمالية مرة وحدة.</p>') +
      A.sec('ph-' + p.id, 'سجل التقدم', histTimeline(T.filter(t => t.doneAt).map(t => [t.doneAt, 'مهمة سالات', t.title]).concat((p.hist || []).map(h => [h.d, 'الحالة', label(PST, h.s)])).sort((a, b) => a[0] < b[0] ? 1 : -1)), false);
  },
  actions: p => [(p.steps || []).some(s => !s.d) ? {label: 'حوّل الخطوات لمهام', fn: async () => { const L = p.steps.filter(s => !s.d); for (const s of L) await A.save({id: A.uid('t'), type: 'task', title: s.t, status: 'todo', priority: 'med', due: '', rel: 'project:' + p.id}); A.render(); A.toast('تزادو ' + L.length + ' مهام'); }} : null,
    p.status !== 'done' ? {label: '✓ سالا المشروع', fn: () => A.setStatus(p, 'done')} : null].filter(Boolean)});
function timelineHtml(P) {
  const R = P.filter(p => p.start || p.due).map(p => ({p, s: p.start || p.due, e: p.due || p.start}));
  if (!R.length) return '<p class="note">زيد تاريخ البداية وآخر أجل للمشاريع باش يبانو فالخط الزمني.</p>';
  let a = R.reduce((m, r) => r.s < m ? r.s : m, today()), b = R.reduce((m, r) => r.e > m ? r.e : m, addDays(today(), 7));
  a = addDays(a, -2); b = addDays(b, 2);
  const span = (A.toDate(b) - A.toDate(a)) / 864e5, pos = d => (A.toDate(d) - A.toDate(a)) / 864e5 / span * 100;
  const months = []; let m = a.slice(0, 7); while (m <= b.slice(0, 7)) { months.push(m); m = A.nextM(m); }
  return '<div class="gantt"><div class="gscale">' + months.map(m => '<span style="inset-inline-start:' + Math.max(0, pos(m + '-01')) + '%">' + mLabel(m).split(' ')[0] + '</span>').join('') + '<i class="gnow" style="inset-inline-start:' + pos(today()) + '%"></i></div>' +
    R.sort((x, y) => x.s < y.s ? -1 : 1).map(({p, s, e}) => { const pr = A.projectProgress(p), late = p.status !== 'done' && p.due && p.due < today(); return '<button class="grow" data-open="project:' + esc(p.id) + '"><span class="gl">' + esc(p.title) + '</span><span class="gtrack"><span class="gbar' + (late ? ' late' : '') + (p.status === 'done' ? ' done' : '') + '" style="inset-inline-start:' + pos(s) + '%;width:' + Math.max(2, pos(e) - pos(s)) + '%" data-tip="' + esc(p.title) + '|' + dShort(s) + ' → ' + dShort(e) + '|' + pr + '%"><i style="width:' + pr + '%"></i></span></span></button>'; }).join('') + '</div>';
}
const GV = {tab: 'lgoal'};
A.page('goals', {title: 'الأهداف والمشاريع', render() {
  const g = S().lgoal.filter(x => x.status === 'active'), p = S().project.filter(x => x.status !== 'done'), late = p.filter(x => x.due && x.due < today()).length, avg = g.length ? Math.round(g.reduce((a, x) => a + A.goalProgress(x), 0) / g.length) : 0;
  $('view').innerHTML = A.head('الأهداف والمشاريع', '<button class="btn pri sm" data-cnew="' + GV.tab + '">+ ' + (GV.tab === 'lgoal' ? 'هدف' : 'مشروع') + '</button>') +
    '<p class="note" style="margin:-6px 0 10px">الهدف = النتيجة اللي بغيتي توصل ليها. المشروع = الخدمة العملية اللي كتوصلك ليها، والمهام كيحركو التقدم.</p>' +
    '<div class="grid3"><div class="card kpi"><span class="l">أهداف خدام عليهم</span><b class="num">' + g.length + '</b><small class="mut">متوسط ' + avg + '%</small></div><div class="card kpi"><span class="l">مشاريع مفتوحة</span><b class="num">' + p.length + '</b></div><div class="card kpi"><span class="l">فاتهم الأجل</span><b class="num' + (late ? ' out' : '') + '">' + late + '</b></div></div>' +
    '<div class="seg" style="margin-top:12px"><button data-gtab="lgoal" aria-pressed="' + (GV.tab === 'lgoal') + '">◎ الأهداف</button><button data-gtab="project" aria-pressed="' + (GV.tab === 'project') + '">▤ المشاريع</button></div>' +
    A.listView(A.coll[GV.tab], {custom: {timeline: L => timelineHtml(L.filter(x => ui('project').f === 'done' ? true : x.status !== 'done'))}});
}});
A.coll.lgoal.emptyText = 'حط هدف كبير (مثلا: نطلق القناة ديالي)، ومن بعد قسمو لمشاريع ومهام.';
A.coll.project.emptyText = 'المشروع هو خدمة فيها بزاف ديال المهام (مثلا: الوثائقي ديال اكادير).';

// ================= JOURNAL =================
const MOODS = [['great', 'مزيان بزاف', 5], ['good', 'مزيان', 4], ['ok', 'عادي', 3], ['low', 'عيان', 2], ['bad', 'خايب', 1]];
const JV = {m: ''};
const dayActivity = d => { const T = S().task.filter(t => t.doneAt === d), s = A.sums(S().tx.filter(t => t.date === d)), V = S().video.filter(v => v.pubDate === d && v.status !== 'idea');
  const parts = [T.length ? T.length + ' مهام سالاو' : '', s.out ? 'صرفتي ' + fmt(s.out) : '', s.inc ? 'دخلو ' + fmt(s.inc) : '', V.length ? 'نشرتي ' + V.length + ' فيديو' : ''].filter(Boolean);
  return parts.length ? '<div class="card dayact"><span class="mut sm">داكشي اللي وقع هاد النهار فـ ABRIDINO</span><p style="margin:4px 0 0">' + parts.join(' · ') + '</p>' + (T.length ? '<div class="sm mut" style="margin-top:6px">' + T.map(t => '✓ ' + esc(t.title)).join('<br>') + '</div>' : '') + '</div>' : ''; };
A.collection({type: 'journal', single: 'تدوينة', fem: 1, nav: 'journal', navLabel: 'الجورنال', detail: 1, views: ['list', 'cal'],
  defaults: () => ({date: today()}),
  fields: r => [{k: 'date', label: 'النهار', type: 'date', req: 1, half: 1}, {k: 'mood', label: 'المزاج (اختياري)', type: 'select', options: [['', '—']].concat(MOODS.map(m => [m[0], m[1]])), half: 1},
    {k: 'title', label: 'العنوان', max: 120}, {k: 'html', label: 'كتب…', type: 'rich', ph: 'شنو وقع اليوم؟ شنو حسيتي؟ شنو تعلمتي؟', def: r && !r.html && r.text ? A.esc(r.text).replace(/\n/g, '<br>') : ''},
    {k: 'images', label: 'صور', type: 'images'}, {k: 'links', label: 'روابط (كل رابط فسطر)', type: 'textarea'},
    {k: 'tags', label: 'تاغات', type: 'tags'}, {k: 'rel', label: 'مرتبطة ب', type: 'rel', types: ['lgoal', 'project', 'task', 'trip', 'video', 'job']}],
  beforeSave: j => { j.text = A.strip(j.html); if (!j.title) j.title = dLabel(j.date); return j; },
  sort: (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt,
  search: j => (j.title || '') + ' ' + (j.text || '') + ' ' + (j.tags || []).join(' ') + ' ' + j.date,
  card: j => ({title: j.title || dLabel(j.date), img: (j.images || [])[0], right: j.mood ? label(MOODS, j.mood) : '', sub: esc((j.text || '').slice(0, 140)) + ((j.text || '').length > 140 ? '…' : ''), meta: dLabel(j.date) + esc(tagList(j)) + (j.rel ? ' · ' + esc(A.relLabel(j.rel)) : '')}),
  detail: j => A.fieldsHtml([['النهار', dLabel(j.date)], ['المزاج', esc(label(MOODS, j.mood || ''))], ['مرتبطة ب', A.relLink(j.rel)], ['تاغات', esc((j.tags || []).map(t => '#' + t).join(' '))]]) +
    A.richHtml(j.html, j.text) + ((j.images || []).length ? '<div class="gallery">' + j.images.map(s => '<img src="' + esc(s) + '" alt="">').join('') + '</div>' : '') + A.linksBlock(j.links) + dayActivity(j.date),
  emptyText: 'كتب شنو وقع ليك اليوم، شنو تعلمتي، ولا شي فكرة.'});
A.page('journal', {title: 'الجورنال', render() {
  const cfg = A.coll.journal, J = S().journal, tags = [...new Set(J.flatMap(j => j.tags || []))].slice(0, 12);
  cfg.filters = tags.map(t => ['#' + t, '#' + t, j => (j.tags || []).includes(t)]);
  const days = Array.from({length: 30}, (_, i) => addDays(today(), -29 + i)), wrote = new Set(J.map(j => j.date));
  let streak = 0; for (let d = today(); wrote.has(d); d = addDays(d, -1)) streak++;
  const todayEntry = J.find(j => j.date === today());
  $('view').innerHTML = A.head('الجورنال', '<button class="btn pri sm" ' + (todayEntry ? 'data-open="journal:' + esc(todayEntry.id) + '">كمّل تدوينة اليوم' : 'data-cnew="journal">+ تدوينة اليوم') + '</button>') +
    '<div class="card"><div class="spread mut sm"><span>آخر 30 يوم · المزاج والكتابة</span><span>' + (streak ? 'كتبتي ' + streak + ' يام متتابعين' : wrote.size + ' تدوينات') + '</span></div><div class="moods">' +
    days.map(d => { const j = J.filter(x => x.date === d), m = j.map(x => MOODS.find(k => k[0] === x.mood)).filter(Boolean)[0]; return '<span data-tip="' + dShort(d) + (j.length ? ': ' + (m ? m[1] : 'كتبتي') : ': ما كتبتيش') + '" class="' + (j.length ? 'w' : '') + '" style="height:' + (m ? 12 + m[2] * 7 : j.length ? 14 : 6) + 'px"></span>'; }).join('') + '</div></div>' +
    A.listView(cfg, {custom: {cal: L => A.monthGrid(JV.m || A.curYM(), 'jm', d => { const n = L.filter(j => j.date === d); return '<button class="cdb" data-jday="' + d + '" aria-label="' + dLabel(d) + '"></button>' + (n.length ? '<i class="ok">' + n.length + '</i>' : ''); }) + '<p class="note">ورك على شي نهار باش تقرا ولا تكتب.</p>'}});
}});

// ================= IDEAS & LIBRARY =================
const NK = [['idea', 'فكرة'], ['ref', 'مرجع'], ['bookmark', 'رابط'], ['note', 'ملاحظة'], ['quote', 'اقتباس']];
A.NK = NK;
const host = u => (A.safeUrl(u) || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
A.linkPreview = u => { const s = A.safeUrl(u); if (!s) return ''; const yt = A.ytId(s), h = host(s); return '<a class="lprev" href="' + esc(s) + '" target="_blank" rel="noopener">' + (yt ? '<img src="https://i.ytimg.com/vi/' + yt + '/mqdefault.jpg" alt="" loading="lazy">' : '') + '<span><b>' + esc(/instagram/.test(h) ? 'Instagram' : /youtu/.test(h) ? 'YouTube' : h) + '</b><small>' + esc(s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 70)) + '</small></span></a>'; };
A.collection({type: 'note', single: 'عنصر', nav: 'ideas', navLabel: 'الأفكار والمكتبة', detail: 1, views: ['list', 'table'],
  defaults: () => ({kind: 'idea'}),
  fields: [{k: 'kind', label: 'النوع', type: 'select', options: NK}, {k: 'title', label: 'العنوان', req: 1, max: 140}, {k: 'text', label: 'التفاصيل', type: 'textarea', rows: 6},
    {k: 'url', label: 'الرابط', type: 'url'}, {k: 'image', label: 'صورة', type: 'image'}, {k: 'tags', label: 'تاغات', type: 'tags'},
    {k: 'rel', label: 'مرتبط ب', type: 'rel', types: ['project', 'lgoal', 'video', 'trip', 'learn', 'job']}],
  filters: NK.map(k => [k[0], k[1], n => n.kind === k[0]]),
  search: n => n.title + ' ' + (n.text || '') + ' ' + (n.url || '') + ' ' + (n.tags || []).join(' '),
  card: n => ({title: n.title, img: n.image || (A.ytId(n.url) ? 'https://i.ytimg.com/vi/' + A.ytId(n.url) + '/mqdefault.jpg' : ''), right: label(NK, n.kind), sub: esc((n.text || '').slice(0, 120)), meta: (n.url ? esc(host(n.url)) : '') + esc(tagList(n)) + (n.convertedTo ? ' · ⇢ ' + esc(A.relLabel(n.convertedTo)) : '')}),
  detail: n => { const B = S().card.filter(c => c.noteId === n.id).map(c => A.get('board', c.boardId)).filter(Boolean);
    return A.fieldsHtml([['النوع', label(NK, n.kind)], ['مرتبط ب', A.relLink(n.rel)], ['تحولات ل', n.convertedTo ? A.relLink(n.convertedTo) : ''], ['فاللوحات', B.map(b => '<a href="#board/' + esc(b.id) + '">' + esc(b.title) + '</a>').join('، ')], ['تاغات', esc((n.tags || []).map(t => '#' + t).join(' '))]]) +
    A.linkPreview(n.url) + (n.image ? '<div class="gallery"><img src="' + esc(n.image) + '" alt=""></div>' : '') + A.textBlock(n.text); },
  actions: n => [{label: 'حوّل لفيديو', fn: () => convertIdea(n, 'video')}, {label: 'حوّل لمشروع', fn: () => convertIdea(n, 'project')}, {label: 'حوّل لمهمة', fn: () => convertIdea(n, 'task')}, {label: 'زيد للوحة', fn: () => A.pickBoard(n)}],
  emptyText: 'سجل الأفكار، الروابط والمراجع ديالك هنا باش تلقاهم ملي تحتاجهم.'});
async function convertIdea(n, type) {
  const base = {title: n.title};
  const rec = type === 'video' ? Object.assign(base, {id: A.uid('v'), type: 'video', concept: n.text || '', sources: n.url || '', thumb: n.image || '', status: 'idea', rel: n.rel && /^(lgoal|project|job|trip|city):/.test(n.rel) ? n.rel : ''})
    : type === 'project' ? Object.assign(base, {id: A.uid('p'), type: 'project', desc: n.text || '', links: n.url || '', status: 'planning', start: today(), rel: n.rel && n.rel.startsWith('lgoal:') ? n.rel : ''})
    : Object.assign(base, {id: A.uid('t'), type: 'task', desc: n.text || '', notes: n.url || '', status: 'todo', priority: 'med', due: today(), rel: n.rel || ''});
  await A.save(rec); await A.save(Object.assign({}, n, {convertedTo: type + ':' + rec.id}));
  A.toast(type === 'video' ? 'دخلات للمحتوى' : type === 'project' ? 'ولات مشروع' : 'ولات مهمة'); A.open(rec);
}
A.convertIdea = convertIdea;
A.collection({type: 'board', single: 'لوحة', fem: 1, nav: 'ideas', navLabel: 'الأفكار والمكتبة',
  fields: [{k: 'title', label: 'سمية اللوحة', req: 1, max: 80, ph: 'مثلا: بحث الوثائقي'}, {k: 'desc', label: 'على شنو هاد اللوحة؟', type: 'textarea'}, {k: 'tags', label: 'تاغات', type: 'tags'}, {k: 'rel', label: 'مرتبطة ب', type: 'rel', types: ['project', 'lgoal', 'video', 'trip', 'learn']}],
  search: b => b.title + ' ' + (b.desc || '') + ' ' + (b.tags || []).join(' '),
  card: b => { const C = S().card.filter(c => c.boardId === b.id), img = C.map(c => c.image || (c.noteId && (A.get('note', c.noteId) || {}).image)).find(Boolean); return {title: b.title, img, sub: esc(b.desc || ''), meta: C.length + ' بطاقة' + (b.rel ? ' · ' + esc(A.relLabel(b.rel)) : '')}; },
  children: b => S().card.filter(c => c.boardId === b.id), emptyText: 'اللوحة هي مساحة حرة: لصق صور، روابط، ملاحظات وأفكار، ورتبهم كيف بغيتي.'});
A.pickBoard = n => { const B = S().board; if (!B.length) return A.edit('board', null, {}); A.menu(B.map(b => ({label: b.title, fn: async () => { await A.canvas.addRef(b.id, n.id); A.toast('تزادت للوحة «' + b.title + '»'); }})).concat([{sep: 1}, {label: '+ لوحة جديدة', fn: () => A.edit('board')}]), null, 'زيد للوحة'); };
const IV = {tab: 'lib'};
A.page('ideas', {title: 'الأفكار والمكتبة', render() {
  const c = t => S().note.filter(n => n.kind === t).length;
  $('view').innerHTML = A.head('الأفكار والمكتبة', '<button class="btn pri sm" data-cnew="' + (IV.tab === 'lib' ? 'note' : 'board') + '">+ ' + (IV.tab === 'lib' ? 'زيد' : 'لوحة') + '</button>') +
    '<form class="qadd" data-qnote><input placeholder="فكرة ولا رابط… (لصق الرابط ونسجلو)" maxlength="300" aria-label="فكرة جديدة"><button class="btn pri">سجّل</button></form>' +
    '<div class="grid3"><div class="card kpi"><span class="l">أفكار</span><b class="num">' + c('idea') + '</b><small class="mut">' + S().note.filter(n => n.convertedTo).length + ' تحولو</small></div><div class="card kpi"><span class="l">مراجع وروابط</span><b class="num">' + (c('ref') + c('bookmark')) + '</b></div><div class="card kpi"><span class="l">لوحات</span><b class="num">' + S().board.length + '</b></div></div>' +
    '<div class="seg" style="margin-top:12px"><button data-itab="lib" aria-pressed="' + (IV.tab === 'lib') + '">المكتبة</button><button data-itab="boards" aria-pressed="' + (IV.tab === 'boards') + '">اللوحات البصرية</button></div>' +
    (IV.tab === 'lib' ? A.listView(A.coll.note, {custom: {table: L => L.length ? '<div class="tbl"><table><thead><tr><th>العنوان</th><th>النوع</th><th>تاغات</th><th>مرتبط ب</th></tr></thead><tbody>' + L.map(n => '<tr data-open="note:' + esc(n.id) + '"><td>' + esc(n.title) + '</td><td>' + label(NK, n.kind) + '</td><td>' + esc((n.tags || []).join('، ')) + '</td><td>' + esc(A.relLabel(n.rel)) + '</td></tr>').join('') + '</tbody></table></div>' : A.empty('ما لقيت والو.')}}) : A.listView(A.coll.board));
}});

// ================= CONTENT STUDIO =================
const VST = [['idea', 'فكرة'], ['research', 'بحث'], ['script', 'سكريبت'], ['production', 'تصوير'], ['editing', 'مونطاج'], ['published', 'تنشر'], ['analytics', 'تحليل']];
const PROD = ['السكريبت نهائي', 'اللوكيشن', 'المعدات واجدين', 'التصوير', 'الصوت', 'المونطاج', 'التلوين', 'الموسيقى', 'Thumbnail', 'العنوان والوصف'];
const isPub = v => v.status === 'published' || v.status === 'analytics';
A.collection({type: 'video', single: 'فيديو', nav: 'content', navLabel: 'المحتوى', statuses: VST, detail: 1, views: ['board', 'cal', 'list', 'archive', 'stats'], defaultView: 'board',
  defaults: () => ({status: 'idea', prod: PROD.map(t => ({t, d: false}))}),
  fields: [{k: 'title', label: 'العنوان', req: 1, max: 140}, {k: 'status', label: 'المرحلة', type: 'select', options: VST, half: 1}, {k: 'pubDate', label: 'تاريخ النشر', type: 'date', half: 1},
    {k: 'concept', label: 'الفكرة / الكونسبت', type: 'textarea'}, {k: 'outline', label: 'الهيكل ديال القصة', type: 'textarea', rows: 6},
    {k: 'script', label: 'السكريبت', type: 'rich'}, {k: 'research', label: 'ملاحظات البحث', type: 'textarea'}, {k: 'sources', label: 'المصادر (كل رابط فسطر)', type: 'textarea'},
    {k: 'prod', label: 'لائحة الإنتاج', type: 'checklist'},
    {k: 'thumb', label: 'Thumbnail', type: 'image'}, {k: 'url', label: 'رابط الفيديو', type: 'url'},
    {k: 'views', label: 'المشاهدات', type: 'number', half: 1}, {k: 'ctr', label: 'CTR %', type: 'number', half: 1}, {k: 'avd', label: 'متوسط المشاهدة (3:20)', max: 10, half: 1}, {k: 'subs', label: 'مشتركين جداد', type: 'number', half: 1},
    {k: 'perf', label: 'ملاحظات على الأداء', type: 'textarea'}, {k: 'archived', label: 'فالأرشيف', type: 'check'}, {k: 'rel', label: 'مرتبط ب', type: 'rel', types: ['lgoal', 'project', 'job', 'trip', 'city']}],
  beforeSave: v => { if (isPub(v) && !v.pubDate) v.pubDate = today(); return v; },
  search: v => v.title + ' ' + (v.concept || '') + ' ' + (v.outline || '') + ' ' + A.strip(v.script || '') + ' ' + (v.research || ''),
  sort: (a, b) => (b.pubDate || '') > (a.pubDate || '') ? 1 : (b.pubDate || '') < (a.pubDate || '') ? -1 : b.createdAt - a.createdAt,
  card: v => { const P = v.prod || [], pd = P.filter(x => x.d).length; return {title: v.title, img: v.thumb, right: isPub(v) && v.views ? Number(v.views).toLocaleString('fr-FR') + ' 👁' : '', progress: !isPub(v) && P.length && pd ? pd / P.length * 100 : null, meta: (v.pubDate ? (isPub(v) ? 'تنشر ' : 'النشر ') + dShort(v.pubDate) : label(VST, v.status)) + (v.rel ? ' · ' + esc(A.relLabel(v.rel)) : ''), meta2: v.ctr ? 'CTR ' + v.ctr + '%' : P.length && !isPub(v) ? pd + '/' + P.length : ''}; },
  detail: v => {
    const T = A.related('video', v.id, 'task'), done = T.filter(isDone).length, tx = A.relTx('video:' + v.id), R = A.related('video', v.id, 'note'), si = VST.findIndex(x => x[0] === v.status);
    return '<div class="stepper">' + VST.map(([s, l], i) => '<button data-vstage="' + esc(v.id) + ':' + s + '" class="' + (si >= i ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      (v.thumb ? '<div class="gallery"><img src="' + esc(v.thumb) + '" alt=""></div>' : '') +
      (isPub(v) ? '<div class="grid3"><div class="card kpi"><span class="l">المشاهدات</span><b class="num">' + (v.views ? Number(v.views).toLocaleString('fr-FR') : '—') + '</b></div><div class="card kpi"><span class="l">CTR</span><b class="num">' + (v.ctr ? v.ctr + '%' : '—') + '</b></div><div class="card kpi"><span class="l">متوسط المشاهدة</span><b class="num">' + esc(v.avd || '—') + '</b></div></div>' : '') +
      A.fieldsHtml([['تاريخ النشر', v.pubDate ? dLabel(v.pubDate) : ''], ['الرابط', A.safeUrl(v.url) ? '<a href="' + esc(v.url) + '" target="_blank" rel="noopener">افتح الفيديو</a>' : ''], ['مرتبط ب', A.relLink(v.rel)]]) +
      ((v.prod || []).length ? '<h2>لائحة الإنتاج <span class="mut num">' + v.prod.filter(x => x.d).length + '/' + v.prod.length + '</span></h2>' + A.checklistBlock(v.prod, 'video:' + v.id + ':prod') : '') +
      (v.concept ? '<h2>الفكرة</h2>' + A.textBlock(v.concept) : '') + (v.outline ? '<h2>الهيكل</h2>' + A.textBlock(v.outline) : '') + (v.script ? '<h2>السكريبت</h2>' + A.richHtml(v.script) : '') +
      (v.research ? '<h2>البحث</h2>' + A.textBlock(v.research) : '') + (A.lines(v.sources).length ? '<h2>المصادر</h2>' + A.lines(v.sources).map(A.linkPreview).join('') : '') +
      A.relSection('مراجع من المكتبة', R, '<button class="btn sm" data-cnew="note" data-preset=\'' + esc(JSON.stringify({kind: 'ref', rel: 'video:' + v.id})) + '\'>+ مرجع</button>') +
      (v.perf ? '<h2>الأداء</h2>' + A.textBlock(v.perf) : '') +
      A.relSection('مهام الإنتاج (' + done + '/' + T.length + ')', T, addTaskBtn('video:' + v.id)) + quickTaskForm('video:' + v.id) +
      '<h2 class="spread"><span>الفلوس</span><span><button class="btn sm" data-addrel="out:video:' + esc(v.id) + '">+ مصروف</button> <button class="btn sm" data-addrel="in:video:' + esc(v.id) + '">+ دخل</button></span></h2>' + (tx.length ? tx.map(A.txRow).join('') : '<p class="note">ما كاين والو.</p>');
  },
  actions: v => { const i = VST.findIndex(x => x[0] === v.status); return i < VST.length - 1 ? [{label: 'دوز ل«' + VST[i + 1][1] + '» ←', fn: () => moveStatus(v, 1)}] : []; },
  emptyText: 'زيد أول فكرة ديال فيديو، ولا حوّل فكرة من «الأفكار».'});
const CV = {m: ''};
A.page('content', {title: 'المحتوى', render() {
  const V = S().video, pub = V.filter(isPub), inProd = V.filter(v => !isPub(v) && v.status !== 'idea').length, next = V.filter(v => !isPub(v) && v.pubDate >= today()).sort((a, b) => a.pubDate < b.pubDate ? -1 : 1)[0];
  const u = ui('video');
  $('view').innerHTML = A.head('المحتوى', '<button class="btn pri sm" data-cnew="video">+ فيديو</button>') +
    '<div class="grid3"><div class="card kpi"><span class="l">أفكار</span><b class="num">' + V.filter(v => v.status === 'idea').length + '</b></div><div class="card kpi"><span class="l">فالإنتاج</span><b class="num">' + inProd + '</b></div><div class="card kpi"><span class="l">تنشرو</span><b class="num in">' + pub.length + '</b></div></div>' +
    (next ? '<p class="note">النشر الجاي: <a href="#item/video/' + esc(next.id) + '">' + esc(next.title) + '</a> · ' + dLabel(next.pubDate) + '</p>' : '') +
    A.listView(A.coll.video, {filter: v => u.view === 'archive' ? isPub(v) || v.archived : !v.archived, custom: {
      archive: L => (L.length ? '<div class="cards">' + L.map(A.cardHtml).join('') + '</div>' : A.empty('مازال ما نشرتي حتى فيديو.')),
      cal: L => { A.after.push(() => A.dnd($('view'), {item: '.vchip', zone: '.cday', scroll: 'none', onDrop: async (el, z) => { const v = A.get('video', el.dataset.id); if (v && z.dataset.zone && v.pubDate !== z.dataset.zone) { await A.commit(Object.assign({}, v, {pubDate: z.dataset.zone}), v); A.render(); A.toast('تاريخ النشر: ' + dShort(z.dataset.zone)); } }}));
        const unsched = L.filter(v => !v.pubDate && !isPub(v));
        return A.monthGrid(CV.m || A.curYM(), 'cm', d => L.filter(v => v.pubDate === d).map(v => '<a class="vchip' + (isPub(v) ? ' pub' : '') + '" data-id="' + esc(v.id) + '" href="#item/video/' + esc(v.id) + '">' + esc(v.title.slice(0, 18)) + '</a>').join(''), true) +
          '<h2>بلا تاريخ نشر <span class="mut num">' + unsched.length + '</span></h2><div class="chipsrow">' + (unsched.map(v => '<a class="vchip" data-id="' + esc(v.id) + '" href="#item/video/' + esc(v.id) + '">' + esc(v.title) + '</a>').join('') || '<p class="note">كلشي مبرمج.</p>') + '</div><p class="note">جرّ الفيديو لنهار فالكاليندريي باش تبرمج النشر.</p>'; },
      stats: () => contentStats(pub)}});
  A.after.push(() => { const s = document.querySelector('svg[data-chart="pubm"]'); if (s) { const ms = []; let m = A.curYM(); for (let i = 0; i < 6; i++) { ms.unshift(m); m = A.prevM(m); } A.groupBars(s, ms.map(m => { const L = pub.filter(v => (v.pubDate || '').startsWith(m)); return {label: (+m.slice(5)) + '/' + m.slice(2, 4), a: L.length, tip: mLabel(m) + ': ' + L.length + ' فيديو'}; })); } });
}});
function contentStats(pub) {
  const V = S().video, stages = VST.map(([s, l]) => [l, V.filter(v => v.status === s).length]), mx = Math.max(1, ...stages.map(x => x[1]));
  let h = '<h2>الخط ديال الإنتاج</h2><div class="funnel">' + stages.map(([l, n]) => '<div><span>' + l + '</span><span class="fbar"><i style="width:' + (n / mx * 100) + '%"></i></span><b class="num">' + n + '</b></div>').join('') + '</div>';
  if (!pub.length) return h + A.empty('ملي تنشر فيديوهات وتعمر المشاهدات وCTR، الأداء غادي يبان هنا.');
  const withV = pub.filter(v => +v.views > 0), totV = withV.reduce((a, v) => a + +v.views, 0), withC = pub.filter(v => +v.ctr > 0);
  const top = withV.slice().sort((a, b) => b.views - a.views).slice(0, 6);
  return h + '<div class="grid3" style="margin-top:12px"><div class="card kpi"><span class="l">مجموع المشاهدات</span><b class="num">' + totV.toLocaleString('fr-FR') + '</b></div><div class="card kpi"><span class="l">متوسط لكل فيديو</span><b class="num">' + (withV.length ? Math.round(totV / withV.length).toLocaleString('fr-FR') : '—') + '</b></div><div class="card kpi"><span class="l">متوسط CTR</span><b class="num">' + (withC.length ? (withC.reduce((a, v) => a + +v.ctr, 0) / withC.length).toFixed(1) + '%' : '—') + '</b></div></div>' +
    '<h2>النشر فآخر 6 شهور</h2><div class="fig" dir="ltr"><svg data-chart="pubm"></svg></div>' +
    (top.length ? '<h2>الأكثر مشاهدة</h2>' + top.map(v => '<a class="cat lnk" href="#item/video/' + esc(v.id) + '"><span>' + esc(v.title) + '</span><span class="num">' + Number(v.views).toLocaleString('fr-FR') + (v.ctr ? ' · ' + v.ctr + '%' : '') + '</span>' + A.meter(v.views / top[0].views * 100) + '</a>').join('') : '') +
    '<p class="note">الأرقام كتعمرها بيدك من YouTube Studio فكل فيديو.</p>';
}

// ================= WORK =================
const JST = [['lead', 'كليان محتمل'], ['contacted', 'تواصلنا'], ['negotiating', 'كنتفاهمو'], ['working', 'فالخدمة'], ['completed', 'سالات'], ['paid', 'تخلصات']];
A.jobPaid = j => A.relTx('job:' + j.id).filter(t => t.kind === 'in').reduce((a, t) => a + t.amount, 0);
const early = j => ['lead', 'contacted', 'negotiating'].includes(j.status);
A.jobDue = j => early(j) ? 0 : Math.max(0, (j.quote || 0) - A.jobPaid(j));
const payState = j => { if (early(j) || !j.quote) return ''; const p = A.jobPaid(j); return p >= j.quote ? '<span class="pill ok">مخلص</span>' : p > 0 ? '<span class="pill warn">خلاص جزئي</span>' : '<span class="pill bad">ما تخلصش</span>'; };
const clientName = id => (A.get('client', id) || {}).name || '';
A.collection({type: 'job', single: 'خدمة', fem: 1, nav: 'work', navLabel: 'الخدمة والكليان', statuses: JST, detail: 1, views: ['board', 'list', 'table'], defaultView: 'board',
  defaults: () => ({status: 'lead'}),
  fields: () => [{k: 'title', label: 'الخدمة / المشروع', req: 1, max: 120}, {k: 'client', label: 'الكليان', type: 'select', options: [['', '— ختار —']].concat(S().client.map(c => [c.id, c.name]))},
    {k: 'service', label: 'نوع الخدمة', max: 60, list: () => S().service.map(s => s.name)}, {k: 'desc', label: 'الوصف', type: 'textarea'},
    {k: 'quote', label: 'الثمن المتفق عليه (DH)', type: 'amount', half: 1}, {k: 'deadline', label: 'آخر أجل', type: 'date', half: 1},
    {k: 'status', label: 'المرحلة', type: 'select', options: JST, half: 1}, {k: 'hours', label: 'ساعات متوقعة', type: 'number', half: 1}, {k: 'rel', label: 'مرتبطة ب', type: 'rel', types: ['lgoal', 'project']}],
  beforeSave: (j, o) => { if (['completed', 'paid'].includes(j.status) && (!o || !['completed', 'paid'].includes(o.status))) j.doneAt = today(); return j; },
  filters: [['open', 'المفتوحة', j => !['completed', 'paid'].includes(j.status)], ['due', 'باقي ليا فيها', j => A.jobDue(j) > 0], ['late', 'فات الأجل', j => j.deadline && j.deadline < today() && !['completed', 'paid'].includes(j.status)]],
  search: j => j.title + ' ' + clientName(j.client) + ' ' + (j.service || '') + ' ' + (j.desc || ''),
  card: j => ({title: j.title, right: j.quote ? fmt(j.quote) : '', sub: esc([clientName(j.client), j.service].filter(Boolean).join(' · ')) + ' ' + payState(j), meta: (j.deadline ? (j.deadline < today() && !['completed', 'paid'].includes(j.status) ? '<span class="out">فات الأجل ' + dShort(j.deadline) + '</span>' : 'قبل ' + dShort(j.deadline)) : label(JST, j.status)), meta2: A.jobDue(j) ? 'باقي ' + fmt(A.jobDue(j)) : ''}),
  detail: j => {
    const paid = A.jobPaid(j), T = A.related('job', j.id, 'task'), V = A.related('job', j.id, 'video'), tx = A.relTx('job:' + j.id), c = A.get('client', j.client), si = JST.findIndex(x => x[0] === j.status);
    return '<div class="stepper">' + JST.map(([s, l], i) => '<button data-jstage="' + esc(j.id) + ':' + s + '" class="' + (si >= i ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      '<div class="grid3"><div class="card kpi"><span class="l">الثمن</span><b class="num">' + fmt(j.quote || 0) + '</b></div><div class="card kpi"><span class="l">تخلصت</span><b class="num in">' + fmt(paid) + '</b></div><div class="card kpi"><span class="l">باقي</span><b class="num out">' + fmt(Math.max(0, (j.quote || 0) - paid)) + '</b></div></div>' +
      (j.quote ? A.meter(paid / j.quote * 100) : '') +
      A.fieldsHtml([['الكليان', c ? '<a href="#item/client/' + esc(c.id) + '">' + esc(c.name) + '</a>' : ''], ['نوع الخدمة', esc(j.service || '')], ['آخر أجل', j.deadline ? dLabel(j.deadline) : ''], ['حالة الخلاص', payState(j)], ['مرتبطة ب', A.relLink(j.rel)]]) + A.textBlock(j.desc) +
      '<h2 class="spread"><span>الخلاص</span><button class="btn sm pri" data-addrel="in:job:' + esc(j.id) + '">+ سجّل خلاص</button></h2>' + (tx.length ? tx.map(A.txRow).join('') : '<p class="note">ملي يخلصك الكليان سجلها هنا، كتدخل مباشرة للمالية.</p>') +
      A.relSection('المهام', T, addTaskBtn('job:' + j.id)) + quickTaskForm('job:' + j.id) + (V.length ? A.relSection('الفيديوهات', V) : '');
  },
  actions: j => { const i = JST.findIndex(x => x[0] === j.status); return i < JST.length - 1 ? [{label: 'دوز ل«' + JST[i + 1][1] + '» ←', fn: () => moveStatus(j, 1)}] : []; },
  emptyText: 'زيد أول خدمة ولا كليان محتمل.'});
A.collection({type: 'client', single: 'كليان', nav: 'work', navLabel: 'الخدمة والكليان', detail: 1,
  fields: [{k: 'name', label: 'السمية', req: 1, max: 80}, {k: 'company', label: 'الشركة / المركز', max: 80}, {k: 'phone', label: 'التيليفون', type: 'tel', half: 1}, {k: 'email', label: 'الإيميل', type: 'email', half: 1}, {k: 'notes', label: 'ملاحظات', type: 'textarea'}],
  search: c => c.name + ' ' + (c.company || '') + ' ' + (c.phone || '') + ' ' + (c.email || ''),
  card: c => { const J = S().job.filter(j => j.client === c.id); const due = J.reduce((a, j) => a + A.jobDue(j), 0), paid = J.reduce((a, j) => a + A.jobPaid(j), 0); return {title: c.name, sub: esc(c.company || ''), meta: J.length + ' خدمة' + (paid ? ' · ' + fmt(paid) + ' مخلصة' : ''), meta2: due ? '<span class="out">باقي ' + fmt(due) + '</span>' : ''}; },
  detail: c => { const J = S().job.filter(j => j.client === c.id), q = J.reduce((a, j) => a + (j.quote || 0), 0), p = J.reduce((a, j) => a + A.jobPaid(j), 0);
    const ev = J.map(j => [A.iso(new Date(j.createdAt)), 'خدمة جديدة', j.title]).concat(J.filter(j => j.doneAt).map(j => [j.doneAt, 'سالات', j.title]), ...J.map(j => A.relTx('job:' + j.id).map(t => [t.date, 'خلاص ' + fmt(t.amount), j.title]))).sort((a, b) => a[0] < b[0] ? 1 : -1);
    return '<div class="grid3"><div class="card kpi"><span class="l">المجموع</span><b class="num">' + fmt(q) + '</b></div><div class="card kpi"><span class="l">تخلصت</span><b class="num in">' + fmt(p) + '</b></div><div class="card kpi"><span class="l">باقي</span><b class="num out">' + fmt(J.reduce((a, j) => a + A.jobDue(j), 0)) + '</b></div></div>' +
      A.fieldsHtml([['الشركة', esc(c.company || '')], ['التيليفون', c.phone ? '<span class="num">' + esc(c.phone) + '</span>' : ''], ['الإيميل', esc(c.email || '')]]) + A.textBlock(c.notes) +
      A.relSection('الخدمات', J, '<button class="btn sm" data-cnew="job" data-preset=\'' + esc(JSON.stringify({client: c.id})) + '\'>+ خدمة</button>') + '<h2>تاريخ التعامل</h2>' + histTimeline(ev); },
  children: () => [], emptyText: 'زيد الكليان ديالك باش تتبع الخدمات والخلاص ديالهم.'});
const WV = {tab: 'job'};
A.page('work', {title: 'الخدمة', render() {
  const J = S().job, open = J.filter(j => !['completed', 'paid'].includes(j.status)), due = J.reduce((a, j) => a + A.jobDue(j), 0), m = A.curYM();
  const paidM = S().tx.filter(t => t.kind === 'in' && t.rel && t.rel.startsWith('job:') && t.date.startsWith(m)).reduce((a, t) => a + t.amount, 0);
  const weeks = [0, 1, 2, 3].map(i => { const a = addDays(A.weekStart(today()), i * 7), b = addDays(a, 6); return [a, open.filter(j => j.deadline >= a && j.deadline <= b)]; });
  const wl = Math.max(1, ...weeks.map(w => w[1].length));
  let body = '';
  if (WV.tab === 'services') {
    const svc = S().service;
    body = (svc.length ? '<div class="tbl"><table><thead><tr><th>الخدمة</th><th>الثمن العادي</th><th>عدد المرات</th><th>المداخيل</th></tr></thead><tbody>' + svc.map(s => { const L = J.filter(j => j.service === s.name); return '<tr data-sserv="' + esc(s.id) + '"><td>' + esc(s.name) + '</td><td class="num">' + (s.price ? fmt(s.price) : '—') + '</td><td class="num">' + L.length + '</td><td class="num in">' + fmt(L.reduce((a, j) => a + A.jobPaid(j), 0)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : A.empty('زيد الخدمات اللي كتقدم (موشن غرافيك، مونطاج…) باش تختارهم بسرعة.')) +
      '<div class="bar-actions"><button class="btn sm pri" data-snewserv>+ خدمة</button></div>';
  } else body = A.listView(A.coll[WV.tab], {custom: {table: L => L.length ? '<div class="tbl"><table><thead><tr><th>الخدمة</th><th>الكليان</th><th>المرحلة</th><th>الأجل</th><th>الثمن</th><th>باقي</th></tr></thead><tbody>' + L.map(j => '<tr data-open="job:' + esc(j.id) + '"><td>' + esc(j.title) + '</td><td>' + esc(clientName(j.client)) + '</td><td>' + label(JST, j.status) + '</td><td class="num">' + (j.deadline ? dShort(j.deadline) : '') + '</td><td class="num">' + (j.quote ? fmt(j.quote) : '') + '</td><td class="num out">' + (A.jobDue(j) ? fmt(A.jobDue(j)) : '') + '</td></tr>').join('') + '</tbody></table></div>' : A.empty('ما كاين والو.')}});
  $('view').innerHTML = A.head('الخدمة والكليان', WV.tab === 'services' ? '' : '<button class="btn pri sm" data-cnew="' + WV.tab + '">+ ' + (WV.tab === 'job' ? 'خدمة' : 'كليان') + '</button>') +
    '<div class="grid3"><div class="card kpi"><span class="l">خدمات مفتوحة</span><b class="num">' + open.length + '</b></div><div class="card kpi"><span class="l">تخلصت هاد الشهر</span><b class="num in">' + fmt(paidM) + '</b></div><div class="card kpi"><span class="l">باقي عند الكليان</span><b class="num out">' + fmt(due) + '</b></div></div>' +
    A.sec('workload', 'الضغط ديال الخدمة (4 سيمانات)', '<div class="wload">' + weeks.map(([a, L]) => '<div><span class="mut sm">' + dShort(a) + '</span><span class="fbar"><i style="width:' + (L.length / wl * 100) + '%"></i></span><b class="num">' + L.length + '</b><small class="mut">' + L.map(j => esc(j.title)).join('، ') + '</small></div>').join('') + '</div>', open.length > 0) +
    '<div class="seg" style="margin-top:12px"><button data-wtab="job" aria-pressed="' + (WV.tab === 'job') + '">الخدمات</button><button data-wtab="client" aria-pressed="' + (WV.tab === 'client') + '">الكليان</button><button data-wtab="services" aria-pressed="' + (WV.tab === 'services') + '">شنو كنقدم</button></div>' + body;
}});

// ================= LEARNING =================
const LK = [['skill', 'مهارة'], ['course', 'كورس'], ['project', 'مشروع تعلم'], ['resource', 'مصدر'], ['goal', 'هدف تعلم']];
const LST = [['todo', 'باغي نتعلم'], ['doing', 'كنتعلم'], ['done', 'سالا']];
const sessOf = id => S().session.filter(s => s.learnId === id);
const mins = L => L.reduce((a, s) => a + (+s.minutes || 0), 0);
const hm = m => m >= 60 ? Math.floor(m / 60) + 'س ' + (m % 60 ? m % 60 + 'د' : '') : m + 'د';
A.collection({type: 'learn', single: 'عنصر تعلم', nav: 'learning', navLabel: 'التعلم', detail: 1, statuses: LST, views: ['list', 'board'],
  defaults: () => ({kind: 'skill', status: 'todo', progress: 0}),
  fields: [{k: 'title', label: 'شنو كتعلم', req: 1, max: 120}, {k: 'kind', label: 'النوع', type: 'select', options: LK, half: 1}, {k: 'status', label: 'الحالة', type: 'select', options: LST, half: 1},
    {k: 'progress', label: 'التقدم %', type: 'percent', half: 1, hint: 'كيتحسب بوحدو إلا زدتي دروس'}, {k: 'provider', label: 'المنصة / الأستاذ', max: 60, half: 1}, {k: 'url', label: 'الرابط', type: 'url'},
    {k: 'steps', label: 'الدروس / الخطوات', type: 'checklist'}, {k: 'notes', label: 'ملاحظات', type: 'rich'}, {k: 'tags', label: 'تاغات', type: 'tags'}, {k: 'rel', label: 'كيخدم الهدف', type: 'rel', types: ['lgoal']}],
  beforeSave: l => { const C = l.steps || []; if (C.length) l.progress = Math.round(C.filter(x => x.d).length / C.length * 100); if (l.progress >= 100) l.status = 'done'; else if (l.progress > 0 && l.status === 'todo') l.status = 'doing'; return l; },
  filters: LK.map(k => [k[0], k[1], l => l.kind === k[0]]).concat([['doing', 'كنتعلم', l => l.status === 'doing']]),
  search: l => l.title + ' ' + A.strip(l.notes || '') + ' ' + (l.provider || '') + ' ' + (l.tags || []).join(' '),
  card: l => { const m = mins(sessOf(l.id)); return {title: l.title, right: (l.progress || 0) + '%', progress: l.progress || 0, meta: label(LK, l.kind) + ' · ' + label(LST, l.status) + (l.provider ? ' · ' + esc(l.provider) : ''), meta2: m ? hm(m) : ''}; },
  detail: l => { const Ss = sessOf(l.id).sort((a, b) => a.date < b.date ? 1 : -1), R = A.related('learn', l.id, 'note');
    return '<div class="card gx">' + ring(l.progress || 0, 84) + '<div><b>' + label(LK, l.kind) + ' · ' + label(LST, l.status) + '</b><p class="note" style="margin:4px 0 0">' + Ss.length + ' جلسات · ' + hm(mins(Ss)) + (l.provider ? ' · ' + esc(l.provider) : '') + '</p></div></div>' +
    '<div class="bar-actions"><button class="btn pri sm" data-sess="' + esc(l.id) + '">+ سجّل جلسة تعلم</button></div>' +
    A.linkPreview(l.url) + ((l.steps || []).length ? '<h2>الدروس</h2>' + A.checklistBlock(l.steps, 'learn:' + l.id + ':steps') : '') + (l.notes ? '<h2>الملاحظات</h2>' + A.richHtml(l.notes) : '') +
    A.relSection('مراجع ومصادر', R, '<button class="btn sm" data-cnew="note" data-preset=\'' + esc(JSON.stringify({kind: 'ref', rel: 'learn:' + l.id})) + '\'>+ مرجع</button>') +
    '<h2>الجلسات</h2>' + (Ss.length ? Ss.map(s => '<button class="row" data-sessedit="' + esc(s.id) + '"><span class="t"><span>' + dLabel(s.date) + '</span><small>' + esc(s.note || '') + '</small></span><span class="num">' + hm(+s.minutes || 0) + '</span></button>').join('') : '<p class="note">سجّل الوقت اللي كتعطي للتعلم باش تشوف التقدم الحقيقي.</p>') +
    A.relSection('المهام', A.related('learn', l.id, 'task'), addTaskBtn('learn:' + l.id)); },
  emptyText: 'زيد مهارة ولا كورس باغي تتعلم (مثلا: After Effects، الصوت، التلوين).'});
A.editSession = (s, learnId) => A.openForm({title: s ? 'بدّل الجلسة' : 'جلسة تعلم', data: s || {date: today(), minutes: 30, learnId},
  fields: [{k: 'learnId', label: 'شنو تعلمتي', type: 'select', options: S().learn.map(l => [l.id, l.title])}, {k: 'date', label: 'النهار', type: 'date', half: 1}, {k: 'minutes', label: 'الدقائق', type: 'number', half: 1, req: 1}, {k: 'note', label: 'شنو درتي؟', type: 'textarea'}],
  onSave: async v => { await A.save(Object.assign({}, s || {id: A.uid('ss'), type: 'session'}, v)); A.toast('تسجلات الجلسة'); }, onDelete: s ? () => A.delUndo(s) : null});
A.page('learning', {title: 'التعلم', render() {
  const L = S().learn, Ss = S().session, ws = A.weekStart(today()), wk = mins(Ss.filter(s => s.date >= ws));
  const days = Array.from({length: 14}, (_, i) => addDays(today(), -13 + i)), dm = days.map(d => mins(Ss.filter(s => s.date === d))), mx = Math.max(1, ...dm);
  let streak = 0; for (let d = today(); Ss.some(s => s.date === d); d = addDays(d, -1)) streak++;
  $('view').innerHTML = A.head('التعلم', (L.length ? '<button class="btn sm" data-sess="">+ جلسة</button>' : '') + '<button class="btn pri sm" data-cnew="learn">+ زيد</button>') +
    '<div class="grid3"><div class="card kpi"><span class="l">هاد السيمانة</span><b class="num">' + hm(wk) + '</b></div><div class="card kpi"><span class="l">كنتعلم دابا</span><b class="num">' + L.filter(l => l.status === 'doing').length + '</b></div><div class="card kpi"><span class="l">أيام متتابعة</span><b class="num in">' + streak + '</b></div></div>' +
    (Ss.length ? '<div class="card"><span class="mut sm">الوقت ديال التعلم (14 يوم)</span><div class="sbars">' + days.map((d, i) => '<span data-tip="' + dShort(d) + ': ' + hm(dm[i]) + '" style="height:' + Math.max(3, dm[i] / mx * 60) + 'px" class="' + (dm[i] ? 'on' : '') + '"></span>').join('') + '</div></div>' : '') +
    A.listView(A.coll.learn);
}});

// ================= events =================
const findRec = s => { const i = s.indexOf(':'); return A.get(s.slice(0, i), s.slice(i + 1)); };
document.addEventListener('click', async e => {
  const tr = e.target.closest('tr[data-open], tr[data-sserv]'); if (tr) { if (tr.dataset.open) A.open(findRec(tr.dataset.open)); else A.editService(A.get('service', tr.dataset.sserv)); return; }
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.open) { A.open(findRec(d.open)); }
  else if (d.edit) { const r = findRec(d.edit); if (r) A.edit(r.type, r); }
  else if (d.cnew) { let p = {}; try { p = d.preset ? JSON.parse(d.preset) : {}; } catch (err) {} A.edit(d.cnew, null, p); }
  else if (d.tdone) A.toggleTask(d.tdone);
  else if (d.mv) { const [t, id, dir] = d.mv.split(':'); const r = A.get(t, id); if (r) moveStatus(r, +dir); }
  else if (d.cview) { const [t, v] = d.cview.split(':'); ui(t).view = v; A.render(); }
  else if (d.cfilter) { const i = d.cfilter.indexOf(':'); ui(d.cfilter.slice(0, i)).f = d.cfilter.slice(i + 1); A.render(); }
  else if (d.dact) { const x = A._dacts && A._dacts[+d.dact]; if (x) x.fn(); }
  else if (d.addrel) { const [k, t, id] = d.addrel.split(':'); A.openTx(k, null, {rel: t + ':' + id, cat: k === 'in' && t === 'job' ? A.catId('in', 'client') : undefined}); }
  else if (d.gtab) { GV.tab = d.gtab; A.render(); }
  else if (d.wtab) { WV.tab = d.wtab; A.render(); }
  else if (d.itab) { IV.tab = d.itab; A.render(); }
  else if (d.tview) { TV.view = d.tview; A.render(); }
  else if (d.tf) { TV.f = d.tf; A.render(); }
  else if ('alltoday' in d) { e.preventDefault(); const L = S().task.filter(A.isOverdue); for (const t of L) await A.save(Object.assign({}, t, {due: today()})); A.render(); A.toast(L.length + ' مهام ولاو اليوم', async () => { for (const t of L) await A.save(t); }); }
  else if (d.twk) { TV.wk = addDays(TV.wk || A.weekStart(today()), +d.twk); A.render(); }
  else if (d.tm) { const m = TV.m || A.curYM(); TV.m = +d.tm > 0 ? A.nextM(m) : A.prevM(m); A.render(); }
  else if (d.tsel) { TV.sel = d.tsel; A.render(); }
  else if (d.jm) { const m = JV.m || A.curYM(); JV.m = +d.jm > 0 ? A.nextM(m) : A.prevM(m); A.render(); }
  else if (d.cm) { const m = CV.m || A.curYM(); CV.m = +d.cm > 0 ? A.nextM(m) : A.prevM(m); A.render(); }
  else if (d.jday) { const L = S().journal.filter(j => j.date === d.jday); if (L.length === 1) A.go('item/journal/' + L[0].id); else if (L.length) { ui('journal').view = 'list'; ui('journal').q = d.jday; A.render(); } else A.edit('journal', null, {date: d.jday}); }
  else if (d.vstage) { const [id, s] = d.vstage.split(':'); A.setStatus(A.get('video', id), s); }
  else if (d.jstage) { const [id, s] = d.jstage.split(':'); A.setStatus(A.get('job', id), s); }
  else if ('sess' in d && !b.dataset.sessedit) { if (!S().learn.length) return A.edit('learn'); A.editSession(null, d.sess || (S().learn.find(l => l.status === 'doing') || S().learn[0]).id); }
  else if (d.sessedit) A.editSession(A.get('session', d.sessedit));
});
document.addEventListener('input', e => { const t = e.target.dataset && e.target.dataset.cq; if (t) { ui(t).q = e.target.value; const pos = e.target.selectionStart; A.render(); const n = document.querySelector('[data-cq="' + t + '"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} } } });
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-qadd]');
  if (f) { e.preventDefault(); const inp = f.querySelector('input'); await A.addQuickTask(inp.value, f.dataset.rel ? {rel: f.dataset.rel} : null); inp.value = ''; return; }
  const n = e.target.closest('[data-qnote]');
  if (n) { e.preventDefault(); const v = n.querySelector('input').value.trim(); if (!v) return; const url = A.safeUrl(v.match(/https?:\/\/\S+/) ? v.match(/https?:\/\/\S+/)[0] : '');
    const title = url ? (v.replace(url, '').trim() || (/youtu/.test(url) ? 'فيديو يوتيوب' : /instagram/.test(url) ? 'بوست إنستغرام' : host(url))) : v;
    await A.save({id: A.uid('n'), type: 'note', kind: url ? 'bookmark' : 'idea', title: title.slice(0, 140), url}); A.render(); A.toast('تسجلات فالمكتبة'); }
});
})();
