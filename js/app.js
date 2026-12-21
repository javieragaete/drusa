// Capture image events even for cards inserted by filters or lazy loading.
function finishImage(event) {
 const image = event.target;
 if (image instanceof HTMLImageElement) image.classList.remove('skeleton');
}
document.addEventListener('load', finishImage, true);
document.addEventListener('error', finishImage, true);
for (const image of document.querySelectorAll('img.skeleton')) {
 if (image.complete) image.classList.remove('skeleton');
}

function setDetailImage(src) {
 const image = document.querySelector('#detail-photo');
 if (image.getAttribute('src') === src) return;
 image.src = src;
 image.classList.toggle('skeleton', !image.complete);
}

async function startStore(){
const $ = s => document.querySelector(s);
try {
 const response = await fetch('/api/products',{cache:'no-store',signal:AbortSignal.timeout(15000)});
 if (!response.ok) throw Error();
 const {products} = await response.json();
 const catalog = products.map(product=>{
  const base=PRODUCTS.find(p=>p.id===product.id);
  const variants=product.variants;
  const aromas=[...new Set(variants.map(v=>v.aroma))].map(name=>({
   ...base?.aromas.find(a=>a.name===name), name,
   available:variants.some(v=>v.aroma===name && v.stock>0)
  }));
  const sizes=[...new Set(variants.map(v=>v.size))].map(label=>({
   ...base?.sizes.find(s=>s.label===label),label
  }));
  return {usage:[],tagline:'',alt:product.name,...base,...product,image:product.imageUrl||base?.image,aromas,sizes};
 });
 PRODUCTS.splice(0,PRODUCTS.length,...catalog);
} catch {
 for(const el of document.querySelectorAll('#products,#cat-grid,#featured-track'))
  el.textContent='No pudimos cargar el catálogo. Vuelve a cargar la página para intentarlo de nuevo.';
 return;
}
const money = v => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(v);
const normalize = v => v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const find = id => PRODUCTS.find(p => p.id === id);
const shown = () => PRODUCTS.filter(p => p.visible !== false);
const variant = i => find(i.id)?.variants.find(v=>v.aroma===i.aroma && v.size===find(i.id).sizes[i.size]?.label);
const limit = i => Math.min(99,variant(i)?.stock||0);
const line = i => variant(i).priceCLP * i.qty;
let category = 'Todos', formatFilter = 'Todos', minPriceFilter = 0, maxPriceFilter = 0, pendingMinPrice = 0, pendingMaxPrice = 0, cart = [], toastTimer;
const sel = Object.fromEntries(PRODUCTS.map(p => [p.id, {aroma:Math.max(0, p.aromas.findIndex(a => a.available !== false)), size:0}]));
const toast = m => { $('#toast').textContent = m; $('#toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2500); };

try {
 const saved = JSON.parse(localStorage.getItem('drusa-cart-v3') || '[]');
 if(Array.isArray(saved)) for(const i of saved){
  if(!i || !Number.isInteger(i.qty) || i.qty<1) continue;
  const p=find(i.id), v=p?.variants.find(v=>v.id===i.variantId);
  if(!v || !v.stock || cart.some(row=>row.variantId===v.id)) continue;
  cart.push({id:p.id,variantId:v.id,aroma:v.aroma,size:p.sizes.findIndex(s=>s.label===v.size),qty:Math.min(99,i.qty,v.stock)});
 }
} catch { /* el catálogo funciona sin almacenamiento */ }

const categories = ['Todos', ...new Set(shown().map(p => p.category))];
if ($('.filters')) $('.filters').innerHTML = categories.map((c,i) => `<button class="filter ${i===0?'active':''}" aria-pressed="${i===0}" data-category="${esc(c)}">${esc(c)}</button>`).join('');
const formats = ['Todos', ...new Set(shown().flatMap(p => p.sizes.map(size => size.label)).filter(Boolean))];
if ($('#format-filter')) $('#format-filter').innerHTML = formats.map(format => `<option value="${esc(format)}">${format === 'Todos' ? 'Todos los formatos' : esc(format)}</option>`).join('');
const allPrices = shown().flatMap(p => p.variants.map(v => v.priceCLP)); if(!allPrices.length) allPrices.push(0);
const minPrice = Math.min(...allPrices);
const maxPrice = Math.max(...allPrices);
minPriceFilter = pendingMinPrice = minPrice;
maxPriceFilter = pendingMaxPrice = maxPrice;
for (const id of ['price-min-filter', 'price-max-filter']) {
 const input = $('#'+id);
 if (!input) continue;
 input.min = String(minPrice);
 input.max = String(maxPrice);
 input.step = '100';
 input.value = String(id === 'price-min-filter' ? minPrice : maxPrice);
}
function syncPriceRange(activeInput) {
 const range = $('.price-range');
 if (!range) return;
 const span = maxPrice - minPrice;
 const start = span ? ((pendingMinPrice - minPrice) / span) * 100 : 0;
 const end = span ? ((pendingMaxPrice - minPrice) / span) * 100 : 100;
 range.style.setProperty('--range-start', start+'%');
 range.style.setProperty('--range-end', end+'%');
 if (activeInput) {
  $('#price-min-filter').style.zIndex = activeInput.id === 'price-min-filter' ? '5' : '4';
  $('#price-max-filter').style.zIndex = activeInput.id === 'price-max-filter' ? '5' : '4';
 }
}
syncPriceRange();
if ($('#price-min-value')) $('#price-min-value').textContent = money(minPrice);
if ($('#price-max-value')) $('#price-max-value').textContent = money(maxPrice);
function setCategory(c) {
 category = c;
 document.querySelectorAll('.filter').forEach(x => { const on = x.dataset.category === c; x.classList.toggle('active', on); x.setAttribute('aria-pressed', on); });
 renderProducts();
}
$('.filters')?.addEventListener('click', e => { const b = e.target.closest('[data-category]'); if (b) setCategory(b.dataset.category); });
$('#format-filter')?.addEventListener('change', e => {
 formatFilter = e.target.value;
 renderProducts();
});
$('#price-min-filter')?.addEventListener('input', e => {
 pendingMinPrice = Number(e.target.value);
 if (pendingMinPrice > pendingMaxPrice) {
  pendingMaxPrice = pendingMinPrice;
  $('#price-max-filter').value = String(pendingMaxPrice);
 }
 $('#price-min-value').textContent = money(pendingMinPrice);
 $('#price-max-value').textContent = money(pendingMaxPrice);
 syncPriceRange(e.target);
});
$('#price-max-filter')?.addEventListener('input', e => {
 pendingMaxPrice = Number(e.target.value);
 if (pendingMaxPrice < pendingMinPrice) {
  pendingMinPrice = pendingMaxPrice;
  $('#price-min-filter').value = String(pendingMinPrice);
 }
 $('#price-min-value').textContent = money(pendingMinPrice);
 $('#price-max-value').textContent = money(pendingMaxPrice);
 syncPriceRange(e.target);
});
$('#apply-price')?.addEventListener('click', () => {
 minPriceFilter = pendingMinPrice;
 maxPriceFilter = pendingMaxPrice;
 renderProducts();
});
$('#clear-filters')?.addEventListener('click', () => {
 category = 'Todos';
 minPriceFilter = pendingMinPrice = minPrice;
 maxPriceFilter = pendingMaxPrice = maxPrice;
 formatFilter = 'Todos';
 if ($('#format-filter')) $('#format-filter').value = 'Todos';
 if ($('#price-min-filter')) $('#price-min-filter').value = String(minPrice);
 if ($('#price-max-filter')) $('#price-max-filter').value = String(maxPrice);
 if ($('#price-min-value')) $('#price-min-value').textContent = money(minPrice);
 if ($('#price-max-value')) $('#price-max-value').textContent = money(maxPrice);
 syncPriceRange();
 if ($('#search')) $('#search').value = '';
 setCategory('Todos');
});
const mobileCategories = $('#mobile-categories');
if (mobileCategories) {
 const preferred = ['Difusores', 'Home Spray', 'Aura Spray', 'Velas'];
 const available = categories.slice(1);
 const links = [...new Set([...preferred.filter(c=>available.includes(c)), ...available])];
 mobileCategories.innerHTML = links.map(c => `<a href="tienda.html?categoria=${encodeURIComponent(c)}#tienda">${esc(c)}</a>`).join('');
 const mobile = matchMedia('(max-width: 560px)');
 const section = $('#categorias');
 const favorites = $('.featured');
 const placeCategories = () => {
  if (mobile.matches) {
   section.parentElement.prepend(section);
  } else {
   favorites.after(section);
  }
 };
 placeCategories();
 mobile.addEventListener('change', placeCategories);
}
const categoryGrid = $('#cat-grid');
if (categoryGrid) {
 categoryGrid.innerHTML = categories.slice(1).map(c => { const p = shown().find(x => x.category === c); return `<button class="cat" data-cat="${esc(c)}"><img class="skeleton" src="${esc(p.image)}" alt=""><b>${esc(c)}</b><span>Ver categoría</span></button>`; }).join('');
 categoryGrid.addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; if (!$('#tienda')) {
  location.href = 'tienda.html?categoria=' + encodeURIComponent(b.dataset.cat) + '#tienda';
  return;
 }
 setCategory(b.dataset.cat); $('#tienda').scrollIntoView({behavior:'smooth'}); });
}

function photo(p, aroma, size) {
 return p.sizes.length > 1 ? p.sizes[size].image || p.image : aroma?.image || p.image;
}
function renderProducts() {
 const q = normalize($('#search').value.trim());
 const list = shown().filter(p => {
  const matchesPrice = p.variants.some(v => (formatFilter==='Todos'||v.size===formatFilter) && v.priceCLP >= minPriceFilter && v.priceCLP <= maxPriceFilter);
  return (category === 'Todos' || p.category === category)
   && (formatFilter === 'Todos' || p.sizes.some(size => size.label === formatFilter))
   && matchesPrice
   && normalize([p.name, p.category, p.tagline, p.description, ...p.sizes.map(x => x.label), ...p.aromas.flatMap(a => [a.name, a.desc])].join(' ')).includes(q);
 });
 $('#result-count').textContent = `${list.length} ${list.length === 1 ? 'producto' : 'productos'}`;
 $('#empty').hidden = list.length > 0;
 $('#products').innerHTML = list.map(p => {
  const prices = p.variants.map(v=>v.priceCLP);
  const off = p.aromas.every(a=>a.available===false);
  const title = p.name.startsWith(p.category+' · ') ? p.name.slice(p.category.length+3) : p.name;
  return `<article class="product">
   <button type="button" class="product-open" data-detail="${esc(p.id)}" aria-haspopup="dialog">
    <span class="product-media"><img class="skeleton" loading="lazy" src="${esc(p.image)}" alt="">
     ${off?'<span class="sold">Agotado</span>':''}</span>
    <span class="product-teaser">
     <span class="product-cat">${esc(p.category)}</span>
     <span class="product-title">${esc(title)}</span>
     <span class="product-preview-price">${new Set(prices).size>1?'Desde ':''}${money(Math.min(...prices))}</span>
     <span class="product-teaser-action">Ver producto <span aria-hidden="true">→</span></span>
    </span>
   </button></article>`;
 }).join('');
}
$('#search')?.addEventListener('input', renderProducts);

const detail = $('#product-dialog');
if (detail) {
 const content = $('#product-dialog-content');
 const close = $('#close-product-dialog');
 let p, s, images;
 function update() {
  const aroma=p.aromas[s.aroma], size=p.sizes[s.size];
  const current=photo(p,aroma,s.size);
  setDetailImage(current);
  $('#detail-photo').alt=[p.name,aroma.name,size.label].join(' · ');
  content.querySelectorAll('[data-pic]').forEach(b=>b.setAttribute('aria-pressed',images[b.dataset.pic]===current));
  $('#detail-aroma').textContent=aroma.desc || '';
  const v=variant({id:p.id,aroma:aroma.name,size:s.size});
  $('#detail-price').textContent=v?money(v.priceCLP):'';
  $('#detail-qty').max=Math.min(99,v?.stock||0);
  const off=!v?.stock;
  $('#detail-stock').textContent=off?'Agotado':'Disponible';
  $('#detail-add').disabled=off;
  $('#detail-add').textContent=off?'Agotado':'Agregar a la bolsa';
  $('#detail-qty').disabled=off;
 }
 function options(kind,label,items,index) {
  return `<fieldset><legend>${esc(label)}</legend><div class="chips">${items.map((item,i)=>
   `<label class="chip"><input type="radio" name="${kind}" value="${i}" ${index===i?'checked':''} ${item.available===false?'disabled':''}><span>${esc(item.name || item.label)}${item.available===false?' · agotado':''}</span></label>`).join('')}</div></fieldset>`;
 }
 $('#products').addEventListener('click',e=>{
  const card=e.target.closest('[data-detail]');
  if(!card) return;
  p=find(card.dataset.detail);
  s=sel[p.id];
  images=[...new Set([p.image,...p.aromas.map(a=>a.image),...p.sizes.map(z=>z.image)].filter(Boolean))];
  content.innerHTML=`<div class="product-dialog-layout">
   <div class="gallery"><img id="detail-photo" alt="">
   ${images.length>1?`<div class="thumbs">${images.map((src,i)=>`<button type="button" data-pic="${i}" aria-label="Ver fotografía ${i+1}"><img alt="" src="${esc(src)}"></button>`).join('')}</div>`:''}</div>
   <form class="product-dialog-info">
    <p class="product-cat">${esc(p.category)}</p>
    <h2 id="product-dialog-title">${esc(p.name)}</h2>
    <div class="detail-line" aria-live="polite"><strong id="detail-price"></strong><span id="detail-stock"></span></div>
    ${p.tagline?`<p class="tagline">${esc(p.tagline)}</p>`:''}
    <p class="desc">${esc(p.description)}</p>
    ${p.aromas.length>1?options('aroma',p.kind||'Aroma',p.aromas,s.aroma):''}
    <p id="detail-aroma"></p>
    ${p.sizes.length>1 || p.sizes[0].label!=='Unidad'?options('size','Formato',p.sizes,s.size):''}
    <div class="buy-actions"><label class="product-quantity"><span>Cantidad</span><input id="detail-qty" type="number" inputmode="numeric" required min="1" max="99" value="1"></label>
     <button class="add-button" id="detail-add" type="submit"></button></div>
    <p role="alert" id="limit-msg"></p>
    ${p.usage.length?`<details><summary>Cómo usarlo</summary><ul>${p.usage.map(u=>`<li>${esc(u)}</li>`).join('')}</ul></details>`:''}
   </form></div>`;
  update();
  detail.showModal();
  detail.scrollTop=0;
  close.focus({preventScroll:true});
 });
 content.addEventListener('change',e=>{
  if(e.target.type==='radio') {
   s[e.target.name]=Number(e.target.value);
   update();
  }
  $('#limit-msg').textContent='';
 });
 content.addEventListener('click',e=>{
  const b=e.target.closest('[data-pic]');
  if(!b) return;
  const src=images[b.dataset.pic];
  const kind=p.sizes.length>1?'size':'aroma';
  const items=kind==='size'?p.sizes:p.aromas;
  const index=items.findIndex(x=>x.image===src && x.available!==false);
  if(index>=0 && photo(p,p.aromas[s.aroma],s.size)!==src) {
   const input=content.querySelector(`input[name="${kind}"][value="${index}"]`);
   if(input) input.click();
  }
  setDetailImage(src);
  $('#detail-photo').alt=p.name+' · foto '+(Number(b.dataset.pic)+1);
  content.querySelectorAll('[data-pic]').forEach(x=>x.setAttribute('aria-pressed',x===b));
 });
 content.addEventListener('submit',e=>{
  e.preventDefault();
  if(p.aromas[s.aroma].available===false) return;
  const qty=$('#detail-qty').valueAsNumber, aroma=p.aromas[s.aroma].name, size=s.size;
  const ex=cart.find(i=>i.id===p.id && i.aroma===aroma && i.size===size);
  if(!Number.isInteger(qty)||qty<1||(ex?.qty||0)+qty>limit({id:p.id,aroma,size})) {
   $('#limit-msg').textContent='La cantidad supera el stock disponible o el límite de 99 unidades.';
   return;
  }
  if(ex) ex.qty+=qty;
  else cart.push({id:p.id,aroma,size,qty,variantId:variant({id:p.id,aroma,size}).id});
  save();
  detail.close();
  toast(`${qty} × ${p.name} en tu bolsa`);
 });
 close.addEventListener('click',()=>detail.close());
 detail.addEventListener('click',e=>{
  const r=detail.getBoundingClientRect();
  if(e.target===detail && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) detail.close();
 });
}
function save() { try { localStorage.setItem('drusa-cart-v3', JSON.stringify(cart)); } catch {} renderCart(); }
function variantLabel(p,i) {
 return [p.aromas.length>1 ? i.aroma : '',p.sizes[i.size].label].filter(Boolean).join(' · ');
}
function renderCart() {
 const count = cart.reduce((n,i) => n + i.qty, 0);
 $('#cart-count').textContent = count; $('#cart-count').hidden = count === 0;
 $('#checkout').disabled = cart.length === 0;
 const rows=cart.map((i,n)=>{
  const p=find(i.id);
  const src=photo(p,p.aromas.find(a=>a.name===i.aroma),i.size);
  return `<article class="bag-row"><img src="${esc(src)}" alt="">
   <div><h3>${esc(p.name)}</h3><small>${esc(variantLabel(p,i))} · ${money(variant(i).priceCLP)} c/u</small>
    <div class="bag-controls"><div><button data-action="minus" data-index="${n}" aria-label="Restar una unidad de ${esc(p.name)}" ${i.qty===1?'disabled':''}>−</button>
    <b>${i.qty}</b><button data-action="plus" data-index="${n}" aria-label="Sumar una unidad de ${esc(p.name)}" ${i.qty>=limit(i)?'disabled':''}>+</button></div>
    <button data-action="remove" data-index="${n}">Quitar</button></div>
   </div><strong>${money(line(i))}</strong></article>`;
 });
 $('#cart-items').innerHTML=rows.join('')||'<h3>Tu bolsa está vacía</h3><a class="button" href="tienda.html#tienda">Explorar la colección</a>';
 $('#mini-bag').innerHTML=cart.map(i=>{
  const p=find(i.id);
  return `<div><img src="${esc(photo(p,p.aromas.find(a=>a.name===i.aroma),i.size))}" alt=""><span>${i.qty} × ${esc(p.name)}<small>${esc(variantLabel(p,i))}</small></span><b>${money(line(i))}</b></div>`;
 }).join('');
 $('#bag-units').textContent=`Productos (${count})`;
 $('.bag-totals').hidden=!cart.length;

 $('#subtotal').textContent = money(cart.reduce((s,i) => s + line(i), 0));
}
$('#cart-items').addEventListener('click', e => {
 const b = e.target.closest('[data-action]'); if (!b) return;
 const n = Number(b.dataset.index), a = b.dataset.action;
 if (a === 'remove') cart.splice(n,1);
 else { cart[n].qty = Math.min(limit(cart[n]), cart[n].qty + (a === 'plus' ? 1 : -1)); if (cart[n].qty <= 0) cart.splice(n,1); }
 save(); $('#order-done').hidden = true;
});
let currentStep=0;
function bagStep(step){
 currentStep=step;
 const titles=['Mi bolsa','Datos y envío','Confirma tu pedido','Pedido de prueba guardado'];
 $('#cart-title').textContent=titles[step];
 $('#bag-note').textContent=step===2?'Webpay aún no está disponible. Esta prueba no realiza cobros ni envía pedidos.':'';
 ['#cart-items','#delivery','#review-bag','#order-done'].forEach((id,n)=>$(id).hidden=n!==step);
 ['#checkout','#review-next','#send-order'].forEach((id,n)=>$(id).hidden=n!==step);
 $('#mini-bag').hidden=step===0;
 $('#bag-back').hidden=step===0||step===3;
 $('#bag-back').textContent=step===1?'← Volver a mi bolsa':'← Editar envío';
 document.querySelectorAll('.progress-bag li').forEach((el,n)=>el.setAttribute('aria-current',n===Math.min(step,2)?'step':'false'));
 $('#cart').scrollTop=0;
 $('#cart-title').focus({preventScroll:true});
}
$('#open-cart').addEventListener('click',()=>{ $('#cart').showModal();bagStep(0) });
$('#close-cart').addEventListener('click',()=>$('#cart').close());
$('#checkout').onclick=()=>bagStep(1);
$('#bag-back').onclick=()=>bagStep(currentStep-1);
$('#delivery').onsubmit=e=>{
 e.preventDefault();
 const b=Blue.capture();
 if(!b)return;
 $('#review-bag').innerHTML=`<h3>Datos de contacto</h3><p>${esc($('#cust-name').value)}<br>${esc($('#cust-contact').value)}<br>${esc(b.phone)}</p>
 <h3>Blue Express · ${esc(b.mode)}</h3><p>${esc(b.destination)}<br>${esc(b.city)}, ${esc(b.region)}</p>`;
 bagStep(2);
};

$('#send-order').addEventListener('click', () => {
 const blue=Blue.capture();
 if(!blue || !cart.length)return;
 const name = $('#cust-name').value.trim(), contact = $('#cust-contact').value.trim();
 if (!name || !contact) { toast('Completa tu nombre y un contacto'); return; }
 const id = 'D-' + Date.now().toString(36).toUpperCase();
 const order = {id, blue, date:new Date().toISOString(), name, contact, status:'Pendiente', total:cart.reduce((s,i) => s + line(i), 0),
  items:cart.map(i => { const p = find(i.id); return {name:p.name, aroma:i.aroma, size:p.sizes[i.size].label, qty:i.qty, unit:variant(i).priceCLP}; })};
 try { const all = JSON.parse(localStorage.getItem('drusa-orders-v1') || '[]'); all.unshift(order); localStorage.setItem('drusa-orders-v1', JSON.stringify(all)); }
 catch { $('#bag-note').textContent='No pudimos guardar el pedido en este navegador.'; return; }
 $('#delivery').reset(); $('#point-map').hidden=true; $('#place-label').textContent='Calle, número y departamento'; cart = []; save();
 $('#order-done').textContent = `Pedido de prueba ${id} guardado en este navegador. No se ha enviado a DRÛSA.`; bagStep(3);
});

const header = $('header');
const onScroll = () => header.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, {passive:true}); onScroll();
document.addEventListener('click', e => {
 const b = e.target.closest('.button, .add-button'); if (!b || b.disabled) return;
 const r = b.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2;
 const x = e.detail === 0 ? r.width / 2 : e.clientX - r.left, y = e.detail === 0 ? r.height / 2 : e.clientY - r.top;
 const d = document.createElement('span');
 d.className = 'ripple'; d.style.cssText = `width:${size}px;height:${size}px;left:${x - size/2}px;top:${y - size/2}px`;
 b.appendChild(d); setTimeout(() => d.remove(), 700);
});

// Contacto y envío (se configuran en SITE, dentro de products.js)
const wa = String(SITE.whatsapp || '56956299098').replace(/\D/g, '');
if (wa) { const w = $('#wa'); w.href = `https://wa.me/${wa}?text=${encodeURIComponent('Hola, vengo desde la página web de Drusa y quiero consultar por productos')}`; w.hidden = false; }
if (SITE.shipping) { $('#envio p').textContent = SITE.shipping; $('#envio').hidden = false; }
if ($('#products')) {
 const params = new URLSearchParams(location.search);
 const requested = params.get('categoria');
 if (params.has('buscar')) $('#search').value = params.get('buscar');
 setCategory(categories.includes(requested) ? requested : 'Todos');
}
const track = $('#featured-track');
if (track) {
 const featuredCategories = ['Velas', 'Difusores', 'Aura Spray'];
 const cards = featuredCategories.map(c=>shown().find(p=>p.category===c)).filter(Boolean).map(p => `<a class="preview-card" href="tienda.html?categoria=${encodeURIComponent(p.category)}#tienda">
  <img class="skeleton" src="${esc(p.image)}" alt="${esc(p.alt)}">
  <span class="preview-category">${esc(p.category)}</span><strong>${esc(p.name)}</strong>
 </a>`).join('');
 if (cards) {
  const group = document.createElement("div");
  group.className = "featured-group";
  group.innerHTML = cards;
  track.replaceChildren(group);
  const viewport = track.parentElement;
  const fit = () => {
   const width = group.getBoundingClientRect().width;
   if (!width) return;
   track.style.setProperty("--featured-distance", `-${width}px`);
   const copies = Math.ceil(viewport.clientWidth / width);
   while (track.children.length > copies + 1) track.lastElementChild.remove();
   while (track.children.length < copies + 1) {
    const copy = group.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    for (const link of copy.querySelectorAll("a")) link.tabIndex = -1;
    track.append(copy);
   }
  };
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(viewport);
  observer.observe(group);
 }
}
renderCart();
if (new URLSearchParams(location.search).get('abrir') === 'bolsa') $('#open-cart')?.click();

}
startStore();
