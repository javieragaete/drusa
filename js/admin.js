// Acceso real: el servidor valida correo y contraseña (POST /api/admin/login) y los pedidos vienen de la base de datos.
const SK='drusa-admin-session';

const API = String(window.DRUSA_API_BASE || '').replace(/\/$/, '');
const STATUS = ['Recibido','Preparando','Despachado','Entregado','Cancelado'];
const $ = s => document.querySelector(s);
const money = v => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(v);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let loading=true;
let orders = [], ordersTotal = 0, ordersError = '';
const getOrders = () => orders;
let timer, tab = 'resumen';
const flash = m => { const t = $('#toast'); t.textContent = m; t.classList.add('visible'); clearTimeout(timer); timer = setTimeout(() => t.classList.remove('visible'), 1800); };
let inventory=null, catalogError=false;
async function loadCatalog(){
 const r=await api('/api/admin/products');
 catalogError=r.status!==200 || !Array.isArray(r.data?.products);
 inventory=catalogError?null:r.data.products;
 $('#export').disabled=!inventory;
 if(tab==='productos')render();
}

function session() { try { const s = JSON.parse(sessionStorage.getItem(SK) || 'null'); if (s && typeof s.token === 'string' && Date.parse(s.expiresAt) > Date.now()) return s; } catch {} return null; }
async function api(path, { method = 'GET', body } = {}) {
 const s = session();
 try {
  const r = await fetch(API + path, { method, headers: { ...(body && { 'Content-Type': 'application/json' }), ...(s && { Authorization: 'Bearer ' + s.token }) }, body: body && JSON.stringify(body) });
  let data = null; try { data = await r.json(); } catch {}
  return { status: r.status, data };
 } catch { return { status: 0, data: null }; }
}
async function loadOrders() {
 ordersError = '';
 const r = await api('/api/admin/orders?limit=100');
 if (r.status === 401) { try { sessionStorage.removeItem(SK); } catch {} location.reload(); return; }
 if (r.status === 200) { orders = r.data.orders || []; ordersTotal = r.data.total || orders.length; }
 else ordersError = r.status === 0 ? 'No pudimos conectar con el servidor.' : 'No se pudieron cargar los pedidos.';
}
function gate() { const ok = Boolean(session()); $('#login').hidden = ok; $('#panel').hidden = !ok; if (ok) { render(); refresh(); loadCatalog(); } }
$('#login-form').addEventListener('submit', async e => {
 e.preventDefault();
 const btn = e.currentTarget.querySelector('[type="submit"]'), err = $('#login-error');
 btn.disabled = true; err.hidden = true;
 const r = await api('/api/admin/login', { method: 'POST', body: { email: $('#email').value.trim(), password: $('#code').value } });
 btn.disabled = false;
 if (r.status === 200) { try { sessionStorage.setItem(SK, JSON.stringify({ token: r.data.token, expiresAt: r.data.expiresAt })); } catch {} $('#code').value = ''; gate(); return; }
 err.textContent = r.status === 0 ? 'No pudimos conectar con el servidor.' : r.status === 429 ? 'Demasiados intentos. Intenta más tarde.' : 'Correo o contraseña incorrectos.';
 err.hidden = false;
});
$('#logout').addEventListener('click', () => { try { sessionStorage.removeItem(SK); } catch {} location.reload(); });
$('#export').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(inventory, null, 1)], {type:'application/json'})); a.download = 'catalogo-drusa.json'; a.click(); URL.revokeObjectURL(a.href); });
$('#export').disabled=true;
function fields(p){
 return p.variants.map(v=>`<form class="variant" data-id="${v.id}">
 <strong>${esc(v.aroma)} · ${esc(v.size)}</strong>
 <label>Precio ($)<input name="priceCLP" type="number" min="1" max="10000000" required value="${v.priceCLP}"></label>
 <label>Stock<input name="stock" type="number" min="0" max="1000000" required value="${v.stock}"></label>
 <label>Alerta de stock<input name="criticalStock" type="number" min="0" max="1000000" required value="${v.criticalStock}"></label>
 <label><input name="active" type="checkbox" ${v.active?'checked':''}> Activa</label>
 <button class="primary">Guardar</button></form>`).join('');
}

let request=0;
async function refresh(){
 const n=++request;
 loading=true;
 render();
 await loadOrders();
 if(n!==request)return;
 loading=false;
 if(tab!=='productos' && tab!=='informes') render();
}
function go(section,filter=''){
 tab=section;
 render();
 if(filter && $('#filter')){ $('#filter').value=filter; filterRows(); }
 window.scrollTo(0,0);
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-tab]');
 if(b) go(b.dataset.tab,b.dataset.filter);
 if(e.target.closest('#refresh'))refresh();
});
function render(){
 document.querySelectorAll('nav [data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false'));
 $('#tools').hidden=tab!=='productos';
 $('#view').innerHTML=({resumen:overview,productos:catalog,pedidos:orderList,informes:reports})[tab]();
}
const notice=()=>loading?'Cargando pedidos…':ordersError|| (ordersTotal>orders.length?`Últimos ${orders.length} de ${ordersTotal} pedidos`:'');
const reload='<button id="refresh">↻ Actualizar</button>';
const heading=(title,action='')=>`<div class="bar"><h1>${title}</h1>${action}</div>`;
function overview(){
 const count=status=>loading||ordersError?'—':orders.filter(o=>o.status===status).length;
 const pending=orders.filter(o=>o.status==='Recibido');
 return heading('Resumen',reload)+`
 <section class="hero"><small>GESTIÓN DE TIENDA</small><h2>¿Por dónde empezamos?</h2>
 <button class="primary" data-tab="pedidos" data-filter="Recibido">Ver pedidos nuevos →</button>
 <button data-tab="productos">Editar productos</button></section>
 <div class="stats">${[['Recibido','Por atender'],['Preparando','En preparación'],['Despachado','En camino']].map(([key,label])=>`<button data-tab="pedidos" data-filter="${key}">${label}<strong>${count(key)}</strong></button>`).join('')}
 <button data-tab="pedidos">Pedidos vigentes (incluye pendientes)<strong>${loading||ordersError?'—':money(orders.reduce((n,o)=>n+(o.status==='Cancelado'?0:Number(o.totalCLP)),0))}</strong></button></div>
 <div class="bar"><h2>Pedidos por atender</h2><button data-tab="pedidos">Ver todos →</button></div>
 <p role="status">${esc(notice())}</p>
 ${loading||ordersError?'':pending.slice(0,4).map(order).join('')||'<p class="empty">Estás al día. No hay pedidos nuevos.</p>'}`;
}
function search(label,options){
 return `<div class="search"><input type="search" id="query" aria-label="${label}" placeholder="${label}"><select id="filter" aria-label="Filtrar resultados">${options.map((o,i)=>`<option value="${i?esc(o):''}">${esc(o)}</option>`).join('')}</select></div><p id="results" role="status"></p>`;
}
function catalog(){
 if(!inventory)return catalogError?'<p>No pudimos cargar el catálogo.</p><button id="retry">Reintentar</button>':'Cargando productos…';
 return heading('Productos','<button class="primary" id="add-product">+ Agregar producto</button>')+`<p class="info">Guarda cada variante para actualizar la tienda. Con stock cero se muestra agotada. Las variantes inactivas se ocultan.</p>
 ${search('Buscar producto o aroma',['Todas las categorías',...new Set(inventory.map(p=>p.category))])}
 ${inventory.map(p=>`<details class="item" data-p="${esc(p.id)}" data-group="${esc(p.category)}">
 <summary><img loading="lazy" alt="" src="${esc(p.image)}"><b>${esc(p.name)}</b><span class="visibility">${p.active===false?'Oculto':'Visible'}</span></summary>
 <label><input type="checkbox" data-f="visible" ${p.active===false?'':'checked'}> Mostrar en la tienda</label>
 ${fields(p)}</details>`).join('')}`;
}
function order(o){
 return `<article class="item" data-group="${esc(o.status)}">
 <div><b>#${esc(o.id)}</b><small>${new Date(o.date).toLocaleDateString('es-CL')}</small></div>
 <div>${esc(o.customer.name)}<small>${esc(o.customer.email)}</small></div>
 <div>${esc(o.shippingAddress.address)}<small>${esc(o.shippingAddress.communeRegion)}</small></div>
 <div><b>${money(o.totalCLP)}</b><small>Pago · ${esc(o.paymentStatus)}</small></div>
 <select data-id="${esc(o.id)}" data-f="status" aria-label="Estado del pedido ${esc(o.id)}">${STATUS.map(st=>`<option ${st===o.status?'selected':''}>${st}</option>`).join('')}</select></article>`;
}
function orderList(){
 return heading('Pedidos',reload)+`<p role="status">${esc(notice())}</p>`+(loading||ordersError?'':orders.length?search('Buscar número, cliente o correo',['Todos los estados',...STATUS])+orders.map(order).join(''):'<p class="empty">Aquí aparecerán tus pedidos.</p>');
}
function filterRows(){
 const normalize=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 let count=0;
 document.querySelectorAll('.item').forEach(row=>{
 row.hidden=!!($('#filter').value && row.dataset.group!==$('#filter').value)||!normalize(row.textContent).includes(normalize($('#query').value.trim()));
 if(!row.hidden)count++;
 });
 $('#results').textContent=count?count+' resultado'+(count===1?'':'s'):'Sin resultados. Prueba otra búsqueda o cambia el filtro.';
}
$('#view').addEventListener('input',e=>{if(e.target.matches('#query,#filter'))filterRows()});
async function updateOrder(t){
 const o=orders.find(o=>String(o.id)===t.dataset.id);
 const next=t.value;
 if(!confirm(`¿Cambiar el pedido #${o.id} de «${o.status}» a «${next}»?`)){t.value=o.status;return}
 t.disabled=true;
 const r=await api('/api/admin/orders/'+encodeURIComponent(o.id),{method:'PATCH',body:{estadoPedido:next}});
 t.disabled=false;
 if(r.status!==200){t.value=o.status;flash('No se pudo actualizar el pedido');return}
 o.status=next;
 t.closest('article').dataset.group=next;
 if(tab==='resumen') render();
 else if(tab==='pedidos' && $('#filter')) filterRows();
 flash('Estado actualizado');
}

$('#view').addEventListener('click',e=>{if(e.target.id==='retry')loadCatalog()});
$('#view').addEventListener('change',async e=>{
 const t=e.target;
 if(t.dataset.f==='status')return updateOrder(t);
 if(t.dataset.f!=='visible')return;
 const section=t.closest('details'),p=inventory.find(x=>x.id===section.dataset.p);
 t.disabled=true;
 const r=await api('/api/admin/visibility',{method:'PATCH',body:{id:p.id,active:t.checked}});
 t.disabled=false;
 if(r.status!==200){t.checked=p.active;return flash('No se pudo guardar la visibilidad')}
 p.active=t.checked;
 section.querySelector('.visibility').textContent=p.active?'Visible':'Oculto';
 flash('Visibilidad actualizada');
});
$('#view').addEventListener('submit',async e=>{
 const f=e.target;
 if(!f.matches('.variant'))return;
 e.preventDefault();
 const v=inventory.flatMap(p=>p.variants).find(v=>String(v.id)===f.dataset.id);
 const body={};
 for(const input of f.querySelectorAll('input')){
  const value=input.type==='checkbox'?input.checked:input.valueAsNumber;
  if(value!==v[input.name])body[input.name]=value;
 }
 if(!Object.keys(body).length)return flash('Sin cambios');
 for(const el of f.elements)el.disabled=true;
 const r=await api('/api/admin/variants/'+v.id,{method:'PATCH',body});
 for(const el of f.elements)el.disabled=false;
 if(r.status!==200)return flash('No se pudo guardar la variante');
 Object.assign(v,r.data);
 for(const input of f.querySelectorAll('input')){
  if(input.type==='checkbox')input.checked=v.active;
  else input.value=v[input.name];
 }
 flash('Variante guardada');
});

gate();

const creator=document.createElement('dialog');
creator.id='creator';
creator.setAttribute('aria-labelledby','create-title');
creator.innerHTML=`<form id="new-product">
 <div class="bar"><h2 id="create-title">Agregar producto</h2><button type="button" id="dismiss" aria-label="Cerrar">✕</button></div>
 <p class="info">El producto aparecerá en la tienda al guardarlo.</p>
 <div class="create-grid">
 <div class="preview">
 <div class="photo-box"><span>Vista previa</span><img hidden alt="Foto del producto"></div>
 <b id="preview-name">Nombre del producto</b><span id="preview-price">Precio en pesos</span>
 <label>Enlace de la foto<input required type="url" pattern="https://.+" maxlength="255" placeholder="https://…" id="photo"></label>

 </div>
 <div class="inputs">
 <label>Nombre<input required maxlength="100" id="product-name" placeholder="Ej. Vela de lavanda"></label>
 <label>Categoría<select id="category" required><option value="">Elige una categoría</option>${[...new Set(PRODUCTS.map(p=>p.category))].map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>
 <div class="pair"><label>Precio (CLP)<input required type="number" min="1" max="10000000" step="1" id="price" placeholder="12990"></label>
 <label>Formato<input required maxlength="40" id="format" placeholder="Ej. 200 g o Unidad"></label></div>
 <label>Aroma (opcional)<input id="scent" maxlength="70" placeholder="Ej. Lavanda"></label>
 <label>Stock inicial<input required type="number" min="0" max="1000000" value="0" id="initial-stock"></label>
 <label>Descripción (opcional)<textarea id="description" rows="3" maxlength="800" placeholder="¿Qué lo hace especial?"></textarea></label>
 </div></div>
 <p role="alert" id="create-error" class="err"></p>
 <div class="actions"><button type="button" id="cancel">Cancelar</button><button class="primary" id="create-save">Guardar producto</button></div>
 </form>`;
document.body.append(creator);
const form=$('#new-product'), photo=$('#photo'), preview=$('.photo-box img');

function updatePreview(){
 $('#preview-name').textContent=$('#product-name').value.trim()||'Nombre del producto';
 $('#preview-price').textContent=$('#price').value?money($('#price').value):'Precio en pesos';
}
$('#view').addEventListener('click',e=>{
 if(!e.target.closest('#add-product'))return;
 form.reset();updatePreview();
 preview.hidden=true;preview.removeAttribute('src');
 $('#create-error').textContent='';$('#create-save').disabled=false;
 creator.showModal();creator.scrollTop=0;
});
$('#cancel').onclick=$('#dismiss').onclick=()=>creator.close();
form.addEventListener('input',updatePreview);
photo.oninput=()=>{
 preview.hidden=!photo.validity.valid;
 if(!preview.hidden)preview.src=photo.value;
};
form.onsubmit=async e=>{
 e.preventDefault();

 const name=$('#product-name').value.trim(),label=$('#format').value.trim();
 const error=$('#create-error');
 if(!name||!label){error.textContent='Completa el nombre y el formato.';return}
 if(inventory.some(p=>p.name.toLowerCase()===name.toLowerCase())){
  error.textContent='Ya existe un producto con ese nombre. Usa otro nombre o edita el existente.';return;
 }
 const body={name,category:$('#category').value,image:photo.value,description:$('#description').value.trim(),
  size:label,priceCLP:Number($('#price').value),stock:Number($('#initial-stock').value),aroma:$('#scent').value.trim()||'Original'};
 $('#create-save').disabled=true;
 const r=await api('/api/admin/products',{method:'POST',body});
 $('#create-save').disabled=false;
 if(r.status!==201){error.textContent=r.data?.error?.message||'No se pudo guardar el producto.';return}
 creator.close();await loadCatalog();go('productos');flash('Producto agregado');

};

const chileDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'});
function monthKey(date){return chileDate.format(date).slice(0,7)}
function reports(){
 return heading('Informes mensuales')+`
 <form id="period" class="item">
 <label>Mes del pedido<input type="month" name="month" value="${monthKey(new Date())}" required pattern="[0-9]{4}-(0[1-9]|1[0-2])"></label>
 <button class="primary">Generar informe</button>
 <p>Incluye todos los pedidos del mes, incluso los cancelados. Después puedes imprimir o guardar el informe en PDF.</p>
 </form><div id="report" aria-live="polite"></div>`;
}
$('#view').addEventListener('change',e=>{
 if(e.target.name==='month')$('#report').replaceChildren();
});
$('#view').addEventListener('submit',async e=>{
 if(e.target.id!=='period')return;
 e.preventDefault();
 const picker=e.target.elements.month,month=picker.value,button=e.target.querySelector('button'),output=$('#report');
 button.disabled=picker.disabled=true;
 const found=[],seen=new Set();
 let total;
 try{
  do{
   output.textContent='Revisando pedidos… '+seen.size;
   const {status,data}=await api('/api/admin/orders?limit=100&offset='+seen.size);
   if(!output.isConnected)return;
   if(status!==200||!Array.isArray(data?.orders)||!Number.isSafeInteger(Number(data.total)))throw Error();
   total??=Number(data.total);
   if(Number(data.total)!==total||(!data.orders.length&&seen.size<total))throw Error();
   for(const o of data.orders){
    if(seen.has(String(o.id))||!o.date||!Number.isFinite(Number(o.totalCLP)))throw Error();
    seen.add(String(o.id));
    if(monthKey(new Date(o.date))===month)found.push(o);
   }
  }while(seen.size<total);
  if(seen.size!==total)throw Error();
  output.innerHTML=monthlyReport(month,found.sort((a,b)=>new Date(a.date)-new Date(b.date)));
  output.querySelector('button').onclick=()=>{
   const previous=document.title;
   document.title='Drusa-pedidos-'+month;
   window.print();
   document.title=previous;
  };
 }catch{
  output.textContent='No pudimos comprobar todos los pedidos. Revisa tu conexión y vuelve a generar el informe.';
 }finally{button.disabled=picker.disabled=false}
});
function monthlyReport(month,rows){
 const period=new Date(month+'-01T12:00Z').toLocaleDateString('es-CL',{month:'long',year:'numeric',timeZone:'America/Santiago'});
 const active=rows.filter(x=>x.status!=='Cancelado');
 const sum=state=>money(active.reduce((n,x)=>n+(x.paymentStatus===state?Number(x.totalCLP):0),0));
 const day=d=>chileDate.format(new Date(d)).split('-').reverse().join('/');
 const metric=(label,value)=>`<div>${label}<strong>${value}</strong></div>`;
 return `<div class="bar"><button class="primary">Imprimir o guardar PDF</button></div>
 <section id="sheet"><div class="logo">DRÛSA</div><h2>Informe mensual de pedidos</h2>
 <p><b>${period}</b> · Generado el ${day(new Date())} · Hora de Chile continental</p>
 <div class="stats">${metric('Pedidos totales',rows.length)}${metric('Cancelados',rows.length-active.length)}${metric('Pagado',sum('Pagado'))}${metric('Pendiente de pago',sum('Pendiente'))}</div>
 <p>Montos en pesos chilenos, con despacho incluido. Los importes pagados y pendientes excluyen pedidos cancelados. El mes corresponde a la fecha del pedido, no a la del pago.</p>
 ${rows.length?`<div class="ledger"><table><thead><tr>${['Pedido','Fecha','Cliente','Estado','Pago','Total'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead>
 <tbody>${rows.map(o=>`<tr>${['#'+o.id,day(o.date),o.customer.name,o.status,o.paymentStatus,money(o.totalCLP)].map(v=>'<td>'+esc(v)+'</td>').join('')}</tr>`).join('')}</tbody></table></div>`:'<p>No se registraron pedidos en este mes.</p>'}
 </section>`;
}

$('#reveal').onclick=()=>{
 const show=$('#code').type==='password';
 $('#code').type=show?'text':'password';
 $('#reveal').textContent=show?'Ocultar':'Mostrar';
 $('#reveal').setAttribute('aria-label',$('#reveal').textContent+' contraseña');
};
