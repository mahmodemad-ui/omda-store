/* ===== a6.js · السلة وإتمام الطلب ===== */
function cartTotals() {
  const ids = Object.keys(cart);
  let n = 0, sum = 0, ask = false;
  ids.forEach((i) => { const l = lineOf(i); if (!l) return; n += cart[i]; if (linePriced(l)) sum += l.price * cart[i]; else ask = true; });
  const fee = DELIV.enabled ? (Number(DELIV.fee) || 0) : 0;
  return { ids: ids, n: n, sum: sum, ask: ask, fee: fee, total: sum + fee };
}
function paintCart() {
  const t = cartTotals();
  const hb = $('hdrBadge'), tb = $('tabBadge');
  [hb, tb].forEach((b) => { if (!b) return; b.hidden = t.n === 0; b.textContent = t.n; });
}
function setQty(key, q) {
  const l = lineOf(key); if (!l) return;
  q = Math.max(0, Math.min(q, maxQty(l.p)));
  if (q > 0) cart[key] = q; else delete cart[key];
  saveCart(); paintCart();
  if (route.name === 'cart') renderCart();
  if (cur && cur === l.p.id && curKey === key) {
    const pq = $('pq'), b = $('padd');
    if (pq) pq.textContent = cart[key] || 1;
    if (b) b.textContent = cart[key] ? ('في السلة (' + cart[key] + ')') : 'أضف للسلة';
  }
}

function renderCart() {
  const t = cartTotals();
  let h = '<div class="shead"><h3><i>🛒</i> سلة المشتريات</h3><span class="cnt">' + num(t.n) + ' قطعة</span></div>';
  if (!t.ids.length) {
    h += '<div class="empty"><div class="ic">🛒</div><b>السلة فاضية</b><p>اختار اللي تحبه من المتجر وارجع هنا.</p>' +
      '<button class="btn" data-goto="products">اتفرج على المنتجات</button></div>';
    $('view').innerHTML = h; return;
  }
  h += '<div class="cartwrap">';
  h += t.ids.map((i) => {
    const l = lineOf(i); if (!l) return '';
    const p = l.p;
    return '<div class="citem"><div class="im"><img data-pid="' + esc(p.id) + '" alt=""></div>' +
      '<div class="t"><b>' + esc(p.name) + (l.u ? ' <span style="color:#B98900">(' + esc(l.u.u) + ')</span>' : '') + '</b>' +
      '<small>' + (linePriced(l) ? num(l.price) + ' جنيه / ' + esc(l.unit) : 'السعر عند الطلب') + '</small></div>' +
      '<div class="q"><button data-a="-" data-id="' + esc(i) + '">−</button><span>' + cart[i] + '</span><button data-a="+" data-id="' + esc(i) + '">+</button></div>' +
      '<button class="del" data-del="' + esc(i) + '" aria-label="امسح"><svg viewBox="0 0 24 24" stroke-linecap="round"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg></button></div>';
  }).join('');
  const minOk = !DELIV.enabled || !(Number(DELIV.min) > 0) || t.sum >= Number(DELIV.min);
  h += '<div class="cartsum">' +
    '<div class="row"><span>المجموع الفرعي</span><b>' + num(t.sum) + ' ج.م' + (t.ask ? ' + أصناف بسعر عند الطلب' : '') + '</b></div>' +
    (DELIV.enabled ? '<div class="row"><span>التوصيل</span><b>' + num(t.fee) + ' ج.م</b></div>' : '') +
    '<div class="tot"><span>المجموع</span><b>' + num(t.total) + ' ج.م</b></div>' +
    '<p class="hint">الدفع كاش أو إنستاباي عند الاستلام.' +
      (DELIV.enabled ? (DELIV.note ? ' ' + esc(DELIV.note) + '.' : '') : ' الاستلام من المحل.') +
      (minOk ? '' : ' أقل قيمة للطلب ' + num(DELIV.min) + ' جنيه.') + '</p>' +
    '</div></div>' +
    '<div class="cartfoot"><div class="in"><div class="t"><small>الإجمالي</small><b>' + num(t.total) + ' ج.م</b></div>' +
    '<button class="gbtn" id="toCheckout"' + (minOk ? '' : ' disabled') + '>إتمام الشراء <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button></div></div>';
  $('view').innerHTML = h;
  document.querySelectorAll('.citem img[data-pid]').forEach(paintImg);
  const b = $('toCheckout');
  if (b) b.onclick = () => { if (b.disabled) return; openCheckout(); };
}

/* ===== إتمام الطلب: بيانات ← عنوان ← دفع ===== */
function openCheckout() {
  const m = me();
  CO = { step: 1, name: (m.name || ''), phone: (m.wa || ''), address: (m.addr || ''), pay: 'كاش عند الاستلام', note: '' };
  renderCheckout();
}
function coStepsHTML(step) {
  const st = (n, label) => '<div class="st' + (step === n ? ' on' : (step > n ? ' done' : '')) + '"><i>' + (step > n ? '✓' : n) + '</i><b>' + label + '</b></div>';
  return '<div class="steps">' + st(1, 'البيانات') + '<div class="ln' + (step > 1 ? ' on' : '') + '"></div>' +
    st(2, 'العنوان') + '<div class="ln' + (step > 2 ? ' on' : '') + '"></div>' + st(3, 'الدفع') + '</div>';
}
function renderCheckout() {
  const t = cartTotals();
  let h = '<div class="cowrap">' + coStepsHTML(CO.step);
  if (CO.step === 1) {
    h += '<div class="cocard"><h4>👤 بياناتك</h4>' +
      '<div class="cfield" id="fName"><label for="coName">الاسم</label><input id="coName" type="text" value="' + esc(CO.name) + '" placeholder="اسمك" autocomplete="name"><span class="err">اكتب اسمك</span></div>' +
      '<div class="cfield" id="fPhone"><label for="coPhone">رقم الموبايل (واتساب)</label><input id="coPhone" type="tel" inputmode="tel" value="' + esc(CO.phone) + '" placeholder="01xxxxxxxxx" autocomplete="tel"><span class="err">اكتب رقم موبايل صح (11 رقم)</span></div>' +
      '<div class="cobtns"><button class="gbtn" data-co="next">التالي <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button></div></div>';
  } else if (CO.step === 2) {
    h += '<div class="cocard"><h4>📍 العنوان</h4>';
    if (DELIV.enabled) {
      h += '<div class="pickup"><span class="ic">🛵</span><div><b>توصيل لحد باب البيت</b><span>' + num(DELIV.fee || 0) + ' جنيه' + (DELIV.note ? ' • ' + esc(DELIV.note) : '') + '</span></div></div>' +
        '<div class="cfield" id="fAddr"><label for="coAddr">عنوانك بالتفصيل</label><textarea id="coAddr" rows="2" placeholder="الشارع، رقم العمارة، علامة مميزة">' + esc(CO.address) + '</textarea><span class="err">اكتب العنوان عشان نوصل</span></div>' +
        '<div class="cfield"><label for="coNote">ملاحظات (اختياري)</label><input id="coNote" type="text" value="' + esc(CO.note) + '" placeholder="مثال: كلمني قبل ما توصل"></div>';
    } else {
      h += '<div class="pickup"><span class="ic">🏬</span><div><b>الاستلام من المحل</b><span>' + esc((DATA.shop && DATA.shop.address) || 'الدبايبة • بركة السبع') + '</span></div></div>' +
        '<div class="cfield"><label for="coAddr">عنوانك (اختياري — لو حبيت توصيل بعدين)</label><input id="coAddr" type="text" value="' + esc(CO.address) + '" placeholder="الشارع والعلامة المميزة"></div>' +
        '<div class="cfield"><label for="coNote">ملاحظات (اختياري)</label><input id="coNote" type="text" value="' + esc(CO.note) + '" placeholder="مثال: هستلم بكرة الصبح"></div>';
    }
    h += '<div class="cobtns"><button class="back" data-co="back">السابق</button><button class="gbtn" data-co="next">التالي <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button></div></div>';
  } else {
    const pays = [['كاش عند الاستلام', '💵', 'تدفع للمندوب أو في المحل'], ['إنستاباي', '📲', 'تحوّل على رقم المحل وبعت الإشعار']];
    h += '<div class="cocard"><h4>💳 طريقة الدفع</h4><div class="payopts">' +
      pays.map((p) => '<button class="payopt' + (CO.pay === p[0] ? ' on' : '') + '" data-pay="' + esc(p[0]) + '">' +
        '<span class="ic">' + p[1] + '</span><span><b>' + p[0] + '</b><span>' + p[2] + '</span></span><span class="tick"></span></button>').join('') +
      '</div>' +
      '<div class="sumline"><span>عدد القطع</span><b>' + num(t.n) + '</b></div>' +
      '<div class="sumline"><span>المجموع الفرعي</span><b>' + num(t.sum) + ' ج.م</b></div>' +
      (DELIV.enabled ? '<div class="sumline"><span>التوصيل</span><b>' + num(t.fee) + ' ج.م</b></div>' : '') +
      '<div class="sumtot"><span>الإجمالي</span><b>' + num(t.total) + ' ج.م</b></div>' +
      '<div class="sumline" style="margin-top:8px"><span>الاسم</span><b>' + esc(CO.name) + '</b></div>' +
      '<div class="sumline"><span>الموبايل</span><b style="direction:ltr">' + esc(CO.phone) + '</b></div>' +
      '<div class="sumline"><span>' + (DELIV.enabled ? 'العنوان' : 'الاستلام') + '</span><b>' + esc(DELIV.enabled ? CO.address : 'من المحل') + '</b></div>' +
      '<div class="cobtns"><button class="back" data-co="back">السابق</button><button class="gbtn" id="coSend">تأكيد الطلب <svg viewBox="0 0 24 24"><path d="M5 12.5 10 17l9-10"/></svg></button></div></div>';
  }
  h += '</div>';
  openOverlay('إتمام الطلب', h);
}

function coCollect() {
  const n = $('coName'), p = $('coPhone'), a = $('coAddr'), nt = $('coNote');
  if (n) CO.name = n.value.trim();
  if (p) CO.phone = p.value.trim();
  if (a) CO.address = a.value.trim();
  if (nt) CO.note = nt.value.trim();
}
function coValid(step) {
  let ok = true;
  if (step === 1) {
    const digits = CO.phone.replace(/[^0-9]/g, '');
    const badN = CO.name.length < 2;
    const badP = digits.length < 11 || !/^01/.test(digits);
    $('fName').classList.toggle('bad', badN);
    $('fPhone').classList.toggle('bad', badP);
    ok = !badN && !badP;
  } else if (step === 2 && DELIV.enabled) {
    const badA = CO.address.length < 5;
    const f = $('fAddr'); if (f) f.classList.toggle('bad', badA);
    ok = !badA;
  }
  return ok;
}
function coNext() {
  coCollect();
  if (!coValid(CO.step)) { toast(CO.step === 1 ? 'راجع الاسم والموبايل' : 'اكتب العنوان'); return; }
  CO.step = Math.min(3, CO.step + 1);
  renderCheckout();
  window.scrollTo({ top: 0 });
}
function coBack() { coCollect(); CO.step = Math.max(1, CO.step - 1); renderCheckout(); }

async function submitOrder() {
  const t = cartTotals(); if (!t.ids.length) return;
  const btn = $('coSend'); if (btn) { btn.disabled = true; btn.textContent = 'بنسجل الطلب...'; }
  const parts = [];
  if (CO.phone) parts.push('هاتف: ' + CO.phone);
  if (CO.address) parts.push('العنوان: ' + CO.address);
  if (CO.note) parts.push('ملاحظات: ' + CO.note);
  parts.push('الدفع: ' + CO.pay);
  const notes = parts.join(' • ').slice(0, 300);
  const payload = {
    items: t.ids.map((i) => { const l = lineOf(i); return { id: l ? l.p.id : i, qty: cart[i], u: (l && l.u) ? l.u.u : '' }; }),
    name: CO.name,
    notes: notes
  };
  let no = '', err = '';
  try {
    const r = await fetch('/api/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => null);
    if (j && j.ok && j.no) no = j.no;
    else err = (j && j.error) || 'مش قادر أسجل الطلب دلوقتي';
  } catch (e) { err = 'النت قطع — جرّب تاني'; }
  if (err) {
    if (btn) { btn.disabled = false; btn.innerHTML = 'تأكيد الطلب'; }
    toast(err);
    return;
  }
  let msg = 'طلب جديد من ' + ((DATA.shop && DATA.shop.name) || 'محل العمدة للمنظفات') + '\n\n';
  msg += 'رقم الطلب: ' + no + '\n\n';
  t.ids.forEach((i, k) => {
    const l = lineOf(i); if (!l) return;
    const nm = l.p.name + (l.u ? ' (' + l.u.u + ')' : '');
    msg += (k + 1) + ') ' + nm + ' × ' + cart[i] + ' = ' + (linePriced(l) ? num(l.price * cart[i]) + ' ج.م' : 'السعر عند الطلب') + '\n';
  });
  msg += '\nالمجموع الفرعي: ' + num(t.sum) + ' ج.م' + (t.ask ? ' + أصناف بسعر عند الطلب' : '') + '\n';
  if (DELIV.enabled) msg += 'التوصيل: ' + num(t.fee) + ' ج.م\nالإجمالي: ' + num(t.total) + ' ج.م\n';
  msg += '\nالاسم: ' + CO.name + '\nالموبايل: ' + CO.phone + '\n';
  if (CO.address) msg += 'العنوان: ' + CO.address + '\n';
  if (CO.note) msg += 'ملاحظات: ' + CO.note + '\n';
  msg += 'الدفع: ' + CO.pay + '\n';
  msg += DELIV.enabled ? '(توصيل)' : '(استلام من المحل)';
  try {
    myOrders.unshift({ no: no, date: new Date().toLocaleDateString('ar-EG'), items: t.n, total: t.total });
    myOrders = myOrders.slice(0, 30);
    localStorage.setItem('omda_my_orders', JSON.stringify(myOrders));
    saveMe({ name: CO.name, wa: CO.phone, addr: CO.address });
  } catch (e) {}
  cart = {}; saveCart(); paintCart();
  location.href = wa(msg);
}
