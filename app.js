const CHUNK = {"always-pads-18plus2.jpg": 1, "amoura-dish-lemon-6l-02.jpg": 1, "amoura-fabric-perfume-lavender-50ml-03.jpg": 1, "amoura-shower-gel-sensitive-250ml-06.jpg": 1, "amoura-washing-powder-01.jpg": 1, "ariel-kees-elbaraka-auto-18.jpg": 1, "ariel-powder-mint-10days-17.jpg": 1, "ariel-power-gel-19.jpg": 1, "bahi-1kg-20off.jpg": 1, "bahi-2kg-saving.jpg": 1, "bahi-automatic-9kg-13.jpg": 2, "bahi-pack-10.jpg": 2, "bahi-pack-15.jpg": 2, "bahi-pack-20.jpg": 2, "bahi-pack-25.jpg": 2, "bahi-pack-30.jpg": 2, "bashrt-plus-soap-paste-05.jpg": 2, "brix-bleach.jpg": 2, "brix-cleaner-blue.jpg": 2, "brix-disinfectant-stain-remover-purple-38.jpg": 2, "brix-multipurpose-disinfectant-1l-36.jpg": 2, "brix-stain-remover-sachet-30.jpg": 3, "brix-stain-remover-twin-32.jpg": 3, "clorox-pouch-23.jpg": 3, "clorox-whitest-whites-bottle-33.jpg": 3, "dorco-eve2-5plus1.jpg": 3, "dosh-soap-4x110g.jpg": 3, "duplex-steel-scourer.jpg": 3, "english-lather-royal-soap-28.jpg": 3, "familia-plus-kitchen-rolls-6-20.jpg": 3, "familia-toilet-3x300.jpg": 3, "feba-liquid-4l-14.jpg": 3, "frida-aqua-peach-320ml-29.jpg": 3, "frida-home-dark-forest-480ml-31.jpg": 3, "frida-shower-gel-1.2l.jpg": 3, "frida-softener-1l.jpg": 3, "glassy-glass-plus-5in1-600ml-34.jpg": 4, "harpic-10x-toilet-cleaner-22.jpg": 4, "hir-hair-remover-strips.jpg": 4, "jo-soap-125g.jpg": 4, "kanyan-cotton-swabs-100-27.jpg": 4, "kitchen-wall-stickers.jpg": 4, "lindo-pro-carton.jpg": 4, "luster-direct-clean-spray.jpg": 4, "melamine-sponge.jpg": 4, "microfiber-mop.jpg": 4, "molid-pads-12plus2-26.jpg": 4, "oxi-2in1-2.5kg.jpg": 4, "oxi-2in1-lavender-sachet.jpg": 4, "oxi-2in1-lord-alsaving-35.jpg": 4, "oxi-2in1-spring-1.5kg.jpg": 4, "oxi-4in1-powder-variants-11.jpg": 5, "papia-kitchen-rolls-5plus1-21.jpg": 5, "pearl-4in1-cartons-sizes-10.jpg": 5, "pearl-4in1-lavender-pack-08.jpg": 5, "pearl-4in1-lavender-pack-09.jpg": 5, "pearl-4in1-lavender-shelf-07.jpg": 5, "pyrosol-flying-insects.jpg": 5, "rant-clean-soap-flakes-120g-15.jpg": 5, "rosy-natural-soap-12.jpg": 5, "sofy-pads-16.jpg": 5, "sondos-multipurpose-paste-lemon-04.jpg": 5, "sparkle-shampoo.jpg": 5, "speed-flash-floor-bath-25.jpg": 6, "speed-flash-floor-bath-37.jpg": 6, "vanish-liquid-3x.jpg": 6, "vanish-multipower.jpg": 6, "vanish-powder-sachet.jpg": 6, "velvetta-softener-1l-24.jpg": 6, "youssef-brite-scrub-4in1-16.jpg": 6};
const chunks={};
function loadChunk(n){
  if(!n)return Promise.resolve();
  if(chunks[n])return chunks[n];
  chunks[n]=new Promise(res=>{const s=document.createElement('script');s.src='imgdata'+n+'.js';s.onload=res;s.onerror=res;document.head.appendChild(s)});
  return chunks[n];
}
function chunkOf(p){if(!p.image)return 0;if(/^(https?:|\/img\/|data:)/.test(p.image))return 0;return CHUNK[p.image]||0}
function srcOf(p){if(!p.image)return '';if(/^(https?:|\/img\/|data:)/.test(p.image))return p.image;return (window.OMDA_IMG&&window.OMDA_IMG[p.image])||''}

let DATA={shop:{},categories:[],products:[]},cart={},cat='الكل',term='',cur=null;
try{cart=JSON.parse(localStorage.getItem('omda_cart')||'{}')}catch(e){}
const $=id=>document.getElementById(id);
const esc=s=>(s==null?'':String(s)).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const hasPrice=p=>typeof p.price==='number'&&isFinite(p.price);
const byId=id=>DATA.products.find(p=>p.id===id);
const norm=s=>(s||'').toString().toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\u064B-\u0652\u0640]/g,'');
const waNum=()=>DATA.shop.whatsapp||'201149749966';
const wa=t=>'https://wa.me/'+waNum()+(t?'?text='+encodeURIComponent(t):'');
const maxQty=p=>typeof p.stock==='number'?p.stock:99;
const save=()=>{try{localStorage.setItem('omda_cart',JSON.stringify(cart))}catch(e){}};
function toast(t){$('toastT').textContent=t;$('toast').classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').classList.remove('on'),1400)}

const savedTheme=localStorage.getItem('omda_theme');
document.documentElement.dataset.theme=savedTheme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
function paintTheme(){
  const dark=document.documentElement.dataset.theme==='dark';
  $('thIco').innerHTML=dark?'<circle cx="12" cy="12" r="4"/><path d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M18.4 5.6l-1.3 1.3M6.9 17.1l-1.3 1.3"/>':'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>';
  document.querySelector('meta[name=theme-color]').setAttribute('content',dark?'#101519':'#F8F9FA');
}
paintTheme();
$('theme').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
  localStorage.setItem('omda_theme',document.documentElement.dataset.theme);paintTheme()};

const RAILS=[
  {c:'tint',t:'أكثر من 70 صنف في مكان واحد',s:'مساحيق • مطهرات • ورقيات • عناية شخصية'},
  {c:'tint2',t:'استلام من المحل فقط',s:'الدبايبة • الشارع العمومي • بركة السبع'},
  {c:'',t:'مش لاقي صنف؟ كلّمنا',s:'01149749966 • على واتساب'}
];
function paintRails(){
  $('rails').innerHTML=RAILS.map(r=>'<div class="rail '+r.c+'"><b>'+esc(r.t)+'</b><span>'+esc(r.s)+'</span></div>').join('');
  $('count').innerHTML=RAILS.map((_,i)=>'<i'+(i?'':' class="on"')+'></i>').join('');
  const el=$('rails');let i=0,timer=null;
  const paint=()=>{const k=$('count').children;for(let x=0;x<k.length;x++)k[x].className=x===i?'on':''};
  const go=()=>{i=(i+1)%RAILS.length;el.scrollTo({left:el.children[i].offsetLeft-18,behavior:'smooth'});paint()};
  const start=()=>{stop();timer=setInterval(go,4500)};
  const stop=()=>{if(timer)clearInterval(timer);timer=null};
  el.addEventListener('scroll',()=>{const mid=el.scrollLeft+el.clientWidth/2;
    for(let x=0;x<el.children.length;x++){const c=el.children[x];if(mid>=c.offsetLeft&&mid<c.offsetLeft+c.offsetWidth){if(i!==x){i=x;paint()}}}},{passive:true});
  el.addEventListener('touchstart',stop,{passive:true});el.addEventListener('touchend',start,{passive:true});
  start();
}
function paintTabs(){
  const cs=['الكل'].concat(DATA.categories||[]);
  const imgs=DATA.catImages||{};
  $('tabs').innerHTML=cs.map(c=>{
    const im=c!=='الكل'?(imgs[c]||''):'';
    return '<button class="tab'+(c===cat?' on':'')+(im?' hasimg':'')+'" data-c="'+esc(c)+'">'+
      (im?'<img src="'+esc(im)+'" alt="" loading="lazy" decoding="async">':'')+
      '<span>'+esc(c)+'</span></button>';
  }).join('');
}
let io=null;
function observe(){
  if(io)io.disconnect();
  io=new IntersectionObserver(async ents=>{
    for(const e of ents){
      if(!e.isIntersecting)continue;
      const img=e.target;io.unobserve(img);
      const p=byId(img.dataset.pid);if(!p)continue;
      await loadChunk(chunkOf(p));
      const src=srcOf(p);
      if(src){img.onload=()=>{img.classList.add('in');const sh=img.parentNode.querySelector('.sh');if(sh)sh.remove()};img.src=src}
    }
  },{rootMargin:'300px 0px'});
  document.querySelectorAll('.ph img[data-pid]').forEach(el=>io.observe(el));
}
function card(p){
  const out=p.stock===0;
  const low=typeof p.stock==='number'&&p.stock>0&&p.stock<=3;
  const q=cart[p.id]||0;
  const tag=out?'<span class="tag">نفد</span>':(low?'<span class="tag low">باقي '+num(p.stock)+'</span>':'');
  const act=q?('<div class="stp"><button data-a="+" data-id="'+p.id+'">+</button><b>'+q+'</b><button data-a="-" data-id="'+p.id+'">−</button></div>')
    :('<button class="plus" data-a="+" data-id="'+p.id+'" '+(out?'disabled':'')+' aria-label="أضف"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5.5v13M5.5 12h13"/></svg></button>');
  return '<article class="card" data-open="'+p.id+'"><div class="ph"><div class="sh"></div>'+tag+
    '<img data-pid="'+p.id+'" alt="'+esc(p.name)+'"></div>'+
    '<h3 class="name">'+esc(p.name)+'</h3><p class="sub">'+esc(p.company||p.category||'')+'</p>'+
    '<div class="prow"><div class="p'+(hasPrice(p)?'':' ask')+'">'+(hasPrice(p)?num(p.price)+'<u>ج.م</u>':'السعر عند الطلب')+'</div>'+act+'</div></article>';
}
function render(){
  const q=norm(term);
  const list=DATA.products.filter(p=>(cat==='الكل'||p.category===cat)&&(!q||norm(p.name+' '+(p.company||'')+' '+p.category).includes(q)));
  $('headT').textContent=q?'نتيجة البحث':(cat==='الكل'?'كل المنتجات':cat);
  $('headC').textContent=num(list.length)+' منتج';
  $('grid').innerHTML=list.length?list.map(card).join(''):'<div class="muted" style="grid-column:1/-1">مفيش نتيجة للبحث ده</div>';
  observe();paintBar();
}
function paintBar(){
  const ids=Object.keys(cart),n=ids.reduce((s,i)=>s+cart[i],0);
  let sum=0,ask=false;
  ids.forEach(i=>{const p=byId(i);if(!p)return;hasPrice(p)?sum+=p.price*cart[i]:ask=true});
  $('cbc').textContent=num(n)+' صنف';
  $('cbt').textContent=ask?(sum>0?num(sum)+' ج.م +':'السعر عند الطلب'):num(sum)+' ج.م';
  $('cbar').classList.toggle('on',n>0);
  const bd=$('bd');bd.hidden=!n;bd.textContent=n;
}
function openPage(id){
  cur=id;const p=byId(id);if(!p)return;
  const out=p.stock===0,q=cart[id]||0;
  $('pageBody').innerHTML=
    '<div class="pimg"><img id="pimg" alt=""></div>'+
    '<div class="pbody">'+
      '<h1>'+esc(p.name)+'</h1>'+
      '<div class="chips">'+'<span class="chip">'+esc(p.category||'')+'</span>'+
        (p.company?'<span class="chip">'+esc(p.company)+'</span>':'')+
        (p.size?'<span class="chip">'+esc(p.size)+'</span>':'')+
        (out?'<span class="chip warn">خلص من المخزن</span>':(typeof p.stock==='number'?'<span class="chip warn">باقي '+num(p.stock)+'</span>':''))+
      '</div>'+
      '<div class="pbig">'+(hasPrice(p)?'<b>'+num(p.price)+'</b><small>ج.م لل'+esc(p.unit||'قطعة')+'</small>':'<b style="font-size:17px;color:#a35c00">السعر عند الطلب</b>')+'</div>'+
      (p.note?'<p class="desc">'+esc(p.note)+'</p>':'<p class="desc">'+esc(p.name)+' من '+esc(p.company||'المحل')+(p.size?' — '+esc(p.size):'')+'. متوفر في محل العمدة للمنظفات، والاستلام من المحل.</p>')+
      '<div class="kv"><span>القسم</span><b>'+esc(p.category||'—')+'</b></div>'+
      '<div class="kv"><span>الشركة</span><b>'+esc(p.company||'—')+'</b></div>'+
      '<div class="kv"><span>الحجم</span><b>'+esc(p.size||'—')+'</b></div>'+
      '<div class="kv"><span>المتاح</span><b>'+(typeof p.stock==='number'?num(p.stock)+' '+esc(p.unit||'قطعة'):'اسأل في المحل')+'</b></div>'+
    '</div>'+
    '<div class="pfoot">'+
      '<div class="q"><button data-a="+" data-id="'+p.id+'">+</button><b id="pq">'+(q||1)+'</b><button data-a="-" data-id="'+p.id+'">−</button></div>'+
      '<button class="add" id="padd" '+(out?'disabled':'')+'>'+(out?'غير متاح':(q?'في السلة ('+q+')':'أضف للسلة'))+'</button>'+
      '<a class="wa" href="'+wa('عايز أسأل عن: '+p.name)+'" target="_blank" rel="noopener" aria-label="واتساب"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.7-.1-1-.3-2.4-1-3.7-2.3-1.5-1.5-2.2-2.7-2.5-3.6-.2-.7-.1-1.3.1-1.7.2-.4.9-1.3 1.3-1.3h.6c.2 0 .4.1.6.5l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.2-.2.3 0 .6.3.5.8 1.1 1.3 1.5.5.4 1 .7 1.4.8.2.1.4 0 .5-.1l.6-.7c.2-.2.3-.2.5-.1l1.6.8c.3.1.4.2.4.4 0 .2 0 .9-.1 1.1Z"/></svg></a>'+
    '</div>';
  loadChunk(chunkOf(p)).then(()=>{const s=srcOf(p);if(s)$('pimg').src=s});
  $('page').classList.add('on');document.body.style.overflow='hidden';
  if(history.replaceState)history.replaceState(null,'','#p='+id);
  $('padd').onclick=()=>{const q0=cart[p.id]||0;setQty(p.id,q0||1);toast('اتضافت للسلة ✓');openPage(p.id)};
}
function closePage(){$('page').classList.remove('on');document.body.style.overflow='';cur=null;
  if(history.replaceState)history.replaceState(null,'',location.pathname+location.search)}
function paintCart(){
  const ids=Object.keys(cart);
  if(!ids.length){$('cartBody').innerHTML='<div class="grab"></div><div class="muted">السلة فاضية</div>';return}
  let sum=0,ask=false;
  const rows=ids.map(i=>{
    const p=byId(i);if(!p)return '';
    hasPrice(p)?sum+=p.price*cart[i]:ask=true;
    return '<div class="ci"><img data-cimg="'+p.id+'" alt=""><div class="t"><b>'+esc(p.name)+'</b><small>'+(hasPrice(p)?num(p.price)+' ج.م × '+cart[i]:'السعر عند الطلب')+'</small></div>'+
      '<div class="stp"><button data-a="+" data-id="'+p.id+'">+</button><b>'+cart[i]+'</b><button data-a="-" data-id="'+p.id+'">−</button></div></div>';
  }).join('');
  $('cartBody').innerHTML='<div class="grab"></div>'+
    '<div class="shead"><b>السلة ('+num(ids.reduce((s,i)=>s+cart[i],0))+')</b><button id="cClose" style="color:var(--mut);font-size:12px;font-weight:700">إغلاق</button></div>'+
    rows+
    '<div class="sum"><span>الإجمالي</span><b>'+(ask?(sum>0?num(sum)+' ج.م +':'عند الطلب'):num(sum)+' ج.م')+'</b></div>'+
    (ask?'<div class="footnote" style="text-align:start">فيه أصناف بسعر عند الطلب، هيتحدد معاك على واتساب.</div>':'')+
    '<div class="fields"><input id="cname" placeholder="اسمك (اختياري)" maxlength="60"><textarea id="cnote" rows="2" placeholder="ملاحظات (اختياري)" maxlength="300"></textarea></div>'+
    '<button class="send" id="send">ابعت الطلب على واتساب</button>'+
    '<div class="footnote">استلام من المحل فقط • مفيش توصيل</div>';
  ids.forEach(i=>{const p=byId(i);const el=$('cartBody').querySelector('[data-cimg="'+i+'"]');if(!el)return;
    loadChunk(chunkOf(p)).then(()=>{const s=srcOf(p);if(s)el.src=s})});
  $('cClose').onclick=hideCart;$('send').onclick=order;
}
async function order(){
  const ids=Object.keys(cart);if(!ids.length)return;
  let sum=0,ask=false;
  ids.forEach(i=>{const p=byId(i);hasPrice(p)?sum+=p.price*cart[i]:ask=true});
  let t='طلب جديد من '+((DATA.shop&&DATA.shop.name)||'محل العمدة للمنظفات')+'\n\n';
  ids.forEach((i,k)=>{const p=byId(i);t+=(k+1)+') '+p.name+' × '+cart[i]+' = '+(hasPrice(p)?num(p.price*cart[i])+' ج.م':'السعر عند الطلب')+'\n'});
  t+='\nالإجمالي: '+num(sum)+' ج.م'+(ask?' + أصناف بسعر عند الطلب':'');
  const name=($('cname')||{}).value||'',note=($('cnote')||{}).value||'';
  if(name.trim())t+='\nالاسم: '+name.trim();
  if(note.trim())t+='\nملاحظات: '+note.trim();
  t+='\n(استلام من المحل)';
  const btn=$('send');const lb=btn.textContent;btn.disabled=true;btn.textContent='جاري تسجيل الطلب...';
  let no='';
  try{const r=await fetch('/api/order',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({items:ids.map(i=>({id:i,qty:cart[i]})),name:name.trim(),notes:note.trim()})});
    const j=await r.json().catch(()=>null);if(j&&j.ok&&j.no)no=j.no}catch(e){}
  btn.disabled=false;btn.textContent=lb;
  if(no)t='رقم الطلب: '+no+'\n'+t;
  location.href=wa(t);
}
function showCart(){paintCart();$('ov').classList.add('on');$('cartSheet').classList.add('on');document.body.style.overflow='hidden'}
function hideCart(){$('ov').classList.remove('on');$('cartSheet').classList.remove('on');
  if(!$('page').classList.contains('on'))document.body.style.overflow=''}
function setQty(id,q){
  const p=byId(id);if(!p)return;
  q=Math.max(0,Math.min(q,maxQty(p)));
  if(q>0)cart[id]=q;else delete cart[id];
  save();render();
  if($('cartSheet').classList.contains('on'))paintCart();
  if(cur===id){const pq=$('pq');const b=$('padd');
    if(pq)pq.textContent=(cart[id]||1);
    if(b)b.textContent=cart[id]?('في السلة ('+cart[id]+')'):'أضف للسلة';}
}
$('ov').onclick=hideCart;
$('pBack').onclick=closePage;
$('cbgo').onclick=showCart;
$('nCart').onclick=showCart;
$('nHome').onclick=()=>{cat='الكل';term='';$('q').value='';paintTabs();render();window.scrollTo({top:0,behavior:'smooth'})};
$('nCats').onclick=()=>$('tabs').scrollIntoView({behavior:'smooth',block:'start'});
$('nWa').onclick=()=>location.href=wa('السلام عليكم، عايز أستفسر عن منتجات المتجر');
$('q').addEventListener('input',e=>{term=e.target.value;render()});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b&&b.dataset.a){e.stopPropagation();e.preventDefault();const id=b.dataset.id;const old=cart[id]||0;
    const nx=old+(b.dataset.a==='+'?1:-1);
    if(b.dataset.a==='+'&&old===maxQty(byId(id))){toast('وصلت لأقصى كمية متاحة');return}
    setQty(id,nx);return}
  if(b&&b.dataset.c){cat=b.dataset.c;paintTabs();render();window.scrollTo({top:0,behavior:'smooth'});return}
  const c=e.target.closest('[data-open]');
  if(c&&!e.target.closest('button'))openPage(c.dataset.open);
});
addEventListener('scroll',()=>{$('bar').classList.toggle('stuck',scrollY>4)},{passive:true});

$('grid').innerHTML=Array.from({length:6},()=>'<div class="sk"><div class="a"></div><div class="b"></div><div class="b s"></div></div>').join('');
async function loadCatalog(){
  try{const r=await fetch('/api/products',{cache:'no-cache'});if(r.ok){const d=await r.json();if(d&&d.products&&d.products.length)return d}}catch(e){}
  try{const r2=await fetch('products.json',{cache:'no-cache'});if(r2.ok)return await r2.json()}catch(e){}
  return {shop:{},categories:[],products:[]};
}
(async()=>{
  DATA=await loadCatalog();
  if(DATA.shop.tagline)$('tag').textContent=DATA.shop.tagline;
  if(DATA.shop.address)$('addr').textContent=DATA.shop.address;
  if(DATA.shop.note)$('note').textContent=DATA.shop.note+'، مفيش توصيل';
  paintRails();paintTabs();render();
  const m=location.hash.match(/#p=(.+)/);if(m)setTimeout(()=>openPage(decodeURIComponent(m[1])),400);
})();


/* ===== PWA install ===== */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const b = document.getElementById('inst');
  if (b) b.hidden = false;
});
document.getElementById('inst').addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  try { await deferredPrompt.userChoice; } catch (e) {}
  deferredPrompt = null;
  document.getElementById('inst').hidden = true;
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

/* ===== announcement bar ===== */
(async () => {
  try {
    const r = await fetch('/api/announcement', { cache: 'no-cache' });
    if (!r.ok) return;
    const a = await r.json();
    if (!a || !a.active || !a.text) return;
    if (a.until && new Date(a.until + 'T23:59:59') < new Date()) return;
    const el = document.getElementById('ann');
    el.innerHTML = '<b>عرض</b><div>' + String(a.text).replace(/[<>]/g, '') +
      (a.link ? ' <a href="' + String(a.link).replace(/"/g, '') + '" target="_blank" rel="noopener">اعرف أكتر</a>' : '') +
      '</div>';
    el.hidden = false;
  } catch (e) {}
})();
