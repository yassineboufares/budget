// ABRIDINO shared collection engine + modules: Tasks, Goals & Projects, Journal, Ideas & Library, Content Studio, Work, Learning
(() => {
'use strict';
const {$, esc, fmt, today, dLabel, dShort, addDays, mLabel, MON} = A;
const S = () => A.S;
A.coll = {};
A.ui = {};
const ui = key => A.ui[key] = A.ui[key] || {q: '', f: 'all', view: ''};
const label = (list, v) => (list.find(x => x[0] === v) || [v, v || ''])[1];
const tagList = r => (r.tags || []).length ? ' · ' + r.tags.map(t => '#' + t).join(' ') : '';

// ---------- engine ----------
A.collection = cfg => { A.coll[cfg.type] = cfg; return cfg; };
const fieldsOf = (cfg, r) => typeof cfg.fields === 'function' ? cfg.fields(r) : cfg.fields;
A.edit = (type, r, preset) => {
  const cfg = A.coll[type];
  const data = r ? r : Object.assign({}, cfg.defaults ? cfg.defaults() : {}, preset || {});
  A.openForm({title: r ? 'بدّل ' + cfg.single : cfg.single + ' جديد' + (cfg.fem ? 'ة' : ''), data, fields: fieldsOf(cfg, r),
    extra: r && cfg.actions ? cfg.actions(r).filter(x => !x.detailOnly) : [],
    onSave: async v => {
      let rec = Object.assign({}, r || Object.assign({id: A.uid(type[0]), type}, preset || {}), v);
      if (cfg.beforeSave) rec = cfg.beforeSave(rec, r) || rec;
      await A.save(rec);
      if (!r && cfg.afterCreate) cfg.afterCreate(rec);
      A.toast(r ? 'تبدلات' : 'تسجلات');
      return rec;
    },
    onDelete: r ? async () => { const kids = cfg.children ? cfg.children(r) : []; await A.delUndo([r].concat(kids), kids.length ? 'تحيد مع ' + kids.length + ' عنصر مرتبط' : 'تحيدات'); } : null});
};
A.open = r => {
  if (!r) return;
  if (r.type === 'trip') return A.go('trip/' + r.id);
  if (r.type === 'tx') return A.openTx(r.kind, r);
  const cfg = A.coll[r.type];
  if (cfg && cfg.detail) A.go('item/' + r.type + '/' + r.id); else A.edit(r.type, r);
};
A.cardHtml = r => {
  if (r.type === 'task') return taskRow(r);
  if (r.type === 'tx') return A.txRow(r);
  const cfg = A.coll[r.type] || A.coll[r.type === 'trip' ? 'trip' : ''];
  const c = cfg ? cfg.card(r) : {title: r.title || r.name};
  return '<button class="item" data-open="' + r.type + ':' + esc(r.id) + '">' +
    (c.img ? '<img class="cimg" src="' + esc(c.img) + '" alt="" loading="lazy">' : '') +
    '<div class="h"><span>' + esc(c.title) + '</span>' + (c.right ? '<span class="' + (c.rightCls || 'mut') + ' num">' + c.right + '</span>' : '') + '</div>' +
    (c.sub ? '<div class="csub">' + c.sub + '</div>' : '') +
    (c.progress != null ? A.meter(c.progress) : '') +
    (c.meta ? '<div class="s"><span>' + c.meta + '</span>' + (c.meta2 ? '<span class="num">' + c.meta2 + '</span>' : '') + '</div>' : '') + '</button>';
};

// list / board for a collection; returns html; state kept per key
A.listView = (cfg, opts = {}) => {
  const u = ui(cfg.type);
  if (!u.view) u.view = cfg.defaultView || 'list';
  const views = (cfg.views || ['list']).concat(opts.extraViews || []);
  let L = S()[cfg.type].filter(r => !r.archived || u.f === 'archived');
  if (opts.filter) L = L.filter(opts.filter);
  const filters = [['all', 'الكل']].concat(cfg.filters ? cfg.filters.map(f => [f[0], f[1]]) : []);
  const fn = cfg.filters && (cfg.filters.find(f => f[0] === u.f) || [])[2];
  if (fn) L = L.filter(fn);
  const q = u.q.trim().toLowerCase();
  if (q) L = L.filter(r => cfg.search(r).toLowerCase().includes(q));
  L.sort(cfg.sort || ((a, b) => b.createdAt - a.createdAt));
  const VL = {list: 'لائحة', board: 'كانبان', cal: 'كاليندريي', week: 'الأسبوع', archive: 'الأرشيف', stats: 'إحصائيات'};
  let h = '<div class="tools"><input class="search" type="search" data-cq="' + cfg.type + '" placeholder="' + (cfg.ph || 'قلّب…') + '" value="' + esc(u.q) + '">' +
    (views.length > 1 ? '<div class="vt">' + views.map(v => '<button data-cview="' + cfg.type + ':' + v + '" aria-pressed="' + (u.view === v) + '">' + VL[v] + '</button>').join('') + '</div>' : '') + '</div>' +
    (filters.length > 1 && u.view !== 'board' ? '<div class="seg">' + filters.map(f => '<button data-cfilter="' + cfg.type + ':' + f[0] + '" aria-pressed="' + (u.f === f[0]) + '">' + f[1] + '</button>').join('') + '</div>' : '');
  if (opts.custom && opts.custom[u.view]) return h + opts.custom[u.view](L);
  if (u.view === 'board' && cfg.statuses) {
    h += '<div class="board">' + cfg.statuses.map(([v, l], i) => {
      const col = L.filter(r => (r[cfg.statusKey || 'status'] || cfg.statuses[0][0]) === v);
      return '<div class="col"><div class="colh"><span>' + l + '</span><span class="mut num">' + col.length + '</span></div>' +
        col.map(r => '<div class="bcard">' + A.cardHtml(r) + '<div class="mv">' + (i > 0 ? '<button data-mv="' + r.type + ':' + esc(r.id) + ':-1" aria-label="رجع للمرحلة اللي قبل">›</button>' : '<span></span>') + (i < cfg.statuses.length - 1 ? '<button data-mv="' + r.type + ':' + esc(r.id) + ':1" aria-label="دوز للمرحلة الجاية">‹</button>' : '') + '</div></div>').join('') +
        '<button class="addcol" data-cnew="' + cfg.type + '" data-preset=\'' + esc(JSON.stringify({[cfg.statusKey || 'status']: v})) + '\'>+ زيد</button></div>';
    }).join('') + '</div>';
    return h;
  }
  return h + (L.length ? '<div class="cards">' + L.map(A.cardHtml).join('') + '</div>' : A.empty(q || u.f !== 'all' ? 'ما لقيت والو.' : cfg.emptyText || 'مازال خاوي.'));
};

// detail page: #item/type/id
A.page('item', {render(arg) {
  const [type, id] = arg.split('/'), cfg = A.coll[type], r = cfg && A.get(type, id);
  this.nav = cfg ? cfg.nav : 'today';
  if (!r) { $('view').innerHTML = A.empty('هاد العنصر ما بقاش.') + '<div class="bar-actions"><button class="btn" data-go="' + (cfg ? cfg.nav : 'today') + '">رجع</button></div>'; return; }
  const acts = cfg.actions ? cfg.actions(r) : [];
  const parts = cfg.detail(r);
  $('view').innerHTML = '<div class="crumb"><a href="#' + cfg.nav + '">' + cfg.navLabel + '</a> ‹</div>' +
    A.head(esc(r.title || r.name), '<button class="btn sm" data-edit="' + type + ':' + esc(r.id) + '">بدّل</button>') +
    parts + (acts.length ? '<div class="bar-actions">' + acts.map((x, i) => '<button class="btn sm" data-dact="' + i + '">' + x.label + '</button>').join('') + '</div>' : '');
  A._dacts = acts;
}});
A.relSection = (title, recs, addBtn) => '<h2 class="spread"><span>' + title + ' <span class="mut num">' + recs.length + '</span></span>' + (addBtn || '') + '</h2>' + (recs.length ? '<div class="cards">' + recs.map(A.cardHtml).join('') + '</div>' : '<p class="note" style="margin:0">ما كاين والو.</p>');
A.fieldsHtml = rows => '<div class="card dl">' + rows.filter(x => x && x[1] !== '' && x[1] != null && x[1] !== false).map(x => '<div><span>' + x[0] + '</span><div>' + x[1] + '</div></div>').join('') + '</div>';
A.textBlock = t => t ? '<div class="card prose">' + esc(t).replace(/\n/g, '<br>') + '</div>' : '';
A.linksBlock = t => { const L = A.lines(t).map(A.safeUrl).filter(Boolean); return L.length ? '<div class="links">' + L.map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)) + '</a>').join('') + '</div>' : ''; };
A.checklistBlock = L => (L || []).length ? '<div class="card">' + L.map((x, i) => '<div class="clv ' + (x.d ? 'done' : '') + '">' + (x.d ? '✓' : '○') + ' ' + esc(x.t) + '</div>').join('') + '</div>' : '';
A.relLink = rel => { const r = A.relRec(rel); return r ? '<a href="#' + A.routeOf(r) + '">' + esc(A.relLabel(rel)) + '</a>' : ''; };

// ---------- TASKS ----------
const PRI = [['high', 'عالية'], ['med', 'متوسطة'], ['low', 'عادية']];
const TST = [['todo', 'باقية'], ['doing', 'كنخدم عليها'], ['done', 'سالات']];
const isDone = t => t.status === 'done';
A.isOverdue = t => !isDone(t) && t.due && t.due < today();
const taskRow = A.taskRow = t => '<div class="task' + (isDone(t) ? ' done' : '') + '"><button class="tck" data-tdone="' + esc(t.id) + '" aria-pressed="' + isDone(t) + '" aria-label="سالات">' + (isDone(t) ? '✓' : '') + '</button>' +
  '<button class="tb" data-open="task:' + esc(t.id) + '"><span>' + (t.top ? '<b class="star">★</b> ' : '') + esc(t.title) + '</span><small>' +
  [t.due ? (A.isOverdue(t) ? '<span class="out">فات: ' + dShort(t.due) + '</span>' : t.due === today() ? 'اليوم' : dShort(t.due)) : '', t.priority === 'high' ? '<span class="out">عالية</span>' : '', t.status === 'doing' ? 'كنخدم عليها' : '', esc(t.category || ''), esc(A.relLabel(t.rel))].filter(Boolean).join(' · ') + '</small></button></div>';
A.collection({type: 'task', single: 'مهمة', fem: 1, nav: 'tasks', navLabel: 'المهام', statuses: TST,
  defaults: () => ({status: 'todo', priority: 'med', due: today()}),
  fields: [{k: 'title', label: 'المهمة', req: 1, max: 140}, {k: 'desc', label: 'الوصف', type: 'textarea'},
    {k: 'due', label: 'آخر أجل', type: 'date', half: 1}, {k: 'priority', label: 'الأهمية', type: 'select', options: PRI, half: 1},
    {k: 'status', label: 'الحالة', type: 'select', options: TST, half: 1}, {k: 'category', label: 'الفئة', max: 40, half: 1, list: () => [...new Set(S().task.map(t => t.category).filter(Boolean).concat(['خدمة', 'شخصي', 'محتوى', 'دار', 'تعلم']))]},
    {k: 'top', label: 'من الأولويات الثلاثة ديال النهار', type: 'check'},
    {k: 'rel', label: 'مرتبطة ب', type: 'rel', types: ['project', 'lgoal', 'job', 'video', 'trip', 'learn']},
    {k: 'notes', label: 'ملاحظات', type: 'textarea'}],
  beforeSave: (t, old) => { if (t.status === 'done' && (!old || old.status !== 'done')) t.doneAt = today(); if (t.status !== 'done') t.doneAt = ''; return t; },
  search: t => t.title + ' ' + (t.desc || '') + ' ' + (t.notes || '') + ' ' + (t.category || ''),
  card: t => ({title: t.title})});
A.toggleTask = async id => {
  const t = A.get('task', id); if (!t) return;
  const done = !isDone(t);
  await A.save(Object.assign({}, t, {status: done ? 'done' : 'todo', doneAt: done ? today() : ''}));
  A.render(); if (done) A.toast('مزيان! سالات', async () => { await A.save(t); });
};
A.addQuickTask = async (title, preset) => { if (!title.trim()) return; await A.save(Object.assign({id: A.uid('t'), type: 'task', title: title.trim().slice(0, 140), status: 'todo', priority: 'med', due: today()}, preset || {})); A.render(); };

const TV = {view: 'list', f: 'open', wk: '', m: ''};
A.page('tasks', {title: 'المهام', render() {
  const all = S().task, q = (ui('task').q || '').toLowerCase();
  let L = all.filter(t => !q || (t.title + ' ' + (t.desc || '') + ' ' + (t.category || '')).toLowerCase().includes(q));
  const F = [['open', 'المفتوحة'], ['today', 'اليوم'], ['high', 'المهمة'], ['done', 'سالات'], ['all', 'الكل']];
  const cats = [...new Set(all.map(t => t.category).filter(Boolean))];
  if (TV.f === 'open') L = L.filter(t => !isDone(t));
  if (TV.f === 'today') L = L.filter(t => t.due === today() || A.isOverdue(t));
  if (TV.f === 'high') L = L.filter(t => t.priority === 'high' && !isDone(t));
  if (TV.f === 'done') L = L.filter(isDone);
  if (TV.f.startsWith('c:')) L = L.filter(t => t.category === TV.f.slice(2));
  let h = A.head('المهام', '<button class="btn pri sm" data-cnew="task">+ مهمة</button>') +
    '<form class="qadd" data-qadd="task"><input placeholder="زيد مهمة ديال اليوم بسرعة…" maxlength="140" aria-label="مهمة جديدة"><button class="btn pri">زيد</button></form>' +
    '<div class="tools"><input class="search" type="search" data-cq="task" placeholder="قلّب فالمهام" value="' + esc(ui('task').q) + '"><div class="vt">' + [['list', 'لائحة'], ['week', 'الأسبوع'], ['cal', 'الشهر']].map(v => '<button data-tview="' + v[0] + '" aria-pressed="' + (TV.view === v[0]) + '">' + v[1] + '</button>').join('') + '</div></div>';
  if (TV.view === 'list') {
    h += '<div class="seg">' + F.concat(cats.map(c => ['c:' + c, '#' + c])).map(f => '<button data-tf="' + esc(f[0]) + '" aria-pressed="' + (TV.f === f[0]) + '">' + esc(f[1]) + '</button>').join('') + '</div>';
    const groups = [['فاتو', L.filter(A.isOverdue)], ['اليوم', L.filter(t => !A.isOverdue(t) && t.due === today())], ['الجايين', L.filter(t => t.due > today() && !isDone(t))], ['بلا تاريخ', L.filter(t => !t.due && !isDone(t))], ['سالات', L.filter(t => isDone(t) && t.due <= today() || isDone(t) && !t.due || isDone(t) && t.due > today())]];
    const sorter = (a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : PRI.findIndex(p => p[0] === a.priority) - PRI.findIndex(p => p[0] === b.priority);
    const body = groups.filter(g => g[1].length).map(g => '<h2>' + g[0] + ' <span class="mut num">' + g[1].length + '</span></h2>' + g[1].sort(sorter).map(taskRow).join('')).join('');
    h += body || A.empty(all.length ? 'ما كاين حتى مهمة هنا.' : 'زيد أول مهمة من الخانة لفوق.');
  } else if (TV.view === 'week') {
    const ws = TV.wk || A.weekStart(today());
    h += '<div class="spread" style="margin:6px 0"><button class="btn sm" data-twk="-7">› الأسبوع اللي فات</button><b>' + dShort(ws) + ' – ' + dShort(addDays(ws, 6)) + '</b><button class="btn sm" data-twk="7">الجاي ‹</button></div><div class="week">' +
      [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(ws, i), T = L.filter(t => t.due === d); return '<div class="wday' + (d === today() ? ' now' : '') + '"><div class="colh"><span>' + dLabel(d) + '</span><span class="mut num">' + T.filter(isDone).length + '/' + T.length + '</span></div>' + T.map(taskRow).join('') + '<button class="addcol" data-cnew="task" data-preset=\'{"due":"' + d + '"}\'>+ مهمة</button></div>'; }).join('') + '</div>';
  } else {
    const m = TV.m || A.curYM(), first = A.toDate(m + '-01'), off = (first.getDay() + 6) % 7, dim = A.daysIn(m);
    h += '<div class="spread" style="margin:6px 0"><button class="btn sm" data-tm="-1">›</button><b>' + mLabel(m) + '</b><button class="btn sm" data-tm="1">‹</button></div><div class="calg">' +
      ['ن', 'ث', 'ر', 'خ', 'ج', 'س', 'ح'].map(d => '<div class="cwd">' + d + '</div>').join('') + Array(off).fill('<div></div>').join('') +
      Array.from({length: dim}, (_, i) => { const d = m + '-' + A.pad(i + 1), T = L.filter(t => t.due === d), open = T.filter(t => !isDone(t)).length; return '<button class="cday' + (d === today() ? ' now' : '') + (TV.sel === d ? ' sel' : '') + '" data-tsel="' + d + '"><span>' + (i + 1) + '</span>' + (T.length ? '<i class="' + (open ? (d < today() ? 'bad' : '') : 'ok') + '">' + T.length + '</i>' : '') + '</button>'; }).join('') + '</div>';
    const sd = TV.sel || today(), T = L.filter(t => t.due === sd);
    h += '<h2 class="spread"><span>' + dLabel(sd) + '</span><button class="btn sm" data-cnew="task" data-preset=\'{"due":"' + sd + '"}\'>+ مهمة</button></h2>' + (T.length ? T.map(taskRow).join('') : '<p class="note">ما كاين حتى مهمة فهاد النهار.</p>');
  }
  $('view').innerHTML = h;
}});

// ---------- GOALS & PROJECTS ----------
const GST = [['active', 'خدام عليه'], ['paused', 'موقف'], ['done', 'تحقق']];
const PST = [['planning', 'تخطيط'], ['active', 'فالخدمة'], ['done', 'سالا']];
A.projectProgress = p => { if (p.status === 'done') return 100; const T = A.related('project', p.id, 'task'); if (T.length) return Math.round(T.filter(isDone).length / T.length * 100); const C = p.steps || []; return C.length ? Math.round(C.filter(x => x.d).length / C.length * 100) : 0; };
A.goalProgress = g => {
  if (g.status === 'done') return 100;
  const parts = [], M = g.milestones || [], P = A.related('lgoal', g.id, 'project'), T = A.related('lgoal', g.id, 'task');
  if (M.length) parts.push(M.filter(x => x.d).length / M.length * 100);
  if (P.length) parts.push(P.reduce((a, p) => a + A.projectProgress(p), 0) / P.length);
  if (T.length) parts.push(T.filter(isDone).length / T.length * 100);
  if (g.money > 0) parts.push(Math.min(100, A.relTx('lgoal:' + g.id).reduce((a, t) => a + (t.kind === 'in' ? t.amount : 0), 0) / g.money * 100));
  return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0;
};
const addTaskBtn = rel => '<button class="btn sm" data-cnew="task" data-preset=\'' + esc(JSON.stringify({rel})) + '\'>+ مهمة</button>';
A.collection({type: 'lgoal', single: 'هدف', nav: 'goals', navLabel: 'الأهداف والمشاريع', statuses: GST, detail: 1,
  defaults: () => ({status: 'active', start: today()}),
  fields: [{k: 'title', label: 'الهدف', req: 1, max: 100}, {k: 'desc', label: 'علاش هاد الهدف؟', type: 'textarea'},
    {k: 'start', label: 'البداية', type: 'date', half: 1}, {k: 'target', label: 'التاريخ المستهدف', type: 'date', half: 1},
    {k: 'status', label: 'الحالة', type: 'select', options: GST, half: 1}, {k: 'money', label: 'هدف مالي (DH)', type: 'amount', half: 1, hint: 'اختياري: الدخل المرتبط بهاد الهدف كيتحسب'},
    {k: 'milestones', label: 'المراحل', type: 'checklist'}],
  filters: GST.map(s => [s[0], s[1], g => g.status === s[0]]),
  search: g => g.title + ' ' + (g.desc || ''),
  card: g => ({title: g.title, right: A.goalProgress(g) + '%', progress: A.goalProgress(g), meta: label(GST, g.status) + (g.target ? ' · قبل ' + dShort(g.target) : ''), meta2: (g.milestones || []).length ? (g.milestones.filter(x => x.d).length + '/' + g.milestones.length + ' مراحل') : ''}),
  detail: g => {
    const P = A.related('lgoal', g.id, 'project'), T = A.related('lgoal', g.id, 'task'), V = A.related('lgoal', g.id, 'video'), J = A.related('lgoal', g.id, 'job'), Lr = A.related('lgoal', g.id, 'learn'), N = A.related('lgoal', g.id, 'journal').concat(A.related('lgoal', g.id, 'note')), tx = A.relTx('lgoal:' + g.id);
    return '<div class="card"><div class="spread"><span class="mut sm">التقدم</span><b class="num">' + A.goalProgress(g) + '%</b></div>' + A.meter(A.goalProgress(g)) +
      '<p class="note">' + label(GST, g.status) + (g.start ? ' · من ' + dShort(g.start) : '') + (g.target ? ' · حتى ' + dLabel(g.target) : '') + (g.money ? ' · الهدف المالي ' + fmt(g.money) : '') + '</p></div>' +
      A.textBlock(g.desc) + ((g.milestones || []).length ? '<h2>المراحل</h2>' + A.checklistBlock(g.milestones) : '') +
      A.relSection('المشاريع', P, '<button class="btn sm" data-cnew="project" data-preset=\'' + esc(JSON.stringify({rel: 'lgoal:' + g.id})) + '\'>+ مشروع</button>') +
      A.relSection('المهام', T, addTaskBtn('lgoal:' + g.id)) +
      (V.length ? A.relSection('الفيديوهات', V) : '') + (J.length ? A.relSection('الخدمات', J) : '') + (Lr.length ? A.relSection('التعلم', Lr) : '') + (N.length ? A.relSection('الملاحظات والجورنال', N) : '') +
      (tx.length ? '<h2>الفلوس المرتبطة</h2>' + tx.map(A.txRow).join('') : '');
  },
  children: g => [] });
A.collection({type: 'project', single: 'مشروع', nav: 'goals', navLabel: 'الأهداف والمشاريع', statuses: PST, detail: 1, views: ['list', 'board'],
  defaults: () => ({status: 'planning', start: today()}),
  fields: [{k: 'title', label: 'المشروع', req: 1, max: 100}, {k: 'desc', label: 'الوصف', type: 'textarea'},
    {k: 'rel', label: 'تابع للهدف', type: 'rel', types: ['lgoal']},
    {k: 'start', label: 'البداية', type: 'date', half: 1}, {k: 'due', label: 'آخر أجل', type: 'date', half: 1},
    {k: 'status', label: 'الحالة', type: 'select', options: PST, half: 1}, {k: 'budget', label: 'الميزانية (DH)', type: 'amount', half: 1},
    {k: 'steps', label: 'الخطوات', type: 'checklist'}, {k: 'links', label: 'روابط (كل رابط فسطر)', type: 'textarea'}],
  filters: PST.map(s => [s[0], s[1], p => p.status === s[0]]),
  search: p => p.title + ' ' + (p.desc || ''),
  card: p => ({title: p.title, right: A.projectProgress(p) + '%', progress: A.projectProgress(p), meta: label(PST, p.status) + (p.rel ? ' · ' + esc(A.relLabel(p.rel)) : ''), meta2: p.due ? dShort(p.due) : ''}),
  detail: p => {
    const T = A.related('project', p.id, 'task'), N = A.related('project', p.id, 'note').concat(A.related('project', p.id, 'journal')), tx = A.relTx('project:' + p.id), spent = A.sums(tx).out;
    return '<div class="card"><div class="spread"><span class="mut sm">التقدم</span><b class="num">' + A.projectProgress(p) + '%</b></div>' + A.meter(A.projectProgress(p)) +
      '<p class="note">' + label(PST, p.status) + (p.due ? ' · آخر أجل ' + dLabel(p.due) : '') + (p.rel ? ' · ' + A.relLink(p.rel) : '') + '</p>' +
      (p.budget ? '<div class="spread mut sm" style="margin-top:10px"><span>المصاريف</span><span class="num">' + fmt(spent) + ' / ' + fmt(p.budget) + '</span></div>' + A.meter(spent / p.budget * 100, spent > p.budget ? 'bad' : 'ok') : '') + '</div>' +
      A.textBlock(p.desc) + ((p.steps || []).length ? '<h2>الخطوات</h2>' + A.checklistBlock(p.steps) : '') + A.linksBlock(p.links) +
      A.relSection('المهام', T, addTaskBtn('project:' + p.id)) + (N.length ? A.relSection('ملاحظات', N) : '') +
      '<h2 class="spread"><span>المصاريف والمداخيل</span><button class="btn sm" data-addrel="out:project:' + esc(p.id) + '">+ مصروف</button></h2>' + (tx.length ? tx.map(A.txRow).join('') : '<p class="note">ما كاين والو.</p>');
  }});
const GV = {tab: 'lgoal'};
A.page('goals', {title: 'الأهداف والمشاريع', render() {
  const g = S().lgoal.filter(x => x.status === 'active'), p = S().project.filter(x => x.status !== 'done');
  $('view').innerHTML = A.head('الأهداف والمشاريع', '<button class="btn pri sm" data-cnew="' + GV.tab + '">+ ' + (GV.tab === 'lgoal' ? 'هدف' : 'مشروع') + '</button>') +
    '<div class="grid2"><div class="card kpi"><span class="l">أهداف خدام عليهم</span><b class="num">' + g.length + '</b></div><div class="card kpi"><span class="l">مشاريع مفتوحة</span><b class="num">' + p.length + '</b></div></div>' +
    '<div class="seg" style="margin-top:12px"><button data-gtab="lgoal" aria-pressed="' + (GV.tab === 'lgoal') + '">الأهداف</button><button data-gtab="project" aria-pressed="' + (GV.tab === 'project') + '">المشاريع</button></div>' +
    A.listView(A.coll[GV.tab]);
}});
A.coll.lgoal.emptyText = 'حط هدف كبير (مثلا: نطلق القناة ديالي)، ومن بعد قسمو لمشاريع ومهام.';
A.coll.project.emptyText = 'المشروع هو خدمة فيها بزاف ديال المهام (مثلا: الوثائقي ديال اكادير).';

// ---------- JOURNAL ----------
const JV = {m: ''};
A.collection({type: 'journal', single: 'تدوينة', fem: 1, nav: 'journal', navLabel: 'الجورنال', detail: 1, views: ['list', 'cal'],
  defaults: () => ({date: today()}),
  fields: [{k: 'date', label: 'النهار', type: 'date', req: 1, half: 1}, {k: 'mood', label: 'المزاج', type: 'select', options: [['', '—'], ['great', 'مزيان بزاف'], ['good', 'مزيان'], ['ok', 'عادي'], ['low', 'عيان'], ['bad', 'خايب']], half: 1},
    {k: 'title', label: 'العنوان', max: 120}, {k: 'text', label: 'كتب…', type: 'textarea', rows: 9},
    {k: 'images', label: 'صور', type: 'images'}, {k: 'links', label: 'روابط (كل رابط فسطر)', type: 'textarea'},
    {k: 'tags', label: 'تاغات', type: 'tags'}, {k: 'rel', label: 'مرتبطة ب', type: 'rel', types: ['trip', 'lgoal', 'project', 'task', 'video', 'job']}],
  beforeSave: j => { if (!j.title) j.title = dLabel(j.date); return j; },
  sort: (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt,
  search: j => (j.title || '') + ' ' + (j.text || '') + ' ' + (j.tags || []).join(' ') + ' ' + j.date,
  card: j => ({title: j.title || dLabel(j.date), img: (j.images || [])[0], sub: esc((j.text || '').slice(0, 140)) + ((j.text || '').length > 140 ? '…' : ''), meta: dLabel(j.date) + esc(tagList(j)) + (j.rel ? ' · ' + esc(A.relLabel(j.rel)) : '')}),
  detail: j => A.fieldsHtml([['النهار', dLabel(j.date)], ['المزاج', esc(label([['great', 'مزيان بزاف'], ['good', 'مزيان'], ['ok', 'عادي'], ['low', 'عيان'], ['bad', 'خايب']], j.mood || ''))], ['مرتبطة ب', A.relLink(j.rel)], ['تاغات', esc((j.tags || []).map(t => '#' + t).join(' '))]]) +
    A.textBlock(j.text) + ((j.images || []).length ? '<div class="gallery">' + j.images.map(s => '<img src="' + esc(s) + '" alt="">').join('') + '</div>' : '') + A.linksBlock(j.links),
  emptyText: 'كتب شنو وقع ليك اليوم، شنو تعلمتي، ولا شي فكرة.'});
A.page('journal', {title: 'الجورنال', render() {
  const cfg = A.coll.journal, tags = [...new Set(S().journal.flatMap(j => j.tags || []))].slice(0, 12);
  cfg.filters = tags.map(t => ['#' + t, '#' + t, j => (j.tags || []).includes(t)]);
  $('view').innerHTML = A.head('الجورنال', '<button class="btn pri sm" data-cnew="journal">+ تدوينة اليوم</button>') + A.listView(cfg, {custom: {cal: L => {
    const m = JV.m || A.curYM(), first = A.toDate(m + '-01'), off = (first.getDay() + 6) % 7, dim = A.daysIn(m);
    return '<div class="spread" style="margin:6px 0"><button class="btn sm" data-jm="-1">›</button><b>' + mLabel(m) + '</b><button class="btn sm" data-jm="1">‹</button></div><div class="calg">' +
      ['ن', 'ث', 'ر', 'خ', 'ج', 'س', 'ح'].map(d => '<div class="cwd">' + d + '</div>').join('') + Array(off).fill('<div></div>').join('') +
      Array.from({length: dim}, (_, i) => { const d = m + '-' + A.pad(i + 1), n = L.filter(j => j.date === d).length; return '<button class="cday' + (d === today() ? ' now' : '') + '" data-jday="' + d + '"><span>' + (i + 1) + '</span>' + (n ? '<i class="ok">' + n + '</i>' : '') + '</button>'; }).join('') + '</div>' +
      '<p class="note">ورك على شي نهار باش تقرا ولا تكتب.</p>';
  }}});
}});

// ---------- IDEAS & LIBRARY ----------
const NK = [['idea', 'فكرة'], ['ref', 'مرجع'], ['bookmark', 'رابط'], ['note', 'ملاحظة'], ['quote', 'اقتباس']];
A.collection({type: 'note', single: 'عنصر', nav: 'ideas', navLabel: 'الأفكار والمكتبة', detail: 1,
  defaults: () => ({kind: 'idea'}),
  fields: [{k: 'kind', label: 'النوع', type: 'select', options: NK}, {k: 'title', label: 'العنوان', req: 1, max: 140}, {k: 'text', label: 'التفاصيل', type: 'textarea', rows: 6},
    {k: 'url', label: 'الرابط', type: 'url'}, {k: 'image', label: 'صورة', type: 'image'}, {k: 'tags', label: 'تاغات', type: 'tags'},
    {k: 'rel', label: 'مرتبط ب', type: 'rel', types: ['project', 'lgoal', 'video', 'trip', 'learn', 'job']}],
  filters: NK.map(k => [k[0], k[1], n => n.kind === k[0]]),
  search: n => n.title + ' ' + (n.text || '') + ' ' + (n.url || '') + ' ' + (n.tags || []).join(' '),
  card: n => ({title: n.title, img: n.image, right: label(NK, n.kind), sub: esc((n.text || '').slice(0, 120)), meta: (n.url ? esc(n.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)) : '') + esc(tagList(n)) + (n.convertedTo ? ' · تحولات' : '')}),
  detail: n => A.fieldsHtml([['النوع', label(NK, n.kind)], ['الرابط', A.safeUrl(n.url) ? '<a href="' + esc(n.url) + '" target="_blank" rel="noopener">' + esc(n.url) + '</a>' : ''], ['مرتبط ب', A.relLink(n.rel)], ['تحولات ل', n.convertedTo ? A.relLink(n.convertedTo) : ''], ['تاغات', esc((n.tags || []).map(t => '#' + t).join(' '))]]) +
    (n.image ? '<div class="gallery"><img src="' + esc(n.image) + '" alt=""></div>' : '') + A.textBlock(n.text),
  actions: n => n.kind === 'idea' ? [{label: 'حوّلها لفيديو', fn: () => convertIdea(n, 'video')}, {label: 'حوّلها لمشروع', fn: () => convertIdea(n, 'project')}] : [],
  emptyText: 'سجل الأفكار، الروابط والمراجع ديالك هنا باش تلقاهم ملي تحتاجهم.'});
async function convertIdea(n, type) {
  const rec = type === 'video' ? {id: A.uid('v'), type: 'video', title: n.title, concept: n.text || '', sources: n.url || '', thumb: n.image || '', status: 'idea'} : {id: A.uid('p'), type: 'project', title: n.title, desc: n.text || '', status: 'planning', start: today()};
  await A.save(rec); await A.save(Object.assign({}, n, {convertedTo: type + ':' + rec.id}));
  A.toast(type === 'video' ? 'ولات فيديو فالمحتوى' : 'ولات مشروع'); A.go('item/' + type + '/' + rec.id);
}
A.page('ideas', {title: 'الأفكار والمكتبة', render() {
  const c = t => S().note.filter(n => n.kind === t).length;
  $('view').innerHTML = A.head('الأفكار والمكتبة', '<button class="btn pri sm" data-cnew="note">+ زيد</button>') +
    '<div class="grid3"><div class="card kpi"><span class="l">أفكار</span><b class="num">' + c('idea') + '</b></div><div class="card kpi"><span class="l">مراجع وروابط</span><b class="num">' + (c('ref') + c('bookmark')) + '</b></div><div class="card kpi"><span class="l">ملاحظات</span><b class="num">' + (c('note') + c('quote')) + '</b></div></div>' +
    A.listView(A.coll.note);
}});

// ---------- CONTENT STUDIO ----------
const VST = [['idea', 'فكرة'], ['research', 'بحث'], ['script', 'سكريبت'], ['production', 'تصوير'], ['editing', 'مونطاج'], ['published', 'تنشر']];
A.collection({type: 'video', single: 'فيديو', nav: 'content', navLabel: 'المحتوى', statuses: VST, detail: 1, views: ['board', 'list', 'archive', 'stats'], defaultView: 'board',
  defaults: () => ({status: 'idea'}),
  fields: [{k: 'title', label: 'العنوان', req: 1, max: 140}, {k: 'status', label: 'المرحلة', type: 'select', options: VST, half: 1}, {k: 'pubDate', label: 'تاريخ النشر', type: 'date', half: 1},
    {k: 'concept', label: 'الفكرة / الكونسبت', type: 'textarea'}, {k: 'outline', label: 'الهيكل ديال القصة', type: 'textarea', rows: 6},
    {k: 'script', label: 'السكريبت', type: 'textarea', rows: 8}, {k: 'research', label: 'ملاحظات البحث', type: 'textarea'}, {k: 'sources', label: 'المصادر (كل رابط فسطر)', type: 'textarea'},
    {k: 'thumb', label: 'الصورة المصغرة (Thumbnail)', type: 'image'}, {k: 'url', label: 'رابط الفيديو', type: 'url'},
    {k: 'views', label: 'المشاهدات', type: 'number', half: 1}, {k: 'ctr', label: 'CTR %', type: 'number', half: 1}, {k: 'avd', label: 'متوسط المشاهدة (مثلا 3:20)', max: 10, half: 1}, {k: 'archived', label: 'فالأرشيف', type: 'check', half: 1},
    {k: 'perf', label: 'ملاحظات على الأداء', type: 'textarea'}, {k: 'rel', label: 'مرتبط ب', type: 'rel', types: ['lgoal', 'project', 'job']}],
  beforeSave: v => { if (v.status === 'published' && !v.pubDate) v.pubDate = today(); return v; },
  search: v => v.title + ' ' + (v.concept || '') + ' ' + (v.outline || '') + ' ' + (v.script || '') + ' ' + (v.research || ''),
  sort: (a, b) => (b.pubDate || '') > (a.pubDate || '') ? 1 : (b.pubDate || '') < (a.pubDate || '') ? -1 : b.createdAt - a.createdAt,
  card: v => ({title: v.title, img: v.thumb, right: v.status === 'published' && v.views ? Number(v.views).toLocaleString('fr-FR') + ' مشاهدة' : label(VST, v.status), meta: (v.pubDate ? dShort(v.pubDate) : '') + (v.rel ? ' · ' + esc(A.relLabel(v.rel)) : ''), meta2: v.ctr ? 'CTR ' + v.ctr + '%' : ''}),
  detail: v => {
    const T = A.related('video', v.id, 'task'), done = T.filter(isDone).length, tx = A.relTx('video:' + v.id);
    return '<div class="stepper">' + VST.map(([s, l], i) => '<span class="' + (VST.findIndex(x => x[0] === v.status) >= i ? 'on' : '') + '">' + l + '</span>').join('') + '</div>' +
      (v.thumb ? '<div class="gallery"><img src="' + esc(v.thumb) + '" alt=""></div>' : '') +
      A.fieldsHtml([['تاريخ النشر', v.pubDate ? dLabel(v.pubDate) : ''], ['الرابط', A.safeUrl(v.url) ? '<a href="' + esc(v.url) + '" target="_blank" rel="noopener">افتح الفيديو</a>' : ''], ['المشاهدات', v.views ? '<span class="num">' + Number(v.views).toLocaleString('fr-FR') + '</span>' : ''], ['CTR', v.ctr ? v.ctr + '%' : ''], ['متوسط المشاهدة', esc(v.avd || '')], ['مرتبط ب', A.relLink(v.rel)]]) +
      (v.concept ? '<h2>الفكرة</h2>' + A.textBlock(v.concept) : '') + (v.outline ? '<h2>الهيكل</h2>' + A.textBlock(v.outline) : '') + (v.script ? '<h2>السكريبت</h2>' + A.textBlock(v.script) : '') +
      (v.research ? '<h2>البحث</h2>' + A.textBlock(v.research) : '') + (A.lines(v.sources).length ? '<h2>المصادر</h2>' + A.linksBlock(v.sources) : '') + (v.perf ? '<h2>الأداء</h2>' + A.textBlock(v.perf) : '') +
      A.relSection('مهام الإنتاج (' + done + '/' + T.length + ')', T, addTaskBtn('video:' + v.id)) +
      '<h2 class="spread"><span>المصاريف والمداخيل</span><button class="btn sm" data-addrel="out:video:' + esc(v.id) + '">+ مصروف</button></h2>' + (tx.length ? tx.map(A.txRow).join('') : '<p class="note">ما كاين والو.</p>');
  },
  actions: v => { const i = VST.findIndex(x => x[0] === v.status); return i < VST.length - 1 ? [{label: 'دوز ل«' + VST[i + 1][1] + '»', fn: async () => { await moveStatus(v, 1); }}] : []; },
  emptyText: 'زيد أول فكرة ديال فيديو، ولا حوّل فكرة من «الأفكار».'});
A.page('content', {title: 'المحتوى', render() {
  const V = S().video, pub = V.filter(v => v.status === 'published'), inProd = V.filter(v => v.status !== 'published' && v.status !== 'idea').length;
  $('view').innerHTML = A.head('المحتوى', '<button class="btn pri sm" data-cnew="video">+ فيديو</button>') +
    '<div class="grid3"><div class="card kpi"><span class="l">أفكار</span><b class="num">' + V.filter(v => v.status === 'idea').length + '</b></div><div class="card kpi"><span class="l">فالإنتاج</span><b class="num">' + inProd + '</b></div><div class="card kpi"><span class="l">تنشرو</span><b class="num in">' + pub.length + '</b></div></div>' +
    A.listView(A.coll.video, {filter: v => ui('video').view === 'archive' ? v.status === 'published' || v.archived : !v.archived, custom: {
      archive: L => (L.length ? '<div class="cards">' + L.map(A.cardHtml).join('') + '</div>' : A.empty('مازال ما نشرتي حتى فيديو.')),
      stats: () => contentStats(pub)}});
  A.after.push(() => { const s = document.querySelector('svg[data-chart="pubm"]'); if (s) { const ms = []; let m = A.curYM(); for (let i = 0; i < 6; i++) { ms.unshift(m); m = A.prevM(m); } A.groupBars(s, ms.map(m => ({label: (+m.slice(5)) + '/' + m.slice(2, 4), a: pub.filter(v => (v.pubDate || '').startsWith(m)).length}))); } });
}});
function contentStats(pub) {
  if (!pub.length) return A.empty('ملي تنشر فيديوهات وتعمر المشاهدات وCTR، الإحصائيات غادي تبان هنا.');
  const withV = pub.filter(v => +v.views > 0), totV = withV.reduce((a, v) => a + +v.views, 0), withC = pub.filter(v => +v.ctr > 0);
  const top = withV.slice().sort((a, b) => b.views - a.views).slice(0, 5);
  return '<div class="grid3"><div class="card kpi"><span class="l">مجموع المشاهدات</span><b class="num">' + totV.toLocaleString('fr-FR') + '</b></div><div class="card kpi"><span class="l">متوسط لكل فيديو</span><b class="num">' + (withV.length ? Math.round(totV / withV.length).toLocaleString('fr-FR') : '—') + '</b></div><div class="card kpi"><span class="l">متوسط CTR</span><b class="num">' + (withC.length ? (withC.reduce((a, v) => a + +v.ctr, 0) / withC.length).toFixed(1) + '%' : '—') + '</b></div></div>' +
    '<h2>النشر فآخر 6 شهور</h2><div class="fig" dir="ltr"><svg data-chart="pubm"></svg></div>' +
    (top.length ? '<h2>الأكثر مشاهدة</h2>' + top.map(v => '<div class="cat"><span>' + esc(v.title) + '</span><span class="num">' + Number(v.views).toLocaleString('fr-FR') + '</span>' + A.meter(v.views / top[0].views * 100) + '</div>').join('') : '') +
    '<p class="note">الأرقام كتعمرها بيدك من YouTube Studio فكل فيديو.</p>';
}
async function moveStatus(r, dir) {
  const cfg = A.coll[r.type], key = cfg.statusKey || 'status', L = cfg.statuses, i = Math.max(0, L.findIndex(x => x[0] === r[key]));
  const j = Math.max(0, Math.min(L.length - 1, i + dir));
  let rec = Object.assign({}, r, {[key]: L[j][0]});
  if (cfg.beforeSave) rec = cfg.beforeSave(rec, r) || rec;
  await A.save(rec); A.render(); A.toast(L[j][1]);
}

// ---------- WORK ----------
const JST = [['lead', 'كليان محتمل'], ['contacted', 'تواصلنا'], ['negotiating', 'كنتفاهمو'], ['working', 'فالخدمة'], ['completed', 'سالات'], ['paid', 'تخلصات']];
A.jobPaid = j => A.relTx('job:' + j.id).filter(t => t.kind === 'in').reduce((a, t) => a + t.amount, 0);
A.jobDue = j => j.status === 'lead' || j.status === 'contacted' || j.status === 'negotiating' ? 0 : Math.max(0, (j.quote || 0) - A.jobPaid(j));
const clientName = id => (A.get('client', id) || {}).name || '';
A.collection({type: 'job', single: 'خدمة', fem: 1, nav: 'work', navLabel: 'الخدمة والكليان', statuses: JST, detail: 1, views: ['board', 'list'], defaultView: 'board',
  defaults: () => ({status: 'lead'}),
  fields: () => [{k: 'title', label: 'الخدمة / المشروع', req: 1, max: 120}, {k: 'client', label: 'الكليان', type: 'select', options: [['', '— ختار —']].concat(S().client.map(c => [c.id, c.name]))},
    {k: 'service', label: 'نوع الخدمة', max: 60, list: () => S().service.map(s => s.name)}, {k: 'desc', label: 'الوصف', type: 'textarea'},
    {k: 'quote', label: 'الثمن المتفق عليه (DH)', type: 'amount', half: 1}, {k: 'deadline', label: 'آخر أجل', type: 'date', half: 1},
    {k: 'status', label: 'المرحلة', type: 'select', options: JST}, {k: 'rel', label: 'مرتبطة ب', type: 'rel', types: ['lgoal', 'project']}],
  filters: [['open', 'المفتوحة', j => !['completed', 'paid'].includes(j.status)], ['due', 'باقي ليا فيها', j => A.jobDue(j) > 0]],
  search: j => j.title + ' ' + clientName(j.client) + ' ' + (j.service || '') + ' ' + (j.desc || ''),
  card: j => ({title: j.title, right: j.quote ? fmt(j.quote) : '', sub: esc([clientName(j.client), j.service].filter(Boolean).join(' · ')), meta: (j.deadline ? (j.deadline < today() && !['completed', 'paid'].includes(j.status) ? '<span class="out">فات الأجل ' + dShort(j.deadline) + '</span>' : 'قبل ' + dShort(j.deadline)) : label(JST, j.status)), meta2: A.jobDue(j) ? 'باقي ' + fmt(A.jobDue(j)) : (A.jobPaid(j) ? 'تخلص ' + fmt(A.jobPaid(j)) : '')}),
  detail: j => {
    const paid = A.jobPaid(j), T = A.related('job', j.id, 'task'), V = A.related('job', j.id, 'video'), tx = A.relTx('job:' + j.id), c = A.get('client', j.client);
    return '<div class="stepper">' + JST.map(([s, l], i) => '<span class="' + (JST.findIndex(x => x[0] === j.status) >= i ? 'on' : '') + '">' + l + '</span>').join('') + '</div>' +
      '<div class="grid3"><div class="card kpi"><span class="l">الثمن</span><b class="num">' + fmt(j.quote || 0) + '</b></div><div class="card kpi"><span class="l">تخلصت</span><b class="num in">' + fmt(paid) + '</b></div><div class="card kpi"><span class="l">باقي</span><b class="num out">' + fmt(Math.max(0, (j.quote || 0) - paid)) + '</b></div></div>' +
      A.fieldsHtml([['الكليان', c ? '<a href="#item/client/' + esc(c.id) + '">' + esc(c.name) + '</a>' : ''], ['نوع الخدمة', esc(j.service || '')], ['آخر أجل', j.deadline ? dLabel(j.deadline) : ''], ['مرتبطة ب', A.relLink(j.rel)]]) + A.textBlock(j.desc) +
      '<h2 class="spread"><span>الخلاص</span><button class="btn sm pri" data-addrel="in:job:' + esc(j.id) + '">+ سجّل خلاص</button></h2>' + (tx.length ? tx.map(A.txRow).join('') : '<p class="note">ملي يخلصك الكليان سجلها هنا، كتدخل مباشرة للمالية.</p>') +
      A.relSection('المهام', T, addTaskBtn('job:' + j.id)) + (V.length ? A.relSection('الفيديوهات', V) : '');
  },
  actions: j => { const i = JST.findIndex(x => x[0] === j.status); return i < JST.length - 1 ? [{label: 'دوز ل«' + JST[i + 1][1] + '»', fn: () => moveStatus(j, 1)}] : []; },
  emptyText: 'زيد أول خدمة ولا كليان محتمل.'});
A.collection({type: 'client', single: 'كليان', nav: 'work', navLabel: 'الخدمة والكليان', detail: 1,
  fields: [{k: 'name', label: 'السمية', req: 1, max: 80}, {k: 'company', label: 'الشركة / المركز', max: 80}, {k: 'phone', label: 'التيليفون', type: 'tel', half: 1}, {k: 'email', label: 'الإيميل', type: 'email', half: 1}, {k: 'notes', label: 'ملاحظات', type: 'textarea'}],
  search: c => c.name + ' ' + (c.company || '') + ' ' + (c.phone || '') + ' ' + (c.email || ''),
  card: c => { const J = S().job.filter(j => j.client === c.id); const due = J.reduce((a, j) => a + A.jobDue(j), 0); return {title: c.name, sub: esc(c.company || ''), meta: J.length + ' خدمة', meta2: due ? 'باقي ' + fmt(due) : ''}; },
  detail: c => { const J = S().job.filter(j => j.client === c.id), q = J.reduce((a, j) => a + (j.quote || 0), 0), p = J.reduce((a, j) => a + A.jobPaid(j), 0);
    return '<div class="grid3"><div class="card kpi"><span class="l">المجموع</span><b class="num">' + fmt(q) + '</b></div><div class="card kpi"><span class="l">تخلصت</span><b class="num in">' + fmt(p) + '</b></div><div class="card kpi"><span class="l">باقي</span><b class="num out">' + fmt(J.reduce((a, j) => a + A.jobDue(j), 0)) + '</b></div></div>' +
      A.fieldsHtml([['الشركة', esc(c.company || '')], ['التيليفون', c.phone ? '<span class="num">' + esc(c.phone) + '</span>' : ''], ['الإيميل', esc(c.email || '')]]) + A.textBlock(c.notes) +
      A.relSection('الخدمات', J, '<button class="btn sm" data-cnew="job" data-preset=\'' + esc(JSON.stringify({client: c.id})) + '\'>+ خدمة</button>'); },
  children: () => [], emptyText: 'زيد الكليان ديالك باش تتبع الخدمات والخلاص ديالهم.'});
const WV = {tab: 'job'};
A.page('work', {title: 'الخدمة', render() {
  const J = S().job, due = J.reduce((a, j) => a + A.jobDue(j), 0), m = A.curYM();
  const paidM = S().tx.filter(t => t.kind === 'in' && t.rel && t.rel.startsWith('job:') && t.date.startsWith(m)).reduce((a, t) => a + t.amount, 0);
  $('view').innerHTML = A.head('الخدمة والكليان', '<button class="btn pri sm" data-cnew="' + WV.tab + '">+ ' + (WV.tab === 'job' ? 'خدمة' : 'كليان') + '</button>') +
    '<div class="grid3"><div class="card kpi"><span class="l">خدمات مفتوحة</span><b class="num">' + J.filter(j => !['completed', 'paid'].includes(j.status)).length + '</b></div><div class="card kpi"><span class="l">تخلصت هاد الشهر</span><b class="num in">' + fmt(paidM) + '</b></div><div class="card kpi"><span class="l">باقي عند الكليان</span><b class="num out">' + fmt(due) + '</b></div></div>' +
    '<div class="seg" style="margin-top:12px"><button data-wtab="job" aria-pressed="' + (WV.tab === 'job') + '">الخدمات</button><button data-wtab="client" aria-pressed="' + (WV.tab === 'client') + '">الكليان</button><button data-go="settings">الخدمات اللي كنقدم ‹</button></div>' +
    A.listView(A.coll[WV.tab]);
}});

// ---------- LEARNING ----------
const LK = [['skill', 'مهارة'], ['course', 'كورس'], ['project', 'مشروع تعلم'], ['resource', 'مصدر']];
const LST = [['todo', 'باغي نتعلم'], ['doing', 'كنتعلم'], ['done', 'سالا']];
A.collection({type: 'learn', single: 'عنصر تعلم', nav: 'learning', navLabel: 'التعلم', detail: 1, statuses: LST, views: ['list', 'board'],
  defaults: () => ({kind: 'skill', status: 'todo', progress: 0}),
  fields: [{k: 'title', label: 'شنو كتعلم', req: 1, max: 120}, {k: 'kind', label: 'النوع', type: 'select', options: LK, half: 1}, {k: 'status', label: 'الحالة', type: 'select', options: LST, half: 1},
    {k: 'progress', label: 'التقدم %', type: 'percent', half: 1}, {k: 'provider', label: 'المنصة / الأستاذ', max: 60, half: 1}, {k: 'url', label: 'الرابط', type: 'url'},
    {k: 'steps', label: 'الدروس / الخطوات', type: 'checklist'}, {k: 'notes', label: 'ملاحظات', type: 'textarea', rows: 6}, {k: 'tags', label: 'تاغات', type: 'tags'}, {k: 'rel', label: 'مرتبط بهدف', type: 'rel', types: ['lgoal']}],
  beforeSave: l => { const C = l.steps || []; if (C.length) l.progress = Math.round(C.filter(x => x.d).length / C.length * 100); if (l.progress >= 100) l.status = 'done'; return l; },
  filters: LK.map(k => [k[0], k[1], l => l.kind === k[0]]).concat([['doing', 'كنتعلم', l => l.status === 'doing']]),
  search: l => l.title + ' ' + (l.notes || '') + ' ' + (l.provider || '') + ' ' + (l.tags || []).join(' '),
  card: l => ({title: l.title, right: (l.progress || 0) + '%', progress: l.progress || 0, meta: label(LK, l.kind) + ' · ' + label(LST, l.status) + (l.provider ? ' · ' + esc(l.provider) : '')}),
  detail: l => '<div class="card"><div class="spread"><span class="mut sm">' + label(LK, l.kind) + ' · ' + label(LST, l.status) + '</span><b class="num">' + (l.progress || 0) + '%</b></div>' + A.meter(l.progress || 0) + '</div>' +
    A.fieldsHtml([['المنصة', esc(l.provider || '')], ['الرابط', A.safeUrl(l.url) ? '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.url) + '</a>' : ''], ['مرتبط ب', A.relLink(l.rel)]]) +
    ((l.steps || []).length ? '<h2>الدروس</h2>' + A.checklistBlock(l.steps) : '') + A.textBlock(l.notes) + A.relSection('المهام', A.related('learn', l.id, 'task'), addTaskBtn('learn:' + l.id)),
  emptyText: 'زيد مهارة ولا كورس باغي تتعلم (مثلا: After Effects، الصوت، التلوين).'});
A.page('learning', {title: 'التعلم', render() {
  const L = S().learn;
  $('view').innerHTML = A.head('التعلم', '<button class="btn pri sm" data-cnew="learn">+ زيد</button>') +
    '<div class="grid3"><div class="card kpi"><span class="l">كنتعلم دابا</span><b class="num">' + L.filter(l => l.status === 'doing').length + '</b></div><div class="card kpi"><span class="l">سالاو</span><b class="num in">' + L.filter(l => l.status === 'done').length + '</b></div><div class="card kpi"><span class="l">متوسط التقدم</span><b class="num">' + (L.length ? Math.round(L.reduce((a, l) => a + (l.progress || 0), 0) / L.length) : 0) + '%</b></div></div>' +
    A.listView(A.coll.learn);
}});

// ---------- events ----------
const findRec = s => { const i = s.indexOf(':'); return A.get(s.slice(0, i), s.slice(i + 1)); };
document.addEventListener('click', async e => {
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
  else if (d.tview) { TV.view = d.tview; A.render(); }
  else if (d.tf) { TV.f = d.tf; A.render(); }
  else if (d.twk) { TV.wk = addDays(TV.wk || A.weekStart(today()), +d.twk); A.render(); }
  else if (d.tm) { const m = TV.m || A.curYM(); TV.m = +d.tm > 0 ? A.nextM(m) : A.prevM(m); A.render(); }
  else if (d.tsel) { TV.sel = d.tsel; A.render(); }
  else if (d.jm) { const m = JV.m || A.curYM(); JV.m = +d.jm > 0 ? A.nextM(m) : A.prevM(m); A.render(); }
  else if (d.jday) { const L = S().journal.filter(j => j.date === d.jday); if (L.length === 1) A.go('item/journal/' + L[0].id); else if (L.length) { ui('journal').view = 'list'; ui('journal').q = d.jday; A.render(); } else A.edit('journal', null, {date: d.jday}); }
});
document.addEventListener('input', e => { const t = e.target.dataset && e.target.dataset.cq; if (t) { ui(t).q = e.target.value; const pos = e.target.selectionStart; A.render(); const n = document.querySelector('[data-cq="' + t + '"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} } } });
document.addEventListener('submit', e => { const f = e.target.closest('[data-qadd]'); if (!f) return; e.preventDefault(); const inp = f.querySelector('input'); A.addQuickTask(inp.value); inp.value = ''; });
})();
