/* ===== a7.js · العروض، حسابي، طلباتي، المفضلة ===== */
function untilMs(u) {
  if (!u) return 0;
  const d = new Date(String(u).slice(0, 10) + 'T23:59:59');
  const t = d.getTime();
  return isFinite(t) ? t - Date.now() : 0;
}
function cdHTML(u, compact) {
  const ms = untilMs(u);
  if (ms <= 0) return '';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  const box = (v, lab) => '<span class="cdb"><b>' + p(v) + '</b><span>' + lab + '</span></span>';
  if (compact) { const hh = d * 24 + h; return box(hh, 'ساعة') + box(m, 'دقيقة') + box(sec, 'ثانية'); }
  return (d > 0 ? box(d, 'يوم') : '') + box(h, 'ساعة') + box(m, 'دقيقة') + box(sec, 'ثانية');
}
function paintCountdowns() {
  document.querySelectorAll('[data-until]').forEach((el) => {
    const u = el.getAttribute('data-until');
    el.innerHTML = cdHTML(u, el.getAttribute('data-compact') === '1');
  });
}
setInterval(paintCountdowns, 1000);

function renderOffers() {
  let h = '<div class="shead"><h3><i>🎁</i> العروض والخصومات</h3>' + (ANN && ANN.active ? '<span class="cnt">عرض شغّال</span>' : '') + '</div>';
  if (ANN && ANN.active && ANN.text) {
    h += '<div class="offerhero"><div class="gift">🎁</div>' +
      '<b class="big">' + esc(ANN.text) + '</b>' +
      '<p>عرض من ' + esc((DATA.shop && DATA.shop.name) || 'محل العمدة للمنظفات') + '</p>';
    if (ANN.until) h += '<div class="cd" data-until="' + esc(ANN.until) + '">' + cdHTML(ANN.until) + '</div>';
    if (ANN.video) h += '<button class="play" data-annvid="' + esc(ANN.video) + '">▶ شوف فيديو العرض</button>';
    if (ANN.link) h += '<p style="margin-top:12px"><a href="' + esc(ANN.link) + '" target="_blank" rel="noopener" style="font-weight:900;text-decoration:underline">اعرف أكتر</a></p>';
    h += '</div>';
  } else {
    h += '<div class="empty"><div class="ic">🎁</div><b>مفيش عروض دلوقتي</b><p>أول ما ينزل عرض هتلاقيه هنا.</p>' +
      '<a class="btn" href="' + wa('السلام عليكم، عايز أعرف العروض') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
  }
  $('view').innerHTML = h;
}

function renderAccount() {
  const m = me();
  const name = (m.name || '').trim();
  let h = '<div class="shead"><h3><i>👤</i> حسابي</h3></div><div class="acct">';
  h += '<div class="profile"><span class="av">' + esc((name || 'ع').charAt(0)) + '</span>' +
    '<span class="who"><b>' + esc(name || 'أهلاً بيك') + '</b>' +
    '<span>' + (m.wa ? esc(m.wa) : 'سجّل رقمك عشان نوصلك أسهل') + '</span></span></div>';
  h += '<div class="menu">' +
    '<button class="mrow" data-goto="orders"><span class="ic">🧾</span><b>طلباتي</b><small>' + (myOrders.length ? myOrders.length + ' طلب' : '') + '</small><span class="ch">‹</span></button>' +
    '<button class="mrow" data-goto="fav"><span class="ic">❤️</span><b>المفضلة</b><small>' + (Object.keys(fav).length ? Object.keys(fav).length + ' منتج' : '') + '</small><span class="ch">‹</span></button>' +
    '<button class="mrow" id="meEdit"><span class="ic">📍</span><b>بياناتي وعنواني</b><small></small><span class="ch">‹</span></button>' +
    '<button class="mrow" id="thBtn2"><span class="ic">🌙</span><b>الوضع الليلي</b><small id="thLbl">' + (document.documentElement.dataset.theme === 'dark' ? 'مفعّل' : 'مقفول') + '</small><span class="ch">‹</span></button>' +
    '<a class="mrow" href="' + wa('السلام عليكم') + '" target="_blank" rel="noopener"><span class="ic">💬</span><b>تواصل معنا على واتساب</b><small></small><span class="ch">‹</span></a>' +
    (DATA.shop && DATA.shop.maps ? '<a class="mrow" href="' + esc(DATA.shop.maps) + '" target="_blank" rel="noopener"><span class="ic">🗺️</span><b>موقع المحل على الخريطة</b><small></small><span class="ch">‹</span></a>' : '') +
    '<button class="mrow" id="instBtn" hidden><span class="ic">📲</span><b>ثبّت التطبيق على الموبايل</b><small></small><span class="ch">‹</span></button>' +
    '<a class="mrow" href="admin.html"><span class="ic">🔐</span><b>لوحة الإدارة</b><small>لصاحب المحل</small><span class="ch">‹</span></a>' +
    '</div>';
  h += '<div class="cardbox" id="meBox" hidden><h4>بياناتي</h4>' +
    '<div class="pfield"><label for="meName">الاسم</label><input id="meName" type="text" value="' + esc(m.name || '') + '" placeholder="اسمك"></div>' +
    '<div class="pfield"><label for="meWa">رقم الموبايل</label><input id="meWa" type="tel" inputmode="tel" value="' + esc(m.wa || '') + '" placeholder="01xxxxxxxxx"></div>' +
    '<div class="pfield"><label for="meAddr">العنوان</label><input id="meAddr" type="text" value="' + esc(m.addr || '') + '" placeholder="الشارع والعلامة المميزة"></div>' +
    '<button class="pbtn" id="meSave">حفظ البيانات</button></div>';
  h += '<div class="cardbox"><h4>المحل</h4>' +
    '<div class="orow"><span>العنوان</span><b style="text-align:end;max-width:62%">' + esc((DATA.shop && DATA.shop.address) || 'الدبايبة • بركة السبع') + '</b></div>' +
    '<div class="orow"><span>الاستلام</span><b>' + (DELIV.enabled ? 'توصيل متاح' : 'من المحل') + '</b></div>' +
    '<div class="orow"><span>الدفع</span><b>كاش أو إنستاباي</b></div></div>';
  h += '</div>';
  $('view').innerHTML = h;
  const ed = $('meEdit');
  if (ed) ed.onclick = () => { const b = $('meBox'); b.hidden = !b.hidden; if (!b.hidden) b.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  const sv = $('meSave');
  if (sv) sv.onclick = () => {
    saveMe({ name: $('meName').value.trim(), wa: $('meWa').value.trim(), addr: $('meAddr').value.trim() });
    toast('اتحفظت بياناتك ✓'); renderAccount();
  };
  const th = $('thBtn2');
  if (th) th.onclick = () => { toggleTheme(); const l = $('thLbl'); if (l) l.textContent = document.documentElement.dataset.theme === 'dark' ? 'مفعّل' : 'مقفول'; };
  const ins = $('instBtn');
  if (ins) ins.onclick = promptInstall;
}

function renderOrders() {
  let h = '<div class="shead"><h3><i>🧾</i> طلباتي</h3><span class="more" data-goto="account">رجوع <i>‹</i></span></div><div class="acct">';
  if (!myOrders.length) {
    h += '<div class="empty"><div class="ic">🧾</div><b>لسه مبعتش طلب</b><p>لما تبعت طلب، رقمه وتفاصيله هيتسجلوا هنا على جهازك.</p>' +
      '<button class="btn" data-goto="products">ابدأ الطلب</button></div>';
  } else {
    h += '<div class="cardbox"><h4>آخر الطلبات</h4>' + myOrders.slice(0, 20).map((o) =>
      '<div class="orow"><div><span class="no">' + esc(o.no || 'طلب') + '</span><small>' + esc(o.date || '') + ' • ' + (o.items || 0) + ' صنف</small></div>' +
      '<b>' + (o.total ? num(o.total) + ' جنيه' : 'السعر عند الطلب') + '</b></div>').join('') + '</div>';
    h += '<div class="cardbox"><h4>عايز تطلب تاني؟</h4><a class="pbtn" href="' + wa('السلام عليكم، عايز أعيد طلب') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
  }
  h += '</div>';
  $('view').innerHTML = h;
}

function renderFav() {
  const list = (DATA.products || []).filter((p) => fav[p.id]);
  let h = '<div class="shead"><h3><i>❤️</i> المفضلة</h3><span class="cnt">' + num(list.length) + ' منتج</span></div>';
  h += list.length ? '<div class="grid">' + list.map(cardHTML).join('') + '</div>'
    : '<div class="empty"><div class="ic">🤍</div><b>مفيش حاجة في المفضلة</b><p>دوس على القلب اللي فوق أي منتج وهتلاقيه هنا.</p><button class="btn" data-goto="products">اتفرج على المنتجات</button></div>';
  $('view').innerHTML = h;
  observeImages(); observeReveal();
}
