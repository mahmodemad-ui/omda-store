let DATA, cart = JSON.parse(localStorage.getItem('omda_cart')||'{}'), cat='الكل', term='';
const $=id=>document.getElementById(id);
const norm=s=>(s||'').toString().toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[\u064B-\u0652\u0640]/g,'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
const money=n=>Number(n).toLocaleString('ar-EG',{maximumFractionDigits:2})+' ج.م';
const byId=id=>DATA.products.find(p=>p.id===id);
function save(){localStorage.setItem('omda_cart',JSON.stringify(cart))}
function maxQty(p){return typeof p.stock==='number'?p.stock:99}
function setQty(id,q){const p=byId(id);q=Math.max(0,Math.min(q,maxQty(p)));if(q)cart[id]=q;else delete cart[id];save();render()}
function stepper(id){return `<div class="step"><button data-a="+" data-id="${id}" aria-label="زيادة">+</button><b>${cart[id]}</b><button data-a="-" data-id="${id}" aria-label="نقص">−</button></div>`}
function render(){
  const q=norm(term);
  const list=DATA.products.filter(p=>(cat==='الكل'||p.category===cat)&&(!q||norm(p.name+' '+(p.company||'')+' '+p.category).includes(q)));
  $('count').textContent=list.length+' منتج';
  $('empty').hidden=list.length>0;
  $('grid').innerHTML=list.map(p=>{
    const out=p.stock===0;
    return `<article class="card">${p.sample?'<span class="sample">مثال</span>':''}<h3>${p.name}</h3><div class="co">${p.company||p.category}</div>
    <div class="price">${money(p.price)} <small>/ ${p.unit||'قطعة'}</small></div>
    ${out?'<div class="out">غير متاح حاليًا</div>':(p.stock<=3?`<div class="low">باقي ${p.stock.toLocaleString('ar-EG')} بس</div>`:'')}
    ${cart[p.id]?stepper(p.id):`<button class="add" data-a="+" data-id="${p.id}" ${out?'disabled':''}>أضف للسلة</button>`}</article>`}).join('');
  const ids=Object.keys(cart),n=ids.reduce((s,i)=>s+cart[i],0),sum=ids.reduce((s,i)=>s+cart[i]*byId(i).price,0);
  $('cartBar').hidden=!n;$('cartCount').textContent=n.toLocaleString('ar-EG')+' منتج';$('cartTotal').textContent=money(sum);
  $('sum').textContent=money(sum);
  $('lines').innerHTML=ids.map(i=>{const p=byId(i);return `<li><div class="n">${p.name}<small>${money(p.price)} × ${cart[i].toLocaleString('ar-EG')} = ${money(p.price*cart[i])}</small></div>${stepper(i)}</li>`}).join('');
  if(!n)$('sheet').hidden=true;
}
function cats(){
  $('cats').innerHTML=['الكل',...DATA.categories].map(c=>`<button class="chip ${c===cat?'on':''}" data-c="${c}">${c}</button>`).join('');
}
function order(){
  const ids=Object.keys(cart);let t=`طلب جديد من متجر ${DATA.shop.name}\n\n`;let sum=0;
  ids.forEach((i,k)=>{const p=byId(i);sum+=p.price*cart[i];t+=`${k+1}) ${p.name} × ${cart[i]} = ${p.price*cart[i]} ج.م\n`});
  t+=`\nالإجمالي: ${sum} ج.م`;
  if($('cname').value.trim())t+=`\nالاسم: ${$('cname').value.trim()}`;
  if($('cnote').value.trim())t+=`\nملاحظات: ${$('cnote').value.trim()}`;
  t+=`\n(استلام من المحل)`;
  location.href=`https://wa.me/${DATA.shop.whatsapp}?text=${encodeURIComponent(t)}`;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.a){const id=b.dataset.id;setQty(id,(cart[id]||0)+(b.dataset.a==='+'?1:-1))}
  else if(b.dataset.c){cat=b.dataset.c;cats();render()}
});
$('q').addEventListener('input',e=>{term=e.target.value;render()});
$('cartBar').onclick=()=>$('sheet').hidden=false;
$('close').onclick=()=>$('sheet').hidden=true;
$('sheet').onclick=e=>{if(e.target.id==='sheet')$('sheet').hidden=true};
$('send').onclick=order;
$('clear').onclick=()=>{cart={};save();render()};
fetch('products.json',{cache:'no-cache'}).then(r=>r.json()).then(d=>{
  DATA=d;$('shopName').textContent=d.shop.name;$('tagline').textContent=d.shop.tagline;$('addr').textContent=d.shop.address;$('note').textContent=d.shop.note;
  Object.keys(cart).forEach(i=>{if(!byId(i))delete cart[i]});
  cats();render();
});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
