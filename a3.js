/* ===== a3.js · كروت المنتجات والصور ===== */
let imgObs = null;
function observeImages() {
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('img[data-pid]').forEach((el) => { const p = byId(el.dataset.pid); if (p) { loadChunk(chunkOf(p)).then(() => { const s = srcOf(p); if (s) { el.src = s; el.classList.add('in'); const sh = el.parentNode.querySelector('.sk'); if (sh) sh.remove(); } }); } });
    return;
  }
  if (!imgObs) imgObs = new IntersectionObserver(async (ents) => {
    for (const e of ents) {
      if (!e.isIntersecting) continue;
      const el = e.target; imgObs.unobserve(el);
      const p = byId(el.dataset.pid); if (!p) continue;
      await loadChunk(chunkOf(p));
      const s = srcOf(p);
      if (s) { el.onload = () => { el.classList.add('in'); const sh = el.parentNode.querySelector('.sk'); if (sh) sh.remove(); }; el.src = s; }
    }
  }, { rootMargin: '400px 0px' });
  document.querySelectorAll('img[data-pid]').forEach((el) => imgObs.observe(el));
}
let rvObs = null;
function observeReveal() {
  if (!('IntersectionObserver' in window)) { document.querySelectorAll('.rv').forEach((e) => e.classList.add('in')); return; }
  if (!rvObs) rvObs = new IntersectionObserver((ents) => { for (const e of ents) { if (e.isIntersecting) { e.target.classList.add('in'); rvObs.unobserve(e.target); } } }, { rootMargin: '60px 0px' });
  document.querySelectorAll('.rv:not(.in)').forEach((e) => rvObs.observe(e));
}

function sizeLabel(p) {
  const s = (p.size || '').trim();
  if (s && s !== 'مش مطبوع') return s;
  return '';
}
function unitLabel(p) { return (p.unit || 'قطعة').trim(); }
function priceHTML(p) {
  if (!hasPrice(p)) {
    const us = unitsOf(p).filter((u) => u.p > 0);
    if (us.length) {
      const mn = us.reduce((a, b) => (b.p < a.p ? b : a));
      return '<div class="price">من ' + num(mn.p) + ' <small>' + esc(mn.u) + '</small></div>';
    }
    return '<div class="price ask">السعر عند الطلب</div>';
  }
  return '<div class="price">' + num(p.price) + ' <small>ج.م</small></div>';
}
function phImageFor(p) {
  const b = brandById(p.brandId);
  return (b && b.logo) || '';
}
function phLabel(p) {
  const cm = (DATA.catMap || {})[p.id] || null;
  return (cm && (cm[1] || cm[0])) || p.sub || p.category || '';
}
function phPlaceholder(p) {
  const src = phImageFor(p);
  if (src) {
    return '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" ' +
      'style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:14%;background:#fff;opacity:1">';
  }
  return '<div aria-hidden="true" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:18px 12px;' +
    'background:linear-gradient(160deg,#eaf2ff,#f7faff);color:#2F7BF5;font-weight:800;font-size:14px;line-height:1.4">' + esc(phLabel(p)) + '</div>';
}
function paintImg(el) {
  const p = el && el.dataset && byId(el.dataset.pid); if (!p) return;
  loadChunk(chunkOf(p)).then(() => {
    const s = srcOf(p);
    if (!s) { el.classList.add('in'); return; }
    el.onload = () => el.classList.add('in');
    el.src = s;
    if (el.complete) el.classList.add('in');
  });
}
function cardHTML(p) {
  const out = p.stock === 0;
  const sz = sizeLabel(p);
  return '<article class="pc rv" data-open="' + esc(p.id) + '">' +
    '<div class="ph">' +
      (p.image
        ? '<div class="sk"></div><img data-pid="' + esc(p.id) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">'
        : phPlaceholder(p)) +
      '<button class="fav' + (fav[p.id] ? ' on' : '') + '" data-fav="' + esc(p.id) + '" aria-label="مفضلة"><svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.3A4 4 0 0 1 12 8a4 4 0 0 1 7 2.7C19 15.6 12 20 12 20Z"/></svg></button>' +
      (sz ? '<span class="unit">' + esc(sz) + '</span>' : '') +
      (out ? '<span class="out">نفد من المخزن</span>' : '') +
    '</div>' +
    '<div class="body">' +
      '<h4 class="nm">' + esc(p.name) + '</h4>' +
      '<div class="meta">' + esc([unitLabel(p), sz].filter(Boolean).join(' · ')) + '</div>' +
      '<div class="row">' + priceHTML(p) +
        (out
          ? '<button class="addc off" data-reoffer="' + esc(p.id) + '" aria-label="طلب إعادة توفير"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg></button>'
          : '<button class="addc" data-a="+" data-id="' + esc(p.id) + '" aria-label="أضف للسلة"><svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h15l-1.6 8.2a2 2 0 0 1-2 1.6H9.2a2 2 0 0 1-2-1.6L5.4 4.6A1 1 0 0 0 4.4 4H3"/><circle cx="10" cy="20" r="1.4"/><circle cx="17.5" cy="20" r="1.4"/></svg></button>') +
      '</div>' +
    '</div>' +
  '</article>';
}
function emptyCardHTML() {
  return '<div class="empty"><div class="ic">🛍️</div><b>لسه مفيش منتجات معروضة</b>' +
    '<p>أول ما نضيف الأصناف هتلاقيها هنا بالأسعار.</p>' +
    '<a class="btn" href="' + wa('السلام عليكم، عايز أعرف المتجر فاتح امتى') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
}
