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
