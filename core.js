// ABRIDINO core: helpers, data, navigation, sheets, forms, toast. Every module file registers pages on A.
window.A = (() => {
'use strict';
const A = {};
const MON = A.MON = ['يناير','فبراير','مارس','أبريل','ماي','يونيو','يوليوز','غشت','شتنبر','أكتوبر','نونبر','دجنبر'];
const DAYS = A.DAYS = ['الحد','الثنين','الثلاثا','لاربع','الخميس','الجمعة','السبت'];
const $ = A.$ = id => document.getElementById(id);
const pad = A.pad = n => String(n).padStart(2, '0');
const iso = A.iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
A.today = () => iso(new Date());
A.curYM = () => A.today().slice(0, 7);
const esc = A.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
A.fmt = (n, sign) => { const v = Math.round(Math.abs(n) * 100) / 100; const s = v.toLocaleString('fr-FR', {maximumFractionDigits: 2}).replace(/ | /g, ' '); return (sign ? (n > 0 ? '+' : n < 0 ? '−' : '') : (n < 0 ? '−' : '')) + s + ' DH'; };
A.parseAmt = v => parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.'));
A.daysIn = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
A.nextM = m => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) + 1; if (mo > 12) { mo = 1; y++; } return y + '-' + pad(mo); };
A.prevM = m => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1; if (mo < 1) { mo = 12; y--; } return y + '-' + pad(mo); };
A.mLabel = m => MON[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
A.toDate = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
A.dLabel = d => { const x = A.toDate(d); return DAYS[x.getDay()] + ' ' + x.getDate() + ' ' + MON[x.getMonth()]; };
A.dShort = d => { const x = A.toDate(d); return x.getDate() + ' ' + MON[x.getMonth()]; };
A.addDays = (d, n) => { const x = A.toDate(d); x.setDate(x.getDate() + n); return iso(x); };
A.weekStart = d => { const x = A.toDate(d), w = (x.getDay() + 6) % 7; x.setDate(x.getDate() - w); return iso(x); }; // Monday
A.uid = p => Store.uid(p);
A.lines = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
A.safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
A.ytId = u => { const m = String(u || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/); return m ? m[1] : ''; };

// ---------- data ----------
A.TYPES = ['tx','cat','recurring','debt','goal','saving','task','lgoal','project','journal','note','board','trip','city','card','video','client','job','service','learn','session','review'];
A.S = {meta: {}};
A.load = async () => {
  const S = {meta: {}}; A.TYPES.forEach(t => S[t] = []);
  (await Store.all()).forEach(r => { if (r.type === 'meta') S.meta[r.key] = r.value; else if (S[r.type]) S[r.type].push(r); });
  S.cat.sort((a, b) => (a.order || 0) - (b.order || 0));
  A.S = S;
};
A.save = async rec => { await Store.put(rec); const L = A.S[rec.type], i = L.findIndex(x => x.id === rec.id); i < 0 ? L.push(rec) : L[i] = rec; return rec; };
A.remove = async rec => { await Store.del(rec.id); A.S[rec.type] = A.S[rec.type].filter(x => x.id !== rec.id); };
A.setMeta = async (key, value) => { await Store.put({id: 'meta:' + key, type: 'meta', key, value}); A.S.meta[key] = value; };
A.get = (type, id) => (A.S[type] || []).find(x => x.id === id);

// ---------- links between modules: rel = "type:id" ----------
A.REL = {lgoal: 'هدف', project: 'مشروع', trip: 'سفر', city: 'مدينة', video: 'فيديو', job: 'خدمة', client: 'كليان', learn: 'تعلم', task: 'مهمة', board: 'لوحة'};
A.relRec = rel => { if (!rel) return null; const i = rel.indexOf(':'); return A.get(rel.slice(0, i), rel.slice(i + 1)); };
A.relLabel = rel => { const r = A.relRec(rel); return r ? A.REL[r.type] + ': ' + (r.title || r.name || '') : ''; };
A.relOptions = (types, skip) => [['', '— بلا ربط —']].concat(...types.map(t => (A.S[t] || []).filter(r => r.id !== skip && !r.archived).map(r => [t + ':' + r.id, A.REL[t] + ': ' + (r.title || r.name || '')])));
A.related = (type, id, onlyType) => A.TYPES.flatMap(t => onlyType && t !== onlyType ? [] : A.S[t].filter(r => r.rel === type + ':' + id));
A.routeOf = r => ({trip: 'trip/', board: 'board/', city: 'item/city/', lgoal: 'item/lgoal/', project: 'item/project/', video: 'item/video/', job: 'item/job/', client: 'item/client/', learn: 'item/learn/', note: 'item/note/', journal: 'item/journal/'}[r.type] || '') + r.id;

// ---------- navigation ----------
const I = A.ICONS = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  finance: '<rect x="2" y="6" width="20" height="13" rx="3"/><path d="M2 10h20M16 15h2"/>',
  tasks: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
  goals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  journal: '<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 9h8M8 13h6"/>',
  ideas: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
  travel: '<path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  content: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>',
  work: '<rect x="2" y="7" width="20" height="13" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20"/>',
  learning: '<path d="M2 8l10-5 10 5-10 5z"/><path d="M6 10v5c3 2 9 2 12 0v-5"/>',
  analytics: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  review: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M8 14l2 2 4-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'
};
A.icon = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (I[k] || '') + '</svg>';
A.NAV = [['today','اليوم'],['finance','المالية'],['tasks','المهام'],['goals','الأهداف والمشاريع'],['journal','الجورنال'],['ideas','الأفكار والمكتبة'],['travel','السفر'],
  ['content','المحتوى'],['work','الخدمة والكليان'],['learning','التعلم'],['analytics','التحليلات'],['review','مراجعة الأسبوع'],['settings','الإعدادات والبيانات']];
A.TABS = ['today', 'tasks', 'finance', 'travel'];
A.pages = {};
A.page = (name, def) => { A.pages[name] = def; };
A.after = [];
let cur = {name: 'today', arg: ''};
A.current = () => cur;
A.go = h => { if (location.hash.slice(1) === h) A.render(); else location.hash = h; };
A.render = () => {
  const p = A.pages[cur.name] || A.pages.today;
  A.after = []; if (A.hideTip) A.hideTip(); if (A.closeMenu) A.closeMenu();
  const html = p.render(cur.arg);
  if (typeof html === 'string') $('view').innerHTML = html;
  const navKey = p.nav || cur.name;
  document.querySelectorAll('[data-nav]').forEach(b => b.setAttribute('aria-current', b.dataset.nav === navKey || (b.dataset.nav === 'more' && !A.TABS.includes(navKey)) ? 'page' : 'false'));
  document.title = (p.title ? p.title + ' · ' : '') + 'ABRIDINO';
  requestAnimationFrame(() => A.after.forEach(f => { try { f(); } catch (e) { console.error(e); } }));
};
A.route = () => {
  const h = decodeURIComponent(location.hash.slice(1)), i = h.indexOf('/');
  const name = i < 0 ? h : h.slice(0, i), arg = i < 0 ? '' : h.slice(i + 1);
  const changed = name !== cur.name || arg !== cur.arg;
  cur = {name: A.pages[name] ? name : 'today', arg};
  closeSheet(); A.render(); if (changed) scrollTo(0, 0);
};
window.addEventListener('resize', () => A.after.forEach(f => { try { f(); } catch (e) {} }));

// ---------- sheet ----------
const sheet = () => $('sheet'), panel = () => $('panel');
A.openSheet = html => { panel().onclick = null; panel().onsubmit = null; panel().onchange = null; panel().oninput = null; panel().innerHTML = html; sheet().classList.add('open'); panel().scrollTop = 0; };
const closeSheet = A.closeSheet = () => { const s = sheet(); if (s) { s.classList.remove('open'); panel().innerHTML = ''; } };

// More menu
A.openMore = () => {
  A.openSheet('<h3>كل الأقسام</h3><div class="moregrid">' + A.NAV.map(([k, l]) => '<a href="#' + k + '" class="mg">' + A.icon(k) + '<span>' + l + '</span></a>').join('') + '</div>');
};

// ---------- image helper (resizes so the phone storage is not wasted) ----------
A.readImage = (file, max = 1280) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => { const img = new Image(); img.onload = () => {
    const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    res(c.toDataURL('image/jpeg', .8)); }; img.onerror = rej; img.src = fr.result; };
  fr.onerror = rej; fr.readAsDataURL(file);
});

// ---------- generic form ----------
// field: {k,label,type,req,max,ph,options,def,hint}
// types: text textarea date time amount number percent select check tags url image images checklist rel
A.openForm = ({title, fields, data = {}, onSave, onDelete, extra = []}) => {
  const st = {img: {}, list: {}};
  const val = f => data[f.k] != null ? data[f.k] : (f.def != null ? (typeof f.def === 'function' ? f.def() : f.def) : '');
  const listHtml = k => (st.list[k] || []).map((it, i) => '<div class="cl"><input type="checkbox" data-cli="' + k + ':' + i + '"' + (it.d ? ' checked' : '') + '><input class="cl-t" data-clt="' + k + ':' + i + '" value="' + esc(it.t) + '" placeholder="عنصر"><button type="button" class="x" data-clx="' + k + ':' + i + '" aria-label="حيد">×</button></div>').join('');
  const imgHtml = k => { const v = st.img[k]; const L = Array.isArray(v) ? v : v ? [v] : []; return L.map((s, i) => '<span class="thumb"><img src="' + esc(s) + '" alt=""><button type="button" class="x" data-imx="' + k + ':' + i + '" aria-label="حيد">×</button></span>').join(''); };
  const fh = f => {
    const v = val(f), lab = '<span>' + f.label + (f.req ? ' *' : '') + '</span>', hint = f.hint ? '<small class="hint">' + f.hint + '</small>' : '';
    const opts = typeof f.options === 'function' ? f.options(data) : f.options;
    switch (f.type) {
      case 'select': case 'rel': {
        const o = f.type === 'rel' ? A.relOptions(f.types, data.id) : opts;
        return '<label class="fld">' + lab + '<select id="g-' + f.k + '">' + o.map(x => '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(v) ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>' + hint + '</label>';
      }
      case 'rich': return '<div class="fld">' + lab + '<div class="rtb" role="toolbar">' + [['bold', '<b>B</b>'], ['italic', '<i>I</i>'], ['h', 'عنوان'], ['ul', '• لائحة'], ['ol', '1. لائحة'], ['q', '❝'], ['mark', 'تسطير']].map(x => '<button type="button" data-rt="' + x[0] + '" data-for="g-' + f.k + '">' + x[1] + '</button>').join('') + '</div><div class="rte" contenteditable="true" id="g-' + f.k + '" data-ph="' + esc(f.ph || 'كتب…') + '">' + A.sanitize(v) + '</div>' + hint + '</div>';
      case 'check': return '<label class="fld chk"><input type="checkbox" id="g-' + f.k + '"' + (v ? ' checked' : '') + '><span>' + f.label + '</span></label>';
      case 'textarea': return '<label class="fld">' + lab + '<textarea id="g-' + f.k + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (f.rows ? ' rows="' + f.rows + '"' : '') + '>' + esc(v) + '</textarea>' + hint + '</label>';
      case 'checklist': st.list[f.k] = (Array.isArray(v) ? v : []).map(x => ({t: x.t, d: !!x.d})); return '<div class="fld">' + lab + '<div id="g-' + f.k + '">' + listHtml(f.k) + '</div><button type="button" class="btn sm" data-cla="' + f.k + '">+ زيد عنصر</button>' + hint + '</div>';
      case 'image': case 'images': st.img[f.k] = v || (f.type === 'images' ? [] : ''); return '<div class="fld">' + lab + '<div class="thumbs" id="g-' + f.k + '">' + imgHtml(f.k) + '</div><label class="btn sm filebtn">' + (f.type === 'images' ? '+ زيد صور' : 'ختار صورة') + '<input type="file" accept="image/*" data-imk="' + f.k + '"' + (f.type === 'images' ? ' multiple' : '') + ' hidden></label>' + hint + '</div>';
      case 'tags': return '<label class="fld">' + lab + '<input id="g-' + f.k + '" value="' + esc((v || []).join('، ')) + '" placeholder="' + esc(f.ph || 'مفصولين بفاصلة') + '">' + hint + '</label>';
      default: {
        const t = f.type === 'amount' || f.type === 'number' || f.type === 'percent' ? 'text" inputmode="decimal' : f.type === 'url' ? 'url" inputmode="url' : (f.type || 'text');
        return '<label class="fld">' + lab + '<input id="g-' + f.k + '" type="' + t + '"' + (f.max ? ' maxlength="' + f.max + '"' : '') + ' value="' + esc(v) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + (f.list ? ' list="dl-' + f.k + '"' : '') + '>' + (f.list ? '<datalist id="dl-' + f.k + '">' + f.list().map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' : '') + hint + '</label>';
      }
    }
  };
  const rows = []; for (let i = 0; i < fields.length; i++) { const f = fields[i]; if (f.half && fields[i + 1] && fields[i + 1].half) { rows.push('<div class="two">' + fh(f) + fh(fields[i + 1]) + '</div>'); i++; } else rows.push(fh(f)); }
  A.openSheet('<form novalidate><h3>' + title + '</h3>' + rows.join('') +
    (extra.length ? '<div class="bar-actions" style="margin:2px 0 8px">' + extra.map((x, i) => '<button type="button" class="btn sm" data-ex="' + i + '">' + x.label + '</button>').join('') + '</div>' : '') +
    '<p class="err" id="g-err"></p><div class="acts">' + (onDelete ? '<button type="button" class="del" id="g-del">حيّد</button>' : '') + '<button type="button" id="g-x">رجع</button><button class="save">سجّل</button></div></form>');
  const syncList = k => { document.querySelectorAll('[data-clt^="' + k + ':"]').forEach(inp => { const i = +inp.dataset.clt.split(':')[1]; if (st.list[k][i]) st.list[k][i].t = inp.value; }); };
  const P = panel();
  P.onchange = async e => {
    const t = e.target;
    if (t.dataset.imk) { const k = t.dataset.imk, files = [...t.files]; t.value = '';
      try { for (const f of files) { const d = await A.readImage(f); if (Array.isArray(st.img[k])) st.img[k].push(d); else st.img[k] = d; } $('g-' + k).innerHTML = imgHtml(k); } catch (err) { A.toast('ماقدرتش نقرا الصورة'); } }
    if (t.dataset.cli) { const [k, i] = t.dataset.cli.split(':'); st.list[k][+i].d = t.checked; }
  };
  P.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'g-x') closeSheet();
    else if (b.id === 'g-del') { if (b.dataset.sure) { closeSheet(); await onDelete(); A.render(); } else { b.dataset.sure = 1; b.textContent = 'متأكد؟'; } }
    else if (b.dataset.ex) { const x = extra[+b.dataset.ex]; if (x.keep) x.fn(); else { closeSheet(); x.fn(); } }
    else if (b.dataset.cla) { const k = b.dataset.cla; syncList(k); st.list[k].push({t: '', d: false}); $('g-' + k).innerHTML = listHtml(k); const L = $('g-' + k).querySelectorAll('.cl-t'); L[L.length - 1].focus(); }
    else if (b.dataset.clx) { const [k, i] = b.dataset.clx.split(':'); syncList(k); st.list[k].splice(+i, 1); $('g-' + k).innerHTML = listHtml(k); }
    else if (b.dataset.imx) { const [k, i] = b.dataset.imx.split(':'); if (Array.isArray(st.img[k])) st.img[k].splice(+i, 1); else st.img[k] = ''; $('g-' + k).innerHTML = imgHtml(k); }
  };
  P.onsubmit = async e => {
    e.preventDefault();
    const v = {};
    for (const f of fields) {
      const el = $('g-' + f.k), num = f.type === 'amount' || f.type === 'number' || f.type === 'percent';
      if (f.type === 'checklist') { syncList(f.k); v[f.k] = st.list[f.k].filter(x => x.t.trim()).map(x => ({t: x.t.trim(), d: x.d})); continue; }
      if (f.type === 'image' || f.type === 'images') { v[f.k] = st.img[f.k]; continue; }
      if (f.type === 'rich') { v[f.k] = A.sanitize(el.innerHTML); continue; }
      if (f.type === 'tags') { v[f.k] = el.value.split(/[,،]/).map(x => x.trim()).filter(Boolean); continue; }
      v[f.k] = f.type === 'check' ? el.checked : num ? (el.value.trim() === '' ? 0 : A.parseAmt(el.value)) : el.value.trim();
      if (num && isNaN(v[f.k])) { $('g-err').textContent = '«' + f.label + '» خاصو يكون رقم.'; return; }
      if (f.type === 'percent') v[f.k] = Math.max(0, Math.min(100, v[f.k]));
      if (f.type === 'url' && v[f.k] && !A.safeUrl(v[f.k])) v[f.k] = 'https://' + v[f.k].replace(/^\/+/, '');
      if (f.req && (v[f.k] === '' || (f.type === 'amount' && !(v[f.k] > 0)))) { $('g-err').textContent = 'عمّر «' + f.label + '».'; el.focus(); return; }
    }
    const r = await onSave(v); closeSheet(); A.render(); return r;
  };
};

// ---------- toast ----------
let tt;
A.toast = (msg, undo) => {
  $('tmsg').textContent = msg; $('undo').hidden = !undo;
  $('undo').onclick = async () => { $('toast').classList.remove('show'); if (undo) { await undo(); A.render(); } };
  $('toast').classList.add('show'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('show'), undo ? 5000 : 2500);
};
// delete with undo
A.delUndo = async (recs, msg) => { recs = [].concat(recs); for (const r of recs) await A.remove(r); A.render(); A.toast(msg || 'تحيدات', async () => { for (const r of recs) await A.save(r); }); };

// ---------- small UI pieces ----------
A.meter = (p, cls) => '<div class="meter ' + (cls || 'ok') + '"><i style="width:' + Math.max(0, Math.min(100, p || 0)) + '%"></i></div>';
A.empty = t => '<div class="empty">' + t + '</div>';
A.chip = (t, cls) => '<span class="pill ' + (cls || '') + '">' + esc(t) + '</span>';
A.head = (title, actions) => '<div class="phead"><h1>' + title + '</h1><div class="pacts">' + (actions || '') + '</div></div>';

// ---------- events ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-nav]'); if (b) { e.preventDefault(); if (b.dataset.nav === 'more') A.openMore(); else A.go(b.dataset.nav); return; }
  const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); A.go(g.dataset.go); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
window.addEventListener('hashchange', A.route);
document.addEventListener('DOMContentLoaded', () => $('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); }));
return A;
})();
