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
    el.className = 'ann' + (a.video ? ' annvid' : ''); el.id = 'ann';
    if (a.video) {
      el.innerHTML = '<div class="anncap"><b>عرض</b><div>' + esc(a.text) + '</div>'
        + '<button type="button" class="annplay" aria-label="شغّل الفيديو"><i></i></button></div>';
      el.querySelector('.annplay').onclick = (ev) => {
        ev.currentTarget.style.display = 'none';
        const v = document.createElement('video');
        v.className = 'annvideo'; v.controls = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
        v.src = '/video/' + a.video;
        el.appendChild(v);
        v.play().catch(() => {});
      };
    } else {
      el.innerHTML = '<b>عرض</b><div>' + esc(a.text) + (a.link ? ' <a href="' + esc(a.link) + '" target="_blank" rel="noopener">اعرف أكتر</a>' : '') + '</div>';
    }
    const view = $('view');
    if (view) view.insertBefore(el, view.firstChild); else document.body.appendChild(el);
    const dot = $('bellDot'); if (dot) dot.style.display = 'block';
  } catch (e) {}
}

/* ===== install ===== */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e;
  const b = $('instBtn'); if (b) b.hidden = false;
});
function promptInstall() {
  if (!deferredPrompt) { toast('التثبيت مش متاح دلوقتي — من قائمة المتصفح «إضافة إلى الشاشة الرئيسية»'); return; }
  deferredPrompt.prompt();
  deferredPrompt.userChoice.finally(() => { deferredPrompt = null; const b = $('instBtn'); if (b) b.hidden = true; });
}
if ('serviceWorker' in navigator) {
  let swReloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloading) return;
    swReloading = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((r) => { r.update().catch(() => {}); }).catch(() => {});
  });
}

/* ===== global events ===== */
document.addEventListener('click', (e) => {
  const t = e.target;
  const tb = t.closest('[data-tab]'); if (tb) { setTab(tb.dataset.tab); return; }
  const tl = t.closest('[data-tab-link]'); if (tl) { e.preventDefault(); setTab(tl.dataset.tabLink); return; }
  const fv = t.closest('[data-fav]');
  if (fv) { e.stopPropagation(); e.preventDefault(); const id = fv.dataset.fav; if (fav[id]) delete fav[id]; else fav[id] = 1; saveFav(); fv.classList.toggle('on', !!fav[id]); paintFavBtn(); if (tab === 'fav') renderFav(); return; }
  const ro = t.closest('[data-reoffer]'); if (ro) { e.stopPropagation(); e.preventDefault(); reoffer(ro.dataset.reoffer); return; }
  const uc = t.closest('.uchip');
  if (uc) { e.stopPropagation(); e.preventDefault(); selectUnit(uc.dataset.uu || ''); return; }
  const ab = t.closest('button[data-a]');
  if (ab) {
    e.stopPropagation(); e.preventDefault();
    const id = ab.dataset.id; const old = cart[id] || 0; const ln = lineOf(id);
    if (!ln) return;
    if (ab.dataset.a === '+' && old === maxQty(ln.p)) { toast('وصلت لأقصى كمية متاحة'); return; }
    setQty(id, old + (ab.dataset.a === '+' ? 1 : -1));
    if (ab.dataset.a === '+' && !ab.id) toast('اتضاف للسلة ✓');
    return;
  }
  const bb = t.closest('[data-brand]'); if (bb) { brand = bb.dataset.brand; cat = 'الكل'; setTab('home'); return; }
  const cb = t.closest('[data-c], .blob.soon'); if (cb) { if (cb.classList.contains('soon') || !cb.dataset.c) { toast('القسم ده قريباً'); return; } cat = cb.dataset.c; brand = ''; setTab('home'); setTimeout(() => { const g = document.querySelector('#view .grid'); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); return; }
  const hb = t.closest('[data-hero]'); if (hb) { if (hb.dataset.hero === 'wa') location.href = wa('السلام عليكم'); else { const g = document.querySelector('#view .grid'); if (g) g.scrollIntoView({ behavior: 'smooth' }); } return; }
  const gb = t.closest('[data-gobrands]'); if (gb) { document.getElementById('brandRow').scrollIntoView({ behavior: 'smooth' }); return; }
  const gc = t.closest('[data-gocats]'); if (gc) { const b = document.querySelector('.blobs'); if (b) b.scrollIntoView({ behavior: 'smooth' }); return; }
  const op = t.closest('[data-open]');
  if (op && !t.closest('button')) { openPage(op.dataset.open); return; }
});

$('ov').onclick = hideCart;
