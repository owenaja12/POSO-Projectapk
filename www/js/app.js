let S={products:[],sales:[],shifts:[],shop:{name:'Toko saya'}},db=null,storageError=null;
const seed=()=>[['Kopi susu',18000,50,'Minuman'],['Teh manis',8000,50,'Minuman'],['Roti bakar',15000,20,'Makanan'],['Mie goreng',20000,null,'Makanan']].map(a=>({id:uid(),name:a[0],price:a[1],stock:a[2],cat:a[3]}));
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
const tableNames=new Set(['products','sales','meta','shifts']);
const all=async s=>{
  if(!tableNames.has(s))throw new Error('Tabel penyimpanan tidak dikenal.');
  const result=await db.query(`SELECT data FROM ${s}`);
  return (result.values||[]).map(row=>JSON.parse(row.data));
};
function dbTransaction(stores,mode,work){
  if(!db)return Promise.reject(storageError||new Error('Database SQLite tidak tersedia.'));
  const operations=[];
  const tx={objectStore(name){
    if(!stores.includes(name)||!tableNames.has(name))throw new Error('Tabel penyimpanan tidak valid.');
    return {
      clear(){operations.push({type:'clear',table:name})},
      put(value,key){operations.push({type:'put',table:name,value,key})},
      delete(key){operations.push({type:'delete',table:name,key})}
    };
  }};
  try{work(tx)}catch(e){return Promise.reject(e)}
  let statements;
  try{
    statements=operations.map(op=>{
      if(op.type==='clear')return {statement:`DELETE FROM ${op.table}`,values:[]};
      if(op.type==='delete')return {statement:`DELETE FROM ${op.table} WHERE id = ?`,values:[String(op.key)]};
      const key=op.table==='meta'?op.key:op.value.id;
      if(key==null)throw new Error('Baris database tidak memiliki kunci.');
      return {statement:`INSERT OR REPLACE INTO ${op.table} (id, data) VALUES (?, ?)`,values:[String(key),JSON.stringify(op.value)]};
    });
  }catch(e){return Promise.reject(e)}
  if(!statements.length)return Promise.resolve();
  return (async()=>{
    await db.executeSet(statements,true);
    if(window.saveSQLiteStore)await window.saveSQLiteStore();
  })();
}
function storageFailure(e){
  console.error('Gagal menyimpan ke SQLite.',e);
  storageError=e;
  const text='Gagal menyimpan data ke SQLite. Periksa ruang penyimpanan lalu coba lagi.';
  if(tab==='pengaturan'){msg=text;drawPengaturan()}else alert(text);
}
function save(){return dbTransaction(['products'],'readwrite',t=>{const o=t.objectStore('products');o.clear();S.products.forEach(p=>o.put(p))}).catch(storageFailure)}
function putSale(s){return dbTransaction(['sales'],'readwrite',t=>t.objectStore('sales').put(s)).catch(storageFailure)}
function saveShop(){return dbTransaction(['meta'],'readwrite',t=>t.objectStore('meta').put(S.shop,'shop')).catch(storageFailure)}


/* ===== Helper: simpan / bagikan file (APK = Filesystem + Share, browser = unduh biasa) ===== */
const isCancel=e=>/cancel/i.test(String(e&&e.message||e));
async function saveOrShareFile(name,text,mime,title){
  const FS=stPlug('Filesystem'),SH=stPlug('Share');
  if(FS&&SH&&stNative()){
    const r=await FS.writeFile({path:name,data:text,directory:'CACHE',encoding:'utf8'});
    await SH.share({title:name,files:[r.uri],dialogTitle:title});
    return 'native';
  }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:mime}));
  a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  return 'web';
}

/* ===== State Navigasi, Transaksi, & Laporan ===== */
const $=id=>document.getElementById(id);
const rp=n=>'Rp'+Number(n).toLocaleString('id-ID');
const esc=s=>String(s).replace(/[\x26<>"']/g,c=>({'\x26':'\x26amp;','<':'\x26lt;','>':'\x26gt;','"':'\x26quot;',"'":'\x26#39;'}[c]));
const dkey=t=>new Date(t).toLocaleDateString('sv');
let tab='kasir',q='',cat='',CS=[],method='Tunai',vd=null,msg='',cart={},dType='rp',dVal='',paid='',sheet=null,last=null,edit=null,del=null,openId=null;
let payBusy=false,payErr='';
let rd=dkey(Date.now()),repMode='day'; // 'day' | '7d' | 'month'
const P=id=>S.products.find(p=>p.id===id);
const shopLogo=()=>imgOk(S.shop.logo)?S.shop.logo:'';

/* ===== 1. KEAMANAN PIN 4 DIGIT & BACKUP KEY ===== */
let unlocked=false,pinBuf='',pinErr='',pinResetMode=false;
const genBackupKey=()=>'KSR-'+Math.random().toString(36).substring(2,6).toUpperCase()+'-'+Math.floor(1000+Math.random()*9000);

function drawLockScreen(){
  const root=document.body;
  let ov=$('lock-ov');
  if(!ov){
    ov=document.createElement('div');
    ov.id='lock-ov';
    ov.style.cssText='position:fixed;inset:0;z-index:9999;background:var(--bg);color:var(--tx);display:flex;align-items:center;justify-content:center;padding:20px';
    root.appendChild(ov);
  }
  if(pinResetMode){
    ov.innerHTML=`<div class="box" style="width:100%;max-width:360px;text-align:center;padding:24px 20px">
      <h2>Reset PIN</h2>
      <p class="mut">Masukkan Backup Key yang diberikan saat pembuatan PIN.</p>
      <div class="f" style="margin-top:12px">
        <input id="bkey-in" placeholder="Contoh: KSR-ABCD-1234" style="text-align:center;text-transform:uppercase;letter-spacing:1px">
        <input id="newpin-in" type="password" inputmode="numeric" maxlength="4" placeholder="PIN Baru (4 digit angka)" style="text-align:center;letter-spacing:6px">
        <div class="err">${esc(pinErr)}</div>
        <button class="btn" onclick="verifyBackupKey()">Simpan PIN Baru</button>
        <button class="sm" onclick="pinResetMode=false;pinErr='';drawLockScreen()">Kembali ke PIN</button>
      </div>
    </div>`;
    return;
  }
  const dots=[0,1,2,3].map(i=>`<span style="width:14px;height:14px;border-radius:50%;border:2px solid var(--ac);background:${i<pinBuf.length?'var(--ac)':'transparent'};display:inline-block"></span>`).join('');
  const keys=['1','2','3','4','5','6','7','8','9','C','0','⌫'].map(k=>`<button type="button" onclick="tapPin('${k}')" style="height:56px;font-size:20px;font-weight:600;border-radius:14px">${k}</button>`).join('');
  ov.innerHTML=`<div style="width:100%;max-width:320px;text-align:center">
    ${shopLogo()?`<img src="${esc(shopLogo())}" alt="" style="max-width:96px;max-height:72px;object-fit:contain;display:block;margin:0 auto 12px">`:`<div style="width:52px;height:52px;border-radius:50%;background:var(--ok);color:var(--ac);display:grid;place-items:center;margin:0 auto 12px">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
    </div>`}
    <h2 style="margin-bottom:4px">${esc(S.shop.name)}</h2>
    <p class="mut" style="margin-top:0">Masukkan 4 digit PIN kasir</p>
    <div style="display:flex;justify-content:center;gap:14px;margin:18px 0">${dots}</div>
    <div class="err" style="margin-bottom:10px">${esc(pinErr)}</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${keys}</div>
    <button type="button" class="sm" onclick="pinResetMode=true;pinErr='';drawLockScreen()" style="margin-top:18px;border:0;background:none;color:var(--mut);text-decoration:underline">Lupa PIN? Gunakan Backup Key</button>
  </div>`;
}
function tapPin(k){
  pinErr='';
  if(k==='C'){pinBuf='';drawLockScreen();return}
  if(k==='⌫'){pinBuf=pinBuf.slice(0,-1);drawLockScreen();return}
  if(pinBuf.length>=4)return;
  pinBuf+=k;
  if(pinBuf.length===4){
    if(pinBuf===String(S.shop.pin)){
      unlocked=true;pinBuf='';
      const ov=$('lock-ov');if(ov)ov.remove();
      render();
      return;
    }else{
      pinErr='PIN salah. Coba lagi.';
      pinBuf='';
    }
  }
  drawLockScreen();
}
function verifyBackupKey(){
  const bk=($('bkey-in').value||'').trim().toUpperCase();
  const np=($('newpin-in').value||'').trim();
  if(!bk||bk!==String(S.shop.backupKey||'').toUpperCase()){pinErr='Backup Key tidak cocok.';drawLockScreen();return}
  if(!/^\d{4}$/.test(np)){pinErr='PIN baru harus 4 digit angka.';drawLockScreen();return}
  S.shop.pin=np;
  saveShop();
  unlocked=true;pinResetMode=false;pinBuf='';pinErr='';
  const ov=$('lock-ov');if(ov)ov.remove();
  msg='PIN berhasil diperbarui.';
  render();
}
function lockNow(){
  if(!S.shop.pin)return;
  unlocked=false;pinBuf='';pinErr='';pinResetMode=false;
  drawLockScreen();
}

/* ===== 2. KONFIRMASI KELUAR DARI APK / BROWSER ===== */
function initExitGuard(){
  // Guard saat menutup tab browser
  window.addEventListener('beforeunload',e=>{
    if(Object.keys(cart).length>0||SH()){
      e.preventDefault();e.returnValue='';
    }
  });
  // Guard tombol Back HP (Capacitor APK)
  try{
    const C=window.Capacitor;
    const AppPlug=C&&C.getPlatform&&C.getPlatform()!=='web'&&((C.Plugins&&C.Plugins.App)||(C.registerPlugin&&C.registerPlugin('App')));
    if(AppPlug&&AppPlug.addListener){
      AppPlug.addListener('backButton',()=>{
        if($('lock-ov'))return; // Jangan keluar saat terkunci PIN
        if(sheet){closeS();return}
        if(tab!=='kasir'){go('kasir');return}
        sheet='exit';drawSheet();
      });
    }
  }catch(e){}
  // Fallback tombol Back di WebView / Browser mobile
  try{
    history.pushState({posGuard:1},'');
    window.addEventListener('popstate',()=>{
      history.pushState({posGuard:1},'');
      if($('lock-ov'))return;
      if(sheet){closeS();return}
      if(tab!=='kasir'){go('kasir');return}
      sheet='exit';drawSheet();
    });
  }catch(e){}
}
function doExitApk(){
  try{
    const C=window.Capacitor;
    const AppPlug=(C&&C.Plugins&&C.Plugins.App)||(C&&C.registerPlugin&&C.registerPlugin('App'));
    if(AppPlug&&AppPlug.exitApp){AppPlug.exitApp();return}
  }catch(e){}
  window.close();
  sheet=null;drawSheet();
}

async function init(){
  try{
    db=await window.openSQLite();
    const meta=await db.query("SELECT data FROM meta WHERE id = 'shop'");
    const sh=meta.values&&meta.values.length?JSON.parse(meta.values[0].data):null;
    if(sh){S.shop=sh;S.products=await all('products');S.sales=await all('sales');S.shifts=await all('shifts')}
    else{
      const old=await readLegacyData();
      if(old){
        if(old.shop)S.shop=old.shop;
        S.products=old.products||[];S.sales=old.sales||[];S.shifts=old.shifts||[];
      }else{
        let local=null;
        try{local=JSON.parse(localStorage.getItem('kasir-v1'))}catch(e){console.warn('Data lama localStorage tidak dapat dibaca.',e)}
        if(local){S.products=local.products||[];S.sales=local.sales||[];S.shifts=local.shifts||[]}
        else S.products=seed();
      }
      await dbTransaction(['products','sales','meta','shifts'],'readwrite',tr=>{
        const po=tr.objectStore('products');po.clear();S.products.forEach(p=>po.put(p));
        tr.objectStore('meta').put(S.shop,'shop');
        const so=tr.objectStore('sales');so.clear();S.sales.forEach(s=>so.put(s));
        const ho=tr.objectStore('shifts');ho.clear();S.shifts.forEach(h=>ho.put(h));
      });
    }
  }catch(e){
    db=null;storageError=e;
    console.error('SQLite initialization failed.',e);
    if(!S.products.length)S.products=seed();
  }
  initExitGuard();
  if(S.shop.pin&&!unlocked){drawLockScreen();return}
  render();
  if(storageError)alert('Database SQLite tidak dapat dibuka. Data baru tidak akan tersimpan. Periksa instalasi aplikasi dan coba lagi.');
}

async function readLegacyData(){
  if(!window.indexedDB)return null;
  let legacyDb;
  try{
    legacyDb=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('kasir');
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    const names=legacyDb.objectStoreNames;
    if(!['products','sales','meta','shifts'].some(name=>names.contains(name)))return null;
    return await new Promise((resolve,reject)=>{
      const stores=['products','sales','meta','shifts'].filter(name=>names.contains(name));
      const transaction=legacyDb.transaction(stores,'readonly');
      const result={products:[],sales:[],shifts:[]};
      let pending=0,done=false;
      const finish=()=>{if(!pending&&!done){done=true;resolve(result)}};
      for(const name of ['products','sales','shifts']){
        if(!names.contains(name))continue;
        pending++;
        const request=transaction.objectStore(name).getAll();
        request.onsuccess=()=>{result[name]=request.result||[];pending--;finish()};
        request.onerror=()=>reject(request.error);
      }
      if(names.contains('meta')){
        pending++;
        const request=transaction.objectStore('meta').get('shop');
        request.onsuccess=()=>{result.shop=request.result||null;pending--;finish()};
        request.onerror=()=>reject(request.error);
      }
      if(!pending)resolve(null);
      transaction.onerror=()=>reject(transaction.error);
    });
  }catch(e){
    console.warn('Database IndexedDB lama tidak ditemukan atau tidak dapat dibaca.',e);
    throw e;
  }finally{if(legacyDb)legacyDb.close()}
}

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
function putShift(h){return dbTransaction(['shifts'],'readwrite',t=>t.objectStore('shifts').put(h)).catch(storageFailure)}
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
  pengaturan: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  tentang: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>'
};

function render(){
  const brandHtml = `<div class="nav-brand"><div class="nav-ico"${shopLogo()?' style="background:none;overflow:hidden;padding:0"':''}>${shopLogo()?`<img src="${esc(shopLogo())}" alt="" style="width:100%;height:100%;object-fit:contain">`:`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`}</div><div class="nav-txt"><b>${esc(S.shop.name)}</b><span>POS Offline</span></div></div>`;
  const navBtns = [['kasir','Kasir'],['produk','Produk'],['riwayat','Riwayat'],['laporan','Laporan'],['pengaturan','Pengaturan'],['tentang','Tentang']].map(t=>`<button class="${tab===t[0]?'on':''}" aria-label="${t[1]}" ${tab===t[0]?'aria-current="page"':''} onclick="go('${t[0]}')">${NAV_ICONS[t[0]]||''}<span>${t[1]}</span></button>`).join('');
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
  else if(tab==='pengaturan')drawPengaturan();
  else if(tab==='tentang')drawAbout();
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
  if(sheet==='exit'){
    el.innerHTML=`<div class="back" onclick="closeS()"></div><div class="pan"><h2>Keluar dari aplikasi?</h2><p class="mut">Pastikan transaksi yang sedang berjalan sudah selesai.${Object.keys(cart).length?'<br><b style="color:var(--bad)">Masih ada item di keranjang yang belum dibayar.</b>':''}</p><div class="f2" style="margin-top:14px"><button onclick="closeS()">Batal</button><button class="btn dng" style="background:var(--bad);border-color:var(--bad)" onclick="doExitApk()">Ya, Keluar</button></div></div>`;
    return;
  }
  if(sheet==='struk'){el.innerHTML=strukSheetHtml();return}
  if(sheet==='qris'){el.innerHTML=qrisSheetHtml();return}
  if(sheet==='support-qris'){el.innerHTML=supportQrisSheetHtml();$('support-qris-dialog').focus();return}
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
  <div class="err" id="payerr"></div>
  <button class="btn" id="payb" onclick="typeof payClick==='function'?payClick():pay()">Selesaikan pembayaran</button></div>`;
  calc();bar();
}
function calc(){
  const t=total(),pd=method==='Tunai'?(+paid||0):t,c=pd-t;
  $('sub').textContent=rp(sub());$('dsc').textContent='-'+rp(dAmt());$('tot').textContent=rp(t);
  $('chg').textContent=method!=='Tunai'?rp(0):paid===''?'-':c>=0?rp(c):'Kurang '+rp(-c);
  $('payb').disabled=pd<t||payBusy;
  if($('payerr'))$('payerr').textContent=payErr;
  if(typeof qrisLabel==='function')$('payb').textContent=qrisLabel();
  $('mt').innerHTML=['Tunai','QRIS','Transfer'].map(m=>`<button class="sm ${m===method?'on':''}" onclick="method='${m}';calc()">${m}</button>`).join('');$('cash').hidden=method!=='Tunai';
}
function setPaid(n){paid=String(n);$('pi').value=paid;calc()}
function closeS(){sheet=null;drawSheet();render()}
function nextOrderNo(){
  const today = dkey(Date.now());
  if(S.shop.ordDate !== today){
    S.shop.ordDate = today;
    S.shop.ordSeq = 0;
  }
  S.shop.ordSeq = (S.shop.ordSeq || 0) + 1;
  return '#' + String(S.shop.ordSeq).padStart(3, '0'); // Hasil: #001, #002, dst.
}
async function pay(){
  if(payBusy)return;
  const its=items(),t=total();
  const pd=method==='Tunai'?(+paid||0):t;if(!its.length||pd<t)return;
  const h=SH();
  const oldOrdDate=S.shop.ordDate,oldOrdSeq=S.shop.ordSeq;
  const s={id:uid(),no:nextOrderNo(),ts:Date.now(),shift:h?h.id:null,cashier:h?h.cashier:'Kasir',items:its,sub:sub(),disc:dAmt(),total:t,paid:pd,change:pd-t,method};
  const stockChanges=its.map(i=>({id:i.id,stock:P(i.id)&&P(i.id).stock!=null?Math.max(0,P(i.id).stock-i.qty):null}));
  const nextProducts=S.products.map(p=>{
    const change=stockChanges.find(x=>x.id===p.id);
    return change&&change.stock!=null?{...p,stock:change.stock}:p;
  });
  payBusy=true;payErr='';
  if($('payb'))$('payb').disabled=true;
  if($('payerr'))$('payerr').textContent='Memproses transaksi...';
  try{
    await dbTransaction(['sales','products','meta'],'readwrite',tr=>{
      tr.objectStore('sales').put(s);
      const po=tr.objectStore('products');po.clear();nextProducts.forEach(p=>po.put(p));
      tr.objectStore('meta').put(S.shop,'shop');
    });
    S.sales.push(s);
    stockChanges.forEach(change=>{const p=P(change.id);if(p&&change.stock!=null)p.stock=change.stock});
    last=s;cart={};dVal='';paid='';method='Tunai';payErr='';sheet='done';render();
  }catch(e){
    if(oldOrdDate===undefined)delete S.shop.ordDate;else S.shop.ordDate=oldOrdDate;
    if(oldOrdSeq===undefined)delete S.shop.ordSeq;else S.shop.ordSeq=oldOrdSeq;
    payErr='Transaksi gagal disimpan. Silakan coba lagi.';
    if($('payerr'))$('payerr').textContent=payErr;
  }finally{
    payBusy=false;
    if($('payb'))$('payb').disabled=false;
  }
}

function drawProduk(){
  dupOk=null;
  const e=edit?P(edit):null;
  $('v').innerHTML=`<h1>Produk</h1><div class="box"><h2>${e?'Ubah produk':'Tambah produk'}</h2><div class="f">${photoRow()}<input id="pn" placeholder="Nama produk" value="${e?esc(e.name):''}"><input id="pc" placeholder="Kategori (opsional)" value="${e?esc(e.cat||''):''}"><div class="f2"><input id="pp" type="number" inputmode="numeric" min="0" placeholder="Harga" value="${e?e.price:''}"><input id="ps" type="number" inputmode="numeric" min="0" placeholder="Stok (kosong = bebas)" value="${e&&e.stock!=null?e.stock:''}"></div><div class="err" id="perr"></div><button class="btn" id="pbtn" onclick="saveProd()">${e?'Simpan perubahan':'Tambah produk'}</button><button type="button" onclick="cancelProd()">Batal</button></div></div>`+
  `<div class="box">`+(S.products.length?S.products.map(p=>`<div class="row"><div style="display:flex;gap:10px;align-items:center;min-width:0">${thumb(p,'t')}<div><b>${esc(p.name)}</b><div class="mut">${p.cat?esc(p.cat)+' · ':''}${rp(p.price)} · ${p.stock==null?'Stok bebas':p.stock<=5?'<span style="color:var(--bad)">Stok '+p.stock+' (menipis)</span>':'Stok '+p.stock}</div></div></div><div style="display:flex;gap:6px"><button class="sm" onclick="edit='${p.id}';render();window.scrollTo(0,0)">Ubah</button>${del===p.id?`<button class="sm dng" onclick="delP('${p.id}')">Yakin hapus?</button>`:`<button class="sm dng" onclick="del='${p.id}';render()">Hapus</button>`}</div></div>`).join(''):'<p class="mut">Belum ada produk. Isi form di atas untuk menambah yang pertama.</p>')+`</div>`;
}
let dupOk=null; // nama (ternormalisasi) yang sudah diperingatkan sebagai duplikat
function cancelProd(){edit=null;pend=null;dupOk=null;render();window.scrollTo(0,0)}
function saveProd(){
  const n=$('pn').value.trim(),pr=$('pp').value,st=$('ps').value;
  if(!n||pr===''||+pr<0){$('perr').textContent='Isi nama dan harga produk.';return}
  if(st!==''&&+st<0){$('perr').textContent='Stok tidak boleh negatif.';return}
  const d={name:n,price:+pr,stock:st===''?null:+st,cat:$('pc').value.trim()};
  // Peringatan produk dobel: nama sama (abaikan huruf besar/kecil dan spasi ganda)
  const nk=n.toLowerCase().replace(/\s+/g,' ');
  const dup=S.products.find(p=>p.id!==edit&&String(p.name).trim().toLowerCase().replace(/\s+/g,' ')===nk);
  if(dup&&dupOk!==nk){
    dupOk=nk;
    const info=rp(dup.price)+' · '+(dup.stock==null?'Stok bebas':'Stok '+dup.stock);
    $('perr').innerHTML='Produk "'+esc(dup.name)+'" sudah ada ('+info+'). Tap lagi untuk tetap '+(edit?'menyimpan':'menambahkan')+', atau <a href="#" onclick="edit=\''+dup.id+'\';render();window.scrollTo(0,0);return false" style="text-decoration:underline">ubah produk yang sudah ada</a>.';
    const bt=$('pbtn');if(bt)bt.textContent=edit?'Tetap simpan':'Tetap tambahkan';
    return;
  }
  dupOk=null;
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

async function voidS(id){
  if(vd!==id){vd=id;drawRiwayat();return}
  const s=S.sales.find(x=>x.id===id);if(!s)return;
  const nextProducts=S.products.map(p=>{
    const item=s.items.find(i=>i.id===p.id);
    return item&&p.stock!=null?{...p,stock:p.stock+item.qty}:p;
  });
  try{
    await dbTransaction(['sales','products'],'readwrite',tr=>{
      tr.objectStore('sales').delete(id);
      const po=tr.objectStore('products');po.clear();nextProducts.forEach(p=>po.put(p));
    });
    S.products=nextProducts;
    S.sales=S.sales.filter(x=>x.id!==id);
    vd=null;openId=null;drawRiwayat();
  }catch(e){
    alert('Transaksi gagal dibatalkan. Silakan coba lagi.');
  }
}
/* ===== Backup: ekspor / impor berkas ===== */
let impD=null,impName='';
const backupObj=()=>({v:2,app:'POSO',exported_at:new Date().toISOString(),shop:S.shop,products:S.products,sales:S.sales,shifts:S.shifts});
async function exportBackup(){
  const name='backup-poso-'+dkey(Date.now())+'.json';
  try{
    const r=await saveOrShareFile(name,JSON.stringify(backupObj()),'application/json','Simpan atau bagikan backup data');
    msg=r==='web'?'Backup diunduh: '+name:'Di menu yang muncul, pilih Simpan ke Berkas, Drive, atau aplikasi tujuan.';
  }catch(e){
    if(isCancel(e))return;
    msg='Gagal membuat backup: '+(e&&e.message||e);
  }
  if(tab==='pengaturan')drawPengaturan();
}
const readText=f=>f.text?f.text():new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error('read'));r.readAsText(f)});
function parseBackup(txt){
  let d;
  try{d=JSON.parse(String(txt).replace(/^\ufeff/,''))}catch(e){throw new Error('Berkas bukan backup POSO yang valid.')}
  if(!d||typeof d!=='object'||!Array.isArray(d.products)||!Array.isArray(d.sales))throw new Error('Berkas bukan backup POSO yang valid.');
  const okP=p=>p&&typeof p==='object'&&p.id!=null&&typeof p.name==='string'&&Number.isFinite(+p.price);
  const okS=x=>x&&typeof x==='object'&&x.id!=null&&Number.isFinite(+x.ts)&&Array.isArray(x.items)&&Number.isFinite(+x.total);
  if(!d.products.every(okP))throw new Error('Data produk di dalam berkas rusak.');
  if(!d.sales.every(okS))throw new Error('Data transaksi di dalam berkas rusak.');
  if(d.shifts!=null&&(!Array.isArray(d.shifts)||!d.shifts.every(h=>h&&typeof h==='object'&&h.id!=null)))throw new Error('Data shift di dalam berkas rusak.');
  if(d.shop!=null&&(typeof d.shop!=='object'||Array.isArray(d.shop)))throw new Error('Data toko di dalam berkas rusak.');
  return d;
}
async function pickBackup(inp){
  const f=inp.files&&inp.files[0];if(!f)return;
  try{
    impD=parseBackup(await readText(f));impName=f.name;
    drawPengaturan();
  }catch(e){
    impD=null;drawPengaturan();
    const r=$('rerr');if(r)r.textContent=e&&e.message||'Berkas tidak bisa dibaca.';
  }
  inp.value='';
}
function cancelImport(){impD=null;impName='';drawPengaturan()}
async function applyImport(){
  const d=impD;if(!d)return;
  try{
    const nextProducts=d.products,nextSales=d.sales,nextShifts=d.shifts||[],nextShop=d.shop||S.shop;
    if(!nextShop.name)nextShop.name='Toko saya';
    await dbTransaction(['products','sales','meta','shifts'],'readwrite',tr=>{
      const po=tr.objectStore('products');po.clear();nextProducts.forEach(p=>po.put(p));
      const so=tr.objectStore('sales');so.clear();nextSales.forEach(x=>so.put(x));
      tr.objectStore('meta').put(nextShop,'shop');
      const ho=tr.objectStore('shifts');ho.clear();nextShifts.forEach(h=>ho.put(h));
    });
    S.products=nextProducts;S.sales=nextSales;S.shifts=nextShifts;S.shop=nextShop;cart={};edit=null;pend=null;
    impD=null;impName='';
    msg='Data berhasil dipulihkan dari backup.';render();
  }catch(e){console.error('Gagal memulihkan backup ke SQLite.',e);const r=$('rerr');if(r)r.textContent='Data gagal disimpan ke SQLite. Coba lagi.'}
}

/* ===== Logo toko ===== */
async function logoImg(file,max=256){
  const im=await loadImg(file),w=im.width,h=im.height;
  if(!w||!h)throw new Error('img');
  const k=Math.min(1,max/Math.max(w,h)),cw=Math.max(1,Math.round(w*k)),ch=Math.max(1,Math.round(h*k));
  const c=document.createElement('canvas');c.width=cw;c.height=ch;
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,cw,ch);
  let u=c.toDataURL('image/png');
  if(u.length>350000){ // logo berupa foto: PNG terlalu besar, pakai JPEG berlatar putih
    x.globalCompositeOperation='destination-over';x.fillStyle='#fff';x.fillRect(0,0,cw,ch);
    u=c.toDataURL('image/jpeg',.85);
  }
  if(im.close)im.close();
  return u;
}
async function pickLogo(inp){
  const f=inp.files&&inp.files[0];if(!f)return;
  const er=$('lerr');if(er)er.textContent='';
  try{
    S.shop.logo=await logoImg(f);
    await saveShop();
    msg='Logo toko disimpan.';render();
  }catch(e){const r=$('lerr');if(r)r.textContent='Gambar tidak bisa dibaca. Coba gambar lain.'}
  inp.value='';
}
function rmLogo(){delete S.shop.logo;saveShop();msg='Logo toko dihapus.';render()}

/* ===== PENGATURAN (TERMASUK KEAMANAN PIN 4 DIGIT) ===== */
function savePinSet(){
  const p=($('pin-in').value||'').trim();
  if(!/^\d{4}$/.test(p)){$('pinerr').textContent='PIN harus berupa 4 digit angka.';return}
  S.shop.pin=p;
  if(!S.shop.backupKey)S.shop.backupKey=genBackupKey();
  unlocked=true;
  saveShop();
  msg='PIN 4 digit diaktifkan. Simpan Backup Key di tempat aman!';
  drawPengaturan();
}
function disablePinSet(){
  delete S.shop.pin;
  delete S.shop.backupKey;
  saveShop();
  msg='Keamanan PIN dinonaktifkan.';
  drawPengaturan();
}
function regenBackupKey(){
  S.shop.backupKey=genBackupKey();
  saveShop();
  msg='Backup Key baru dibuat.';
  drawPengaturan();
}

function drawPengaturan(){
  const hasPin=!!S.shop.pin;
  const pinBox=`<div class="box"><h2>Keamanan PIN (4 Digit)</h2>
    ${hasPin?`
      <p class="mut">Status: <b style="color:var(--ac)">Aktif</b></p>
      <div style="background:var(--bg);border:1px dashed var(--bd);border-radius:10px;padding:10px 12px;margin:8px 0">
        <div class="mut" style="font-size:12px">Backup Key (simpan jika lupa PIN):</div>
        <div class="tl" style="margin-top:4px"><b style="letter-spacing:1px">${esc(S.shop.backupKey||'')}</b><button class="sm" onclick="try{navigator.clipboard.writeText('${esc(S.shop.backupKey||'')}');alert('Backup Key disalin')}catch(e){}">Salin</button></div>
      </div>
      <div class="f2" style="margin-top:8px">
        <button onclick="lockNow()">Kunci Sekarang</button>
        <button class="dng" onclick="disablePinSet()">Nonaktifkan PIN</button>
      </div>
      <button class="sm" style="margin-top:8px;width:100%" onclick="regenBackupKey()">Buat ulang Backup Key</button>
    `:`
      <p class="mut">Kunci aplikasi kasir dengan PIN 4 digit angka. Sistem akan membuatkan Backup Key otomatis untuk pemulihan jika lupa PIN.</p>
      <div class="f">
        <input id="pin-in" type="password" inputmode="numeric" maxlength="4" placeholder="Masukkan 4 digit PIN baru" style="letter-spacing:4px">
        <div class="err" id="pinerr"></div>
        <button onclick="savePinSet()">Aktifkan PIN 4 Digit</button>
      </div>
    `}
  </div>`;

  $('v').innerHTML=`<h1>Pengaturan</h1>
    <div class="box"><h2>Nama toko</h2><div class="f"><input id="sn" value="${esc(S.shop.name)}"><button onclick="S.shop.name=$('sn').value.trim()||'Toko saya';saveShop();msg='Nama toko disimpan.';drawPengaturan()">Simpan nama toko</button></div></div>
    <div class="box"><h2>Logo toko</h2>
      <div style="display:flex;gap:12px;align-items:center">
        <div style="width:72px;height:72px;flex:none;border:1px dashed var(--bd);border-radius:12px;display:grid;place-items:center;overflow:hidden">${shopLogo()?`<img src="${esc(shopLogo())}" alt="" style="max-width:100%;max-height:100%;object-fit:contain">`:'<span class="mut" style="font-size:12px">Belum ada</span>'}</div>
        <div style="display:flex;flex-direction:column;gap:6px;flex:1"><button type="button" onclick="$('lf').click()">${shopLogo()?'Ganti logo':'Pilih logo'}</button>${shopLogo()?'<button type="button" class="sm dng" onclick="rmLogo()">Hapus logo</button>':''}</div>
        <input id="lf" type="file" accept="image/*" style="display:none" onchange="pickLogo(this)">
      </div>
      <div class="err" id="lerr"></div>
      <p class="mut">Logo tampil di menu aplikasi dan layar kunci PIN, serta ikut tersimpan di backup.</p>
    </div>
    ${pinBox}
    ${typeof strukSettingsHtml==='function'?strukSettingsHtml():''}
    ${typeof qrisSettingsHtml==='function'?qrisSettingsHtml():''}
    <div class="box"><h2>Ekspor data backup</h2><p class="mut">Simpan semua data (produk, transaksi, shift, pengaturan toko, dan logo) ke satu berkas .json. Kirim ke Drive atau WhatsApp, atau pindahkan ke perangkat lain. Berkas ini juga memuat PIN dan Backup Key, jadi simpan di tempat aman.</p><button class="btn" onclick="exportBackup()">Ekspor data backup</button></div>
    <div class="box"><h2>Impor data backup</h2>${impD?`<p class="mut">Berkas <b>${esc(impName)}</b> berisi ${impD.products.length} produk, ${impD.sales.length} transaksi, dan ${(impD.shifts||[]).length} shift. Semua data di perangkat ini akan <b>ditimpa</b>. Ekspor backup dulu jika data sekarang masih diperlukan.</p><div class="err" id="rerr"></div><div class="f2"><button onclick="cancelImport()">Batal</button><button class="dng" onclick="applyImport()">Ya, timpa data</button></div>`:`<p class="mut">Pilih berkas backup (.json) hasil ekspor dari aplikasi ini.</p><div class="err" id="rerr"></div><button class="sm" onclick="$('bkf').click()">Pilih berkas backup</button><input id="bkf" type="file" style="display:none" onchange="pickBackup(this)">`}</div>
    <p class="mut">${db?'Data tersimpan di database SQLite pada perangkat ini.':'Penyimpanan SQLite tidak tersedia.'}</p>
    <p class="mut">${msg}</p>`;msg='';
}

/* ===== 3. LAPORAN LENGKAP TAPI SIMPEL ===== */
function getFilteredSales(){
  if(repMode==='day')return S.sales.filter(s=>dkey(s.ts)===rd);
  if(repMode==='7d'){
    const end=new Date(rd+'T23:59:59').getTime();
    const start=new Date(rd+'T00:00:00').getTime()-6*86400000;
    return S.sales.filter(s=>s.ts>=start&&s.ts<=end);
  }
  const ym=rd.slice(0,7); // YYYY-MM
  return S.sales.filter(s=>dkey(s.ts).startsWith(ym));
}
async function exportLaporanCsv(){
  const l=getFilteredSales();
  if(!l.length){alert('Tidak ada data transaksi pada periode ini.');return}
  const q=v=>{v=String(v==null?'':v);return /[",\n\r;]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const rows=[['No Struk','Waktu','Kasir','Metode','Subtotal','Diskon','Total','Item']];
  l.forEach(s=>{
    const itStr=s.items.map(i=>i.qty+'x '+i.name).join('; ');
    rows.push([
      s.no || String(s.id).slice(-6).toUpperCase(),
      new Date(s.ts).toLocaleString('id-ID'),
      s.cashier||'Kasir',
      s.method||'Tunai',
      s.sub!=null?s.sub:s.total+(s.disc||0),
      s.disc||0,
      s.total,
      itStr
    ]);
  });
  // BOM supaya Excel membaca UTF-8 dengan benar
  const csv='\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n');
  const name='laporan-'+repMode+'-'+rd+'.csv';
  // APK (Capacitor/WebView): <a download> + blob URL tidak jalan, jadi tulis file lewat Filesystem lalu buka menu Share
  try{await saveOrShareFile(name,csv,'text/csv;charset=utf-8','Simpan atau bagikan laporan CSV')}
  catch(e){if(isCancel(e))return;alert('Gagal menyimpan CSV: '+(e&&e.message||e))}
}

/* ===== Grafik penjualan ===== */
let repMetric='omzet',chartB=[],chartSel=null;
const shortRp=n=>n>=1e6?(Math.round(n/1e5)/10).toString().replace('.',',')+' jt':n>=1e3?Math.round(n/1e3)+' rb':String(n);
const p2=n=>String(n).padStart(2,'0');
function chartBuckets(l){
  const B=[];
  if(repMode==='day'){
    for(let h=0;h<24;h++)B.push({lab:String(h),full:'Jam '+p2(h)+'.00-'+p2(h)+'.59',v:0,n:0});
    l.forEach(x=>{const b=B[new Date(x.ts).getHours()];if(b){b.v+=x.total;b.n++}});
  }else if(repMode==='7d'){
    const base=new Date(rd+'T12:00:00').getTime(),idx={};
    for(let i=6;i>=0;i--){const t=base-i*86400000,d=new Date(t);idx[dkey(t)]=B.length;B.push({lab:d.toLocaleDateString('id-ID',{weekday:'short'}),full:d.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'short'}),v:0,n:0})}
    l.forEach(x=>{const i=idx[dkey(x.ts)];if(i!=null){B[i].v+=x.total;B[i].n++}});
  }else{
    const y=+rd.slice(0,4),m=+rd.slice(5,7),nd=new Date(y,m,0).getDate(),mn=new Date(y,m-1,1).toLocaleDateString('id-ID',{month:'long'});
    for(let d=1;d<=nd;d++)B.push({lab:String(d),full:d+' '+mn,v:0,n:0});
    l.forEach(x=>{const b=B[new Date(x.ts).getDate()-1];if(b){b.v+=x.total;b.n++}});
  }
  return B;
}
function chartSvg(B){
  const val=b=>repMetric==='trx'?b.n:b.v,max=Math.max(1,...B.map(val));
  const W=320,H=150,pt=14,pb=18,n=B.length,gw=W/n,bw=Math.max(2,Math.min(26,gw*.62));
  const showLab=i=>repMode==='day'?i%3===0:repMode==='7d'?true:(i===0||(i+1)%5===0);
  let g='<line x1="0" y1="'+(H-pb)+'" x2="'+W+'" y2="'+(H-pb)+'" style="stroke:var(--bd)" stroke-width="1"/>'
       +'<text x="0" y="9" font-size="9" style="fill:var(--mut)">'+(repMetric==='trx'?max:shortRp(max))+'</text>';
  B.forEach((b,i)=>{
    const v=val(b),h=Math.round((H-pt-pb)*v/max),x=i*gw+(gw-bw)/2;
    if(v>0)g+='<rect x="'+x.toFixed(1)+'" y="'+(H-pb-h)+'" width="'+bw.toFixed(1)+'" height="'+h+'" rx="2" style="fill:var(--ac)'+(chartSel!=null&&chartSel!==i?';opacity:.4':'')+'"/>';
    if(showLab(i))g+='<text x="'+(i*gw+gw/2).toFixed(1)+'" y="'+(H-5)+'" font-size="9" text-anchor="middle" style="fill:var(--mut)">'+esc(b.lab)+'</text>';
    g+='<rect x="'+(i*gw).toFixed(1)+'" y="0" width="'+gw.toFixed(1)+'" height="'+H+'" fill="transparent" onclick="chartPick('+i+')"/>';
  });
  return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Grafik penjualan" style="width:100%;height:auto;display:block">'+g+'</svg>';
}
function chartInner(){
  const B=chartB,title=repMode==='day'?'Penjualan per jam':repMode==='7d'?'Penjualan 7 hari':'Penjualan per hari';
  const tot=B.reduce((a,b)=>a+b.n,0);
  const head='<div class="tl"><h2 style="margin:0">'+title+'</h2></div>'
    +'<div class="chips" style="margin:8px 0"><button class="sm '+(repMetric==='omzet'?'on':'')+'" onclick="repMetric=\'omzet\';chartSel=null;$(\'chbox\').innerHTML=chartInner()">Omzet</button>'
    +'<button class="sm '+(repMetric==='trx'?'on':'')+'" onclick="repMetric=\'trx\';chartSel=null;$(\'chbox\').innerHTML=chartInner()">Transaksi</button></div>';
  if(!tot)return head+'<p class="mut">Belum ada penjualan di periode ini.</p>';
  const val=b=>repMetric==='trx'?b.n:b.v,fmt=b=>repMetric==='trx'?b.n+' transaksi':rp(b.v)+' · '+b.n+' transaksi';
  let pk=0;B.forEach((b,i)=>{if(val(b)>val(B[pk]))pk=i});
  const info=chartSel!=null?'<b>'+esc(B[chartSel].full)+'</b>: '+fmt(B[chartSel]):'Tertinggi: <b>'+esc(B[pk].full)+'</b> · '+fmt(B[pk]);
  return head+chartSvg(B)+'<div class="mut" style="margin-top:8px;font-size:13px">'+info+'</div>'+(chartSel==null?'<div class="mut" style="font-size:12px">Ketuk batang untuk melihat detail.</div>':'');
}
function chartPick(i){chartSel=chartSel===i?null:i;const e=$('chbox');if(e)e.innerHTML=chartInner()}
function chartBox(l){chartB=chartBuckets(l);chartSel=null;return '<div class="box" id="chbox">'+chartInner()+'</div>'}
function drawLaporan(){
  const l=getFilteredSales(),m={},byMethod={Tunai:0,QRIS:0,Transfer:0};
  let omzet=0,discTot=0,itemTot=0;
  l.forEach(s=>{
    omzet+=s.total;
    discTot+=(s.disc||0);
    const md=s.method||'Tunai';
    byMethod[md]=(byMethod[md]||0)+s.total;
    s.items.forEach(i=>{
      m[i.name]=(m[i.name]||0)+i.qty;
      itemTot+=i.qty;
    });
  });
  const top=Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const avg=l.length?Math.round(omzet/l.length):0;

  $('v').innerHTML=`<div class="tl" style="margin-bottom:8px"><h1 style="margin:0">Laporan</h1><button class="sm" onclick="exportLaporanCsv()">Ekspor CSV</button></div>
    <div class="chips">
      <button class="sm ${repMode==='day'?'on':''}" onclick="repMode='day';drawLaporan()">Harian</button>
      <button class="sm ${repMode==='7d'?'on':''}" onclick="repMode='7d';drawLaporan()">7 Hari</button>
      <button class="sm ${repMode==='month'?'on':''}" onclick="repMode='month';drawLaporan()">Bulanan</button>
    </div>
    <input type="date" value="${rd}" onchange="rd=this.value||rd;drawLaporan()" style="margin-bottom:12px">
    <div class="stat">
      <div><span class="mut">Omzet</span><b>${rp(omzet)}</b></div>
      <div><span class="mut">Transaksi</span><b>${l.length}</b></div>
      <div><span class="mut">Rata-rata</span><b>${rp(avg)}</b></div>
      <div><span class="mut">Item terjual</span><b>${itemTot}</b></div>
    </div>
    ${chartBox(l)}
    <div class="box"><h2>Metode Pembayaran</h2>
      <div class="row"><span>Tunai</span><b>${rp(byMethod.Tunai||0)}</b></div>
      <div class="row"><span>QRIS</span><b>${rp(byMethod.QRIS||0)}</b></div>
      <div class="row"><span>Transfer</span><b>${rp(byMethod.Transfer||0)}</b></div>
      ${discTot?`<div class="row"><span class="mut">Total diskon diberikan</span><span style="color:var(--bad)">-${rp(discTot)}</span></div>`:''}
    </div>
    <div class="box"><h2>Produk Terlaris</h2>${top.length?top.map((t,idx)=>`<div class="row"><span>${idx+1}. ${esc(t[0])}</span><b>${t[1]} terjual</b></div>`).join(''):'<p class="mut">Belum ada penjualan di periode ini.</p>'}</div>
    ${(()=>{const L=S.products.filter(p=>p.stock!=null&&p.stock<=5);return L.length?`<div class="box"><h2>Stok Menipis</h2>${L.map(p=>`<div class="row"><span>${esc(p.name)}</span><b style="color:var(--bad)">Sisa ${p.stock}</b></div>`).join('')}</div>`:''})()}
    ${shiftBox()}`;
}
function shiftBox(){
  const l=S.shifts.filter(h=>h.closed_at).reverse().slice(0,5);
  return l.length?`<div class="box"><h2>Riwayat shift</h2>${l.map(h=>`<div class="row"><div><b>${esc(h.cashier)}</b><div class="mut">${new Date(h.opened_at).toLocaleString('id-ID',{dateStyle:'short',timeStyle:'short'})}</div></div><b>${diffTxt(h.difference)}</b></div>`).join('')}</div>`:'';
}
init();
// =====================================================================
// STATE & PENYIMPANAN (localStorage sebagai default agar langsung jalan,
// mudah disambungkan ke Capacitor SQLite / jeep-sqlite milikmu)
// =====================================================================
const STORAGE_KEYS = {
  barang: 'app_barang',
  transaksi: 'app_transaksi',
  logo: 'store_logo',
  storeName: 'store_name',
};

let editId = null;
let salesChartInstance = null;

// Data contoh awal jika masih kosong
function seedInitialData() {
  if (!localStorage.getItem(STORAGE_KEYS.barang)) {
    const sampleBarang = [
      { id: 1, nama: 'Kopi Susu Gula Aren', harga: 18000, stok: 25 },
      { id: 2, nama: 'Roti Bakar Coklat', harga: 15000, stok: 15 },
      { id: 3, nama: 'Es Teh Manis', harga: 8000, stok: 40 },
    ];
    localStorage.setItem(STORAGE_KEYS.barang, JSON.stringify(sampleBarang));
  }

  if (!localStorage.getItem(STORAGE_KEYS.transaksi)) {
    const sampleTransaksi = [
      { tanggal: '2026-12-11', total: 145000 },
      { tanggal: '2026-12-12', total: 210000 },
      { tanggal: '2026-12-13', total: 175000 },
      { tanggal: '2026-12-14', total: 290000 },
      { tanggal: '2026-12-15', total: 230000 },
      { tanggal: '2026-12-16', total: 315000 },
      { tanggal: '2026-12-17', total: 265000 },
    ];
    localStorage.setItem(STORAGE_KEYS.transaksi, JSON.stringify(sampleTransaksi));
  }
}

function getBarang() {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.barang) || '[]');
}

function saveBarang(list) {
  localStorage.setItem(STORAGE_KEYS.barang, JSON.stringify(list));
}

function getTransaksi() {
  return JSON.parse(localStorage.getItem(STORAGE_KEYS.transaksi) || '[]');
}

function formatRupiah(angka) {
  return 'Rp ' + Number(angka || 0).toLocaleString('id-ID');
}

// =====================================================================
// NAVIGASI TAB
// =====================================================================
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');

    if (btn.dataset.tab === 'laporan') {
      renderSalesChart();
    }
  });
});

// =====================================================================
// 1. FITUR LOGO TOKO & PASANG DI STRUK
// =====================================================================
function loadStoreProfile() {
  const name = localStorage.getItem(STORAGE_KEYS.storeName) || 'Toko Saya';
  const logo = localStorage.getItem(STORAGE_KEYS.logo);

  document.getElementById('storeNameDisplay').textContent = name;
  document.getElementById('receiptStoreName').textContent = name;
  document.getElementById('inputStoreName').value = name;

  const headerLogo = document.getElementById('headerLogo');
  const previewLogo = document.getElementById('previewLogo');
  const receiptLogo = document.getElementById('receiptLogo');
  const btnHapusLogo = document.getElementById('btnHapusLogo');

  if (logo) {
    headerLogo.src = logo;
    previewLogo.src = logo;
    receiptLogo.src = logo;
    headerLogo.style.display = 'block';
    previewLogo.style.display = 'block';
    receiptLogo.style.display = 'block';
    btnHapusLogo.style.display = 'inline-block';
  } else {
    headerLogo.style.display = 'none';
    previewLogo.style.display = 'none';
    receiptLogo.style.display = 'none';
    btnHapusLogo.style.display = 'none';
  }
}

document.getElementById('inputLogo').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  if (file.size > 300 * 1024) {
    alert('Ukuran logo sebaiknya di bawah 300 KB agar penyimpanan tetap ringan.');
  }

  const reader = new FileReader();
  reader.onload = () => {
    localStorage.setItem(STORAGE_KEYS.logo, reader.result);
    loadStoreProfile();
  };
  reader.readAsDataURL(file);
});

document.getElementById('btnSimpanProfil').addEventListener('click', () => {
  const name = document.getElementById('inputStoreName').value.trim() || 'Toko Saya';
  localStorage.setItem(STORAGE_KEYS.storeName, name);
  loadStoreProfile();
  alert('Profil toko berhasil disimpan!');
});

document.getElementById('btnHapusLogo').addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEYS.logo);
  document.getElementById('inputLogo').value = '';
  loadStoreProfile();
});

// =====================================================================
// 2. FITUR EXPORT & IMPORT BACKUP JSON
// =====================================================================
async function exportBackupJson() {
  // Jika sudah terhubung ke objek db Capacitor SQLite:
  // const data = await db.exportToJson('full');
  // const payload = data.export;
  const payload = {
    exportedAt: new Date().toISOString(),
    storeName: localStorage.getItem(STORAGE_KEYS.storeName) || 'Toko Saya',
    logo: localStorage.getItem(STORAGE_KEYS.logo) || null,
    barang: getBarang(),
    transaksi: getTransaksi(),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-toko-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);

  document.getElementById('backupStatus').textContent = 'Backup JSON berhasil diunduh.';
}

document.getElementById('btnExportJson').addEventListener('click', exportBackupJson);

document.getElementById('btnTriggerImport').addEventListener('click', () => {
  document.getElementById('importFile').click();
});

document.getElementById('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);

    // Jika menggunakan jeep-sqlite / Capacitor SQLite:
    // await sqlite.importFromJson(text);

    if (parsed.storeName) localStorage.setItem(STORAGE_KEYS.storeName, parsed.storeName);
    if (parsed.logo) localStorage.setItem(STORAGE_KEYS.logo, parsed.logo);
    if (Array.isArray(parsed.barang)) saveBarang(parsed.barang);
    if (Array.isArray(parsed.transaksi)) {
      localStorage.setItem(STORAGE_KEYS.transaksi, JSON.stringify(parsed.transaksi));
    }

    loadStoreProfile();
    renderBarang();
    renderSalesChart();
    document.getElementById('backupStatus').textContent = 'Data backup JSON berhasil di-import!';
  } catch (err) {
    alert('File JSON tidak valid atau rusak.');
  } finally {
    e.target.value = '';
  }
});

// =====================================================================
// 3. FITUR BARANG + CANCEL TAMBAH BARANG
// =====================================================================
const modalBarang = document.getElementById('modalTambahBarang');
const formBarang = document.getElementById('formTambahBarang');

function renderBarang() {
  const tbody = document.getElementById('tabelBarangBody');
  const list = getBarang();
  tbody.innerHTML = '';

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="muted">Belum ada data barang.</td></tr>';
    return;
  }

  list.forEach((item) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${item.nama}</td>
      <td>${formatRupiah(item.harga)}</td>
      <td>${item.stok}</td>
      <td>
        <button class="btn btn-outline btn-sm" onclick="editBarang(${item.id})">Edit</button>
        <button class="btn btn-danger" onclick="hapusBarang(${item.id})">Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function resetDanTutupModalBarang() {
  formBarang.reset();
  editId = null;
  document.getElementById('modalBarangTitle').textContent = 'Tambah Barang';
  modalBarang.style.display = 'none';
}

document.getElementById('btnBukaModalBarang').addEventListener('click', () => {
  editId = null;
  formBarang.reset();
  document.getElementById('modalBarangTitle').textContent = 'Tambah Barang';
  modalBarang.style.display = 'flex';
});

// Tombol Cancel Tambah Barang
document.getElementById('btnCancelBarang').addEventListener('click', resetDanTutupModalBarang);

formBarang.addEventListener('submit', (e) => {
  e.preventDefault();
  const nama = document.getElementById('namaBarang').value.trim();
  const harga = Number(document.getElementById('hargaBarang').value);
  const stok = Number(document.getElementById('stokBarang').value);

  const list = getBarang();
  if (editId !== null) {
    const idx = list.findIndex((i) => i.id === editId);
    if (idx !== -1) list[idx] = { id: editId, nama, harga, stok };
  } else {
    list.push({ id: Date.now(), nama, harga, stok });
  }

  saveBarang(list);
  renderBarang();
  resetDanTutupModalBarang();
});

window.editBarang = function (id) {
  const item = getBarang().find((i) => i.id === id);
  if (!item) return;
  editId = id;
  document.getElementById('modalBarangTitle').textContent = 'Edit Barang';
  document.getElementById('namaBarang').value = item.nama;
  document.getElementById('hargaBarang').value = item.harga;
  document.getElementById('stokBarang').value = item.stok;
  modalBarang.style.display = 'flex';
};

window.hapusBarang = function (id) {
  if (!confirm('Hapus barang ini?')) return;
  const filtered = getBarang().filter((i) => i.id !== id);
  saveBarang(filtered);
  renderBarang();
};

// =====================================================================
// 4. FITUR GRAFIK TREN PENJUALAN & PREVIEW STRUK
// =====================================================================
function renderSalesChart() {
  const canvas = document.getElementById('salesTrendChart');
  if (!canvas || typeof Chart === 'undefined') return;

  const transaksi = getTransaksi();
  const labels = transaksi.map((t) => t.tanggal);
  const dataTotal = transaksi.map((t) => t.total);

  if (salesChartInstance) {
    salesChartInstance.destroy();
  }

  salesChartInstance = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Total Penjualan (Rp)',
          data: dataTotal,
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.12)',
          fill: true,
          tension: 0.3,
        },
      ],
    },
    options: {
      responsive: true,
      scales: {
        y: { beginAtZero: true },
      },
    },
  });
}

document.getElementById('btnCetakStruk').addEventListener('click', () => {
  const items = getBarang().slice(0, 3);
  const container = document.getElementById('receiptItems');
  let total = 0;
  container.innerHTML = '';

  items.forEach((item) => {
    total += item.harga;
    const row = document.createElement('div');
    row.className = 'receipt-row';
    row.innerHTML = `<span>${item.nama} x1</span><span>${formatRupiah(item.harga)}</span>`;
    container.appendChild(row);
  });

  document.getElementById('receiptTotal').textContent = formatRupiah(total);
  document.getElementById('receiptPreview').style.display = 'block';
});

document.getElementById('btnTutupStruk').addEventListener('click', () => {
  document.getElementById('receiptPreview').style.display = 'none';
});

// =====================================================================
// INISIALISASI
// =====================================================================
seedInitialData();
loadStoreProfile();
renderBarang();
renderSalesChart();
