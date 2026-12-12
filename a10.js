$('pBack').onclick = closePage;
$('cbgo').onclick = showCart;
$('hdrCart').onclick = showCart;
$('pFav').onclick = () => { if (!cur) return; if (fav[cur]) delete fav[cur]; else fav[cur] = 1; saveFav(); paintFavBtn(); toast(fav[cur] ? 'اتضاف للمفضلة ✓' : 'اتشال من المفضلة'); };
$('bell').onclick = () => { const a = $('ann'); if (a) a.scrollIntoView({ behavior: 'smooth' }); else toast('مفيش إشعارات جديدة'); };
$('logo').onclick = (e) => { e.preventDefault(); setTab('home'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
$('q').addEventListener('input', (e) => {
  term = e.target.value; $('qx').hidden = !term;
  if (tab !== 'home') { tab = 'home'; document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === 'home')); }
  renderHome();
  window.scrollTo({ top: 0 });
});
$('qx').onclick = () => { term = ''; $('q').value = ''; $('qx').hidden = true; renderHome(); };

/* ===== boot ===== */
(async () => {
  DATA = await loadCatalog();
  try { const dv = await fetch('/api/delivery', { cache: 'no-cache' }); if (dv.ok) DELIV = Object.assign(DELIV, await dv.json()); } catch (e) {}
  DATA.brands = DATA.brands || []; DATA.catImages = DATA.catImages || {};
  if (DATA.shop && DATA.shop.name) $('shopName').textContent = DATA.shop.name;
  render();
  loadAnn();
  paintTheme();
  const m = location.hash.match(/#p=(.+)/);
  if (m) setTimeout(() => openPage(decodeURIComponent(m[1])), 400);
})();
