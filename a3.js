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
  if (b && b.logo) return b.logo;
  const ci = DATA.catImages || {};
  if (p.sub && ci[p.sub]) return ci[p.sub];
  const cm = (DATA.catMap || {})[p.id] || null;
  const main = (cm && cm[0]) || p.category || '';
  if (ci[main]) return ci[main];
  const g = (DATA.catsTree || []).find((x) => x && (x.name === main || (x.subs || []).indexOf(p.sub) >= 0));
  if (g) {
    for (const sn of (g.subs || [])) { if (ci[sn]) return ci[sn]; }
  }
  return '';
}
function phPlaceholder(p) {
  const src = phImageFor(p);
  if (src) {
    return '<img class="phimg" src="' + esc(src) + '" alt="" loading="lazy" decoding="async" ' +
      'style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:14%;background:#fff">';
  }
  return '<div class="phb" aria-hidden="true" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;' +
    'background:linear-gradient(160deg,rgba(14,165,233,.18),rgba(14,165,233,.05));color:#0EA5E9;' +
    'font-weight:800;font-size:34px;line-height:1;letter-spacing:-1px;user-select:none">' + esc(phInitial(p)) + '</div>';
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
