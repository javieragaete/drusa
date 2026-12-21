// Gestión manual, sin credenciales ni solicitudes al transportista.
const Blue = (() => {
 const key='drusa-orders-v1';
 const tracking='https://www.blue.cl/';
 const read=()=>JSON.parse(localStorage.getItem(key)||'[]').filter(o=>o.blue);
 const price=n=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP'}).format(n);
 const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const fee=o=>o.blue.cost==null?'Por confirmar':price(o.blue.cost);
 const total=o=>o.blue.cost==null?'Por confirmar':price(o.total+o.blue.cost);
 function sessionEmail(){
  try{
   const user=JSON.parse(localStorage.getItem('drusa-session-v1'));
   if(user?.role==='user' && Date.parse(user.expiresAt)>Date.now())return user.email.toLowerCase();
  }catch{}
  return '';
 }
 function capture(){
  const form=document.querySelector('#delivery');
  for(const el of form.querySelectorAll('input:not([type=radio])'))el.value=el.value.trim();
  if(!form.reportValidity())return null;
  const data=Object.fromEntries(new FormData(form));
  return {mode:data.mode,region:data.region,city:data.city,destination:data.destination,phone:data.phone,
   owner:sessionEmail(),cost:null,tracking:'',state:'Por cotizar'};
 }
 function setup(){
  const form=document.querySelector('#delivery');
  if(!form)return;
  form.onchange=e=>{
   if(e.target.name!=='mode')return;
   const point=e.target.value==='Punto Blue Express';
   document.querySelector('#place-label').textContent=point?'Nombre y dirección del punto':'Calle, número y departamento';
   document.querySelector('#point-map').hidden=!point;
   form.elements.destination.value='';
  };

 }
 function details(o){
  const b=o.blue;
  return `<div class="bx-summary"><b>#${escape(o.id)} · ${escape(b.state)}</b>
   <p>${escape(b.mode)} · ${escape(b.destination)}, ${escape(b.city)}, ${escape(b.region)}</p>
   <p>Productos ${price(o.total)} · Envío ${fee(o)}<br><b>Total · ${total(o)}</b></p>
   ${b.tracking?`<p>Orden de servicio <b>${escape(b.tracking)}</b></p><a href="${tracking}" target="_blank" rel="noopener">Consultar en Blue Express ↗</a>`:''}</div>`;
 }
 function profile(email){
  const box=document.querySelector('#my-shipments');
  if(!box)return;
  let list=[];
  try{list=read().filter(o=>o.blue.owner && o.blue.owner===email.toLowerCase())}catch{}
  box.innerHTML=`<h2>Mis envíos</h2><small>Blue Express · Solo pedidos de prueba de esta cuenta en este navegador.</small>`+
   (list.map(details).join('')||`<p>Aún no tienes envíos guardados. Si ya tienes una orden de servicio, <a href="${tracking}" target="_blank" rel="noopener">consulta el seguimiento</a>.</p>`);
 }
 function admin(){
  let list;
  try{list=read()}catch{return '<p>No se pudieron leer los envíos locales.</p>'}
  return `<h1>Envíos</h1><p class="info">Blue Express · Gestión manual de pedidos locales. Los datos solo se guardan aquí. No se generan etiquetas ni se envían avisos.</p>
  <a href="https://www.blue.cl/emprendedores" target="_blank" rel="noopener">Abrir plataforma de envíos ↗</a>
  ${list.length?list.map(o=>`<section class="item bx-panel"><h2>${escape(o.name)}</h2>
   <p>${escape(o.contact)} · ${escape(o.blue.phone)}</p>
   <p>${o.items.map(i=>escape([i.qty+' × '+i.name,i.aroma,i.size].join(' · '))).join('<br>')}</p>
   ${details(o)}
   <form class="bx-edit" data-order="${escape(o.id)}">
   <label>Costo de envío (CLP)<input name="cost" type="number" min="0" max="9999999" step="1" value="${o.blue.cost??''}"></label>
   <label>Orden de servicio<input name="tracking" maxlength="40" pattern="[a-zA-Z0-9\\-]+" value="${escape(o.blue.tracking)}"></label>
   <label>Estado<select name="state">${['Por cotizar','Cotizado','En preparación','Despachado','Entregado','Cancelado'].map(st=>`<option ${o.blue.state===st?'selected':''}>${st}</option>`).join('')}</select></label>
   <button class="primary">Guardar envío</button></form></section>`).join(''):'<p class="empty">Todavía no hay pedidos locales con Blue Express.</p>'}`;
 }
 document.addEventListener('submit',e=>{
  const form=e.target;
  if(!form.matches('.bx-edit'))return;
  e.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  if(['Despachado','Entregado'].includes(data.state)&&!data.tracking)return flash('Ingresa la orden de servicio');
  if(!data.cost && !['Por cotizar','Cancelado'].includes(data.state))return flash('Ingresa el costo de envío');
  try{
   const orders=JSON.parse(localStorage.getItem(key));
   const order=orders.find(o=>o.id===form.dataset.order);
   Object.assign(order.blue,{cost:data.cost===''?null:Number(data.cost),tracking:data.tracking,state:data.state});
   localStorage.setItem(key,JSON.stringify(orders));
   form.previousElementSibling.outerHTML=details(order);
   flash('Envío guardado en este navegador');
  }catch{flash('No se pudo guardar el envío')}
 });
 setup();
 return {capture,admin,profile};
})();
