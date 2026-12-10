function hideCart() {
  $('ov').classList.remove('on'); $('cartSheet').classList.remove('on');
  if (!$('page').classList.contains('on')) document.body.style.overflow = '';
}
function setQty(id, q) {
  const p = byId(id); if (!p) return;
  q = Math.max(0, Math.min(q, maxQty(p)));
  if (q > 0) cart[id] = q; else delete cart[id];
  saveCart(); paintCart();
  if ($('cartSheet').classList.contains('on')) showCart();
  if (cur === id) {
    const pq = $('pq'); const b = $('padd');
    if (pq) pq.textContent = cart[id] || 1;
    if (b) b.textContent = cart[id] ? ('في السلة (' + cart[id] + ')') : 'أضف للسلة';
  }
  if (tab === 'home' || tab === 'fav') {
    const grid = document.querySelector('#view .grid');
    if (grid) { /* keep list stable; no re-render to avoid scroll jump */ }
  }
}
async function order() {
  const ids = Object.keys(cart); if (!ids.length) return;
  let sum = 0, ask = false, count = 0;
  ids.forEach((i) => { const p = byId(i); count += cart[i]; if (hasPrice(p)) sum += p.price * cart[i]; else ask = true; });
  let t = 'طلب جديد من ' + ((DATA.shop && DATA.shop.name) || 'محل العمدة للمنظفات') + '\n\n';
  ids.forEach((i, k) => { const p = byId(i); t += (k + 1) + ') ' + p.name + ' × ' + cart[i] + ' = ' + (hasPrice(p) ? num(p.price * cart[i]) + ' ج.م' : 'السعر عند الطلب') + '\n'; });
  t += '\nالإجمالي: ' + num(sum) + ' ج.م' + (ask ? ' + أصناف بسعر عند الطلب' : '');
  const name = ($('cname') || {}).value || '', note = ($('cnote') || {}).value || '';
  if (name.trim()) t += '\nالاسم: ' + name.trim();
  if (note.trim()) t += '\nملاحظات: ' + note.trim();
  t += '\n(استلام من المحل)';
  const btn = $('send'); const lb = btn.textContent; btn.disabled = true; btn.textContent = 'جاري تسجيل الطلب...';
  let no = '';
  try {
    const r = await fetch('/api/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: ids.map((i) => ({ id: i, qty: cart[i] })), name: name.trim(), notes: note.trim() }) });
    const j = await r.json().catch(() => null); if (j && j.ok && j.no) no = j.no;
  } catch (e) {}
  btn.disabled = false; btn.textContent = lb;
  if (no) t = 'رقم الطلب: ' + no + '\n' + t;
  try {
    myOrders.unshift({ no: no || '', date: new Date().toLocaleDateString('ar-EG'), items: count, total: sum });
    myOrders = myOrders.slice(0, 30);
    localStorage.setItem('omda_my_orders', JSON.stringify(myOrders));
  } catch (e) {}
  location.href = wa(t);
}
function reoffer(id) {
  const p = byId(id); if (!p) return;
  location.href = wa('عايز أطلب: ' + p.name + ' — غير متوفر');
}

/* ===== announcement ===== */
async function loadAnn() {
  try {
    const r = await fetch('/api/announcement', { cache: 'no-cache' });
    if (!r.ok) return;
    const a = await r.json();
    if (!a || !a.active || !a.text) return;
    if (a.until && new Date(a.until + 'T23:59:59') < new Date()) return;
    const el = document.createElement('div');
    el.className = 'ann'; el.id = 'ann';
    el.innerHTML = '<b>عرض</b><div>' + esc(a.text) + (a.link ? ' <a href="' + esc(a.link) + '" target="_blank" rel="noopener">اعرف أكتر</a>' : '') + '</div>';
    const view = $('view');
    view.parentNode.insertBefore(el, view);
    const dot = $('bellDot'); if (dot) dot.style.display = 'block';
  } catch (e) {}
}

/* ===== install ===== */
