/* ===== QRIS dinamis: ubah QRIS statis toko jadi QRIS dengan nominal ===== */
let qrMode='pay',qrAmt=0;

/* ---------- format QRIS (EMV TLV + CRC16) ---------- */
function qrCrc(s){
  let c=0xFFFF;
  for(let i=0;i<s.length;i++){c^=s.charCodeAt(i)<<8;for(let j=0;j<8;j++)c=(c&0x8000)?((c<<1)^0x1021)&0xFFFF:(c<<1)&0xFFFF}
  return c.toString(16).toUpperCase().padStart(4,'0');
}
function qrTlv(s){
  const a=[];let i=0;
  while(i<s.length){
    if(i+4>s.length)throw new Error('Format QRIS salah (data terpotong).');
    const t=s.slice(i,i+2),l=s.slice(i+2,i+4);
    if(!/^\d\d$/.test(t)||!/^\d\d$/.test(l))throw new Error('Format QRIS salah.');
    const n=+l,v=s.slice(i+4,i+4+n);
    if(v.length!==n)throw new Error('Format QRIS salah (panjang data tidak cocok).');
    a.push({t:t,v:v});i+=4+n;
  }
  return a;
}
const qrBuild=a=>a.map(x=>x.t+String(x.v.length).padStart(2,'0')+x.v).join('');
function qrisParse(raw){
  const s=String(raw||'').trim();
  if(!s)throw new Error('Teks QRIS masih kosong.');
  if(s.indexOf('000201')!==0)throw new Error('Ini bukan teks QRIS (harus diawali 000201).');
  const a=qrTlv(s),last=a[a.length-1];
  if(!last||last.t!=='63'||last.v.length!==4)throw new Error('QRIS tidak lengkap (kode CRC tidak ada).');
  if(qrCrc(s.slice(0,-4))!==last.v.toUpperCase())throw new Error('Kode CRC QRIS tidak cocok. Teks mungkin salah salin.');
  const g=t=>{const x=a.find(y=>y.t===t);return x?x.v:''};
  if(g('58')!=='ID'||g('53')!=='360')throw new Error('Ini bukan QRIS Indonesia.');
  if(!a.some(x=>+x.t>=26&&+x.t<=51&&/QRIS/i.test(x.v)))throw new Error('Ini bukan QRIS Indonesia (kode ID.CO.QRIS tidak ditemukan).');
  return{tags:a,name:g('59'),city:g('60')};
}
function qrisDynamic(raw,amount){
  const p=qrisParse(raw);
  if(!Number.isInteger(amount)||amount<1||amount>9999999999)throw new Error('Nominal harus bilangan bulat rupiah.');
  const a=p.tags.filter(x=>x.t!=='54'&&x.t!=='63').map(x=>x.t==='01'?{t:'01',v:'12'}:x);
  let at=a.findIndex(x=>x.t==='53');
  at=at>=0?at+1:a.findIndex(x=>+x.t>54);
  if(at<0)at=a.length;
  a.splice(at,0,{t:'54',v:String(amount)});
  const body=qrBuild(a)+'6304';
  return body+qrCrc(body);
}
function qrisReady(){try{qrisParse(S.shop.qris);return true}catch(e){return false}}
const qrisLabel=()=>method==='QRIS'&&qrisReady()?'Tampilkan QRIS':'Selesaikan pembayaran';

/* ---------- gambar QR (SVG) dan pembacaan QR dari foto ---------- */
function qrisSvg(payload){
  if(typeof qrcode!=='function')throw new Error('Pembuat QR belum terpasang. Pasang file qrcode.min.js.');
  const q=qrcode(0,'M');q.addData(payload,'Byte');q.make();
  const n=q.getModuleCount(),m=4;let d='';
  for(let r=0;r<n;r++){
    let c=0;
    while(c<n){
      if(q.isDark(r,c)){const s=c;while(c<n&&q.isDark(r,c))c++;d+='M'+(s+m)+' '+(r+m)+'h'+(c-s)+'v1h-'+(c-s)+'z'}
      else c++;
    }
  }
  const z=n+2*m;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+z+' '+z+'" shape-rendering="crispEdges" style="display:block;width:100%;height:auto"><rect width="'+z+'" height="'+z+'" fill="#fff"/><path d="'+d+'" fill="#000"/></svg>';
}
async function qrisDecodeFile(file){
  if(typeof jsQR!=='function')throw new Error('Pembaca QR belum terpasang. Tempel teks QRIS secara manual.');
  const im=await loadImg(file),w=im.width,h=im.height;
  try{
    for(const mx of [1000,640,1600,400]){
      const k=Math.min(1,mx/Math.max(w,h)),cw=Math.max(1,Math.round(w*k)),ch=Math.max(1,Math.round(h*k));
      const c=document.createElement('canvas');c.width=cw;c.height=ch;
      const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cw,ch);x.drawImage(im,0,0,cw,ch);
      const r=jsQR(x.getImageData(0,0,cw,ch).data,cw,ch,{inversionAttempts:'attemptBoth'});
      if(r&&r.data)return r.data;
    }
  }finally{if(im.close)im.close()}
  throw new Error('QR tidak terbaca di foto ini. Coba foto yang lebih jelas dan lurus, atau tempel teks QRIS.');
}

/* ---------- alur pembayaran ---------- */
function payClick(){
  if(method==='QRIS'&&qrisReady()){qrisShow('pay');return}
  pay();
}
function qrisShow(mode){
  qrMode=mode;qrAmt=mode==='pay'?total():1000;
  sheet='qris';drawSheet();
}
function qrisBack(){if(qrMode==='pay'){sheet='cart';drawSheet()}else closeS()}
function qrisConfirm(){
  if(total()!==qrAmt){qrisShow('pay');return}
  pay();
}
function qrisSheetHtml(){
  let svg='',p=null,err='';
  try{p=qrisParse(S.shop.qris);svg=qrisSvg(qrisDynamic(S.shop.qris,qrAmt))}catch(e){err=e.message}
  const pay_=qrMode==='pay';
  if(err)return '<div class="back" onclick="qrisBack()"></div><div class="pan"><h2>QRIS</h2><p class="err">'+esc(err)+'</p><button class="btn" onclick="qrisBack()">Kembali</button></div>';
  return '<div class="back" onclick="qrisBack()"></div><div class="pan" style="text-align:center"><h2>'+(pay_?'Bayar dengan QRIS':'Contoh QRIS')+'</h2>'+
    '<div class="mut">'+esc(p.name)+(p.city?' · '+esc(p.city):'')+'</div><div class="big">'+rp(qrAmt)+'</div>'+
    '<div style="background:#fff;border-radius:14px;padding:6px;margin:6px auto;width:min(82vw,340px)">'+svg+'</div>'+
    '<p class="mut">'+(pay_?'Minta pelanggan scan dengan aplikasi bank atau e-wallet. Pastikan notifikasi pembayaran sudah masuk di HP merchant sebelum menekan tombol di bawah.':'Hanya contoh untuk memeriksa nama merchant dan nominal. Tidak ada transaksi yang dicatat.')+'</p>'+
    '<div class="f">'+(pay_?'<button class="btn" onclick="qrisConfirm()">Pembayaran sudah diterima</button><button onclick="qrisBack()">Kembali</button>':'<button class="btn" onclick="closeS()">Tutup</button>')+'</div></div>';
}

/* ---------- pengaturan di tab Lainnya ---------- */
function qrMsg(t,lv){const e=$('qrmsg');if(!e)return;e.textContent=t||'';e.style.color=lv===2?'var(--bad)':lv===1?'var(--ac)':''}
function qrInner(){
  let st='Belum diatur';
  try{const p=qrisParse(S.shop.qris);st='Aktif: '+esc(p.name)+(p.city?' · '+esc(p.city):'')}catch(e){if(S.shop.qris)st='Tersimpan, tetapi tidak valid. Simpan ulang QRIS-nya.'}
  return '<h2>QRIS dinamis</h2><p class="mut">Pakai QRIS statis toko kamu. Aplikasi menambahkan nominal otomatis, jadi pelanggan tidak perlu mengetik jumlah. Pembayaran tetap kamu cek sendiri di aplikasi merchant.</p>'+
    '<div class="mut" style="margin-bottom:8px">Status: '+st+'</div><div class="f">'+
    '<button onclick="$(\'qrf\').click()">Pilih foto QRIS dari galeri</button><input id="qrf" type="file" accept="image/*" style="display:none" onchange="qrisPickFile(this)">'+
    '<textarea id="qrt" placeholder="Atau tempel teks QRIS di sini (diawali 000201...)"></textarea>'+
    '<button onclick="qrisSave()">Simpan QRIS</button>'+
    '<div class="f2"><button onclick="qrisTest()">Lihat contoh Rp1.000</button><button class="dng" onclick="qrisClear()">Hapus QRIS</button></div></div>'+
    '<div id="qrmsg" class="mut" style="min-height:20px;margin-top:6px"></div>';
}
const qrisSettingsHtml=()=>'<div class="box" id="qrbox">'+qrInner()+'</div>';
function qrisPickFile(inp){
  const f=inp.files&&inp.files[0];if(!f)return Promise.resolve();
  qrMsg('Membaca QR...');
  return qrisDecodeFile(f).then(t=>{
    $('qrt').value=t;
    try{const p=qrisParse(t);qrMsg('QRIS terbaca: '+p.name+'. Tekan Simpan QRIS.',1)}
    catch(e){qrMsg(e.message,2)}
  }).catch(e=>qrMsg(e.message,2)).then(()=>{inp.value=''});
}
function qrisSave(){
  const t=($('qrt').value||'').trim();
  try{qrisParse(t)}catch(e){qrMsg(e.message,2);return}
  S.shop.qris=t;saveShop();
  const b=$('qrbox');if(b)b.innerHTML=qrInner();
  qrMsg('QRIS disimpan. Pilih metode QRIS saat membayar.',1);
}
function qrisClear(){
  delete S.shop.qris;saveShop();
  const b=$('qrbox');if(b)b.innerHTML=qrInner();
  qrMsg('QRIS dihapus.');
}
function qrisTest(){
  if(!qrisReady()){qrMsg('Simpan QRIS yang valid dulu.',2);return}
  qrisShow('test');
}
