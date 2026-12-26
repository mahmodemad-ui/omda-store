/* ===== a9.js · مساعد المحل (أسئلة العملاء على الكتالوج الحقيقي) ===== */
(function () {
  var WA = '201149749966';
  var css = ''
    + '#aiBtn{position:fixed;bottom:calc(var(--tab) + 14px + env(safe-area-inset-bottom));inset-inline-end:14px;z-index:65;display:flex;align-items:center;gap:7px;'
    + 'background:linear-gradient(140deg,#FFD968,#F6C445);color:#241A00;border:0;border-radius:999px;padding:10px 13px;font:900 12.5px/1 Cairo,system-ui,sans-serif;'
    + 'box-shadow:0 12px 28px rgba(246,196,69,.45);cursor:pointer}'
    + '#aiBtn svg{width:17px;height:17px}'
    + '#aiPanel{position:fixed;bottom:calc(var(--tab) + 14px + env(safe-area-inset-bottom));inset-inline-end:10px;z-index:69;width:min(370px,calc(100vw - 20px));'
    + 'height:min(480px,66vh);background:#fff;border-radius:20px;box-shadow:0 22px 60px rgba(2,10,35,.45);'
    + 'display:none;flex-direction:column;overflow:hidden;font-family:Cairo,system-ui,-apple-system,Tahoma,Arial,sans-serif}'
    + '#aiPanel.on{display:flex}'
    + '.aih{display:flex;align-items:center;justify-content:space-between;background:linear-gradient(140deg,#0B2160,#1A56D6);color:#fff;padding:12px 14px}'
    + '.aih b{font-size:14px;font-weight:900}'
    + '.aih button{background:transparent;border:0;color:#fff;font-size:20px;line-height:1;cursor:pointer;padding:0 2px}'
    + '.aims{flex:1;overflow-y:auto;padding:12px;background:#F4F7FD;display:flex;flex-direction:column;gap:9px}'
    + '.aib{max-width:88%;padding:9px 12px;border-radius:14px;font-size:13.5px;line-height:1.6;white-space:pre-wrap;word-break:break-word}'
    + '.aib.u{align-self:flex-start;background:linear-gradient(140deg,#1A56D6,#2F7BF5);color:#fff;border-end-start-radius:5px}'
    + '.aib.b{align-self:flex-end;background:#fff;color:#0D1B3A;border:1px solid #E6EBF6;border-end-end-radius:5px}'
    + '.aib.s{align-self:center;background:#EAF0FB;color:#5A6B8C;font-size:12px}'
    + '.aiit{display:flex;flex-direction:column;gap:6px;align-self:flex-end;max-width:92%}'
    + '.aii{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff;border:1px solid #E6EBF6;'
    + 'border-radius:12px;padding:8px 10px;font-size:12.5px}'
    + '.aii span{color:#0D1B3A}'
    + '.aii em{color:#B98900;font-style:normal;font-weight:900;white-space:nowrap}'
    + '.aiw{display:flex;align-items:center;justify-content:center;gap:6px;background:#25D366;color:#fff;text-decoration:none;'
    + 'border-radius:12px;padding:10px;font:900 13px/1 Cairo,system-ui,sans-serif;align-self:flex-end}'
    + '.aif{display:flex;gap:7px;padding:9px;border-top:1px solid #E6EBF6;background:#fff}'
    + '.aif input{flex:1;border:1.5px solid #E1E8F5;border-radius:12px;padding:10px 12px;font-size:13.5px;outline:none;font-family:inherit}'
    + '.aif button{background:linear-gradient(140deg,#FFD968,#F6C445);color:#241A00;border:0;border-radius:12px;padding:0 14px;font-weight:900;cursor:pointer}'
    + '.aif button:disabled{opacity:.55}'
    + '.aif .cam{background:#EAF0FB;color:#1A56D6;padding:0 11px;font-size:17px}'
    + '.aib img{max-width:100%;border-radius:10px;display:block;margin-top:4px}'
    + '.ainote{padding:8px 11px 0;font-size:10.5px;line-height:1.6;color:#5A6B8C;background:#fff;text-align:center;border-top:1px solid #E6EBF6}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var btn = document.createElement('button');
  btn.id = 'aiBtn'; btn.type = 'button'; btn.setAttribute('aria-label', 'اسأل عن صنف');
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-3.8-.8L3 21l1.9-4.6A8.4 8.4 0 1 1 21 11.5z"/></svg><span>اسأل</span>';

  var panel = document.createElement('div');
  panel.id = 'aiPanel';
  panel.innerHTML = '<div class="aih"><b>مساعد المحل</b><button type="button" aria-label="قفل">×</button></div>'
    + '<div class="aims" id="aiMsgs"></div>'
    + '<div class="ainote">ابعت صورة البقعة بس، من غير وشوش ولا مستندات.<br>الصور بتتعالج عند Cloudflare AI.</div>'
    + '<div class="aif"><button class="cam" id="aiCam" type="button" aria-label="ابعت صورة">📷</button><input id="aiIn" type="text" placeholder="مثال: عندك كلوركس؟" autocomplete="off"><button id="aiSend" type="button">ابعت</button></div>'
    + '<input id="aiFile" type="file" accept="image/*" capture="environment" hidden>';

  document.body.appendChild(btn);
  document.body.appendChild(panel);

  var msgs = panel.querySelector('#aiMsgs');
  var input = panel.querySelector('#aiIn');
  var send = panel.querySelector('#aiSend');
  var busy = false;

  function bubble(text, cls) {
    var d = document.createElement('div');
    d.className = 'aib ' + cls; d.textContent = text;
    msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight;
    return d;
  }
  function waLink(label, text) {
    var a = document.createElement('a');
    a.className = 'aiw'; a.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text);
    a.target = '_blank'; a.rel = 'noopener'; a.textContent = label;
    return a;
  }
  function items(list) {
    var box = document.createElement('div'); box.className = 'aiit';
    list.slice(0, 6).forEach(function (p) {
      var row = document.createElement('div'); row.className = 'aii';
      var nm = document.createElement('span'); nm.textContent = p.name + (p.size ? ' — ' + p.size : '');
      var pr = document.createElement('em'); pr.textContent = (typeof p.price === 'number' ? p.price + ' جنيه' : 'السعر عند الطلب');
      row.appendChild(nm); row.appendChild(pr); box.appendChild(row);
    });
    msgs.appendChild(box);
    var label = 'اطلب على واتساب' + (list.length === 1 ? ': ' + list[0].name : '');
    msgs.appendChild(waLink(label, 'عايز أطلب من الموقع: ' + (list.length === 1 ? (list[0].name + (list[0].size ? ' — ' + list[0].size : '')) : list.map(function (p) { return p.name; }).join(' / '))));
    msgs.scrollTop = msgs.scrollHeight;
  }

  function ask(photo) {
    var q = (input.value || '').trim();
    if ((!q && !photo) || busy) return;
    var mine = bubble(photo ? (q || 'بص على الصورة دي، أعمل إيه؟') : q, 'u');
    if (photo) { var im = document.createElement('img'); im.src = photo; mine.appendChild(im); }
    input.value = '';
    busy = true; send.disabled = true;
    var wait = bubble(photo ? 'ببص على الصورة...' : 'بيفكر...', 's');
    var payload = photo ? { q: q, img: photo } : { q: q };
    fetch('/api/assist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        wait.remove();
        if (!d || !d.ok) throw new Error('bad');
        bubble(d.reply || 'مش قادر أرد دلوقتي.', 'b');
        if (d.items && d.items.length) items(d.items);
        else msgs.appendChild(waLink('كلمنا على واتساب', 'عايز أسأل عن صنف: ' + q));
        msgs.scrollTop = msgs.scrollHeight;
      })
      .catch(function () {
        wait.remove();
        bubble('النت قطع أو حصلت مشكلة. كلمنا على واتساب ونرد عليك.', 'b');
        msgs.appendChild(waLink('كلمنا على واتساب', 'عايز أسأل عن صنف: ' + q));
      })
      .then(function () { busy = false; send.disabled = false; input.focus(); });
  }

  btn.addEventListener('click', function () {
    panel.classList.toggle('on');
    if (panel.classList.contains('on') && !msgs.childNodes.length) {
      bubble('أهلاً بيك في محل العمدة للمنظفات. اسألني عن أي صنف وأنا أقولك السعر والمقاس.', 'b');
      input.focus();
    }
  });
  panel.querySelector('.aih button').addEventListener('click', function () { panel.classList.remove('on'); });
  send.addEventListener('click', function () { ask(null); });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') ask(null); });

  var cam = panel.querySelector('#aiCam');
  var file = panel.querySelector('#aiFile');
  function shrinkTo(f, cb) {
    var url = URL.createObjectURL(f);
    var im = new Image();
    im.onload = function () {
      var mx = 1024;
      var w = im.naturalWidth, h = im.naturalHeight;
      var sc = Math.min(1, mx / Math.max(w, h));
      var c = document.createElement('canvas');
      c.width = Math.round(w * sc); c.height = Math.round(h * sc);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      cb(c.toDataURL('image/jpeg', 0.82));
    };
    im.onerror = function () { URL.revokeObjectURL(url); cb(''); };
    im.src = url;
  }
  cam.addEventListener('click', function () { file.value = ''; file.click(); });
  file.addEventListener('change', function () {
    var f = file.files && file.files[0];
    if (!f) return;
    busy = true; send.disabled = true;
    shrinkTo(f, function (data) {
      busy = false; send.disabled = false;
      if (!data) { bubble('مش قادر أقرا الصورة دي، جرّب صورة تانية.', 'b'); return; }
      ask(data);
    });
  });
})();
