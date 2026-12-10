// ABRIDINO interaction layer: context menus, command palette, keyboard shortcuts, drag & drop, chart tips, rich text
(() => {
'use strict';
const {$, esc} = A;

// ---------- context menu / action sheet ----------
// items: [{label, fn, danger, sel, sep, input:'date'}]
let menuEl = null;
A.menu = (items, anchor, title) => {
  A.closeMenu();
  menuEl = document.createElement('div');
  menuEl.className = 'menu-wrap';
  const desk = matchMedia('(min-width:900px)').matches && anchor;
  menuEl.innerHTML = '<div class="menu' + (desk ? ' pop' : '') + '" role="menu">' + (title ? '<div class="menu-t">' + esc(title) + '</div>' : '') +
    items.map((it, i) => it.sep ? '<hr>' : it.input ? '<label class="menu-i"><span>' + it.label + '</span><input type="' + it.input + '" data-mi="' + i + '"' + (it.value ? ' value="' + esc(it.value) + '"' : '') + '></label>' :
      '<button role="menuitem" data-mi="' + i + '" class="' + (it.danger ? 'danger' : '') + (it.sel ? ' sel' : '') + '">' + (it.icon ? '<span class="mic">' + it.icon + '</span>' : '') + '<span>' + it.label + '</span>' + (it.hint ? '<kbd>' + it.hint + '</kbd>' : '') + '</button>').join('') + '</div>';
  document.body.appendChild(menuEl);
  const m = menuEl.firstChild;
  if (desk) { const r = anchor.getBoundingClientRect(); m.style.top = Math.min(innerHeight - m.offsetHeight - 8, r.bottom + 4) + 'px'; m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px'; }
  requestAnimationFrame(() => menuEl && menuEl.classList.add('open'));
  menuEl.addEventListener('click', e => { if (e.target === menuEl) return A.closeMenu(); const b = e.target.closest('button[data-mi]'); if (b) { const it = items[+b.dataset.mi]; A.closeMenu(); it.fn(); } });
  menuEl.addEventListener('change', e => { const t = e.target; if (t.dataset.mi && t.value) { const it = items[+t.dataset.mi]; A.closeMenu(); it.fn(t.value); } });
  const f = m.querySelector('button'); if (f && desk) f.focus();
};
A.closeMenu = () => { if (menuEl) { menuEl.remove(); menuEl = null; } };

// ---------- long press → context menu ----------
let lp = null;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('[data-ctx]'); if (!el || e.button > 0) return;
  const x = e.clientX, y = e.clientY;
  lp = {el, x, y, t: setTimeout(() => { lp = null; A.swallowClick = true; if (navigator.vibrate) navigator.vibrate(10); A.ctx(el.dataset.ctx, el); }, 480)};
});
const cancelLp = e => { if (lp && (!e || Math.abs(e.clientX - lp.x) + Math.abs(e.clientY - lp.y) > 8 || e.type !== 'pointermove')) { clearTimeout(lp.t); lp = null; } };
document.addEventListener('pointermove', cancelLp); document.addEventListener('pointerup', cancelLp); document.addEventListener('pointercancel', cancelLp);
document.addEventListener('contextmenu', e => { const el = e.target.closest('[data-ctx]'); if (el) { e.preventDefault(); A.ctx(el.dataset.ctx, el); } });
document.addEventListener('click', e => { if (A.swallowClick) { A.swallowClick = false; e.stopPropagation(); e.preventDefault(); return; } const b = e.target.closest('[data-ctxbtn]'); if (b) { e.stopPropagation(); A.ctx(b.dataset.ctxbtn, b); } }, true);
A.ctxHandlers = {};
A.ctx = (key, el) => { const i = key.indexOf(':'), type = key.slice(0, i), id = key.slice(i + 1), r = A.get(type, id); if (r && A.ctxHandlers[type]) A.ctxHandlers[type](r, el); };

// ---------- command palette (Ctrl/⌘+K) ----------
const SEARCH_TYPES = ['task', 'project', 'lgoal', 'note', 'board', 'journal', 'video', 'trip', 'city', 'job', 'client', 'learn', 'tx'];
const TYPE_LABEL = {task: 'مهمة', project: 'مشروع', lgoal: 'هدف', note: 'فكرة', board: 'لوحة', journal: 'جورنال', video: 'فيديو', trip: 'سفر', city: 'مدينة', job: 'خدمة', client: 'كليان', learn: 'تعلم', tx: 'حركة'};
const textOf = r => [r.title, r.name, r.desc, r.text, r.notes, r.concept, r.company, r.country, r.cities, (r.tags || []).join(' ')].filter(Boolean).join(' ');
A.palette = () => {
  A.closeMenu();
  const cmds = [['مهمة جديدة', () => A.edit('task')], ['صرفت', () => A.openTx('out')], ['دخلت', () => A.openTx('in')], ['تدوينة اليوم', () => A.edit('journal')], ['فكرة جديدة', () => A.edit('note')], ['فيديو جديد', () => A.edit('video')], ['سفر جديد', () => A.edit('trip')]]
    .concat(A.NAV.map(n => ['افتح: ' + n[1], () => A.go(n[0])]));
  A.openSheet('<div class="pal"><input id="pal-q" type="search" placeholder="قلّب فكلشي ولا كتب أمر…" autocomplete="off" aria-label="بحث شامل"><div id="pal-r" role="listbox"></div><p class="note">↑↓ للتنقل · Enter للفتح · Esc للخروج</p></div>');
  $('panel').classList.add('pal-panel');
  let res = [], sel = 0;
  const draw = () => {
    const q = $('pal-q').value.trim().toLowerCase();
    if (!q) res = cmds.map(c => ({label: c[0], tag: 'أمر', fn: c[1]}));
    else {
      res = cmds.filter(c => c[0].toLowerCase().includes(q)).map(c => ({label: c[0], tag: 'أمر', fn: c[1]}));
      SEARCH_TYPES.forEach(t => (A.S[t] || []).forEach(r => { const s = textOf(r); if (s.toLowerCase().includes(q)) res.push({label: r.title || r.name || r.desc || A.catName(r.cat), sub: r.type === 'tx' ? A.fmt(r.amount) + ' · ' + r.date : '', tag: TYPE_LABEL[t], fn: () => A.open(r)}); }));
      res = res.slice(0, 40);
    }
    sel = Math.min(sel, Math.max(0, res.length - 1));
    $('pal-r').innerHTML = res.length ? res.map((r, i) => '<button role="option" data-pi="' + i + '" class="' + (i === sel ? 'sel' : '') + '"><span class="pill">' + r.tag + '</span><span class="pt">' + esc(r.label) + '</span>' + (r.sub ? '<small class="num">' + esc(r.sub) + '</small>' : '') + '</button>').join('') : A.empty('ما لقيت والو.');
  };
  const go = i => { const r = res[i]; if (!r) return; A.closeSheet(); $('panel').classList.remove('pal-panel'); r.fn(); };
  $('pal-q').addEventListener('input', () => { sel = 0; draw(); });
  $('pal-q').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(res.length - 1, sel + 1); draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
    if (e.key === 'Enter') { e.preventDefault(); go(sel); }
  });
  $('panel').onclick = e => { const b = e.target.closest('[data-pi]'); if (b) go(+b.dataset.pi); };
  draw(); setTimeout(() => $('pal-q') && $('pal-q').focus(), 30);
};
const _close = A.closeSheet;
A.closeSheet = () => { const p = $('panel'); if (p) p.classList.remove('pal-panel'); _close(); };

// ---------- keyboard shortcuts ----------
const typing = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
A.SHORTCUTS = [['Ctrl/⌘ K أو /', 'بحث شامل وأوامر'], ['N', 'مهمة جديدة'], ['E', 'مصروف'], ['I', 'دخل'], ['J', 'تدوينة'], ['1…9', 'الأقسام'], ['Esc', 'سد']];
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); A.palette(); return; }
  if (e.key === 'Escape') { A.closeMenu(); A.hideTip(); return; }
  if (typing(document.activeElement) || e.metaKey || e.ctrlKey || e.altKey || $('sheet').classList.contains('open')) return;
  const k = e.key.toLowerCase();
  if (k === '/') { e.preventDefault(); A.palette(); }
  else if (k === 'n') { e.preventDefault(); A.edit('task'); }
  else if (k === 'e') { e.preventDefault(); A.openTx('out'); }
  else if (k === 'i') { e.preventDefault(); A.openTx('in'); }
  else if (k === 'j') { e.preventDefault(); A.edit('journal'); }
  else if (/^[1-9]$/.test(k)) { const n = A.NAV[+k - 1]; if (n) A.go(n[0]); }
  else if (k === '?') A.toast(A.SHORTCUTS.map(s => s[0] + ': ' + s[1]).join(' · '));
});

// ---------- drag & drop (touch: long press, mouse: drag) ----------
// A.dnd(root, {item:'.bcard', zone:'.col', onDrop:(itemEl, zoneEl, index)=>{}})
A.dnd = (root, o) => {
  if (!root) return;
  let st = null;
  const clear = () => { if (!st) return; clearTimeout(st.timer); if (st.ghost) st.ghost.remove(); if (st.el) st.el.classList.remove('dragging'); document.querySelectorAll('.dz-on').forEach(z => z.classList.remove('dz-on')); document.querySelectorAll('.drop-mark').forEach(m => m.remove()); cancelAnimationFrame(st.raf); st = null; };
  const begin = () => {
    st.on = true; A.swallowClick = false;
    const r = st.el.getBoundingClientRect(), g = st.el.cloneNode(true);
    g.className += ' ghost'; g.style.width = r.width + 'px'; g.style.left = r.left + 'px'; g.style.top = r.top + 'px';
    st.dx = st.x - r.left; st.dy = st.y - r.top; st.ghost = g; document.body.appendChild(g); st.el.classList.add('dragging');
    if (navigator.vibrate) navigator.vibrate(8);
    const scroller = st.el.closest(o.scroll || '.board, .week');
    const loop = () => { if (!st || !st.on) return; if (scroller) { const b = scroller.getBoundingClientRect(); if (st.cx < b.left + 40) scroller.scrollLeft -= 10; if (st.cx > b.right - 40) scroller.scrollLeft += 10; } if (st.cy < 70) scrollBy(0, -10); if (st.cy > innerHeight - 90) scrollBy(0, 10); st.raf = requestAnimationFrame(loop); };
    st.raf = requestAnimationFrame(loop);
  };
  root.addEventListener('pointerdown', e => {
    const el = e.target.closest(o.item); if (!el || e.button > 0 || e.target.closest('a, input, select, textarea, .tck, .more, .mv, .addcol, [contenteditable]')) return;
    st = {el, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, id: e.pointerId, touch: e.pointerType !== 'mouse'};
    if (st.touch) st.timer = setTimeout(() => { if (st) { begin(); try { root.setPointerCapture(st.id); } catch (err) {} } }, 300);
  });
  root.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    st.cx = e.clientX; st.cy = e.clientY;
    if (!st.on) { if (Math.abs(e.clientX - st.x) + Math.abs(e.clientY - st.y) > 8) { if (st.touch) { clearTimeout(st.timer); st = null; return; } begin(); try { root.setPointerCapture(st.id); } catch (err) {} } else return; }
    e.preventDefault();
    st.ghost.style.left = (e.clientX - st.dx) + 'px'; st.ghost.style.top = (e.clientY - st.dy) + 'px';
    const under = document.elementFromPoint(e.clientX, e.clientY), z = under && under.closest(o.zone);
    document.querySelectorAll('.dz-on').forEach(x => x !== z && x.classList.remove('dz-on'));
    document.querySelectorAll('.drop-mark').forEach(m => m.remove());
    if (z) { z.classList.add('dz-on'); const its = [...z.querySelectorAll(o.item)].filter(x => x !== st.el); let idx = its.findIndex(x => { const b = x.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; }); if (idx < 0) idx = its.length; st.zone = z; st.idx = idx;
      const mark = document.createElement('div'); mark.className = 'drop-mark'; if (its[idx]) its[idx].before(mark); else { const add = z.querySelector('.addcol'); if (add) add.before(mark); else z.appendChild(mark); } }
    else st.zone = null;
  }, {passive: false});
  root.addEventListener('touchmove', e => { if (st && st.on) e.preventDefault(); }, {passive: false});
  const end = async e => {
    if (!st || (e && e.pointerId !== st.id)) return;
    const s = st; const ok = s.on && s.zone;
    if (s.on) A.swallowClick = true;
    clear();
    if (ok) await o.onDrop(s.el, s.zone, s.idx);
    setTimeout(() => { A.swallowClick = false; }, 60);
  };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', () => { if (st) clear(); });
};
// reorder helper: assign ord to items in a column
A.reorder = async (recs, moved, idx) => {
  const L = recs.filter(r => r.id !== moved.id); L.splice(idx, 0, moved);
  for (const [i, r] of L.entries()) if (r.ord !== i || r === moved) await A.save(Object.assign({}, r === moved ? moved : r, {ord: i}));
};

// ---------- chart tooltips: any element with data-tip ----------
let tipEl = null;
A.hideTip = () => { if (tipEl) { tipEl.remove(); tipEl = null; } document.querySelectorAll('.tip-on').forEach(x => x.classList.remove('tip-on')); };
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-tip]');
  if (!t) { if (tipEl && !e.target.closest('.tip')) A.hideTip(); return; }
  A.hideTip(); t.classList.add('tip-on');
  tipEl = document.createElement('div'); tipEl.className = 'tip';
  tipEl.innerHTML = esc(t.dataset.tip).replace(/\|/g, '<br>') + (t.dataset.goto ? '<button data-go="' + esc(t.dataset.goto) + '">التفاصيل ‹</button>' : '');
  document.body.appendChild(tipEl);
  const r = t.getBoundingClientRect();
  tipEl.style.top = Math.max(8, r.top + scrollY - tipEl.offsetHeight - 8) + 'px';
  tipEl.style.left = Math.max(8, Math.min(innerWidth - tipEl.offsetWidth - 8, r.left + r.width / 2 - tipEl.offsetWidth / 2)) + 'px';
});
document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('svg [data-tip]'); if (t && matchMedia('(hover:hover)').matches) t.classList.add('hov'); });
document.addEventListener('mouseout', e => { const t = e.target.closest && e.target.closest('svg [data-tip]'); if (t) t.classList.remove('hov'); });

// ---------- rich text ----------
const OK_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'H3', 'P', 'BR', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'DIV', 'A', 'MARK']);
A.sanitize = html => {
  const doc = new DOMParser().parseFromString('<div>' + (html || '') + '</div>', 'text/html');
  const walk = n => { [...n.childNodes].forEach(c => {
    if (c.nodeType === 3) return;
    if (c.nodeType !== 1 || !OK_TAGS.has(c.tagName)) { if (c.nodeType === 1 && !/^(SCRIPT|STYLE|IFRAME|OBJECT)$/.test(c.tagName)) { walk(c); c.replaceWith(...c.childNodes); } else c.remove(); return; }
    [...c.attributes].forEach(a => { if (!(c.tagName === 'A' && a.name === 'href' && /^https?:\/\//i.test(a.value))) c.removeAttribute(a.name); });
    if (c.tagName === 'A') { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener'); }
    walk(c);
  }); };
  const root = doc.body.firstChild; walk(root); return root.innerHTML.trim();
};
A.strip = html => { const d = document.createElement('div'); d.innerHTML = A.sanitize(html); d.querySelectorAll('br,p,div,li,h3,blockquote').forEach(x => x.append('\n')); return d.textContent.replace(/\n{3,}/g, '\n\n').trim(); };
A.richHtml = (html, text) => html ? '<div class="card prose rich">' + A.sanitize(html) + '</div>' : A.textBlock(text);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rt]'); if (!b) return; e.preventDefault();
  const ed = document.getElementById(b.dataset.for); if (ed) ed.focus();
  const c = b.dataset.rt;
  if (c === 'h') document.execCommand('formatBlock', false, 'h3'); else if (c === 'p') document.execCommand('formatBlock', false, 'p');
  else if (c === 'q') document.execCommand('formatBlock', false, 'blockquote'); else if (c === 'ul') document.execCommand('insertUnorderedList');
  else if (c === 'ol') document.execCommand('insertOrderedList'); else if (c === 'mark') document.execCommand('hiliteColor', false, 'rgba(240,120,80,.25)') || document.execCommand('backColor', false, 'rgba(240,120,80,.25)');
  else document.execCommand(c);
});
document.addEventListener('paste', e => { const ed = e.target.closest && e.target.closest('.rte'); if (!ed) return; e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t); });

// ---------- collapsible section ----------
A.sec = (key, title, body, open = true) => {
  const st = A.ui['sec:' + key]; const isOpen = st == null ? open : st;
  return '<details class="sec" data-sec="' + key + '"' + (isOpen ? ' open' : '') + '><summary><h2>' + title + '</h2></summary>' + body + '</details>';
};
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.sec) A.ui['sec:' + d.dataset.sec] = d.open; }, true);
})();
