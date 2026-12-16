let S={products:[],sales:[],shifts:[],shop:{name:'Toko saya'}},db=null;
const seed=()=>[['Kopi susu',18000,50,'Minuman'],['Teh manis',8000,50,'Minuman'],['Roti bakar',15000,20,'Makanan'],['Mie goreng',20000,null,'Makanan']].map(a=>({id:uid(),name:a[0],price:a[1],stock:a[2],cat:a[3]}));
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
const tx=(s,m)=>db.transaction(s,m);
const all=s=>new Promise(r=>{try{const q=tx(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result);q.onerror=()=>r([])}catch(e){r([])}});
function save(){if(!db)return;try{const o=tx('products','readwrite').objectStore('products');o.clear();S.products.forEach(p=>o.put(p))}catch(e){}}
function putSale(s){if(db)try{tx('sales','readwrite').objectStore('sales').put(s)}catch(e){}}
function saveShop(){if(db)try{tx('meta','readwrite').objectStore('meta').put(S.shop,'shop')}catch(e){}}
async function init(){
  try{
    db=await new Promise((ok,no)=>{const r=indexedDB.open('kasir',2);r.onupgradeneeded=()=>{const d=r.result,n=d.objectStoreNames;if(!n.contains('products'))d.createObjectStore('products',{keyPath:'id'});if(!n.contains('sales'))d.createObjectStore('sales',{keyPath:'id'});if(!n.contains('meta'))d.createObjectStore('meta');if(!n.contains('shifts'))d.createObjectStore('shifts',{keyPath:'id'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
    const sh=await new Promise(ok=>{const q=tx('meta').objectStore('meta').get('shop');q.onsuccess=()=>ok(q.result);q.onerror=()=>ok()});
    if(sh){S.shop=sh;S.products=await all('products');S.sales=await all('sales');S.shifts=await all('shifts')}
    else{let old=null;try{old=JSON.parse(localStorage.getItem('kasir-v1'))}catch(e){}
      if(old){S.products=old.products||[];S.sales=old.sales||[]}else S.products=seed();
      saveShop();save();S.sales.forEach(putSale)}
  }catch(e){db=null;if(!S.products.length)S.products=seed()}
  render();
}
const $=id=>document.getElementById(id);
const rp=n=>'Rp'+Number(n).toLocaleString('id-ID');
const esc=s=>String(s).replace(/[\x26<>"']/g,c=>({'\x26':'\x26amp;','<':'\x26lt;','>':'\x26gt;','"':'\x26quot;',"'":'\x26#39;'}[c]));
const dkey=t=>new Date(t).toLocaleDateString('sv');
let tab='kasir',q='',cat='',CS=[],method='Tunai',vd=null,msg='',cart={},dType='rp',dVal='',paid='',sheet=null,last=null,edit=null,del=null,openId=null,rd=dkey(Date.now());
const P=id=>S.products.find(p=>p.id===id);

/* ===== Gambar produk: dipotong persegi (center-crop), 320x320 JPEG ===== */
let pend=null;
(()=>{const s=document.createElement('style');s.textContent='.pimg{display:block;width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;background:rgba(127,127,127,.16)}.pimg.pi-ph{display:flex;align-items:center;justify-content:center;font-weight:700;font-size:28px;color:rgba(127,127,127,.9)}.pimg.pi-g{margin-bottom:6px}.pimg.pi-t{width:48px;flex:none;border-radius:8px}.pimg.pi-t.pi-ph{font-size:18px}.pimg.pi-f.pi-ph{font-size:32px}';document.head.appendChild(s)})();
const imgOk=u=>typeof u==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(u);
const thumb=(p,k)=>imgOk(p.img)?`<img class="pimg pi-${k}" src="${esc(p.img)}" alt="">`:`<div class="pimg pi-ph pi-${k}">${esc(((p.name||'').trim().charAt(0)||'+').toUpperCase())}</div>`;
const curImg=()=>{const k=edit||'new';if(pend&&pend.key===k)return pend.img;const e=edit&&P(edit);return e&&e.img||''};
const photoRow=()=>{const e=edit&&P(edit),ci=curImg();return `<div style="display:flex;gap:12px;align-items:center"><div id="ppv" style="width:88px;flex:none">${thumb({name:e?e.name:'',img:ci},'f')}</div><div style="display:flex;flex-direction:column;gap:6px;flex:1"><button type="button" onclick="$('pf').click()">Pilih / ambil foto</button><button type="button" class="sm" id="prm" onclick="rmImg()" style="${ci?'':'display:none'}">Hapus foto</button></div><input id="pf" type="file" accept="image/*" style="display:none" onchange="pickImg(this)"></div>`};
function updPrev(){const p=$('ppv'),b=$('prm');if(!p)return;const e=edit&&P(edit),ci=curImg();p.innerHTML=thumb({name:e?e.name:'',img:ci},'f');if(b)b.style.display=ci?'':'none'}
async function loadImg(file){
  if(window.createImageBitmap){try{return await createImageBitmap(file,{imageOrientation:'from-image'})}catch(e){}}
  return await new Promise((ok,no)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=()=>{URL.revokeObjectURL(u);no(new Error('img'))};i.src=u});
}
async function squareImg(file,size=320){
  const im=await loadImg(file),w=im.width,h=im.height,m=Math.min(w,h);
  if(!m)throw new Error('img');
  const c=document.createElement('canvas');c.width=c.height=size;
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,size,size);
  x.imageSmoothingQuality='high';
  x.drawImage(im,(w-m)/2,(h-m)/2,m,m,0,0,size,size);
  if(im.close)im.close();
  return c.toDataURL('image/jpeg',.82);
}
async function pickImg(inp){
  const f=inp.files&&inp.files[0];if(!f)return;
  const key=edit||'new',er=$('perr');if(er)er.textContent='';
  try{const img=await squareImg(f);pend={key,img};updPrev()}
  catch(e){const r=$('perr');if(r)r.textContent='Foto tidak bisa dibaca. Coba foto lain.'}
  inp.value='';
}
function rmImg(){pend={key:edit||'new',img:''};updPrev()}

const items=()=>Object.keys(cart).filter(P).map(id=>({id,name:P(id).name,price:P(id).price,img:P(id).img,qty:cart[id]}));
const sub=()=>items().reduce((a,i)=>a+i.price*i.qty,0);
const dAmt=()=>{const s=sub(),v=+dVal||0;return Math.max(0,Math.min(s,dType==='pct'?Math.round(s*v/100):v))};
const total=()=>sub()-dAmt();

function add(id){const p=P(id),n=(cart[id]||0)+1;if(p.stock!=null&&n>p.stock)return;cart[id]=n;drawGrid();bar()}
function chg(id,d){const p=P(id),n=(cart[id]||0)+d;if(n<=0)delete cart[id];else if(p.stock==null||n<=p.stock)cart[id]=n;drawGrid();bar();drawSheet()}

let lsh=null;
const SH=()=>S.shifts.find(h=>!h.closed_at);
const cashIn=h=>S.sales.filter(s=>s.shift===h.id&&(s.method||'Tunai')==='Tunai').reduce((a,s)=>a+s.total,0);
const diffTxt=d=>d===0?'Pas':d<0?'Kurang '+rp(-d):'Lebih '+rp(d);
function putShift(h){if(db)try{tx('shifts','readwrite').objectStore('shifts').put(h)}catch(e){}}
function drawOpen(){
  $('v').innerHTML=`<h1>${esc(S.shop.name)}</h1><div class="box"><h2>Buka kasir</h2><p class="mut">Isi modal uang tunai di laci sebelum mulai berjualan.</p><div class="f"><input id="kn" placeholder="Nama kasir"><input id="oc" type="number" inputmode="numeric" min="0" placeholder="Modal awal (Rp)"><div class="err" id="oerr"></div><button class="btn" onclick="openShift()">Buka kasir</button></div></div>`;
}
function openShift(){
  const oc=$('oc').value,kn=$('kn').value.trim();
  if(oc===''||+oc<0){$('oerr').textContent='Isi modal awal. Isi 0 kalau laci kosong.';return}
  const h={id:uid(),cashier:kn||'Kasir',opened_at:Date.now(),closed_at:null,opening_cash:+oc,expected_cash:null,actual_cash:null,difference:null};
  S.shifts.push(h);putShift(h);render();
}
function calcClose(){const h=SH(),v=$('ac').value;$('df').textContent=v===''?'-':diffTxt(+v-(h.opening_cash+cashIn(h)))}
function closeShift(){
  const h=SH(),v=$('ac').value;
  if(v===''||+v<0){$('cerr2').textContent='Isi jumlah uang tunai di laci.';return}
  h.closed_at=Date.now();h.expected_cash=h.opening_cash+cashIn(h);h.actual_cash=+v;h.difference=h.actual_cash-h.expected_cash;
  putShift(h);lsh=h;cart={};sheet='shiftdone';render();
}


const NAV_ICONS = {
  kasir: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
  produk: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
  riwayat: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  laporan: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  lainnya: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
};

function render(){
  const brandHtml = `<div class="nav-brand"><div class="nav-ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg></div><div class="nav-txt"><b>${esc(S.shop.name)}</b><span>POS Offline</span></div></div>`;
  const navBtns = [['kasir','Kasir'],['produk','Produk'],['riwayat','Riwayat'],['laporan','Laporan'],['lainnya','Lainnya']].map(t=>`<button class="${tab===t[0]?'on':''}" onclick="go('${t[0]}')">${NAV_ICONS[t[0]]}<span>${t[1]}</span></button>`).join('');
  $('nav').innerHTML = brandHtml + navBtns;

  const v=$('v');
  if(tab==='kasir'&&!SH())drawOpen();
  else if(tab==='kasir'){
    v.innerHTML=`<h1>${esc(S.shop.name)}</h1><div class="tl mut"><span>${esc(SH().cashier)} · modal ${rp(SH().opening_cash)}</span><button class="sm" onclick="sheet='close';drawSheet()">Tutup kasir</button></div><input id="qs" type="search" placeholder="Cari nama produk..." value="${esc(q)}" oninput="q=this.value;drawGrid()" style="margin-top:8px"><div class="chips" id="cats"></div><div class="grid" id="grid"></div>`;
    drawGrid();
  }
  else if(tab==='produk')drawProduk();
  else if(tab==='riwayat')drawRiwayat();
  else if(tab==='laporan')drawLaporan();
  else drawLainnya();
  bar();drawSheet();
}

function go(t){tab=t;del=null;vd=null;pend=null;render();window.scrollTo(0,0)}

function drawGrid(){
  const g=$('grid');if(!g)return;
  const cs=[...new Set(S.products.map(p=>p.cat).filter(Boolean))],ce=$('cats');
  if(cat&&!cs.includes(cat))cat='';
  CS=['',...cs];
  if(ce)ce.innerHTML=cs.length?CS.map((c,i)=>`<button class="sm ${c===cat?'on':''}" onclick="cat=CS[${i}];drawGrid()">${c?esc(c):'Semua'}</button>`).join(''):'';
  const l=S.products.filter(p=>(!cat||p.cat===cat)&&p.name.toLowerCase().includes(q.toLowerCase()));
  g.innerHTML=l.length?l.map(p=>{const n=cart[p.id]||0,out=p.stock===0;
    return `<button class="p" ${out?'disabled':''} onclick="add('${p.id}')">${n?`<span class="bd">${n}</span>`:''}${thumb(p,'g')}<b>${esc(p.name)}</b><span class="pr">${rp(p.price)}</span><span class="mut">${out?'Habis':p.stock==null?'Stok bebas':'Stok '+p.stock}</span></button>`}).join(''):`<p class="mut" style="grid-column:1/-1">${S.products.length?'Tidak ada produk yang cocok.':'Belum ada produk. Tambahkan di tab Produk.'}</p>`;
}
function bar(){
  const b=$('bar'),its=items(),n=its.reduce((a,i)=>a+i.qty,0);
  b.innerHTML=tab==='kasir'&&n&&!sheet?`<button onclick="sheet='cart';drawSheet()"><span>${n} item</span><span>Bayar ${rp(sub())}</span></button>`:'';
}
function drawSheet(){
  const el=$('sheet');
  if(!sheet){el.hidden=true;el.innerHTML='';bar();return}
  el.hidden=false;
  if(sheet==='struk'){el.innerHTML=strukSheetHtml();return}
  if(sheet==='qris'){el.innerHTML=qrisSheetHtml();return}
  if(sheet==='close'){
    const h=SH();if(!h){sheet=null;return drawSheet()}
    el.innerHTML=`<div class="back" onclick="closeS()"></div><div class="pan"><h2>Tutup kasir</h2><div class="tl"><span>Modal awal</span><span>${rp(h.opening_cash)}</span></div><div class="tl"><span>Penjualan tunai</span><span>${rp(cashIn(h))}</span></div><div class="tl t"><span>Seharusnya</span><span>${rp(h.opening_cash+cashIn(h))}</span></div><div class="perf"></div><input id="ac" type="number" inputmode="numeric" min="0" placeholder="Uang tunai di laci (Rp)" oninput="calcClose()"><div class="tl t"><span>Selisih</span><span id="df">-</span></div><div class="err" id="cerr2"></div><button class="btn" onclick="closeShift()">Tutup kasir</button></div>`;return}
  if(sheet==='shiftdone'){
    const h=lsh;
    el.innerHTML=`<div class="back" onclick="closeS()"></div><div class="pan"><h2>Kasir ditutup</h2><div class="mut">${esc(h.cashier)}</div><div class="big">${diffTxt(h.difference)}</div><div class="tl"><span>Seharusnya</span><span>${rp(h.expected_cash)}</span></div><div class="tl"><span>Uang di laci</span><span>${rp(h.actual_cash)}</span></div><br><button class="btn" onclick="closeS()">Selesai</button></div>`;return}
  if(sheet==='done'){
    el.innerHTML=`<div class="back" onclick="closeS()"></div><div class="pan"><h2>Transaksi berhasil</h2><div class="mut">${esc(S.shop.name)} · ${last.method}</div><div class="mut">Kembalian</div><div class="big">${rp(last.change)}</div><div class="perf"></div><div class="tl"><span>Total</span><span>${rp(last.total)}</span></div><div class="tl"><span>Dibayar</span><span>${rp(last.paid)}</span></div><br><button style="width:100%" onclick="showStruk(last.id)">Struk: lihat, cetak, bagikan</button><br><button class="btn" onclick="closeS()">Transaksi baru</button></div>`;return}
  const its=items();
  if(!its.length){sheet=null;return drawSheet()}
  el.innerHTML=`<div class="back" onclick="closeS()"></div><div class="pan"><h2>Pesanan</h2>`+
  its.map(i=>`<div class="row"><div style="display:flex;gap:10px;align-items:center;min-width:0">${thumb(i,'t')}<div><b>${esc(i.name)}</b><div class="mut">${rp(i.price)}</div></div></div><div class="q"><button onclick="chg('${i.id}',-1)" aria-label="Kurangi">−</button><span>${i.qty}</span><button onclick="chg('${i.id}',1)" aria-label="Tambah">+</button></div></div>`).join('')+
  `<div class="perf"></div>
  <div class="tl"><span>Subtotal</span><span id="sub"></span></div>
  <div class="f2" style="margin:8px 0"><select onchange="dType=this.value;calc()"><option value="rp" ${dType==='rp'?'selected':''}>Diskon Rp</option><option value="pct" ${dType==='pct'?'selected':''}>Diskon %</option></select><input type="number" inputmode="numeric" min="0" placeholder="0" value="${esc(dVal)}" oninput="dVal=this.value;calc()"></div>
  <div class="tl"><span>Potongan</span><span id="dsc"></span></div>
  <div class="tl t"><span>Total</span><span id="tot"></span></div>
  <div class="perf"></div>
  <div class="chips" id="mt"></div><div id="cash"><input id="pi" type="number" inputmode="numeric" min="0" placeholder="Uang diterima" value="${esc(paid)}" oninput="paid=this.value;calc()">
  <div class="chips"><button class="sm" onclick="setPaid(total())">Uang pas</button><button class="sm" onclick="setPaid(20000)">20rb</button><button class="sm" onclick="setPaid(50000)">50rb</button><button class="sm" onclick="setPaid(100000)">100rb</button></div>
  </div><div class="tl t"><span>Kembalian</span><span id="chg"></span></div><br>
  <button class="btn" id="payb" onclick="typeof payClick==='function'?payClick():pay()">Selesaikan pembayaran</button></div>`;
  calc();bar();
}
function calc(){
  const t=total(),pd=method==='Tunai'?(+paid||0):t,c=pd-t;
  $('sub').textContent=rp(sub());$('dsc').textContent='-'+rp(dAmt());$('tot').textContent=rp(t);
  $('chg').textContent=method!=='Tunai'?rp(0):paid===''?'-':c>=0?rp(c):'Kurang '+rp(-c);
  $('payb').disabled=pd<t;
  if(typeof qrisLabel==='function')$('payb').textContent=qrisLabel();
  $('mt').innerHTML=['Tunai','QRIS','Transfer'].map(m=>`<button class="sm ${m===method?'on':''}" onclick="method='${m}';calc()">${m}</button>`).join('');$('cash').hidden=method!=='Tunai';
}
function setPaid(n){paid=String(n);$('pi').value=paid;calc()}
function closeS(){sheet=null;drawSheet();render()}
function pay(){
  const its=items(),t=total();
  const pd=method==='Tunai'?(+paid||0):t;if(!its.length||pd<t)return;
  const h=SH();
  const s={id:uid(),ts:Date.now(),shift:h?h.id:null,cashier:h?h.cashier:'Kasir',items:its,sub:sub(),disc:dAmt(),total:t,paid:pd,change:pd-t,method};
  S.sales.push(s);putSale(s);
  its.forEach(i=>{const p=P(i.id);if(p&&p.stock!=null)p.stock=Math.max(0,p.stock-i.qty)});
  save();last=s;cart={};dVal='';paid='';method='Tunai';sheet='done';render();
}

function drawProduk(){
  const e=edit?P(edit):null;
  $('v').innerHTML=`<h1>Produk</h1><div class="box"><h2>${e?'Ubah produk':'Tambah produk'}</h2><div class="f">${photoRow()}<input id="pn" placeholder="Nama produk" value="${e?esc(e.name):''}"><input id="pc" placeholder="Kategori (opsional)" value="${e?esc(e.cat||''):''}"><div class="f2"><input id="pp" type="number" inputmode="numeric" min="0" placeholder="Harga" value="${e?e.price:''}"><input id="ps" type="number" inputmode="numeric" min="0" placeholder="Stok (kosong = bebas)" value="${e&&e.stock!=null?e.stock:''}"></div><div class="err" id="perr"></div><button class="btn" onclick="saveProd()">${e?'Simpan perubahan':'Tambah produk'}</button>${e?'<button onclick="edit=null;render()">Batal</button>':''}</div></div>`+
  `<div class="box">`+(S.products.length?S.products.map(p=>`<div class="row"><div style="display:flex;gap:10px;align-items:center;min-width:0">${thumb(p,'t')}<div><b>${esc(p.name)}</b><div class="mut">${p.cat?esc(p.cat)+' · ':''}${rp(p.price)} · ${p.stock==null?'Stok bebas':p.stock<=5?'<span style="color:var(--bad)">Stok '+p.stock+' (menipis)</span>':'Stok '+p.stock}</div></div></div><div style="display:flex;gap:6px"><button class="sm" onclick="edit='${p.id}';render();window.scrollTo(0,0)">Ubah</button>${del===p.id?`<button class="sm dng" onclick="delP('${p.id}')">Yakin hapus?</button>`:`<button class="sm dng" onclick="del='${p.id}';render()">Hapus</button>`}</div></div>`).join(''):'<p class="mut">Belum ada produk. Isi form di atas untuk menambah yang pertama.</p>')+`</div>`;
}
function saveProd(){
  const n=$('pn').value.trim(),pr=$('pp').value,st=$('ps').value;
  if(!n||pr===''||+pr<0){$('perr').textContent='Isi nama dan harga produk.';return}
  if(st!==''&&+st<0){$('perr').textContent='Stok tidak boleh negatif.';return}
  const d={name:n,price:+pr,stock:st===''?null:+st,cat:$('pc').value.trim()};
  const ex=edit&&P(edit),pi=pend&&pend.key===(edit||'new')?pend.img:undefined;
  if(ex){Object.assign(ex,d);if(pi!==undefined){if(pi)ex.img=pi;else delete ex.img}const c=cart[ex.id];if(c!=null&&d.stock!=null){if(d.stock<=0)delete cart[ex.id];else if(c>d.stock)cart[ex.id]=d.stock}}
  else S.products.push({id:uid(),...d,...(pi?{img:pi}:{})});
  pend=null;edit=null;save();render();
}
function delP(id){S.products=S.products.filter(p=>p.id!==id);delete cart[id];del=null;save();render()}

function drawRiwayat(){
  const l=[...S.sales].reverse();
  $('v').innerHTML=`<h1>Riwayat</h1>`+(l.length?l.map(s=>`<div class="box" onclick="openId=openId==='${s.id}'?null:'${s.id}';drawRiwayat()"><div class="tl"><b>${new Date(s.ts).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})}</b><b>${rp(s.total)}</b></div><div class="mut">${s.items.reduce((a,i)=>a+i.qty,0)} item</div>${openId===s.id?`<div class="perf"></div>${s.items.map(i=>`<div class="tl"><span>${i.qty} × ${esc(i.name)}</span><span>${rp(i.qty*i.price)}</span></div>`).join('')}${s.disc?`<div class="tl"><span>Diskon</span><span>-${rp(s.disc)}</span></div>`:''}<div class="tl"><span>Dibayar</span><span>${rp(s.paid)}</span></div><div class="tl"><span>Kembalian</span><span>${rp(s.change)}</span></div><div class="tl"><span>Metode</span><span>${s.method||'Tunai'}</span></div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="sm" onclick="event.stopPropagation();showStruk('${s.id}')">Struk</button>${!s.shift||(SH()&&SH().id===s.shift)?`<button class="sm dng" onclick="event.stopPropagation();voidS('${s.id}')">${vd===s.id?'Yakin batalkan?':'Batalkan'}</button>`:''}</div>${!s.shift||(SH()&&SH().id===s.shift)?'':'<p class="mut" style="margin-top:6px">Shift sudah ditutup, transaksi tidak bisa dibatalkan.</p>'}`:''}</div>`).join(''):'<p class="mut">Belum ada transaksi. Transaksi yang selesai akan muncul di sini.</p>');
}

function voidS(id){
  if(vd!==id){vd=id;drawRiwayat();return}
  const s=S.sales.find(x=>x.id===id);if(!s)return;
  s.items.forEach(i=>{const p=P(i.id);if(p&&p.stock!=null)p.stock+=i.qty});
  S.sales=S.sales.filter(x=>x.id!==id);
  if(db)try{tx('sales','readwrite').objectStore('sales').delete(id)}catch(e){}
  save();vd=null;openId=null;drawRiwayat();
}
function restore(){
  try{const d=JSON.parse($('rs').value);if(!Array.isArray(d.products)||!Array.isArray(d.sales))throw 0;
    S.products=d.products;S.sales=d.sales;S.shifts=d.shifts||[];S.shop=d.shop||S.shop;cart={};
    if(db){const o=tx('sales','readwrite').objectStore('sales');o.clear();S.sales.forEach(s=>o.put(s))}
    if(db){const o2=tx('shifts','readwrite').objectStore('shifts');o2.clear();S.shifts.forEach(h=>o2.put(h))}
    save();saveShop();msg='Data berhasil dipulihkan.';drawLainnya();
  }catch(e){$('rerr').textContent='Teks backup tidak valid. Pastikan seluruh teks tersalin.'}
}
function drawLainnya(){
  const bak=JSON.stringify({v:1,shop:S.shop,products:S.products,sales:S.sales,shifts:S.shifts});
  $('v').innerHTML=`<h1>Lainnya</h1><div class="box"><h2>Nama toko</h2><div class="f"><input id="sn" value="${esc(S.shop.name)}"><button onclick="S.shop.name=$('sn').value.trim()||'Toko saya';saveShop();msg='Nama toko disimpan.';drawLainnya()">Simpan nama toko</button></div></div>${typeof strukSettingsHtml==='function'?strukSettingsHtml():''}${typeof qrisSettingsHtml==='function'?qrisSettingsHtml():''}<div class="box"><h2>Backup data</h2><p class="mut">Salin teks ini dan simpan di tempat aman, misalnya chat ke diri sendiri. Teks yang sama dipakai untuk memindahkan data ke perangkat lain.</p><textarea id="bk" readonly>${esc(bak)}</textarea><button class="sm" onclick="$('bk').select();try{navigator.clipboard.writeText($('bk').value)}catch(e){}">Salin teks backup</button></div><div class="box"><h2>Pulihkan data</h2><textarea id="rs" placeholder="Tempel teks backup di sini"></textarea><div class="err" id="rerr"></div><button class="sm dng" onclick="restore()">Pulihkan dan timpa data sekarang</button></div><p class="mut">${db?'Data tersimpan di database IndexedDB pada perangkat ini.':'Penyimpanan tidak tersedia, data hilang saat halaman ditutup.'}</p><p class="mut">${msg}</p>`;msg='';
}
function drawLaporan(){
  const l=S.sales.filter(s=>dkey(s.ts)===rd),m={};
  l.forEach(s=>s.items.forEach(i=>{m[i.name]=(m[i.name]||0)+i.qty}));
  const top=Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,5);
  $('v').innerHTML=`<h1>Laporan</h1><input type="date" value="${rd}" onchange="rd=this.value||rd;drawLaporan()" style="margin-bottom:12px"><div class="stat"><div><span class="mut">Omzet</span><b>${rp(l.reduce((a,s)=>a+s.total,0))}</b></div><div><span class="mut">Transaksi</span><b>${l.length}</b></div><div><span class="mut">Item terjual</span><b>${l.reduce((a,s)=>a+s.items.reduce((x,i)=>x+i.qty,0),0)}</b></div><div><span class="mut">Total diskon</span><b>${rp(l.reduce((a,s)=>a+(s.disc||0),0))}</b></div></div><div class="box"><h2>Terlaris</h2>${top.length?top.map(t=>`<div class="row"><span>${esc(t[0])}</span><b>${t[1]}</b></div>`).join(''):'<p class="mut">Belum ada penjualan di tanggal ini.</p>'}</div>${(()=>{const L=S.products.filter(p=>p.stock!=null&&p.stock<=5);return L.length?`<div class="box"><h2>Stok menipis</h2>${L.map(p=>`<div class="row"><span>${esc(p.name)}</span><b>${p.stock}</b></div>`).join('')}</div>`:''})()}${shiftBox()}`;
}
function shiftBox(){
  const l=S.shifts.filter(h=>h.closed_at).reverse().slice(0,5);
  return l.length?`<div class="box"><h2>Riwayat shift</h2>${l.map(h=>`<div class="row"><div><b>${esc(h.cashier)}</b><div class="mut">${new Date(h.opened_at).toLocaleString('id-ID',{dateStyle:'short',timeStyle:'short'})}</div></div><b>${diffTxt(h.difference)}</b></div>`).join('')}</div>`:'';
}
init();