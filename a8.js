function hideCart() {
  $('ov').classList.remove('on'); $('cartSheet').classList.remove('on');
  if (!$('page').classList.contains('on')) document.body.style.overflow = '';
}
function setQty(key, q) {
  const l = lineOf(key); if (!l) return;
  q = Math.max(0, Math.min(q, maxQty(l.p)));
  if (q > 0) cart[key] = q; else delete cart[key];
  saveCart(); paintCart();
  if ($('cartSheet').classList.contains('on')) showCart();
  if (cur && cur === l.p.id && curKey === key) {
    const pq = $('pq'); const b = $('padd');
    if (pq) pq.textContent = cart[key] || 1;
    if (b) b.textContent = cart[key] ? ('في السلة (' + cart[key] + ')') : 'أضف للسلة';
  }
  if (tab === 'home' || tab === 'fav') {
    const grid = document.querySelector('#view .grid');
    if (grid) { /* keep list stable; no re-render to avoid scroll jump */ }
  }
}
async function order() {
  const ids = Object.keys(cart); if (!ids.length) return;
  let sum = 0, ask = false, count = 0;
  ids.forEach((i) => { const l = lineOf(i); if (!l) return; count += cart[i]; if (linePriced(l)) sum += l.price * cart[i]; else ask = true; });
  let t = 'طلب جديد من ' + ((DATA.shop && DATA.shop.name) || 'محل العمدة للمنظفات') + '\n\n';
  ids.forEach((i, k) => { const l = lineOf(i); if (!l) return; const nm = l.p.name + (l.u ? ' (' + l.u.u + ')' : ''); t += (k + 1) + ') ' + nm + ' × ' + cart[i] + ' = ' + (linePriced(l) ? num(l.price * cart[i]) + ' ج.م' : 'السعر عند الطلب') + '\n'; });
  const feeOn = !!DELIV.enabled, dFee = feeOn ? (Number(DELIV.fee) || 0) : 0;
  t += '\nالإجمالي: ' + num(sum) + ' ج.م' + (ask ? ' + أصناف بسعر عند الطلب' : '');
  if (feeOn) t += '\nالتوصيل: ' + num(dFee) + ' ج.م\nالإجمالي مع التوصيل: ' + num(sum + dFee) + ' ج.م';
  const name = ($('cname') || {}).value || '', note = ($('cnote') || {}).value || '';
  if (name.trim()) t += '\nالاسم: ' + name.trim();
  if (note.trim()) t += '\nملاحظات: ' + note.trim();
  t += '\nالدفع: كاش أو انستاباي';
  t += feeOn ? '\n(توصيل)' : '\n(استلام من المحل)';
  const btn = $('send'); const lb = btn.textContent; btn.disabled = true; btn.textContent = 'جاري تسجيل الطلب...';
  let no = '';
  try {
    const r = await fetch('/api/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: ids.map((i) => { const l = lineOf(i); return { id: l ? l.p.id : i, qty: cart[i], u: (l && l.u) ? l.u.u : '' }; }), name: name.trim(), notes: note.trim() }) });
    const j = await r.json().catch(() => null);
    if (j && j.ok && j.no) no = j.no;
    else if (j && j.error) { btn.disabled = false; btn.textContent = lb; toast(j.error); return; }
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
