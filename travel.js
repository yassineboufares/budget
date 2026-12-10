// ABRIDINO Travel (planner + budget + cities) and the shared visual canvas used by Travel and Ideas boards
(() => {
'use strict';
const {$, esc, fmt, today, dLabel, dShort} = A;
const S = () => A.S;
const label = (L, v) => (L.find(x => x[0] === v) || [v, ''])[1];
const TS = [['idea', 'فكرة'], ['research', 'كنبحث'], ['planning', 'كنخطط'], ['ready', 'واجد'], ['done', 'تسافرات']];
const TCAT = A.TCAT = [['flight', 'طيارة'], ['stay', 'سكن'], ['visa', 'فيزا'], ['transport', 'تنقل'], ['food', 'ماكلة'], ['activities', 'أنشطة'], ['daily', 'مصاريف يومية'], ['shopping', 'تقدية وهدايا'], ['other', 'أخرى']];
const CURS = ['MAD', 'EUR', 'USD', 'TRY', 'GBP', 'AED', 'SAR', 'EGP', 'TND', 'JPY', 'THB', 'IDR', 'CAD', 'CHF', 'CNY'];
const KINDS = [
  ['day', 'برنامج نهار', 'نهار'], ['transport', 'تنقل', 'تنقل'], ['stay', 'سكن', 'سكن'], ['place', 'بلاصة', 'بلاصة'], ['checklist', 'لائحة', 'لائحة'],
  ['budget', 'مصروف متوقع', 'ميزانية'], ['note', 'ملاحظة', 'ملاحظة'], ['link', 'رابط', 'رابط'], ['youtube', 'فيديو يوتيوب', 'يوتيوب'], ['instagram', 'إنستغرام', 'إنستغرام'], ['image', 'صورة', 'صورة']];
const BKINDS = [['note', 'ملاحظة', 'ملاحظة'], ['image', 'صورة', 'صورة'], ['link', 'رابط', 'رابط'], ['youtube', 'فيديو يوتيوب', 'يوتيوب'], ['instagram', 'إنستغرام', 'إنستغرام'], ['checklist', 'لائحة', 'لائحة'], ['heading', 'عنوان قسم', 'عنوان']];
const KCOL = {day: 'var(--teal)', transport: 'var(--teal)', stay: 'var(--teal)', place: 'var(--coral)', checklist: 'var(--mut)', budget: 'var(--coral)', note: 'var(--mut)', link: 'var(--mut)', youtube: 'var(--coral)', instagram: 'var(--coral)', image: 'var(--mut)', ref: 'var(--teal)', heading: 'var(--teal)'};
const MODES = [['plane', 'طيارة'], ['train', 'تران'], ['bus', 'كار'], ['car', 'طوموبيل'], ['taxi', 'طاكسي'], ['boat', 'باطو'], ['other', 'أخرى']];
const kname = k => ((KINDS.concat(BKINDS).find(x => x[0] === k)) || [k, k === 'ref' ? 'من المكتبة' : k])[1];
const mapUrl = c => A.safeUrl(c.url) || (c.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.address) : '');

// ================= shared canvas =================
// P = {key:'tripId'|'boardId', id}
const C = A.canvas = {};
C.cards = P => S().card.filter(c => c[P.key] === P.id);
C.size = {note: [240, 170], image: [260, 220], link: [250, 120], youtube: [280, 220], instagram: [250, 120], checklist: [240, 210], place: [240, 160], day: [260, 230], stay: [250, 180], transport: [250, 170], budget: [220, 120], ref: [250, 190], heading: [320, 70]};
const cityOpts = tripId => S().city.filter(c => c.tripId === tripId).sort((a, b) => (a.ord || 0) - (b.ord || 0)).map(c => [c.id, c.name]);
A.cityOpts = cityOpts;
C.fields = (kind, P) => {
  const f = [{k: 'title', label: 'العنوان', max: 120, req: !['image', 'youtube', 'link', 'instagram'].includes(kind)}];
  if (kind === 'note') f.push({k: 'text', label: 'الملاحظة', type: 'textarea', rows: 6});
  if (kind === 'image') f.push({k: 'image', label: 'الصورة', type: 'image'}, {k: 'text', label: 'وصف', type: 'textarea'});
  if (['link', 'youtube', 'instagram'].includes(kind)) f.push({k: 'url', label: 'الرابط', type: 'url', req: 1}, {k: 'text', label: 'علاش هاد الرابط؟', type: 'textarea'});
  if (kind === 'checklist') f.push({k: 'items', label: 'العناصر', type: 'checklist'});
  if (kind === 'place') f.push({k: 'address', label: 'العنوان ولا سمية البلاصة', max: 160}, {k: 'date', label: 'النهار', type: 'date', half: 1}, {k: 'cost', label: 'تكلفة متوقعة (DH)', type: 'amount', half: 1}, {k: 'url', label: 'رابط (Google Maps…)', type: 'url'}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (kind === 'day') f.push({k: 'date', label: 'النهار', type: 'date'}, {k: 'items', label: 'البرنامج', type: 'checklist'}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (kind === 'stay') f.push({k: 'address', label: 'العنوان', max: 160}, {k: 'date', label: 'الدخول', type: 'date', half: 1}, {k: 'date2', label: 'الخروج', type: 'date', half: 1}, {k: 'cost', label: 'الثمن (DH)', type: 'amount', half: 1}, {k: 'ref', label: 'رقم الحجز', max: 60, half: 1}, {k: 'url', label: 'رابط', type: 'url'}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (kind === 'transport') f.push({k: 'mode', label: 'الوسيلة', type: 'select', options: MODES, half: 1}, {k: 'date', label: 'النهار', type: 'date', half: 1}, {k: 'from', label: 'من', max: 60, half: 1}, {k: 'to', label: 'حتى', max: 60, half: 1}, {k: 'time', label: 'الساعة', type: 'time', half: 1}, {k: 'cost', label: 'الثمن (DH)', type: 'amount', half: 1}, {k: 'ref', label: 'رقم الحجز', max: 60}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (kind === 'budget') f.push({k: 'tcat', label: 'النوع', type: 'select', options: TCAT, half: 1}, {k: 'cost', label: 'المبلغ المتوقع (DH)', type: 'amount', req: 1, half: 1}, {k: 'text', label: 'ملاحظات', type: 'textarea'});
  if (P && P.key === 'tripId' && S().city.some(c => c.tripId === P.id)) f.push({k: 'cityId', label: 'المدينة', type: 'select', options: [['', '—']].concat(cityOpts(P.id))});
  return f;
};
C.edit = (c, P, kind, pos, preset) => {
  kind = c ? c.kind : kind; P = P || (c.tripId ? {key: 'tripId', id: c.tripId} : {key: 'boardId', id: c.boardId});
  if (kind === 'ref') { const n = A.get('note', c.noteId); return A.menu([{label: 'فتح فالمكتبة', fn: () => A.go('item/note/' + c.noteId)}].concat(n ? [{label: 'بدّل الفكرة', fn: () => A.edit('note', n)}] : [], [{label: 'حيدها من اللوحة', danger: 1, fn: () => A.delUndo(c)}]), null, n ? n.title : ''); }
  A.openForm({title: (c ? 'بدّل ' : 'زيد ') + kname(kind), data: c || preset || {}, fields: C.fields(kind, P),
    onSave: async v => {
      if (!v.title) v.title = ['youtube', 'link', 'instagram'].includes(kind) ? (v.url || '').replace(/^https?:\/\/(www\.)?/, '').slice(0, 50) : kname(kind);
      const sz = C.size[kind] || [240, 160];
      await A.save(Object.assign({}, c || Object.assign({id: A.uid('k'), type: 'card', [P.key]: P.id, kind, x: pos ? pos.x : 40, y: pos ? pos.y : 40, w: sz[0], h: sz[1]}, preset || {}), v));
    },
    onDelete: c ? () => A.delUndo(c) : null});
};
const VIEWS = {};
const view = P => VIEWS[P.key + P.id] = VIEWS[P.key + P.id] || {x: 0, y: 0, z: 1, fit: true};
C.nextPos = P => { const v = view(P), cv = $('cv');
  if (cv) { const L = C.cards(P); let x = Math.round(((cv.clientWidth / 2 - v.x) / v.z - 120) / 10) * 10, y = Math.round(((cv.clientHeight / 2 - v.y) / v.z - 80) / 10) * 10;
    for (let i = 0; i < 40 && L.some(c => x < c.x + c.w && x + 240 > c.x && y < c.y + c.h && y + 160 > c.y); i++) { x += 30; y += 30; }
    return {x, y}; } const n = C.cards(P).length; return {x: 40 + (n % 4) * 280, y: 40 + Math.floor(n / 4) * 260}; };
C.addRef = async (boardId, noteId) => { const P = {key: 'boardId', id: boardId}, p = C.nextPos(P); await A.save({id: A.uid('k'), type: 'card', boardId, kind: 'ref', noteId, x: p.x, y: p.y, w: 250, h: 190}); A.render(); };
C.body = (c, compact) => {
  if (c.kind === 'heading') return '<div class="kc-hd">' + esc(c.title || '') + '</div>';
  if (c.kind === 'ref') { const n = A.get('note', c.noteId); if (!n) return '<div class="kc-p mut">هاد الفكرة تحيدات من المكتبة.</div>';
    return '<div class="kc-h"><i style="background:var(--teal)"></i><span>' + label(A.NK, n.kind) + ' · من المكتبة</span></div><div class="kc-t">' + esc(n.title) + '</div>' + (n.image ? '<img class="kc-img" src="' + esc(n.image) + '" alt="" draggable="false">' : '') + (n.text ? '<p class="kc-p">' + esc(n.text.slice(0, 200)) + '</p>' : '') + (n.url ? A.linkPreview(n.url) : ''); }
  const city = c.cityId ? (A.get('city', c.cityId) || {}).name : '';
  const t = '<div class="kc-h"><i style="background:' + (KCOL[c.kind] || 'var(--mut)') + '"></i><span>' + kname(c.kind) + (city ? ' · ' + esc(city) : '') + '</span>' + (c.cost ? '<b class="num">' + fmt(c.cost) + '</b>' : '') + '</div><div class="kc-t">' + esc(c.title || '') + '</div>';
  const txt = c.text ? '<p class="kc-p">' + esc(compact ? c.text.slice(0, 220) : c.text).replace(/\n/g, '<br>') + '</p>' : '';
  const list = (c.items || []).length ? '<div class="kc-l">' + c.items.map((x, i) => '<label><input type="checkbox" data-kchk="' + esc(c.id) + ':' + i + '"' + (x.d ? ' checked' : '') + '><span>' + esc(x.t) + '</span></label>').join('') + '</div>' : '';
  switch (c.kind) {
    case 'image': return t + (c.image ? '<img class="kc-img" src="' + esc(c.image) + '" alt="" draggable="false">' : '') + txt;
    case 'youtube': case 'link': case 'instagram': return t + A.linkPreview(c.url) + txt;
    case 'place': return t + '<p class="kc-p mut">' + esc(c.address || '') + (c.date ? ' · ' + dShort(c.date) : '') + '</p>' + (mapUrl(c) ? '<a class="kc-a" href="' + esc(mapUrl(c)) + '" target="_blank" rel="noopener">◉ افتح فالخريطة</a>' : '') + txt;
    case 'day': return t + (c.date ? '<p class="kc-p mut">' + dLabel(c.date) + '</p>' : '') + list + txt;
    case 'stay': return t + '<p class="kc-p mut">' + esc(c.address || '') + (c.date ? '<br>' + dShort(c.date) + (c.date2 ? ' → ' + dShort(c.date2) : '') : '') + (c.ref ? '<br>حجز: ' + esc(c.ref) : '') + '</p>' + (A.safeUrl(c.url) ? '<a class="kc-a" href="' + esc(c.url) + '" target="_blank" rel="noopener">الرابط</a>' : '') + txt;
    case 'transport': return t + '<p class="kc-p mut">' + label(MODES, c.mode) + (c.from || c.to ? ': ' + esc(c.from || '…') + ' ← ' + esc(c.to || '…') : '') + (c.date ? '<br>' + dShort(c.date) + (c.time ? ' · ' + esc(c.time) : '') : '') + (c.ref ? '<br>حجز: ' + esc(c.ref) : '') + '</p>' + txt;
    case 'checklist': return t + list;
    case 'budget': return t + '<p class="kc-p mut">' + label(TCAT, c.tcat || 'other') + '</p>' + txt;
    default: return t + txt;
  }
};
C.addBar = (P, kinds) => '<div class="addk" role="toolbar" aria-label="زيد بطاقة">' + kinds.map(k => '<button data-kadd="' + P.key + ':' + esc(P.id) + ':' + k[0] + '"><i style="background:' + (KCOL[k[0]] || 'var(--mut)') + '"></i>' + k[2] + '</button>').join('') + (P.key === 'boardId' ? '<button data-kref="' + esc(P.id) + '"><i style="background:var(--teal)"></i>من المكتبة</button>' : '') + '</div>';
C.html = P => {
  const L = C.cards(P);
  A.after.push(() => C.init(P));
  return '<div class="cv" id="cv"><div class="world" id="world">' + L.map(c => '<div class="ccard k-' + c.kind + '" data-cid="' + esc(c.id) + '" style="left:' + (c.x || 0) + 'px;top:' + (c.y || 0) + 'px;width:' + (c.w || 240) + 'px;height:' + (c.h || 160) + 'px">' + C.body(c, true) + '<span class="rz" aria-hidden="true"></span></div>').join('') + '</div>' +
    '<div class="cvt"><button data-cvz="1.2" aria-label="كبّر">+</button><button data-cvz="0.83" aria-label="صغّر">−</button><button data-cvfit aria-label="شوف كلشي">⤢</button></div>' +
    (L.length ? '' : '<p class="cvhint">زيد بطاقات من الأزرار لفوق، ومن بعد جرّهم ورتبهم كيف بغيتي.</p>') + '</div>' +
    '<p class="note">جر الخلفية باش تتحرك · جوج صوابع ولا عجلة الفأرة للزوم · جر البطاقة باش تبدل بلاصتها · الزاوية باش تبدل الحجم · ورك على البطاقة باش تبدلها.</p>';
};
C.list = (P, order) => {
  const L = C.cards(P), ks = order.map(k => k[0]).concat(['ref']);
  const groups = ks.map(k => [k, L.filter(c => c.kind === k).sort((a, b) => (a.date || '') < (b.date || '') ? -1 : (a.date || '') > (b.date || '') ? 1 : a.createdAt - b.createdAt)]).filter(g => g[1].length);
  return groups.length ? groups.map(([k, G]) => '<h2>' + kname(k) + ' <span class="mut num">' + G.length + '</span></h2><div class="kgrid">' + G.map(c => '<div class="kc" data-kopen="' + esc(c.id) + '" tabindex="0">' + C.body(c) + '</div>').join('') + '</div>').join('') : A.empty('زيد بطاقات من الأزرار لفوق.');
};
C.init = P => {
  const cv = $('cv'), world = $('world'); if (!cv) return;
  const v = view(P);
  const apply = () => { world.style.transform = 'translate(' + v.x + 'px,' + v.y + 'px) scale(' + v.z + ')'; };
  const fit = () => {
    const L = C.cards(P); if (!L.length) { v.x = 20; v.y = 20; v.z = 1; return apply(); }
    const x0 = Math.min(...L.map(c => c.x)), y0 = Math.min(...L.map(c => c.y)), x1 = Math.max(...L.map(c => c.x + c.w)), y1 = Math.max(...L.map(c => c.y + c.h));
    const W = cv.clientWidth, H = cv.clientHeight; v.z = Math.max(.2, Math.min(1.1, Math.min((W - 40) / (x1 - x0), (H - 40) / (y1 - y0))));
    v.x = (W - (x1 - x0) * v.z) / 2 - x0 * v.z; v.y = (H - (y1 - y0) * v.z) / 2 - y0 * v.z; apply();
  };
  if (v.fit) { fit(); v.fit = false; } else apply();
  const zoomAt = (k, cx, cy) => { const nz = Math.max(.2, Math.min(3, v.z * k)); v.x = cx - (cx - v.x) * nz / v.z; v.y = cy - (cy - v.y) * nz / v.z; v.z = nz; apply(); };
  cv._fit = fit; cv._zoom = k => zoomAt(k, cv.clientWidth / 2, cv.clientHeight / 2);
  const Pt = new Map(); let mode = null, st = null, pinch = null;
  const rel = e => { const r = cv.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
  cv.addEventListener('pointerdown', e => {
    if (e.target.closest('.cvt, a, input')) return;
    cv.setPointerCapture(e.pointerId); Pt.set(e.pointerId, rel(e));
    if (Pt.size === 2) { const [a, b] = [...Pt.values()]; pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), z: v.z, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: v.x, vy: v.y}; mode = 'pinch'; if (st && st.el) st.el.classList.remove('active'); st = null; return; }
    const card = e.target.closest('.ccard'), p = rel(e);
    if (card) { const c = A.get('card', card.dataset.cid); mode = e.target.classList.contains('rz') ? 'resize' : 'drag'; st = {p, c, el: card, x: c.x, y: c.y, w: c.w, h: c.h, moved: false}; card.classList.add('active'); world.appendChild(card); }
    else { mode = 'pan'; st = {p, x: v.x, y: v.y}; cv.classList.add('panning'); }
  });
  cv.addEventListener('pointermove', e => {
    if (!Pt.has(e.pointerId)) return; Pt.set(e.pointerId, rel(e));
    if (mode === 'pinch' && Pt.size === 2) { const [a, b] = [...Pt.values()], d = Math.hypot(a.x - b.x, a.y - b.y), nz = Math.max(.2, Math.min(3, pinch.z * d / pinch.d)); v.z = nz; v.x = pinch.cx - (pinch.cx - pinch.vx) * nz / pinch.z; v.y = pinch.cy - (pinch.cy - pinch.vy) * nz / pinch.z; apply(); return; }
    if (!st) return;
    const p = rel(e), dx = p.x - st.p.x, dy = p.y - st.p.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) st.moved = true;
    if (mode === 'pan') { v.x = st.x + dx; v.y = st.y + dy; apply(); }
    if (mode === 'drag') { st.nx = Math.round((st.x + dx / v.z) / 10) * 10; st.ny = Math.round((st.y + dy / v.z) / 10) * 10; st.el.style.left = st.nx + 'px'; st.el.style.top = st.ny + 'px'; }
    if (mode === 'resize') { st.nw = Math.max(150, Math.round((st.w + dx / v.z) / 10) * 10); st.nh = Math.max(60, Math.round((st.h + dy / v.z) / 10) * 10); st.el.style.width = st.nw + 'px'; st.el.style.height = st.nh + 'px'; }
  });
  const up = async e => {
    if (!Pt.has(e.pointerId)) return; Pt.delete(e.pointerId); cv.classList.remove('panning');
    if (mode === 'pinch') { if (Pt.size < 2) { mode = null; pinch = null; } return; }
    const s = st; st = null; const m = mode; mode = null;
    if (!s || !s.c) return;
    s.el.classList.remove('active');
    if (!s.moved) { if (!e.target.closest('input,a')) C.edit(s.c, P); return; }
    const old = s.c;
    if (m === 'drag' && s.nx != null) await A.save(Object.assign({}, old, {x: s.nx, y: s.ny}));
    if (m === 'resize' && s.nw != null) await A.save(Object.assign({}, old, {w: s.nw, h: s.nh}));
    A.toast(m === 'drag' ? 'تحركات' : 'تبدل الحجم', async () => { await A.save(old); });
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = rel(e); zoomAt(e.deltaY < 0 ? 1.1 : .9, p.x, p.y); }, {passive: false});
};

// ================= trips =================
const tripTx = id => A.relTx('trip:' + id).filter(t => t.kind === 'out');
A.tripSpent = id => tripTx(id).reduce((a, t) => a + t.amount, 0);
const nights = t => t.start && t.end ? Math.max(0, Math.round((A.toDate(t.end) - A.toDate(t.start)) / 864e5)) : 0;
const catOfTx = t => t.tcat || (t.cat === A.catId('out', 'food') ? 'food' : 'other');
const cardCat = c => c.kind === 'transport' ? (c.mode === 'plane' ? 'flight' : 'transport') : c.kind === 'stay' ? 'stay' : c.kind === 'place' ? 'activities' : c.kind === 'budget' ? (c.tcat || 'other') : 'other';
const toDH = (t, amt, cur) => !cur || cur === 'MAD' ? amt : amt * (+t.rate || 0);
function planned(t) {
  const by = {};
  S().card.filter(c => c.tripId === t.id && +c.cost).forEach(c => { const k = cardCat(c); by[k] = (by[k] || 0) + +c.cost; });
  (t.plan || []).forEach(p => { by[p.cat] = (by[p.cat] || 0) + toDH(t, +p.amount || 0, p.cur); });
  return by;
}
async function syncCities(t) {
  const have = S().city.filter(c => c.tripId === t.id), names = (t.cities || '').split(/[,،]/).map(x => x.trim()).filter(Boolean);
  let i = have.length;
  for (const n of names) if (!have.some(c => c.name === n)) await A.save({id: A.uid('ci'), type: 'city', tripId: t.id, name: n, country: t.country || '', ord: i++});
}
A.migrateCities = async () => { for (const t of S().trip) if (t.cities) await syncCities(t); };
A.collection({type: 'trip', single: 'سفر', nav: 'travel', navLabel: 'السفر', statuses: TS, views: ['list', 'board'],
  defaults: () => ({status: 'idea', cur: 'MAD'}),
  fields: [{k: 'title', label: 'سمية السفر', req: 1, max: 100, ph: 'مثلا: صيف فإسطنبول'}, {k: 'country', label: 'البلاد', max: 60, half: 1}, {k: 'cities', label: 'المدن (مفصولين بفاصلة)', max: 140, half: 1, hint: 'كل مدينة كتولي عندها صفحة ديالها'},
    {k: 'start', label: 'من', type: 'date', half: 1}, {k: 'end', label: 'حتى', type: 'date', half: 1},
    {k: 'budget', label: 'الميزانية الكاملة (DH)', type: 'amount', half: 1}, {k: 'status', label: 'الحالة', type: 'select', options: TS, half: 1},
    {k: 'cur', label: 'عملة البلاد', type: 'select', options: CURS.map(c => [c, c]), half: 1}, {k: 'rate', label: '1 من هاد العملة = شحال ديال الدرهم', type: 'number', half: 1},
    {k: 'cover', label: 'صورة الغلاف', type: 'image'}, {k: 'notes', label: 'ملاحظات', type: 'textarea'}, {k: 'rel', label: 'مرتبط بهدف', type: 'rel', types: ['lgoal']}],
  afterSave: async t => syncCities(t),
  filters: TS.map(s => [s[0], s[1], t => t.status === s[0]]),
  search: t => t.title + ' ' + (t.country || '') + ' ' + (t.cities || '') + ' ' + (t.notes || ''),
  sort: (a, b) => (a.start || '9999') < (b.start || '9999') ? -1 : 1,
  card: t => { const sp = A.tripSpent(t.id); return {title: t.title, img: t.cover, right: label(TS, t.status), sub: esc([t.country, t.cities].filter(Boolean).join(' · ')), meta: t.start ? dShort(t.start) + (t.end ? ' – ' + dShort(t.end) : '') : 'بلا تاريخ', meta2: t.budget ? fmt(sp) + ' / ' + fmt(t.budget) : (sp ? fmt(sp) : ''), progress: t.budget ? sp / t.budget * 100 : null, progressCls: t.budget && sp > t.budget ? 'bad' : 'ok'}; },
  children: t => S().card.filter(c => c.tripId === t.id).concat(S().city.filter(c => c.tripId === t.id)),
  emptyText: 'زيد أول سفر، حتى إلا كان غير فكرة.'});
A.collection({type: 'city', single: 'مدينة', fem: 1, nav: 'travel', navLabel: 'السفر', detail: 1,
  crumb: c => 'trip/' + c.tripId, crumbLabel: c => esc((A.get('trip', c.tripId) || {}).title || 'السفر'),
  fields: [{k: 'name', label: 'المدينة', req: 1, max: 60}, {k: 'country', label: 'البلاد', max: 60}, {k: 'arrive', label: 'الوصول', type: 'date', half: 1}, {k: 'leave', label: 'الخروج', type: 'date', half: 1}, {k: 'notes', label: 'ملاحظات', type: 'textarea'}],
  search: c => c.name + ' ' + (c.country || ''),
  card: c => { const sp = S().tx.filter(t => t.city === c.id).reduce((a, t) => a + t.amount, 0), K = S().card.filter(k => k.cityId === c.id).length, V = A.related('city', c.id, 'video').length; return {title: c.name, sub: esc(c.country || ''), meta: K + ' بطاقة · ' + V + ' أفكار محتوى', meta2: sp ? fmt(sp) : ''}; },
  detail: c => {
    const t = A.get('trip', c.tripId), K = S().card.filter(k => k.cityId === c.id), links = K.filter(k => ['link', 'youtube', 'instagram'].includes(k.kind)), other = K.filter(k => !links.includes(k));
    const tx = S().tx.filter(x => x.city === c.id), V = A.related('city', c.id, 'video'), q = esc(c.tripId) + ':' + esc(c.id);
    return A.fieldsHtml([['البلاد', esc(c.country || (t && t.country) || '')], ['التواريخ', c.arrive ? dShort(c.arrive) + (c.leave ? ' → ' + dShort(c.leave) : '') : ''], ['السفر', t ? '<a href="#trip/' + esc(t.id) + '">' + esc(t.title) + '</a>' : ''], ['الخريطة', '<a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.name + ' ' + (c.country || '')) + '" target="_blank" rel="noopener">◉ افتح ' + esc(c.name) + ' فالخريطة</a>']]) + A.textBlock(c.notes) +
      '<h2 class="spread"><span>روابط البحث <span class="mut num">' + links.length + '</span></span><span><button class="btn sm" data-kaddc="' + q + ':youtube">+ يوتيوب</button> <button class="btn sm" data-kaddc="' + q + ':instagram">+ إنستغرام</button> <button class="btn sm" data-kaddc="' + q + ':link">+ رابط</button></span></h2>' +
      (links.length ? '<div class="kgrid">' + links.map(k => '<div class="kc" data-kopen="' + esc(k.id) + '">' + C.body(k) + '</div>').join('') + '</div>' : '<p class="note">لصق هنا فيديوهات وبوستات على هاد المدينة.</p>') +
      A.relSection('أفكار محتوى', V, '<button class="btn sm" data-cnew="video" data-preset=\'' + esc(JSON.stringify({rel: 'city:' + c.id, status: 'idea'})) + '\'>+ فكرة فيديو</button>') +
      '<h2 class="spread"><span>البلايص والبرنامج <span class="mut num">' + other.length + '</span></span><span><button class="btn sm" data-kaddc="' + q + ':place">+ بلاصة</button> <button class="btn sm" data-kaddc="' + q + ':note">+ ملاحظة</button></span></h2>' +
      (other.length ? '<div class="kgrid">' + other.map(k => '<div class="kc" data-kopen="' + esc(k.id) + '">' + C.body(k) + '</div>').join('') + '</div>' : '') +
      '<h2 class="spread"><span>المصاريف فهاد المدينة <span class="mut num">' + fmt(A.sums(tx).out) + '</span></span><button class="btn sm pri" data-addtrip="' + q + '">+ مصروف</button></h2>' + (tx.length ? A.groupedTx(tx) : '');
  }});

A.page('travel', {title: 'السفر', render() {
  const T = S().trip, next = T.filter(t => t.start >= today() && t.status !== 'done').sort((a, b) => a.start < b.start ? -1 : 1)[0];
  const spentAll = T.reduce((a, t) => a + A.tripSpent(t.id), 0);
  $('view').innerHTML = A.head('السفر', '<button class="btn pri sm" data-cnew="trip">+ سفر جديد</button>') +
    (next ? '<button class="card hero-trip" data-open="trip:' + esc(next.id) + '"' + (next.cover ? ' style="background-image:linear-gradient(0deg,rgb(0 16 24/.94),rgb(0 16 24/.35)),url(' + esc(next.cover) + ')"' : '') + '><span class="mut sm">السفر الجاي</span><b>' + esc(next.title) + '</b><span class="sm">' + dLabel(next.start) + ' · باقي ' + Math.round((A.toDate(next.start) - A.toDate(today())) / 864e5) + ' يوم</span></button>' : '') +
    '<div class="grid3"><div class="card kpi"><span class="l">أسفار</span><b class="num">' + T.length + '</b></div><div class="card kpi"><span class="l">مدن</span><b class="num">' + S().city.length + '</b></div><div class="card kpi"><span class="l">تصرف فالسفر</span><b class="num out">' + fmt(spentAll) + '</b></div></div>' +
    A.listView(A.coll.trip);
}});

const TP = {};
const tv = id => TP[id] = TP[id] || {tab: 'plan'};
A.page('trip', {nav: 'travel', render(id) {
  const t = A.get('trip', id);
  if (!t) { $('view').innerHTML = A.empty('هاد السفر ما بقاش.') + '<div class="bar-actions"><button class="btn" data-go="travel">رجع للسفر</button></div>'; return; }
  const v = tv(id), P = {key: 'tripId', id}, sp = A.tripSpent(id), pl = Object.values(planned(t)).reduce((a, b) => a + b, 0), si = TS.findIndex(x => x[0] === t.status), cities = S().city.filter(c => c.tripId === id);
  const left = t.start ? Math.round((A.toDate(t.start) - A.toDate(today())) / 864e5) : null;
  let h = '<div class="crumb"><a href="#travel">→ السفر</a></div>' + (t.cover ? '<div class="cover" style="background-image:url(' + esc(t.cover) + ')"></div>' : '') +
    '<div class="phead"><h1 class="inl" contenteditable="true" spellcheck="false" data-inl="trip:' + esc(id) + ':title">' + esc(t.title) + '</h1><div class="pacts"><button class="btn sm" data-edit="trip:' + esc(id) + '">بدّل</button></div></div>' +
    '<p class="mut" style="margin:-4px 0 10px">' + esc(t.country || '') + (cities.length ? ' · ' + cities.map(c => '<a href="#item/city/' + esc(c.id) + '">' + esc(c.name) + '</a>').join('، ') : '') + (t.start ? ' · ' + dShort(t.start) + (t.end ? ' – ' + dShort(t.end) + ' (' + nights(t) + ' ليالي)' : '') : '') + (left != null && left > 0 && t.status !== 'done' ? ' · <span class="in">باقي ' + left + ' يوم</span>' : '') + '</p>' +
    '<div class="stepper">' + TS.map(([s, l], i) => '<button data-tstat="' + esc(id) + ':' + s + '" class="' + (si >= i ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
    '<div class="grid3"><div class="card kpi"><span class="l">الميزانية</span><b class="num">' + fmt(t.budget || 0) + '</b></div><div class="card kpi"><span class="l">المخطط</span><b class="num">' + fmt(pl) + '</b></div><div class="card kpi"><span class="l">تصرف فعلا</span><b class="num out">' + fmt(sp) + '</b></div></div>' +
    (t.budget ? A.meter(sp / t.budget * 100, sp > t.budget ? 'bad' : 'ok') : '') +
    '<div class="bar-actions"><button class="btn sm pri" data-addtrip="' + esc(id) + ':">+ مصروف ديال السفر</button><button class="btn sm" data-cnew="task" data-preset=\'' + esc(JSON.stringify({rel: 'trip:' + id})) + '\'>+ مهمة</button><button class="btn sm" data-cnew="video" data-preset=\'' + esc(JSON.stringify({rel: 'trip:' + id, status: 'idea'})) + '\'>+ فكرة محتوى</button><button class="btn sm" data-cnew="journal" data-preset=\'' + esc(JSON.stringify({rel: 'trip:' + id})) + '\'>+ جورنال</button></div>' +
    '<div class="seg" style="margin-top:14px">' + [['plan', 'الخطة'], ['canvas', 'اللوحة الحرة'], ['cities', 'المدن'], ['budget', 'الميزانية']].map(x => '<button data-ttab="' + esc(id) + ':' + x[0] + '" aria-pressed="' + (v.tab === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
  if (v.tab === 'plan' || v.tab === 'canvas') h += C.addBar(P, KINDS);
  if (v.tab === 'plan') {
    h += C.list(P, KINDS);
    const T = A.related('trip', id, 'task'), Vd = A.related('trip', id, 'video');
    if (T.length) h += A.relSection('المهام قبل السفر', T);
    if (Vd.length) h += A.relSection('أفكار المحتوى', Vd);
    if (t.notes) h += '<h2>ملاحظات</h2>' + A.textBlock(t.notes);
  } else if (v.tab === 'canvas') h += C.html(P);
  else if (v.tab === 'cities') {
    h += '<div class="bar-actions"><button class="btn sm pri" data-cnew="city" data-preset=\'' + esc(JSON.stringify({tripId: id, country: t.country || ''})) + '\'>+ مدينة</button></div>' +
      (cities.length ? '<div class="cards">' + cities.map(A.cardHtml).join('') + '</div>' : A.empty('زيد المدن اللي غادي تزور. كل مدينة كتجمع روابط البحث، البلايص، أفكار المحتوى والمصاريف ديالها.'));
  } else h += budgetHtml(t);
  $('view').innerHTML = h;
}});
function budgetHtml(t) {
  const P = planned(t), tx = tripTx(t.id), act = {}, byCity = {}, byDay = {}, rate = +t.rate || 0, cur = t.cur && t.cur !== 'MAD' ? t.cur : '';
  tx.forEach(x => { const k = catOfTx(x); act[k] = (act[k] || 0) + x.amount; const c = x.city || ''; byCity[c] = (byCity[c] || 0) + x.amount; byDay[x.date] = (byDay[x.date] || 0) + x.amount; });
  const rows = TCAT.filter(([k]) => P[k] || act[k]), totP = Object.values(P).reduce((a, b) => a + b, 0), totA = tx.reduce((a, x) => a + x.amount, 0);
  const inCur = v => cur && rate ? ' <small class="mut">≈ ' + Math.round(v / rate).toLocaleString('fr-FR') + ' ' + cur + '</small>' : '';
  const countries = {}; Object.entries(byCity).forEach(([c, v]) => { const ci = A.get('city', c), k = (ci && ci.country) || t.country || 'بلا بلاد'; countries[k] = (countries[k] || 0) + v; });
  const days = Object.keys(byDay).sort(), mx = Math.max(1, ...Object.values(byDay));
  return (cur ? '<p class="note">العملة: ' + cur + (rate ? ' · 1 ' + cur + ' = ' + rate + ' DH' : ' · بدّل السفر وحط سعر الصرف باش نحسبو بالعملتين') + '</p>' : '') +
    '<h2 class="spread"><span>المخطط مقابل الفعلي</span><button class="btn sm" data-tplan="' + esc(t.id) + '">+ سطر فالميزانية</button></h2>' +
    (rows.length ? '<div class="tbl"><table><thead><tr><th>النوع</th><th>المخطط</th><th>الفعلي</th><th>الفرق</th></tr></thead><tbody>' + rows.map(([k, l]) => { const p = P[k] || 0, a = act[k] || 0; return '<tr><td>' + l + '</td><td class="num">' + fmt(p) + '</td><td class="num">' + fmt(a) + inCur(a) + '</td><td class="num ' + (a > p ? 'out' : 'in') + '">' + fmt(p - a, true) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td>المجموع</td><td class="num">' + fmt(totP) + '</td><td class="num">' + fmt(totA) + inCur(totA) + '</td><td class="num ' + (totA > totP ? 'out' : 'in') + '">' + fmt(totP - totA, true) + '</td></tr></tbody></table></div>' : A.empty('زيد سطور فالميزانية (طيارة، سكن، فيزا…) ولا سجل مصاريف السفر باش تقارن.')) +
    ((t.plan || []).length ? A.sec('tplan-' + t.id, 'سطور الميزانية المخططة', t.plan.map((p, i) => '<button class="row" data-tplanedit="' + esc(t.id) + ':' + i + '"><span class="t"><span>' + label(TCAT, p.cat) + (p.note ? ' · ' + esc(p.note) : '') + '</span><small>' + esc((A.get('city', p.city) || {}).name || '') + '</small></span><span class="num">' + (p.cur && p.cur !== 'MAD' ? (+p.amount).toLocaleString('fr-FR') + ' ' + esc(p.cur) + ' · ' : '') + fmt(toDH(t, +p.amount || 0, p.cur)) + '</span></button>').join(''), false) : '') +
    (Object.keys(byCity).length ? '<h2>حسب المدينة</h2>' + Object.entries(byCity).sort((a, b) => b[1] - a[1]).map(([c, v]) => '<div class="cat"><span>' + esc(c ? (A.get('city', c) || {}).name || '—' : 'بلا مدينة') + '</span><span class="num">' + fmt(v) + '</span>' + A.meter(v / totA * 100, '') + '</div>').join('') : '') +
    (Object.keys(countries).length > 1 ? '<h2>حسب البلاد</h2>' + Object.entries(countries).map(([c, v]) => '<div class="cat"><span>' + esc(c) + '</span><span class="num">' + fmt(v) + '</span>' + A.meter(v / totA * 100, '') + '</div>').join('') : '') +
    (days.length ? '<h2>المصاريف اليومية</h2><div class="sbars tall">' + days.map(d => '<span data-tip="' + dShort(d) + ': ' + fmt(byDay[d]) + '" style="height:' + Math.max(4, byDay[d] / mx * 100) + 'px" class="on c"></span>').join('') + '</div>' : '') +
    '<h2>الحركات</h2>' + (tx.length ? A.groupedTx(tx) : '<p class="note">المصاريف اللي كتسجل هنا كتبان فالمالية وكتحسب مرة وحدة.</p>');
}
function editPlan(t, i) {
  const p = i != null ? t.plan[i] : {cur: 'MAD'};
  A.openForm({title: i != null ? 'بدّل السطر' : 'سطر فالميزانية', data: p,
    fields: [{k: 'cat', label: 'النوع', type: 'select', options: TCAT, half: 1}, {k: 'city', label: 'المدينة', type: 'select', options: [['', '—']].concat(cityOpts(t.id)), half: 1},
      {k: 'amount', label: 'المبلغ', type: 'amount', req: 1, half: 1}, {k: 'cur', label: 'العملة', type: 'select', options: ['MAD'].concat(t.cur && t.cur !== 'MAD' ? [t.cur] : []).map(c => [c, c]), half: 1}, {k: 'note', label: 'ملاحظة', max: 80}],
    onSave: async v => { const plan = (t.plan || []).slice(); if (i != null) plan[i] = v; else plan.push(v); await A.save(Object.assign({}, t, {plan})); },
    onDelete: i != null ? async () => { const plan = t.plan.slice(); plan.splice(i, 1); await A.save(Object.assign({}, t, {plan})); } : null});
}

// ================= Ideas boards =================
const BV = {};
A.page('board', {nav: 'ideas', render(id) {
  const b = A.get('board', id);
  if (!b) { $('view').innerHTML = A.empty('هاد اللوحة ما بقاتش.') + '<div class="bar-actions"><button class="btn" data-go="ideas">رجع</button></div>'; return; }
  const v = BV[id] = BV[id] || {tab: 'canvas'}, P = {key: 'boardId', id};
  $('view').innerHTML = '<div class="crumb"><a href="#ideas">→ الأفكار والمكتبة</a></div>' +
    '<div class="phead"><h1 class="inl" contenteditable="true" spellcheck="false" data-inl="board:' + esc(id) + ':title">' + esc(b.title) + '</h1><div class="pacts"><button class="btn sm" data-edit="board:' + esc(id) + '">بدّل</button></div></div>' +
    (b.desc || b.rel ? '<p class="mut" style="margin:-4px 0 8px">' + esc(b.desc || '') + (b.rel ? ' · ' + A.relLink(b.rel) : '') + '</p>' : '') +
    C.addBar(P, BKINDS) + '<div class="seg"><button data-btab="' + esc(id) + ':canvas" aria-pressed="' + (v.tab === 'canvas') + '">اللوحة الحرة</button><button data-btab="' + esc(id) + ':list" aria-pressed="' + (v.tab === 'list') + '">منظمة</button></div>' +
    (v.tab === 'canvas' ? C.html(P) : C.list(P, BKINDS));
}});
function pickNote(boardId) {
  const N = S().note.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 40), on = new Set(S().card.filter(c => c.boardId === boardId).map(c => c.noteId));
  if (!N.length) return A.toast('المكتبة خاوية');
  A.menu(N.map(n => ({label: (on.has(n.id) ? '✓ ' : '') + n.title, fn: () => on.has(n.id) ? A.toast('ديجا فاللوحة') : C.addRef(boardId, n.id)})), null, 'زيد من المكتبة');
}

// ================= events =================
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-kadd],[data-kaddc],[data-kopen],[data-ttab],[data-btab],[data-tstat],[data-cvz],[data-cvfit],[data-kref],[data-addtrip],[data-tplan],[data-tplanedit]'); if (!b) return;
  if (e.target.closest('a') || e.target.matches('input')) return;
  const d = b.dataset;
  if (d.kadd) { const [key, id, kind] = d.kadd.split(':'), P = {key, id}; C.edit(null, P, kind, C.nextPos(P)); }
  else if (d.kaddc) { const [tid, cid, kind] = d.kaddc.split(':'), P = {key: 'tripId', id: tid}; C.edit(null, P, kind, C.nextPos(P), {cityId: cid}); }
  else if (d.kopen) C.edit(A.get('card', d.kopen));
  else if (d.kref) pickNote(d.kref);
  else if (d.ttab) { const [id, tab] = d.ttab.split(':'); tv(id).tab = tab; if (tab === 'canvas') view({key: 'tripId', id}).fit = true; A.render(); }
  else if (d.btab) { const [id, tab] = d.btab.split(':'); BV[id].tab = tab; if (tab === 'canvas') view({key: 'boardId', id}).fit = true; A.render(); }
  else if (d.tstat) { const [id, s] = d.tstat.split(':'); A.setStatus(A.get('trip', id), s); }
  else if (d.cvz) { const cv = $('cv'); if (cv && cv._zoom) cv._zoom(+d.cvz); }
  else if ('cvfit' in d) { const cv = $('cv'); if (cv && cv._fit) cv._fit(); }
  else if (d.addtrip) { const [tid, cid] = d.addtrip.split(':'); A.openTx('out', null, {rel: 'trip:' + tid, city: cid || ''}); }
  else if (d.tplan) editPlan(A.get('trip', d.tplan));
  else if (d.tplanedit) { const [tid, i] = d.tplanedit.split(':'); editPlan(A.get('trip', tid), +i); }
});
document.addEventListener('change', async e => {
  const k = e.target.dataset && e.target.dataset.kchk; if (!k) return;
  const [id, i] = k.split(':'), c = A.get('card', id); if (!c) return;
  await A.save(Object.assign({}, c, {items: c.items.map((x, j) => j === +i ? {t: x.t, d: e.target.checked} : x)}));
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.kopen) C.edit(A.get('card', e.target.dataset.kopen)); });
})();
