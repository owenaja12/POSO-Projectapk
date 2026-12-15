let S={products:[],sales:[],shifts:[],shop:{name:'Toko saya'}},db=null;
const seed=()=>[
  {id:uid(),code:'BRG001',name:'Kopi susu',price:18000,stock:50,cat:'Minuman',img:''},
  {id:uid(),code:'BRG002',name:'Teh manis',price:8000,stock:50,cat:'Minuman',img:''},
  {id:uid(),code:'BRG003',name:'Roti bakar',price:15000,stock:20,cat:'Makanan',img:''},
  {id:uid(),code:'BRG004',name:'Mie goreng',price:20000,stock:null,cat:'Makanan',img:''}
];
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
const tx=(s,m)=>db.transaction(s,m);
const all=s=>new Promise(r=>{try{const q=tx(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result);q.onerror=()=>r([])}catch(e){r([])}});
function save(){if(!db)return;try{const o=tx('products','readwrite').objectStore('products');o.clear();S.products.forEach(p=>o.put(p))}catch(e){}}
function putSale(s){if(db)try{tx('sales','readwrite').objectStore('sales').put(s)}catch(e){}}
function saveShop(){if(db)try{tx('meta','readwrite').objectStore('meta').put(S.shop,'shop')}catch(e){}}

async function init(){
  try{
    db=await new Promise((ok,no)=>{
      const r=indexedDB.open('kasir',2);
      r.onupgradeneeded=()=>{
        const d=r.result,n=d.objectStoreNames;
        if(!n.contains('products'))d.createObjectStore('products',{keyPath:'id'});
        if(!n.contains('sales'))d.createObjectStore('sales',{keyPath:'id'});
        if(!n.contains('meta'))d.createObjectStore('meta');
        if(!n.contains('shifts'))d.createObjectStore('shifts',{keyPath:'id'});
      };
      r.onsuccess=()=>ok(r.result);
      r.onerror=()=>no(r.error);
    });
    const sh=await new Promise(ok=>{const q=tx('meta').objectStore('meta').get('shop');q.onsuccess=()=>ok(q.result);q.onerror=()=>ok()});
    if(sh){
      S.shop=sh;
      S.products=await all('products');
      S.sales=await all('sales');
      S.shifts=await all('shifts');
    } else {
      let old=null;try{old=JSON.parse(localStorage.getItem('kasir-v1'))}catch(e){}
      if(old){S.products=old.products||[];S.sales=old.sales||[]}else S.products=seed();
      saveShop();save();S.sales.forEach(putSale);
    }
  }catch(e){db=null;if(!S.products.length)S.products=seed()}
  render();
}

const $=id=>document.getElementById(id);
const rp=n=>'Rp'+Number(n).toLocaleString('id-ID');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dkey=t=>new Date(t).toLocaleDateString('sv');
let tab='kasir',q='',cat='',CS=[],method='Tunai',vd=null,msg='',cart={},dType='rp',dVal='',paid='',sheet=null,last=null,edit=null,del=null,open=null,rd=dkey(Date.now()),tempImg='',cancelConfirm=false;

const P=id=>S.products.find(p=>p.id===id);
const items=()=>Object.keys(cart).filter(P).map(id=>({id,code:P(id).code||P(id).barcode||'-',name:P(id).name,price:P(id).price,qty:cart[id]}));
const sub=()=>items().reduce((a,i)=>a+i.price*i.qty,0);
const dAmt=()=>{const s=sub(),v=+dVal||0;return Math.max(0,Math.min(s,dType==='pct'?Math.round(s*v/100):v))};
const total=()=>sub()-dAmt();

function add(id){const p=P(id),n=(cart[id]||0)+1;if(p.stock!=null&&n>p.stock)return;cart[id]=n;cancelConfirm=false;drawGrid();bar()}
function chg(id,d){const p=P(id),n=(cart[id]||0)+d;if(n<=0)delete cart[id];else if(p.stock==null||n<=p.stock)cart[id]=n;if(!Object.keys(cart).length)sheet=null;drawGrid();bar();drawSheet()}
function cancelCart(){
  if(!cancelConfirm){cancelConfirm=true;bar();drawSheet();return}
  cart={};dVal='';paid='';cancelConfirm=false;sheet=null;drawGrid();bar();drawSheet();
}

let lsh=null,lastScan=0,stream=null,camOn=false;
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

function scan(code,cam){
  code=String(code||'').trim();const sm=$(cam?'cmsg':'sm');if(!code||!sm)return;
  const p=S.products.find(x=>(x.code&&x.code===code)||(x.barcode&&x.barcode===code));
  if(!p){sm.textContent='Kode/Barcode '+code+' tidak ditemukan.';return}
  if(p.stock!=null&&(cart[p.id]||0)>=p.stock){sm.textContent=p.name+': stok tidak cukup.';return}
  add(p.id);sm.textContent='Ditambah: '+p.name;
  if(!cam){q='';const i=$('qs');if(i){i.value='';drawGrid();i.focus()}}
}

async function openCam(){
  try{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
      $('sm').textContent='Kamera tidak didukung di perangkat ini.';
      return;
    }
    if(window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.Camera){
      const perm=await Capacitor.Plugins.Camera.requestPermissions({permissions:['camera']});
      if(perm.camera!=='granted'&&perm.camera!=='limited'){
        $('sm').textContent='Izin kamera ditolak. Aktifkan di Pengaturan HP.';
        return;
      }
    }
    if(!('BarcodeDetector' in window)){
      $('sm').textContent='Scan barcode otomatis belum didukung WebView HP ini. Ketik kode produk lalu tekan Enter.';
      return;
    }
    sheet='cam';drawSheet();
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
    const v=$('cv');
    if(!v)return;
    v.srcObject=stream;
    await v.play();
    const det=new BarcodeDetector();camOn=true;
    (async function loop(){
      if(!camOn)return;
      try{
        if(v.readyState>=2){
          const r=await det.detect(v);
          if(r.length&&Date.now()-lastScan>1500){lastScan=Date.now();scan(r[0].rawValue,true)}
        }
      }catch(e){}
      if(camOn)setTimeout(loop,350);
    })();
  }catch(e){
    stopCam();
    const c=$('cerr')||$('sm');
    if(c)c.textContent='Kamera tidak bisa dibuka ('+(e.message||'izin kamera belum aktif')+').';
  }
}
function stopCam(){camOn=false;if(stream){try{stream.getTracks().forEach(x=>x.stop())}catch(e){}stream=null}}

function render(){
  $('nav').innerHTML=[['kasir','Kasir'],['produk','Produk'],['riwayat','Riwayat'],['laporan','Laporan'],['lainnya','Lainnya']].map(t=>`<button class="${tab===t[0]?'on':''}" onclick="go('${t[0]}')">${t[1]}</button>`).join('');
  const v=$('v');
  if(tab==='kasir'&&!SH())drawOpen();
  else if(tab==='kasir'){
    v.innerHTML=`<h1>${esc(S.shop.name)}</h1><div class="tl mut"><span>${esc(SH().cashier)} · modal ${rp(SH().opening_cash)}</span><button class="sm" onclick="sheet='close';drawSheet()">Tutup kasir</button></div><div class="f2" style="grid-template-columns:1fr auto"><input id="qs" type="search" placeholder="Cari nama atau kode produk" value="${esc(q)}" oninput="q=this.value;drawGrid()" onkeydown="if(event.key==='Enter')scan(this.value)"><button onclick="openCam()">Kamera</button></div><div class="mut" id="sm" style="min-height:20px;margin:6px 0"></div><div class="chips" id="cats"></div><div class="grid" id="grid"></div>`;
    drawGrid();
  }
  else if(tab==='produk')drawProduk();
  else if(tab==='riwayat')drawRiwayat();
  else if(tab==='laporan')drawLaporan();
  else drawLainnya();
  bar();drawSheet();
}
function go(t){tab=t;del=null;edit=null;cancelConfirm=false;render();window.scrollTo(0,0)}

function drawGrid(){
  const g=$('grid');if(!g)return;
  const cs=[...new Set(S.products.map(p=>p.cat).filter(Boolean))],ce=$('cats');
  if(cat&&!cs.includes(cat))cat='';
  CS=['',...cs];
  if(ce)ce.innerHTML=cs.length?CS.map((c,i)=>`<button class="sm ${c===cat?'on':''}" onclick="cat=CS[${i}];drawGrid()">${c?esc(c):'Semua'}</button>`).join(''):'';
  const ql=q.toLowerCase();
  const l=S.products.filter(p=>(!cat||p.cat===cat)&&(p.name.toLowerCase().includes(ql)||(p.code||p.barcode||'').toLowerCase().includes(ql)));
  g.innerHTML=l.length?l.map(p=>{
    const n=cart[p.id]||0,out=p.stock===0,kd=p.code||p.barcode||'';
    const foto=p.img?`<img src="${p.img}" style="width:100%;height:70px;object-fit:cover;border-radius:6px;margin-bottom:6px">`:'';
    const maxStock=p.stock!=null&&n>=p.stock;
    const qtyCtrl=n?`<div onclick="event.stopPropagation()" style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:8px;width:100%;background:rgba(0,0,0,.06);padding:4px;border-radius:8px"><button type="button" class="sm" style="min-width:30px;padding:4px 8px;font-weight:bold" onclick="chg('${p.id}',-1)">-</button><b style="font-size:14px">${n}</b><button type="button" class="sm" style="min-width:30px;padding:4px 8px;font-weight:bold" ${maxStock?'disabled':''} onclick="chg('${p.id}',1)">+</button></div>`:'';
    return `<div class="p" role="button" tabindex="0" style="${out?'opacity:.5;pointer-events:none':''}" onclick="${out?'':`add('${p.id}')`}">${n?`<span class="bd">${n}</span>`:''}${foto}${kd?`<small class="mut" style="font-size:11px">[${esc(kd)}]</small>`:''}<b>${esc(p.name)}</b><span class="pr">${rp(p.price)}</span><span class="mut">${out?'Habis':p.stock==null?'Stok bebas':'Stok '+p.stock}</span>${qtyCtrl}</div>`;
  }).join(''):`<p class="mut" style="grid-column:1/-1">${S.products.length?'Tidak ada produk yang cocok.':'Belum ada produk. Tambahkan di tab Produk.'}</p>`;
}

function openCartSheet(){
  cancelConfirm=false;
  sheet='cart';
  bar();
  drawSheet();
}

function bar(){
  const b=$('bar');if(!b)return;
  const its=items(),n=its.reduce((a,i)=>a+i.qty,0);
  if(tab==='kasir'&&n&&!sheet){
    b.style.zIndex='40';
    b.style.pointerEvents='auto';
    b.innerHTML=`<div style="display:flex;gap:8px;width:100%;align-items:stretch"><button type="button" style="background:#d9534f;color:#fff;width:auto;min-width:84px;padding:12px 14px;border-radius:10px;border:none;font-weight:bold;flex-shrink:0" onclick="cancelCart()">${cancelConfirm?'Yakin?':'Batal'}</button><button type="button" style="flex:1;display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-radius:10px;font-weight:bold" onclick="openCartSheet()"><span>${n} item</span><span>Bayar ${rp(total())}</span></button></div>`;
  } else {
    b.innerHTML='';
  }
}

/* ==================== KOMPRES FOTO & MANAJEMEN PRODUK ==================== */
function handleFotoProduk(input){
  const file=input.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=e=>{
    const img=new Image();
    img.onload=()=>{
      const canvas=document.createElement('canvas');
      const maxW=250;
      const scale=Math.min(1,maxW/img.width);
      canvas.width=img.width*scale;
      canvas.height=img.height*scale;
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      tempImg=canvas.toDataURL('image/jpeg',0.7);
      const prev=$('p_prev');
      if(prev)prev.innerHTML=`<img src="${tempImg}" style="width:72px;height:72px;object-fit:cover;border-radius:8px;margin-top:6px">`;
    };
    img.src=e.target.result;
  };
  reader.readAsDataURL(file);
}

function startEditProduk(id){
  edit=id;
  const p=id?P(id):null;
  tempImg=p&&p.img?p.img:'';
  drawProduk();
}

function saveProduk(){
  const code=$('p_code').value.trim();
  const name=$('p_name').value.trim();
  const price=+$('p_price').value;
  const stVal=$('p_stock').value;
  const stock=stVal===''?null:+stVal;
  const catVal=$('p_cat').value.trim();
  if(!name||price<0){$('perr').textContent='Nama produk dan harga wajib diisi.';return}
  if(edit==='new'){
    S.products.push({id:uid(),code,barcode:code,name,price,stock,cat:catVal,img:tempImg});
  } else {
    const p=P(edit);
    if(p){p.code=code;p.barcode=code;p.name=name;p.price=price;p.stock=stock;p.cat=catVal;p.img=tempImg}
  }
  save();edit=null;tempImg='';drawProduk();
}

function delProduk(id){
  S.products=S.products.filter(p=>p.id!==id);
  save();del=null;drawProduk();
}

function drawProduk(){
  const v=$('v');
  if(edit){
    const p=edit==='new'?{code:'',name:'',price:'',stock:'',cat:'',img:''}:P(edit);
    v.innerHTML=`<h1>${edit==='new'?'Tambah Produk':'Edit Produk'}</h1>
    <div class="box"><div class="f">
      <label class="mut">Foto Produk (Opsional)</label>
      <input type="file" accept="image/*" onchange="handleFotoProduk(this)">
      <div id="p_prev">${tempImg?`<img src="${tempImg}" style="width:72px;height:72px;object-fit:cover;border-radius:8px;margin-top:6px">`:''}</div>
      <input id="p_code" placeholder="Kode Produk / Barcode (contoh: BRG001)" value="${esc(p.code||p.barcode||'')}">
      <input id="p_name" placeholder="Nama produk" value="${esc(p.name)}">
      <input id="p_price" type="number" inputmode="numeric" placeholder="Harga jual (Rp)" value="${p.price}">
      <input id="p_stock" type="number" inputmode="numeric" placeholder="Stok (kosongkan jika tanpa batas)" value="${p.stock==null?'':p.stock}">
      <input id="p_cat" placeholder="Kategori (contoh: Minuman)" value="${esc(p.cat||'')}">
      <div class="err" id="perr"></div>
      <div class="f2"><button class="btn" onclick="saveProduk()">Simpan</button><button onclick="edit=null;tempImg='';drawProduk()">Batal</button></div>
    </div></div>`;
    return;
  }
  v.innerHTML=`<div class="tl"><h1>Produk (${S.products.length})</h1><button class="btn" onclick="startEditProduk('new')">+ Tambah</button></div>
  <div class="f">${S.products.map(p=>`<div class="box" style="display:flex;gap:10px;align-items:center;justify-content:space-between">
    <div style="display:flex;gap:10px;align-items:center">
      ${p.img?`<img src="${p.img}" style="width:48px;height:48px;object-fit:cover;border-radius:6px;flex-shrink:0">`:''}
      <div>
        <small class="mut">${esc(p.code||p.barcode||'Tanpa Kode')}${p.cat?' · '+esc(p.cat):''}</small><br>
        <b>${esc(p.name)}</b><br>
        <span>${rp(p.price)} · <span class="mut">${p.stock==null?'Stok bebas':'Stok '+p.stock}</span></span>
      </div>
    </div>
    <div style="display:flex;gap:6px">
      <button class="sm" onclick="startEditProduk('${p.id}')">Edit</button>
      ${del===p.id?`<button class="sm" style="background:#d9534f;color:#fff" onclick="delProduk('${p.id}')">Yakin?</button>`:`<button class="sm" onclick="del='${p.id}';drawProduk()">Hapus</button>`}
    </div>
  </div>`).join('')||'<p class="mut">Belum ada produk.</p>'}</div>`;
}

/* ==================== PEMBAYARAN & SHEET ==================== */
function pay(){
  const its=items();if(!its.length)return;
  const tot=total(),pd=method==='Tunai'?(+paid||tot):tot;
  if(method==='Tunai'&&pd<tot){$('payerr').textContent='Uang bayar kurang.';return}
  its.forEach(i=>{const p=P(i.id);if(p&&p.stock!=null)p.stock=Math.max(0,p.stock-i.qty)});
  save();
  const s={id:uid(),at:Date.now(),shift:SH()?SH().id:null,cashier:SH()?SH().cashier:'Kasir',items:its,sub:sub(),disc:dAmt(),total:tot,method,paid:pd,change:Math.max(0,pd-tot)};
  S.sales.push(s);putSale(s);
  last=s;cart={};dVal='';paid='';cancelConfirm=false;sheet='done';render();
}

function drawSheet(){
  const sh=$('sheet')||$('sh');if(!sh)return;
  if(!sheet){sh.innerHTML='';return}
  if(sheet==='cam'){
    sh.innerHTML=`<div class="ov" onclick="stopCam();sheet=null;render()"></div><div class="sh"><h3>Scan Barcode</h3><video id="cv" style="width:100%;border-radius:8px;background:#000" playsinline></video><div class="mut" id="cmsg" style="margin:8px 0">Arahkan kamera ke barcode produk...</div><div class="err" id="cerr"></div><button class="btn" onclick="stopCam();sheet=null;render()">Tutup</button></div>`;
    return;
  }
  if(sheet==='cart'){
    const its=items(),tot=total(),chgAmt=Math.max(0,(+paid||0)-tot);
    sh.innerHTML=`<div class="ov" onclick="cancelConfirm=false;sheet=null;render()"></div><div class="sh">
      <div class="tl"><h3>Keranjang</h3><div style="display:flex;gap:6px"><button class="sm" style="background:#d9534f;color:#fff" onclick="cancelCart()">${cancelConfirm?'Yakin Batalkan?':'Batal Beli'}</button><button class="sm" onclick="cancelConfirm=false;sheet=null;render()">Tutup</button></div></div>
      <div class="f">${its.map(i=>`<div class="tl"><div><b>${esc(i.name)}</b><br><small class="mut">${rp(i.price)}</small></div><div style="display:flex;gap:8px;align-items:center"><button class="sm" onclick="chg('${i.id}',-1)">-</button><b>${i.qty}</b><button class="sm" onclick="chg('${i.id}',1)">+</button></div></div>`).join('')}</div>
      <hr>
      <div class="tl"><span class="mut">Subtotal</span><span>${rp(sub())}</span></div>
      <div class="f2" style="margin:8px 0"><select onchange="dType=this.value;drawSheet()"><option value="rp" ${dType==='rp'?'selected':''}>Diskon Rp</option><option value="pct" ${dType==='pct'?'selected':''}>Diskon %</option></select><input type="number" placeholder="0" value="${esc(dVal)}" oninput="dVal=this.value;drawSheet()"></div>
      <div class="tl"><b>Total</b><b>${rp(tot)}</b></div>
      <div class="chips" style="margin:10px 0">${['Tunai','QRIS','Transfer'].map(m=>`<button class="sm ${method===m?'on':''}" onclick="method='${m}';drawSheet()">${m}</button>`).join('')}</div>
      ${method==='Tunai'?`<input type="number" inputmode="numeric" placeholder="Uang diterima (kosongkan jika pas)" value="${esc(paid)}" oninput="paid=this.value;drawSheet()"><div class="tl" style="margin-top:6px"><span class="mut">Kembalian</span><b>${rp(chgAmt)}</b></div>`:''}
      <div class="err" id="payerr"></div>
      <button class="btn" style="width:100%;margin-top:10px" onclick="pay()">Selesaikan Transaksi</button>
    </div>`;
    return;
  }
  if(sheet==='done'&&last){
    sh.innerHTML=`<div class="ov" onclick="sheet=null;render()"></div><div class="sh"><h3>Transaksi Berhasil</h3><p class="mut">${new Date(last.at).toLocaleString('id-ID')}</p><div class="tl"><span>Total</span><b>${rp(last.total)}</b></div><div class="tl"><span>Metode</span><span>${last.method}</span></div>${last.method==='Tunai'?`<div class="tl"><span>Kembalian</span><b>${rp(last.change)}</b></div>`:''}<button class="btn" style="width:100%;margin-top:12px" onclick="sheet=null;render()">Transaksi Baru</button></div>`;
    return;
  }
  if(sheet==='close'&&SH()){
    const h=SH(),exp=h.opening_cash+cashIn(h);
    sh.innerHTML=`<div class="ov" onclick="sheet=null;render()"></div><div class="sh"><h3>Tutup Kasir</h3><div class="tl"><span class="mut">Modal Awal</span><span>${rp(h.opening_cash)}</span></div><div class="tl"><span class="mut">Penjualan Tunai</span><span>${rp(cashIn(h))}</span></div><div class="tl"><b>Seharusnya di Laci</b><b>${rp(exp)}</b></div><input id="ac" type="number" inputmode="numeric" placeholder="Hitung uang tunai aktual di laci" oninput="calcClose()" style="margin-top:10px"><div class="tl" style="margin-top:6px"><span class="mut">Selisih</span><b id="df">-</b></div><div class="err" id="cerr2"></div><button class="btn" style="width:100%;margin-top:10px" onclick="closeShift()">Konfirmasi Tutup Kasir</button></div>`;
    return;
  }
  if(sheet==='shiftdone'&&lsh){
    sh.innerHTML=`<div class="ov" onclick="sheet=null;render()"></div><div class="sh"><h3>Laporan Tutup Kasir</h3><div class="tl"><span>Kasir</span><b>${esc(lsh.cashier)}</b></div><div class="tl"><span>Seharusnya</span><span>${rp(lsh.expected_cash)}</span></div><div class="tl"><span>Aktual</span><span>${rp(lsh.actual_cash)}</span></div><div class="tl"><span>Selisih</span><b>${diffTxt(lsh.difference)}</b></div><button class="btn" style="width:100%;margin-top:12px" onclick="sheet=null;render()">Selesai</button></div>`;
  }
}

/* ==================== RIWAYAT, LAPORAN & EXPORT PDF ==================== */
function drawRiwayat(){
  const list=[...S.sales].reverse();
  $('v').innerHTML=`<h1>Riwayat Transaksi</h1><div class="f">${list.map(s=>`<div class="box"><div class="tl"><b>${rp(s.total)}</b><small class="mut">${new Date(s.at).toLocaleString('id-ID')}</small></div><small class="mut">${s.method} · ${s.items.map(i=>`${i.name} (${i.qty}x)`).join(', ')}</small></div>`).join('')||'<p class="mut">Belum ada transaksi.</p>'}</div>`;
}

function getRekapLaporan(tanggalKey){
  const salesHariIni=S.sales.filter(s=>dkey(s.at)===tanggalKey);
  const map={};
  salesHariIni.forEach(s=>{
    s.items.forEach(i=>{
      const key=i.id||i.name;
      if(!map[key])map[key]={kode:i.code||'-',nama:i.name,qty:0,total:0};
      map[key].qty+=i.qty;
      map[key].total+=i.price*i.qty;
    });
  });
  return {sales:salesHariIni,rekap:Object.values(map)};
}

function drawLaporan(){
  const {sales,rekap}=getRekapLaporan(rd);
  const omzet=sales.reduce((a,s)=>a+s.total,0);
  $('v').innerHTML=`<div class="tl"><h1>Laporan</h1><button class="btn" onclick="cetakLaporanHariIni()">Simpan PDF</button></div>
  <input type="date" value="${rd}" onchange="rd=this.value;drawLaporan()" style="margin-bottom:10px">
  <div class="box"><div class="tl"><span class="mut">Jumlah Transaksi</span><b>${sales.length}</b></div><div class="tl"><span class="mut">Total Omzet</span><b>${rp(omzet)}</b></div></div>
  <h3>Rincian Produk Terjual</h3>
  <div class="f">${rekap.map(r=>`<div class="box tl"><div><small class="mut">[${esc(r.kode)}]</small> <b>${esc(r.nama)}</b><br><small class="mut">Terjual: ${r.qty}</small></div><b>${rp(r.total)}</b></div>`).join('')||'<p class="mut">Tidak ada penjualan pada tanggal ini.</p>'}</div>`;
}

function cetakLaporanHariIni(){
  const {rekap}=getRekapLaporan(rd);
  if(!rekap.length){alert('Tidak ada data transaksi pada tanggal '+rd+' untuk dicetak.');return}
  exportLaporanPDF(rekap);
}

async function exportLaporanPDF(dataTransaksi) {
  if(!window.jspdf){alert('Library PDF belum termuat. Cek koneksi atau index.html.');return}
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.text(`LAPORAN PENJUALAN - ${S.shop.name.toUpperCase()}`, 14, 20);
  doc.setFontSize(10);
  doc.text(`Periode Laporan: ${rd} | Dicetak: ${new Date().toLocaleDateString('id-ID')}`, 14, 27);

  const grandTotal = dataTransaksi.reduce((sum, item) => sum + item.total, 0);

  doc.autoTable({
    startY: 34,
    head: [['Kode', 'Nama Produk', 'Qty', 'Total']],
    body: dataTransaksi.map(item => [
      item.kode || '-',
      item.nama,
      item.qty,
      `Rp ${Number(item.total).toLocaleString('id-ID')}`
    ]),
    foot: [['', '', 'GRAND TOTAL', `Rp ${Number(grandTotal).toLocaleString('id-ID')}`]],
    theme: 'grid',
    headStyles: { fillColor: [41, 128, 185] },
    footStyles: { fillColor: [236, 240, 241], textColor: [0, 0, 0], fontStyle: 'bold' }
  });

  const fileName = `Laporan_POS_${rd}_${Date.now()}.pdf`;

  if(window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Filesystem){
    try{
      const pdfBase64 = doc.output('datauristring').split(',')[1];
      const savedFile = await Capacitor.Plugins.Filesystem.writeFile({
        path: fileName,
        data: pdfBase64,
        directory: 'DOCUMENTS'
      });
      if(Capacitor.Plugins.Share){
        await Capacitor.Plugins.Share.share({
          title: 'Laporan Penjualan',
          url: savedFile.uri
        });
      } else {
        alert('PDF berhasil disimpan di Documents: ' + fileName);
      }
    }catch(err){
      alert('Gagal menyimpan PDF di HP: ' + err.message);
    }
  } else {
    doc.save(fileName);
  }
}

function drawLainnya(){
  $('v').innerHTML=`<h1>Pengaturan</h1><div class="box"><div class="f"><label class="mut">Nama Toko</label><input id="sname" value="${esc(S.shop.name)}"><button class="btn" onclick="S.shop.name=$('sname').value.trim()||'Toko saya';saveShop();alert('Tersimpan!')">Simpan Nama Toko</button></div></div>`;
}

init();
