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
