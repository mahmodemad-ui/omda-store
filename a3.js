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

/* ===== helpers for cards ===== */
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
      return '<div class="price">من ' + num(mn.p) + ' <small>جنيه / ' + esc(mn.u) + '</small></div>';
    }
    return '<div class="price ask">السعر عند الطلب</div>';
  }
  const us2 = unitsOf(p).filter((u) => u.p > 0);
  const tail = us2.length ? ' <small class="ufrom">+ ' + esc(us2.map((u) => u.u).join(' / ')) + '</small>' : '';
  return '<div class="price">' + num(p.price) + ' <small>جنيه / ' + esc(unitLabel(p)) + '</small>' + tail + '</div>';
}
function phInitial(p) {
  const s = String((p && (p.company || p.name)) || '').trim();
  return (s.charAt(0) || '؟').toUpperCase();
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
  const tag = '<span class="phtag" style="position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:2;background:rgba(15,23,42,.62);color:#fff;font-size:10px;line-height:1;padding:3px 7px;border-radius:99px;white-space:nowrap;opacity:1">صورة مؤقتة</span>';
  if (src) {
    return '<img class="phimg" src="' + esc(src) + '" alt="" loading="lazy" decoding="async" ' +
      'style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:14%;background:#fff;opacity:1">' + tag;
  }
  return '<div class="phn" aria-hidden="true" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px 14px 14px;' +
    'background:linear-gradient(160deg,#e8f4fc,#f6fbff);color:#0284C7;font-weight:800;font-size:15px;line-height:1.4">' + esc(phLabel(p)) + '</div>' + tag;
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
      '<span class="unit">' + esc(unitLabel(p)) + '</span>' +
      (out ? '<span class="out">نفد من المخزن</span>' : '') +
      (sz ? '<span class="sz">' + esc(sz) + '</span>' : '') +
    '</div>' +
    '<div class="body">' +
      priceHTML(p) +
      '<h4 class="nm">' + esc(p.name) + '</h4>' +
      (out
        ? '<button class="add off" data-reoffer="' + esc(p.id) + '">طلب إعادة توفير</button>'
        : '<button class="add" data-a="+" data-id="' + esc(p.id) + '">إضافة إلى العربة</button>') +
    '</div>' +
  '</article>';
}

/* ===== home ===== */
