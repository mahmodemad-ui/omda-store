function wireHero() {
  const track = $('heroTrack'); if (!track) return;
  const dots = $('heroDots');
  let i = 0, timer = null;
  const paint = () => { [...dots.children].forEach((d, k) => d.className = k === i ? 'on' : ''); };
  const go = (n) => { i = (n + track.children.length) % track.children.length; track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); paint(); };
  const start = () => { stop(); timer = setInterval(() => go(i + 1), 5000); };
  const stop = () => { if (timer) clearInterval(timer); timer = null; };
  track.addEventListener('scroll', () => { const k = Math.round(track.scrollLeft / track.clientWidth); if (k !== i) { i = k; paint(); } }, { passive: true });
  track.addEventListener('touchstart', stop, { passive: true });
  track.addEventListener('touchend', start, { passive: true });
  start();
}

/* ===== other tabs ===== */
function renderFav() {
  const list = DATA.products.filter((p) => fav[p.id]);
  let h = '<div class="shead"><h3>المفضلة</h3><span class="more">' + list.length + ' منتج</span></div>';
  h += list.length ? '<div class="grid">' + list.map(cardHTML).join('') + '</div>'
    : '<div class="empty"><div class="ic">🤍</div><b>مفيش حاجة في المفضلة</b><p>دوس على القلب اللي فوق أي منتج وهتلاقيه هنا.</p><a class="btn" href="#" data-tab-link="home">اتفرج على المنتجات</a></div>';
  $('view').innerHTML = h; observeImages(); observeReveal();
}
function renderOrders() {
  let h = '<div class="shead"><h3>طلباتي</h3></div><div class="pad">';
  if (!myOrders.length) {
    h += '<div class="empty"><div class="ic">🧾</div><b>لسه مبعتش طلب</b><p>لما تبعت طلب على واتساب، رقمه وتفاصيله هيتسجلوا هنا على جهازك.</p><a class="btn" href="#" data-tab-link="home">ابدأ الطلب</a></div>';
  } else {
    h += '<div class="cardbox"><h4>آخر الطلبات</h4>' + myOrders.slice(0, 20).map((o) =>
      '<div class="orow"><div><span class="no">' + esc(o.no || 'طلب') + '</span><small>' + esc(o.date || '') + ' • ' + (o.items || 0) + ' صنف</small></div>' +
      '<b>' + (o.total ? num(o.total) + ' جنيه' : 'السعر عند الطلب') + '</b></div>').join('') + '</div>';
    h += '<div class="cardbox"><h4>عايز تطلب تاني؟</h4><a class="pbtn" href="' + wa('السلام عليكم، عايز أعيد طلب') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
  }
  h += '</div>';
  $('view').innerHTML = h;
}
function renderMe() {
  const me = (() => { try { return JSON.parse(localStorage.getItem('omda_me') || '{}') || {}; } catch (e) { return {}; } })();
  let h = '<div class="shead"><h3>الملف الشخصي</h3></div><div class="pad">';
  h += '<div class="cardbox"><h4>بياناتك (بتتسجل على جهازك بس)</h4>' +
    '<div class="pfield"><label for="meName">الاسم</label><input id="meName" type="text" value="' + esc(me.name || '') + '" placeholder="اسمك"></div>' +
    '<div class="pfield"><label for="meWa">رقم الواتساب</label><input id="meWa" type="tel" inputmode="tel" value="' + esc(me.wa || '') + '" placeholder="01xxxxxxxxx"></div>' +
    '<div class="pfield"><label for="meAddr">العنوان</label><input id="meAddr" type="text" value="' + esc(me.addr || '') + '" placeholder="العنوان"></div>' +
    '<button class="pbtn" id="meSave">حفظ البيانات</button></div>';
  h += '<div class="cardbox"><h4>إعدادات</h4>' +
    '<button class="pbtn ghost" id="thBtn">الوضع الليلي</button>' +
    '<button class="pbtn ghost" id="instBtn" hidden>ثبّت التطبيق على الموبايل</button>' +
    '<a class="pbtn ghost" href="' + wa('السلام عليكم') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a>' +
    '<a class="pbtn ghost" href="admin.html">لوحة الإدارة</a></div>';
  h += '<div class="cardbox"><h4>المحل</h4><div class="orow"><span>العنوان</span><b>' + esc((DATA.shop && DATA.shop.address) || 'الدبايبة • بركة السبع') + '</b></div>' +
    '<div class="orow"><span>الاستلام</span><b>من المحل فقط</b></div></div>';
  h += '</div>';
  $('view').innerHTML = h;
  paintTheme();
  $('meSave').onclick = () => {
    const v = { name: $('meName').value.trim(), wa: $('meWa').value.trim(), addr: $('meAddr').value.trim() };
    localStorage.setItem('omda_me', JSON.stringify(v));
    toast('اتحفظت بياناتك ✓');
  };
  $('thBtn').onclick = toggleTheme;
  $('instBtn').onclick = promptInstall;
}

/* ===== render router ===== */
