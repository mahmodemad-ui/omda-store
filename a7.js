function paintFavBtn() {
  const b = $('pFav'); if (!b) return;
  const on = !!fav[cur];
  b.style.color = on ? '#E23B3B' : '';
  b.querySelector('svg').style.fill = on ? '#E23B3B' : 'none';
  b.querySelector('svg').style.stroke = on ? '#E23B3B' : 'currentColor';
}
function closePage() {
  $('page').classList.remove('on'); cur = null;
  if (!$('cartSheet').classList.contains('on')) document.body.style.overflow = '';
}

/* ===== cart ===== */
function paintCart() {
  const ids = Object.keys(cart);
  let n = 0, sum = 0, ask = false;
  ids.forEach((i) => { const l = lineOf(i); if (!l) return; n += cart[i]; if (linePriced(l)) sum += l.price * cart[i]; else ask = true; });
  const badge = $('hdrBadge');
  badge.hidden = n === 0; badge.textContent = n;
  const bar = $('cbar');
  bar.classList.toggle('on', n > 0);
  $('cbc').textContent = 'سلتك ' + n + ' منتج';
  $('cbt').textContent = ask && !sum ? 'السعر عند الطلب' : num(sum) + ' جنيه' + (ask ? ' + أصناف بسعر عند الطلب' : '');
}
function showCart() {
  const ids = Object.keys(cart);
  let sum = 0, ask = false;
  ids.forEach((i) => { const l = lineOf(i); if (linePriced(l)) sum += l.price * cart[i]; else ask = true; });
  let minOk = true;
  let h = '<div class="cart-h"><b>السلة (' + ids.reduce((a, i) => a + cart[i], 0) + ')</b><button id="cClose">إغلاق</button></div>';
  if (!ids.length) {
    h += '<div class="empty"><div class="ic">🛒</div><b>السلة فاضية</b><p>اختار اللي تحبه من المتجر وارجع هنا.</p><button class="btn" id="cClose2">اتفرج على المنتجات</button></div>';
  } else {
    h += ids.map((i) => {
      const l = lineOf(i); if (!l) return '';
      const p = l.p;
      return '<div class="citem"><div class="im"><img data-cimg="' + esc(i) + '" alt=""></div>' +
        '<div class="t"><b>' + esc(p.name) + (l.u ? ' <span style="color:#0284C7">(' + esc(l.u.u) + ')</span>' : '') + '</b><small>' + (linePriced(l) ? num(l.price) + ' جنيه / ' + esc(l.unit) : 'السعر عند الطلب') + '</small></div>' +
        '<div class="q"><button data-a="-" data-id="' + esc(i) + '">−</button><span>' + cart[i] + '</span><button data-a="+" data-id="' + esc(i) + '">+</button></div></div>';
    }).join('');
    const feeOn = !!DELIV.enabled, dFee = feeOn ? (Number(DELIV.fee) || 0) : 0;
    const dMin = feeOn ? (Number(DELIV.min) || 0) : 0;
    minOk = !feeOn || dMin <= 0 || sum >= dMin;
    h += '<div class="cart-f"><div class="tot"><span>الإجمالي</span><b>' + num(sum + dFee) + ' جنيه</b></div>' +
      (feeOn ? '<div class="tot" style="font-size:12.5px;color:var(--ink2);margin-bottom:6px"><span>منهم توصيل</span><b style="font-weight:700">' + num(dFee) + ' جنيه</b></div>' : '') +
      '<p class="hint">' + 'الدفع كاش أو انستاباي عند الاستلام. ' + (ask ? 'في أصناف بسعر عند الطلب، هيتحدد معاك على واتساب. ' : '') +
        (feeOn ? (DELIV.note ? esc(DELIV.note) + ' ' : '') + (minOk ? '' : ('أقل قيمة للطلب ' + num(dMin) + ' جنيه.')) : ('الاستلام من المحل: ' + esc((DATA.shop && DATA.shop.address) || '') + '.') ) + '</p>' +
      '<input id="cname" type="text" placeholder="اسمك (اختياري)">' +
      '<textarea id="cnote" rows="2" placeholder="ملاحظات (اختياري)"></textarea>' +
      '<button class="send" id="send"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.7-.1-1-.3-2.4-1-3.7-2.3-1.5-1.5-2.2-2.7-2.5-3.6-.2-.7-.1-1.3.1-1.7.2-.4.9-1.3 1.3-1.3h.6c.2 0 .4.1.6.5l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.2-.2.3 0 .6.3.5.8 1.1 1.3 1.5.5.4 1 .7 1.4.8.2.1.4 0 .5-.1l.6-.7c.2-.2.3-.2.5-.1l1.6.8c.3.1.4.2.4.4 0 .2 0 .9-.1 1.1Z"/></svg>ابعت الطلب على واتساب</button>' +
      '<div class="footnote">' + (feeOn ? ('توصيل متاح • أقل طلب ' + num(dMin) + ' جنيه') :
        ('استلام من المحل فقط • مفيش توصيل • الدفع كاش أو انستاباي' + ((DATA.shop && DATA.shop.maps) ? ' • <a href="' + esc(DATA.shop.maps) + '" target="_blank" rel="noopener">افتح الموقع على الخريطة</a>' : ''))) + '</div></div>';
  }
  $('cartBody').innerHTML = h;
  const c1 = $('cClose'); if (c1) c1.onclick = hideCart;
  const c2 = $('cClose2'); if (c2) c2.onclick = () => { hideCart(); setTab('home'); };
  const sd = $('send');
  if (sd) {
    sd.onclick = order;
    if (!minOk) { sd.disabled = true; sd.style.opacity = '.55'; }
  }
  ids.forEach((i) => {
    const l = lineOf(i); const el = document.querySelector('[data-cimg="' + i + '"]'); if (!el || !l) return;
    loadChunk(chunkOf(l.p)).then(() => { const s = srcOf(l.p); if (s) el.src = s; });
  });
  $('ov').classList.add('on'); $('cartSheet').classList.add('on'); document.body.style.overflow = 'hidden';
}
