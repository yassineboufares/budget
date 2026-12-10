// ABRIDINO Travel Planner: trips list, trip page (organized view) and infinite canvas (pan / zoom / drag / resize)
(() => {
'use strict';
const {$, esc, fmt, today, dLabel, dShort} = A;
const S = () => A.S;
const TS = [['idea', 'فكرة'], ['research', 'كنبحث'], ['planning', 'كنخطط'], ['ready', 'واجد'], ['done', 'تسافرات']];
const label = (L, v) => (L.find(x => x[0] === v) || [v, ''])[1];
const KINDS = [
  ['day', 'برنامج نهار', 'نهار'], ['transport', 'تنقل', 'تنقل'], ['stay', 'سكن', 'سكن'], ['place', 'بلاصة', 'بلاصة'], ['checklist', 'لائحة', 'لائحة'],
  ['budget', 'مصروف متوقع', 'ميزانية'], ['note', 'ملاحظة', 'ملاحظة'], ['link', 'رابط', 'رابط'], ['youtube', 'فيديو يوتيوب', 'يوتيوب'], ['image', 'صورة', 'صورة']];
const KCOL = {day: '#4cc2b6', transport: '#6fa8ff', stay: '#b58cff', place: '#ff7a59', checklist: '#f2b544', budget: '#f2b544', note: '#91a3a1', link: '#6fa8ff', youtube: '#ff5c5c', image: '#91a3a1'};
const MODES = [['plane', 'طيارة'], ['train', 'تران'], ['bus', 'كار'], ['car', 'طوموبيل'], ['taxi', 'طاكسي'], ['boat', 'باطو'], ['other', 'أخرى']];
const cardsOf = id => S().card.filter(c => c.tripId === id);
const planned = id => cardsOf(id).reduce((a, c) => a + (+c.cost || 0), 0);
A.tripSpent = id => A.relTx('trip:' + id).filter(t => t.kind === 'out').reduce((a, t) => a + t.amount, 0);
const nights = t => t.start && t.end ? Math.max(0, Math.round((A.toDate(t.end) - A.toDate(t.start)) / 864e5)) : 0;

// ---------- trip record ----------
A.collection({type: 'trip', single: 'سفر', nav: 'travel', navLabel: 'السفر', statuses: TS, views: ['list', 'board'],
  defaults: () => ({status: 'idea'}),
  fields: [{k: 'title', label: 'سمية السفر', req: 1, max: 100, ph: 'مثلا: صيف فإسطنبول'}, {k: 'country', label: 'البلاد', max: 60, half: 1}, {k: 'cities', label: 'المدن', max: 140, half: 1, ph: 'مفصولين بفاصلة'},
    {k: 'start', label: 'من', type: 'date', half: 1}, {k: 'end', label: 'حتى', type: 'date', half: 1},
    {k: 'budget', label: 'الميزانية المتوقعة (DH)', type: 'amount', half: 1}, {k: 'status', label: 'الحالة', type: 'select', options: TS, half: 1},
    {k: 'cover', label: 'صورة الغلاف', type: 'image'}, {k: 'notes', label: 'ملاحظات', type: 'textarea'}, {k: 'rel', label: 'مرتبط بهدف', type: 'rel', types: ['lgoal']}],
  filters: TS.map(s => [s[0], s[1], t => t.status === s[0]]),
  search: t => t.title + ' ' + (t.country || '') + ' ' + (t.cities || '') + ' ' + (t.notes || ''),
  sort: (a, b) => (a.start || '9999') < (b.start || '9999') ? -1 : 1,
  card: t => { const sp = A.tripSpent(t.id); return {title: t.title, img: t.cover, right: label(TS, t.status), sub: esc([t.country, t.cities].filter(Boolean).join(' · ')), meta: t.start ? dShort(t.start) + (t.end ? ' – ' + dShort(t.end) : '') : 'بلا تاريخ', meta2: t.budget ? fmt(sp) + ' / ' + fmt(t.budget) : (sp ? fmt(sp) : ''), progress: t.budget ? sp / t.budget * 100 : null}; },
  children: t => cardsOf(t.id),
  emptyText: 'زيد أول سفر، حتى إلا كان غير فكرة.'});
A.page('travel', {title: 'السفر', render() {
  const T = S().trip, next = T.filter(t => t.start >= today() && t.status !== 'done').sort((a, b) => a.start < b.start ? -1 : 1)[0];
  $('view').innerHTML = A.head('السفر', '<button class="btn pri sm" data-cnew="trip">+ سفر جديد</button>') +
    (next ? '<button class="card hero-trip" data-open="trip:' + esc(next.id) + '"' + (next.cover ? ' style="background-image:linear-gradient(0deg,rgb(17 21 23/.92),rgb(17 21 23/.35)),url(' + esc(next.cover) + ')"' : '') + '><span class="mut sm">السفر الجاي</span><b>' + esc(next.title) + '</b><span class="sm">' + dLabel(next.start) + ' · باقي ' + Math.round((A.toDate(next.start) - A.toDate(today())) / 864e5) + ' يوم</span></button>' : '') +
    A.listView(A.coll.trip);
}});

// ---------- card record ----------
const cardFields = kind => {
  const f = [{k: 'title', label: 'العنوان', max: 120, req: kind !== 'image' && kind !== 'youtube' && kind !== 'link'}];
  if (kind === 'note') f.push({k: 'text', label: 'الملاحظة', type: 'textarea', rows: 6});
  if (kind === 'image') f.push({k: 'image', label: 'الصورة', type: 'image'}, {k: 'text', label: 'وصف', type: 'textarea'});
  if (kind === 'link' || kind === 'youtube') f.push({k: 'url', label: 'الرابط', type: 'url', req: 1}, {k: 'text', label: 'علاش هاد الرابط؟', type: 'textarea'});
  if (kind === 'checklist') f.push({k: 'items', label: 'العناصر', type: 'checklist'});
  if (kind === 'place') f.push({k: 'address', label: 'العنوان ولا سمية البلاصة', max: 160}, {k: 'city', label: 'المدينة', max: 60, half: 1}, {k: 'date', label: 'النهار', type: 'date', half: 1}, {k: 'url', label: 'رابط (Google Maps…)', type: 'url'}, {k: 'cost', label: 'تكلفة متوقعة (DH)', type: 'amount'}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (kind === 'day') f.push({k: 'date', label: 'النهار', type: 'date'}, {k: 'items', label: 'البرنامج', type: 'checklist'}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (kind === 'stay') f.push({k: 'address', label: 'العنوان', max: 160}, {k: 'date', label: 'الدخول', type: 'date', half: 1}, {k: 'date2', label: 'الخروج', type: 'date', half: 1}, {k: 'cost', label: 'الثمن (DH)', type: 'amount', half: 1}, {k: 'ref', label: 'رقم الحجز', max: 60, half: 1}, {k: 'url', label: 'رابط', type: 'url'}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (kind === 'transport') f.push({k: 'mode', label: 'الوسيلة', type: 'select', options: MODES, half: 1}, {k: 'date', label: 'النهار', type: 'date', half: 1}, {k: 'from', label: 'من', max: 60, half: 1}, {k: 'to', label: 'حتى', max: 60, half: 1}, {k: 'time', label: 'الساعة', type: 'time', half: 1}, {k: 'cost', label: 'الثمن (DH)', type: 'amount', half: 1}, {k: 'ref', label: 'رقم الحجز', max: 60}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (kind === 'budget') f.push({k: 'cost', label: 'المبلغ المتوقع (DH)', type: 'amount', req: 1}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  return f;
};
const kname = k => (KINDS.find(x => x[0] === k) || [k, k])[1];
function editCard(c, trip, kind, pos) {
  kind = c ? c.kind : kind;
  A.openForm({title: (c ? 'بدّل ' : 'زيد ') + kname(kind), data: c || {}, fields: cardFields(kind),
    onSave: async v => {
      if (!v.title) v.title = kind === 'youtube' || kind === 'link' ? (v.url || '').replace(/^https?:\/\/(www\.)?/, '').slice(0, 50) : kname(kind);
      const size = {note: [240, 170], image: [260, 220], link: [240, 130], youtube: [280, 220], checklist: [240, 210], place: [240, 160], day: [260, 230], stay: [250, 180], transport: [250, 170], budget: [220, 120]}[kind];
      await A.save(Object.assign({}, c || {id: A.uid('k'), type: 'card', tripId: trip.id, kind, x: pos ? pos.x : 40, y: pos ? pos.y : 40, w: size[0], h: size[1]}, v));
    },
    onDelete: c ? () => A.delUndo(c) : null});
}
const mapUrl = c => A.safeUrl(c.url) || (c.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.address + (c.city ? ', ' + c.city : '')) : '');
// card body shared by page view and canvas
function cardBody(c, compact) {
  const t = '<div class="kc-h"><i style="background:' + KCOL[c.kind] + '"></i><span>' + kname(c.kind) + '</span>' + (c.cost ? '<b class="num">' + fmt(c.cost) + '</b>' : '') + '</div><div class="kc-t">' + esc(c.title || '') + '</div>';
  const txt = c.text ? '<p class="kc-p">' + esc(compact ? c.text.slice(0, 220) : c.text).replace(/\n/g, '<br>') + '</p>' : '';
  const list = (c.items || []).length ? '<div class="kc-l">' + c.items.map((x, i) => '<label><input type="checkbox" data-kchk="' + esc(c.id) + ':' + i + '"' + (x.d ? ' checked' : '') + '><span>' + esc(x.t) + '</span></label>').join('') + '</div>' : '';
  switch (c.kind) {
    case 'image': return t + (c.image ? '<img class="kc-img" src="' + esc(c.image) + '" alt="" draggable="false">' : '') + txt;
    case 'youtube': { const id = A.ytId(c.url); return t + (id ? '<a class="kc-yt" href="' + esc(A.safeUrl(c.url)) + '" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/' + id + '/hqdefault.jpg" alt="" draggable="false" loading="lazy"><span>▶</span></a>' : '') + txt; }
    case 'link': return t + (A.safeUrl(c.url) ? '<a class="kc-a" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50)) + '</a>' : '') + txt;
    case 'place': return t + '<p class="kc-p mut">' + esc([c.address, c.city].filter(Boolean).join('، ')) + (c.date ? ' · ' + dShort(c.date) : '') + '</p>' + (mapUrl(c) ? '<a class="kc-a" href="' + esc(mapUrl(c)) + '" target="_blank" rel="noopener">افتح فالخريطة</a>' : '') + txt;
    case 'day': return t + (c.date ? '<p class="kc-p mut">' + dLabel(c.date) + '</p>' : '') + list + txt;
    case 'stay': return t + '<p class="kc-p mut">' + esc(c.address || '') + (c.date ? '<br>' + dShort(c.date) + (c.date2 ? ' → ' + dShort(c.date2) : '') : '') + (c.ref ? '<br>حجز: ' + esc(c.ref) : '') + '</p>' + (A.safeUrl(c.url) ? '<a class="kc-a" href="' + esc(c.url) + '" target="_blank" rel="noopener">الرابط</a>' : '') + txt;
    case 'transport': return t + '<p class="kc-p mut">' + label(MODES, c.mode) + (c.from || c.to ? ': ' + esc(c.from || '…') + ' ← ' + esc(c.to || '…') : '') + (c.date ? '<br>' + dShort(c.date) + (c.time ? ' · ' + esc(c.time) : '') : '') + (c.ref ? '<br>حجز: ' + esc(c.ref) : '') + '</p>' + txt;
    case 'checklist': return t + list;
    default: return t + txt;
  }
}

// ---------- trip page ----------
const TP = {};
const tview = id => TP[id] = TP[id] || {tab: 'page', x: 0, y: 0, z: 1, fit: true};
A.page('trip', {nav: 'travel', render(id) {
  const t = A.get('trip', id);
  if (!t) { $('view').innerHTML = A.empty('هاد السفر ما بقاش.') + '<div class="bar-actions"><button class="btn" data-go="travel">رجع للسفر</button></div>'; return; }
  const v = tview(id), C = cardsOf(id), sp = A.tripSpent(id), pl = planned(id), si = TS.findIndex(x => x[0] === t.status);
  let h = '<div class="crumb"><a href="#travel">السفر</a> ‹</div>' +
    (t.cover ? '<div class="cover" style="background-image:url(' + esc(t.cover) + ')"></div>' : '') +
    A.head(esc(t.title), '<button class="btn sm" data-edit="trip:' + esc(t.id) + '">بدّل</button>') +
    '<p class="mut" style="margin:-4px 0 10px">' + esc([t.country, t.cities].filter(Boolean).join(' · ')) + (t.start ? ' · ' + dShort(t.start) + (t.end ? ' – ' + dShort(t.end) + ' (' + nights(t) + ' ليالي)' : '') : '') + '</p>' +
    '<div class="stepper">' + TS.map(([s, l], i) => '<button data-tstat="' + esc(id) + ':' + s + '" class="' + (si >= i ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
    '<div class="grid3"><div class="card kpi"><span class="l">الميزانية</span><b class="num">' + fmt(t.budget || 0) + '</b></div><div class="card kpi"><span class="l">المخطط</span><b class="num">' + fmt(pl) + '</b></div><div class="card kpi"><span class="l">تصرف</span><b class="num out">' + fmt(sp) + '</b></div></div>' +
    (t.budget ? A.meter(sp / t.budget * 100, sp > t.budget ? 'bad' : sp > .8 * t.budget ? 'warn' : 'ok') : '') +
    '<div class="bar-actions"><button class="btn sm pri" data-addrel="out:trip:' + esc(id) + '">+ مصروف ديال السفر</button><button class="btn sm" data-cnew="task" data-preset=\'' + esc(JSON.stringify({rel: 'trip:' + id})) + '\'>+ مهمة</button><button class="btn sm" data-cnew="journal" data-preset=\'' + esc(JSON.stringify({rel: 'trip:' + id})) + '\'>+ جورنال</button></div>' +
    '<div class="seg" style="margin-top:14px"><button data-ttab="' + esc(id) + ':page" aria-pressed="' + (v.tab === 'page') + '">الصفحة المنظمة</button><button data-ttab="' + esc(id) + ':canvas" aria-pressed="' + (v.tab === 'canvas') + '">الكانفا</button><button data-ttab="' + esc(id) + ':money" aria-pressed="' + (v.tab === 'money') + '">المصاريف والمهام</button></div>' +
    '<div class="addk">' + KINDS.map(k => '<button data-kadd="' + esc(id) + ':' + k[0] + '"><i style="background:' + KCOL[k[0]] + '"></i>' + k[2] + '</button>').join('') + '</div>';
  if (v.tab === 'page') {
    const order = KINDS.map(k => k[0]);
    const groups = order.map(k => [k, C.filter(c => c.kind === k).sort((a, b) => (a.date || '') < (b.date || '') ? -1 : (a.date || '') > (b.date || '') ? 1 : a.createdAt - b.createdAt)]).filter(g => g[1].length);
    h += groups.length ? groups.map(([k, L]) => '<h2>' + (KINDS.find(x => x[0] === k) || [])[1] + ' <span class="mut num">' + L.length + '</span></h2><div class="kgrid">' + L.map(c => '<div class="kc" data-kopen="' + esc(c.id) + '" tabindex="0">' + cardBody(c) + '</div>').join('') + '</div>').join('')
      : A.empty('زيد بطاقات من الأزرار لفوق: البرنامج ديال كل نهار، التنقل، السكن، البلايص، الروابط والصور.') ;
    if (t.notes) h += '<h2>ملاحظات</h2>' + A.textBlock(t.notes);
  } else if (v.tab === 'canvas') {
    h += '<div class="cv" id="cv" data-trip="' + esc(id) + '"><div class="world" id="world">' + C.map(c => '<div class="ccard" data-cid="' + esc(c.id) + '" style="left:' + (c.x || 0) + 'px;top:' + (c.y || 0) + 'px;width:' + (c.w || 240) + 'px;height:' + (c.h || 160) + 'px">' + cardBody(c, true) + '<span class="rz" aria-hidden="true"></span></div>').join('') + '</div>' +
      '<div class="cvt"><button data-cvz="1.2" aria-label="كبّر">+</button><button data-cvz="0.83" aria-label="صغّر">−</button><button data-cvfit aria-label="شوف كلشي">⤢</button></div>' +
      (C.length ? '' : '<p class="cvhint">زيد بطاقات من الأزرار لفوق، ومن بعد جرّهم وكبّرهم كيف بغيتي.</p>') + '</div>' +
      '<p class="note">جر الخلفية باش تتحرك، جوج صوابع باش تكبر ولا تصغر، جر البطاقة باش تبدل بلاصتها، والزاوية باش تبدل الحجم. ورك على البطاقة باش تبدلها.</p>';
    A.after.push(() => initCanvas(id));
  } else {
    const tx = A.relTx('trip:' + id), T = A.related('trip', id, 'task'), J = A.related('trip', id, 'journal');
    h += '<h2>المصاريف <span class="mut num">' + fmt(sp) + '</span></h2>' + (tx.length ? A.groupedTx(tx) : '<p class="note">المصاريف اللي كتسجل هنا كتبان حتى فالمالية، وكتحسب مرة وحدة.</p>') +
      A.relSection('المهام', T) + (J.length ? A.relSection('الجورنال', J) : '');
  }
  $('view').innerHTML = h;
}});

// ---------- canvas ----------
function initCanvas(id) {
  const cv = $('cv'), world = $('world'); if (!cv) return;
  const v = tview(id);
  const apply = () => { world.style.transform = 'translate(' + v.x + 'px,' + v.y + 'px) scale(' + v.z + ')'; };
  const fit = () => {
    const C = cardsOf(id); if (!C.length) { v.x = 20; v.y = 20; v.z = 1; return apply(); }
    const x0 = Math.min(...C.map(c => c.x)), y0 = Math.min(...C.map(c => c.y)), x1 = Math.max(...C.map(c => c.x + c.w)), y1 = Math.max(...C.map(c => c.y + c.h));
    const W = cv.clientWidth, H = cv.clientHeight; v.z = Math.max(.2, Math.min(1.2, Math.min((W - 40) / (x1 - x0), (H - 40) / (y1 - y0))));
    v.x = (W - (x1 - x0) * v.z) / 2 - x0 * v.z; v.y = (H - (y1 - y0) * v.z) / 2 - y0 * v.z; apply();
  };
  if (v.fit) { fit(); v.fit = false; } else apply();
  const zoomAt = (k, cx, cy) => { const nz = Math.max(.2, Math.min(3, v.z * k)); v.x = cx - (cx - v.x) * nz / v.z; v.y = cy - (cy - v.y) * nz / v.z; v.z = nz; apply(); };
  cv._fit = fit; cv._zoom = k => zoomAt(k, cv.clientWidth / 2, cv.clientHeight / 2);
  const P = new Map(); let mode = null, st = null, pinch = null;
  const rel = e => { const r = cv.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
  cv.addEventListener('pointerdown', e => {
    if (e.target.closest('.cvt, a, input')) return;
    cv.setPointerCapture(e.pointerId); P.set(e.pointerId, rel(e));
    if (P.size === 2) { const [a, b] = [...P.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: v.z, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: v.x, vy: v.y}; mode = 'pinch'; return; }
    const card = e.target.closest('.ccard'), p = rel(e);
    if (card) { const c = A.get('card', card.dataset.cid); mode = e.target.classList.contains('rz') ? 'resize' : 'drag'; st = {p, c, el: card, x: c.x, y: c.y, w: c.w, h: c.h, moved: false}; card.classList.add('active'); }
    else { mode = 'pan'; st = {p, x: v.x, y: v.y}; }
  });
  cv.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; P.set(e.pointerId, rel(e));
    if (mode === 'pinch' && P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y), nz = Math.max(.2, Math.min(3, pinch.z * d / pinch.d)); v.z = nz; v.x = pinch.cx - (pinch.cx - pinch.vx) * nz / pinch.z; v.y = pinch.cy - (pinch.cy - pinch.vy) * nz / pinch.z; apply(); return; }
    if (!st) return;
    const p = rel(e), dx = p.x - st.p.x, dy = p.y - st.p.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) st.moved = true;
    if (mode === 'pan') { v.x = st.x + dx; v.y = st.y + dy; apply(); }
    if (mode === 'drag') { st.nx = Math.round(st.x + dx / v.z); st.ny = Math.round(st.y + dy / v.z); st.el.style.left = st.nx + 'px'; st.el.style.top = st.ny + 'px'; }
    if (mode === 'resize') { st.nw = Math.max(150, Math.round(st.w + dx / v.z)); st.nh = Math.max(90, Math.round(st.h + dy / v.z)); st.el.style.width = st.nw + 'px'; st.el.style.height = st.nh + 'px'; }
  });
  const up = async e => {
    if (!P.has(e.pointerId)) return; P.delete(e.pointerId);
    if (mode === 'pinch') { if (P.size < 2) { mode = null; pinch = null; } return; }
    const s = st; st = null; const m = mode; mode = null;
    if (!s || !s.c) return;
    s.el.classList.remove('active');
    if (!s.moved) { if (!e.target.closest('input,a')) editCard(s.c); return; }
    if (m === 'drag') await A.save(Object.assign({}, s.c, {x: s.nx, y: s.ny}));
    if (m === 'resize') await A.save(Object.assign({}, s.c, {w: s.nw, h: s.nh}));
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = rel(e); zoomAt(e.deltaY < 0 ? 1.1 : .9, p.x, p.y); }, {passive: false});
}

// ---------- events ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-kadd],[data-kopen],[data-ttab],[data-tstat],[data-cvz],[data-cvfit]'); if (!b) return;
  if (e.target.closest('a') || e.target.matches('input')) return;
  const d = b.dataset;
  if (d.kadd) { const [id, kind] = d.kadd.split(':'), t = A.get('trip', id), v = tview(id), cv = $('cv'); let pos = null;
    if (cv) { pos = {x: Math.round((cv.clientWidth / 2 - v.x) / v.z - 120 + Math.random() * 40), y: Math.round((cv.clientHeight / 2 - v.y) / v.z - 80 + Math.random() * 40)}; }
    else { const C = cardsOf(id); pos = {x: 40 + (C.length % 4) * 280, y: 40 + Math.floor(C.length / 4) * 260}; }
    editCard(null, t, kind, pos); }
  else if (d.kopen) editCard(A.get('card', d.kopen));
  else if (d.ttab) { const [id, tab] = d.ttab.split(':'); const v = tview(id); v.tab = tab; if (tab === 'canvas') v.fit = true; A.render(); }
  else if (d.tstat) { const [id, s] = d.tstat.split(':'); const t = A.get('trip', id); await A.save(Object.assign({}, t, {status: s})); A.render(); }
  else if (d.cvz) { const cv = $('cv'); if (cv && cv._zoom) cv._zoom(+d.cvz); }
  else if ('cvfit' in d) { const cv = $('cv'); if (cv && cv._fit) cv._fit(); }
});
document.addEventListener('change', async e => {
  const k = e.target.dataset && e.target.dataset.kchk; if (!k) return;
  const [id, i] = k.split(':'), c = A.get('card', id); if (!c) return;
  const items = c.items.map((x, j) => j === +i ? {t: x.t, d: e.target.checked} : x);
  await A.save(Object.assign({}, c, {items}));
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.kopen) editCard(A.get('card', e.target.dataset.kopen)); });
})();
