let DATA, cart = {}, cat='الكل', term='', deferred;
try{cart=JSON.parse(localStorage.getItem('omda_cart')||'{}')}catch(e){}
const $=id=>document.getElementById(id);
const norm=s=>(s||'').toString().toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\u064B-\u0652\u0640]/g,'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
const num=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const money=n=>num(n)+' ج.م';
const hasPrice=p=>typeof p.price==='number'&&isFinite(p.price);
const priceHtml=p=>hasPrice(p)?`${num(p.price)} <small>ج.م / ${esc(p.unit||'قطعة')}</small>`:'<span class="askpr">السعر عند الطلب</span>';
const lowStock=p=>typeof p.stock==='number'&&p.stock>0&&p.stock<=3;
const imgSrc=k=>(window.OMDA_IMG&&window.OMDA_IMG[k])||k;
const esc=s=>(s||'').toString().replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const byId=id=>DATA.products.find(p=>p.id===id);
const PAL=[['#0f6f80','#2fa3b5'],['#c2571a','#f2994a'],['#3d6b4f','#6fb086'],['#6a4c93','#a58bd0'],['#b23a48','#e27a85'],['#2f5d8a','#6aa0d6'],['#8a6d1f','#d9b84a']];
function hue(s){let h=0;for(const c of (s||''))h=(h*31+c.charCodeAt(0))%PAL.length;return PAL[h]}
function icon(p){const w=(p.company||p.category||p.name||'').trim().split(/\s+/)[0];return esc(w.length>7?w.slice(0,7):w)}
function ph(p,badge){const [a,b]=hue(p.company||p.category);
  return `<div class="ph" style="background:linear-gradient(135deg,${a},${b})">${p.image?`<img src="${esc(imgSrc(p.image))}" alt="" loading="lazy">`:`<span class="em">${icon(p)}</span>`}${badge||''}</div>`}
function save(){try{localStorage.setItem('omda_cart',JSON.stringify(cart))}catch(e){}}
function maxQty(p){return typeof p.stock==='number'?p.stock:99}
function toast(t){const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,1400)}
function setQty(id,q,quiet){const p=byId(id);const old=cart[id]||0;q=Math.max(0,Math.min(q,maxQty(p)));
  if(q>old&&q===maxQty(p)&&q===old)toast('وصلت لأقصى كمية متاحة');
  if(q)cart[id]=q;else delete cart[id];save();render();if(!quiet&&q>old&&old===0)toast('اتضافت للسلة ✓');renderDetail()}
function stepper(id){return `<div class="step"><button data-a="+" data-id="${id}" aria-label="زيادة">+</button><b>${cart[id]}</b><button data-a="-" data-id="${id}" aria-label="نقص">−</button></div>`}
function wa(text){return `https://wa.me/${DATA.shop.whatsapp}${text?`?text=${encodeURIComponent(text)}`:''}`}
function render(){
  const q=norm(term);
  const list=DATA.products.filter(p=>(cat==='الكل'||p.category===cat)&&(!q||norm(p.name+' '+(p.company||'')+' '+p.category).includes(q)));
  $('listTitle').textContent=q?'نتيجة البحث':(cat==='الكل'?'كل المنتجات':cat);
  $('count').textContent=num(list.length)+' منتج';
  $('empty').hidden=list.length>0;$('qx').hidden=!term;
  $('grid').innerHTML=list.map(p=>{
    const out=p.stock===0;
    const badge=out?'<span class="badge out">نفد</span>':(p.sample?'<span class="badge smp">مثال</span>':'');
    return `<article class="card" data-open="${p.id}">${ph(p,badge)}<div class="cbody"><h3>${esc(p.name)}</h3>
    <div class="pr">${priceHtml(p)}</div>
    ${!out&&lowStock(p)?`<div class="low">باقي ${num(p.stock)} بس</div>`:''}
    ${cart[p.id]?stepper(p.id):`<button class="add" data-a="+" data-id="${p.id}" ${out?'disabled':''}>${out?'غير متاح':'أضف للسلة'}</button>`}</div></article>`}).join('');
  const ids=Object.keys(cart),n=ids.reduce((s,i)=>s+cart[i],0),sum=ids.reduce((s,i)=>s+cart[i]*(hasPrice(byId(i))?byId(i).price:0),0);
  const anyAsk=ids.some(i=>!hasPrice(byId(i)));
  $('cartBar').hidden=!n;$('cartCount').textContent=num(n);
  $('cartTotal').textContent=anyAsk?(sum>0?money(sum)+' +':'السعر عند الطلب'):money(sum);
  $('sum').textContent=anyAsk?(sum>0?money(sum)+' + أصناف بسعر عند الطلب':'السعر عند الطلب'):money(sum);
  $('lines').innerHTML=ids.map(i=>{const p=byId(i);return `<li><div class="n">${esc(p.name)}<small>${hasPrice(p)?num(p.price)+' × '+num(cart[i])+' = '+money(p.price*cart[i]):num(cart[i])+' × السعر عند الطلب'}</small></div>${stepper(i)}</li>`}).join('');
  if(!n)$('sheet').hidden=true;
}
let openId=null;
function renderDetail(){if(!openId)return;const p=byId(openId);const out=p.stock===0;
  $('dbody').innerHTML=`${ph(p,out?'<span class="badge out">نفد</span>':(p.sample?'<span class="badge smp">مثال</span>':''))}
  <h2>${esc(p.name)}</h2><div class="meta">${esc(p.category)}${p.company?' • '+esc(p.company):''}</div>
  <div class="pr">${priceHtml(p)}</div>
  ${p.size?`<div class="meta">الحجم: ${esc(p.size)}</div>`:''}
  ${out?'<div class="low" style="color:#b3261e">غير متاح حاليًا</div>':(lowStock(p)?`<div class="low">باقي ${num(p.stock)} بس</div>`:'')}
  ${cart[p.id]?stepper(p.id):`<button class="add" data-a="+" data-id="${p.id}" ${out?'disabled':''}>${out?'غير متاح':'أضف للسلة'}</button>`}
  <a class="ask" target="_blank" rel="noopener" href="${wa('عايز أسأل عن: '+p.name)}">اسأل عن المنتج على واتساب</a>`}
function cats(){const cs=['الكل',...DATA.categories];
  $('cats').innerHTML=cs.map(c=>`<button class="chip ${c===cat?'on':''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}
async function order(){
  const ids=Object.keys(cart);if(!ids.length)return;
  let sum=0,anyAsk=false;
  ids.forEach(i=>{const p=byId(i);if(hasPrice(p))sum+=p.price*cart[i];else anyAsk=true});
  let t=`طلب جديد من متجر ${DATA.shop.name}\n\n`;
  ids.forEach((i,k)=>{const p=byId(i);const hp=hasPrice(p);
    t+=`${k+1}) ${p.name} × ${cart[i]} = ${hp?p.price*cart[i]+' ج.م':'السعر عند الطلب'}\n`});
  t+=`\nالإجمالي: ${sum} ج.م${anyAsk?' + أصناف بسعر عند الطلب':''}`;
  const name=$('cname').value.trim(),note=$('cnote').value.trim();
  if(name)t+=`\nالاسم: ${name}`;
  if(note)t+=`\nملاحظات: ${note}`;
  t+=`\n(استلام من المحل)`;
  let no='';
  const btn=$('send');const label=btn.textContent;
  btn.disabled=true;btn.textContent='جاري تسجيل الطلب...';
  try{
    const r=await fetch('/api/order',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({items:ids.map(i=>({id:i,qty:cart[i]})),name:name,notes:note})});
    const j=await r.json().catch(()=>null);
    if(j&&j.ok&&j.no)no=j.no;
  }catch(e){}
  btn.disabled=false;btn.textContent=label;
  if(no)t=`رقم الطلب: ${no}\n`+t;
  location.href=wa(t);
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b&&b.dataset.a){e.stopPropagation();const id=b.dataset.id;setQty(id,(cart[id]||0)+(b.dataset.a==='+'?1:-1));return}
  if(b&&b.dataset.c){cat=b.dataset.c;cats();render();window.scrollTo({top:document.querySelector('main').offsetTop-130,behavior:'smooth'});return}
  const c=e.target.closest('[data-open]');
  if(c){openId=c.dataset.open;renderDetail();$('detail').hidden=false}
});
$('q').addEventListener('input',e=>{term=e.target.value;render()});
$('qx').onclick=()=>{$('q').value='';term='';render();$('q').focus()};
$('cartBar').onclick=()=>$('sheet').hidden=false;
$('close').onclick=()=>$('sheet').hidden=true;
$('dclose').onclick=()=>{$('detail').hidden=true;openId=null};
$('sheet').onclick=e=>{if(e.target.id==='sheet')$('sheet').hidden=true};
$('detail').onclick=e=>{if(e.target.id==='detail'){$('detail').hidden=true;openId=null}};
$('send').onclick=order;
$('clear').onclick=()=>{cart={};save();render()};
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;$('install').hidden=false});
$('install').onclick=async()=>{if(!deferred)return;deferred.prompt();await deferred.userChoice;deferred=null;$('install').hidden=true};
$('grid').innerHTML='<div class="sk"></div>'.repeat(4);
async function loadCatalog(){
  try{
    const r=await fetch('/api/products',{cache:'no-cache'});
    if(r.ok){const d=await r.json();if(d&&d.products&&d.products.length)return d}
  }catch(e){}
  const r2=await fetch('products.json',{cache:'no-cache'});
  return await r2.json();
}
async function showAnnouncement(){
  try{
    const r=await fetch('/api/announcement',{cache:'no-cache'});
    if(!r.ok)return;
    const a=await r.json();
    if(!a||!a.active||!a.text)return;
    if(a.until){const end=new Date(a.until+'T23:59:59');if(!isNaN(end.getTime())&&Date.now()>end.getTime())return}
    const bar=document.createElement('div');
    bar.id='omda-ann';
    bar.style.cssText='background:linear-gradient(135deg,#06D6A0,#0f9b78);color:#06302a;padding:12px 14px;text-align:center;font-weight:700;font-size:15px;line-height:1.45;position:relative;z-index:6;border-bottom:1px solid rgba(0,0,0,.06)';
    const span=document.createElement('span');
    span.textContent=a.text;
    if(a.link){
      const link=document.createElement('a');
      link.href=a.link;link.target='_blank';link.rel='noopener';
      link.style.cssText='color:#06302a;text-decoration:underline;text-underline-offset:2px';
      link.appendChild(span);bar.appendChild(link);
    } else bar.appendChild(span);
    document.body.insertBefore(bar,document.body.firstChild);
  }catch(e){}
}
showAnnouncement();
loadCatalog().then(d=>{
  DATA=d;const s=d.shop;
  $('shopName').textContent=s.name;$('tagline').textContent=s.tagline;$('addr').textContent=s.address;$('note').textContent=s.note;
  if(s.since)$('since').textContent='من '+s.since;
  ['askTop','askEmpty','askFoot'].forEach(i=>$(i).href=wa('السلام عليكم، عندي استفسار'));
  $('map').href=s.maps||'#';
  Object.keys(cart).forEach(i=>{if(!byId(i))delete cart[i]});
  cats();render();
}).catch(()=>{$('grid').innerHTML='<div class="muted" style="padding:24px;text-align:center">مش قادر أحمّل المنتجات دلوقتي، جرّب تحديث الصفحة.</div>'});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
