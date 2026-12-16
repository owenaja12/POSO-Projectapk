/* ===== Struk: pratinjau, bagikan, PDF, gambar, Bluetooth & Jaringan WiFi/LAN (ESC/POS) ===== */
let stId=null,stBusy=false,prnList=null,netScanList=null;
const stPlugs={};
const stPlug=n=>{
  try{
    const C=window.Capacitor;if(!C)return null;
    if(C.Plugins&&C.Plugins[n])return C.Plugins[n];
    if(stPlugs[n])return stPlugs[n];
    if(C.isPluginAvailable&&C.isPluginAvailable(n)&&C.registerPlugin)return(stPlugs[n]=C.registerPlugin(n));
  }catch(e){}
  return null;
};
const stNative=()=>{try{return !!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform())}catch(e){return false}};
const stCols=()=>S.shop.cols===48?48:32;
const stAscii=t=>String(t==null?'':t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,'?');
const stN=n=>Number(n||0).toLocaleString('id-ID');
const stP2=n=>String(n).padStart(2,'0');
const stDate=ts=>{const d=new Date(ts);return stP2(d.getDate())+'/'+stP2(d.getMonth()+1)+'/'+d.getFullYear()+' '+stP2(d.getHours())+':'+stP2(d.getMinutes())};
const stSale=id=>S.sales.find(x=>x.id===id)||(last&&last.id===id?last:null);
const stSleep=ms=>new Promise(r=>setTimeout(r,ms));
const stErr=e=>(e&&e.message)?e.message:String(e);

/* ---------- isi struk (satu sumber untuk semua keluaran) ---------- */
function stWrap(t,w){
  const out=[];let cur='';
  for(const word of stAscii(t).trim().split(/\s+/)){
    let wd=word;if(!wd)continue;
    while(wd.length>w){if(cur){out.push(cur);cur=''}out.push(wd.slice(0,w));wd=wd.slice(w)}
    if(!cur)cur=wd;else if((cur+' '+wd).length<=w)cur+=' '+wd;else{out.push(cur);cur=wd}
  }
  if(cur)out.push(cur);
  return out.length?out:[''];
}
const stCtr=(t,w)=>{t=t.slice(0,w);return ' '.repeat(Math.floor((w-t.length)/2))+t};
const stLR=(a,b,w)=>{a=String(a);b=String(b);const sp=w-a.length-b.length;return sp>=1?a+' '.repeat(sp)+b:a.slice(0,Math.max(0,w-b.length-1))+' '+b};
function strukLines(s,w){
  w=w||stCols();
  const L=[],add=(t,b)=>L.push({t:t,b:!!b}),line=()=>add('-'.repeat(w));
  stWrap(S.shop.name||'Toko',w).forEach(x=>add(stCtr(x,w),true));
  if(S.shop.addr)stWrap(S.shop.addr,w).forEach(x=>add(stCtr(x,w)));
  line();
  add(stLR('No '+String(s.id).slice(-6).toUpperCase(),stDate(s.ts),w));
  stWrap('Kasir: '+(s.cashier||'Kasir'),w).forEach(x=>add(x));
  line();
  s.items.forEach(i=>{
    stWrap(i.name,w).forEach(x=>add(x));
    add(stLR('  '+i.qty+' x '+stN(i.price),stN(i.qty*i.price),w));
  });
  line();
  if(s.disc){
    add(stLR('Subtotal',stN(s.sub!=null?s.sub:s.total+s.disc),w));
    add(stLR('Diskon','-'+stN(s.disc),w));
  }
  add(stLR('TOTAL','Rp'+stN(s.total),w),true);
  const m=s.method||'Tunai';
  add(stLR('Bayar ('+stAscii(m)+')',stN(s.paid),w));
  if(m==='Tunai')add(stLR('Kembali',stN(s.change),w));
  line();
  const ft=S.shop.foot==null?'Terima kasih':S.shop.foot;
  if(ft)stWrap(ft,w).forEach(x=>add(stCtr(x,w)));
  return L;
}
const strukText=(s,w)=>strukLines(s,w).map(l=>l.t.replace(/\s+$/,'')).join('\n');

/* ---------- ESC/POS (byte ASCII + opsi auto-cut laci/kertas jaringan) ---------- */
function strukEscpos(s,w,cut){
  const b=[0x1b,0x40]; // ESC @ (Init)
  strukLines(s,w).forEach(l=>{
    if(l.b)b.push(0x1b,0x45,1);
    for(const ch of stAscii(l.t))b.push(ch.charCodeAt(0));
    if(l.b)b.push(0x1b,0x45,0);
    b.push(0x0a);
  });
  b.push(0x1b,0x64,4); // Feed 4 baris
  if(cut)b.push(0x1d,0x56,0x41,0x10); // GS V A (Partial cut untuk printer jaringan)
  return b;
}

/* ---------- PDF (tanpa library, font Courier bawaan) ---------- */
function strukPdf(s,w){
  w=w||stCols();
  const L=strukLines(s,w),cw=5.4,fs=9,lh=11,mx=14,my=14;
  const W=Math.round(w*cw+mx*2),H=Math.round(L.length*lh+my*2);
  const pe=t=>t.replace(/[\\()]/g,c=>'\\'+c);
  let c='';
  L.forEach((l,i)=>{c+='BT /F'+(l.b?2:1)+' '+fs+' Tf '+mx+' '+(H-my-fs-i*lh+1).toFixed(1)+' Td ('+pe(stAscii(l.t))+') Tj ET\n'});
  const objs=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    '<< /Length '+c.length+' >>\nstream\n'+c+'endstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>'
  ];
  let out='%PDF-1.4\n';const off=[];
  objs.forEach((o,i)=>{off.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
  const x=out.length;
  out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+off.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF';
  return btoa(out);
}

/* ---------- Gambar PNG ---------- */
function strukPng(s,w){
  w=w||stCols();
  const L=strukLines(s,w),W=576,M=24;
  const m=document.createElement('canvas').getContext('2d');
  m.font='20px monospace';
  const cwid=m.measureText('0').width||12,fs=Math.floor(200*(W-2*M)/(w*cwid))/10,lh=Math.round(fs*1.45),H=L.length*lh+M*2;
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,W,H);x.fillStyle='#000';x.textBaseline='top';
  L.forEach((l,i)=>{x.font=(l.b?'bold ':'')+fs+'px monospace';x.fillText(stAscii(l.t),M,M+i*lh)});
  return c.toDataURL('image/png').split(',')[1];
}

/* ---------- Bagikan / simpan ---------- */
async function stShareText(s){
  const t=strukText(s),SH=stPlug('Share');
  if(SH&&stNative()){await SH.share({title:'Struk',text:t,dialogTitle:'Bagikan struk'});return ''}
  if(navigator.share){await navigator.share({title:'Struk',text:t});return ''}
  try{await navigator.clipboard.writeText(t);return 'Teks struk disalin.'}catch(e){return 'Perangkat ini tidak mendukung berbagi.'}
}
async function stSaveShare(kind,s){
  const b64=kind==='pdf'?strukPdf(s):strukPng(s);
  const name='struk-'+String(s.id).slice(-6)+(kind==='pdf'?'.pdf':'.png');
  const FS=stPlug('Filesystem'),SH=stPlug('Share');
  if(FS&&SH&&stNative()){
    const r=await FS.writeFile({path:name,data:b64,directory:'CACHE'});
    await SH.share({title:name,files:[r.uri],dialogTitle:'Simpan atau bagikan struk'});
    return 'Di menu yang muncul, pilih Simpan ke Berkas, Drive, atau aplikasi tujuan.';
  }
  const bin=atob(b64),u8=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([u8],{type:kind==='pdf'?'application/pdf':'image/png'}));
  a.download=name;document.body.appendChild(a);a.click();a.remove();
  return 'File diunduh: '+name;
}

/* ---------- Printer Bluetooth ---------- */
async function stBtSend(bytes){
  const p=S.shop.prn;
  if(!p||!p.address)throw new Error('Printer Bluetooth belum dipilih. Buka tab Lainnya, bagian Struk dan printer.');
  const BS=stPlug('BluetoothSerial');
  if(!BS)throw new Error('Fitur printer Bluetooth belum ada di aplikasi ini. Pasang APK versi terbaru.');
  let en;
  try{en=await BS.enable()}catch(e){throw new Error('Izin Bluetooth ditolak. Izinkan Bluetooth untuk aplikasi ini di pengaturan HP.')}
  if(!en||!en.enabled)throw new Error('Bluetooth belum aktif.');
  try{await BS.connect({address:p.address})}
  catch(e1){
    try{await BS.connectInsecure({address:p.address})}
    catch(e2){throw new Error('Gagal terhubung ke printer. Pastikan printer menyala, sudah dipasangkan (pair) di pengaturan Bluetooth HP, dan dekat dengan HP.')}
  }
  try{
    for(let i=0;i<bytes.length;i+=256){await BS.write({address:p.address,value:bytes.slice(i,i+256)});await stSleep(40)}
    await stSleep(500);
  }catch(e){throw new Error('Gagal mengirim data ke printer.')}
  finally{try{await BS.disconnect({address:p.address})}catch(e){}}
}
const stPrintBt=s=>stBtSend(strukEscpos(s));

/* ---------- Printer Jaringan (WiFi -> Router -> Printer LAN/WiFi) ---------- */
function stNetCfg(){
  return Object.assign({mode:'tcp',ip:'',port:9100,bridgeUrl:'http://192.168.1.100:9101/print',cut:true,timeout:4500},S.shop.netPrn||{});
}
const stBytesToB64=bytes=>{
  let bin='';for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);return btoa(bin);
};
const stXmlEsc=t=>String(t).replace(/&/g,'&').replace(/</g,'<').replace(/>/g,'>').replace(/"/g,'"');

// 1. Kirim via Native TCP Socket (Capacitor APK -> Router -> Port 9100)
async function stNetSendTcp(ip,port,bytes,timeout){
  const TCP=stPlug('TcpSocket')||stPlug('Socket')||stPlug('NetworkTcp');
  if(!TCP){
    throw new Error('Plugin TCP Socket native tidak ditemukan di APK ini. Gunakan mode "Print Bridge HTTP" jika memakai browser, atau pasang plugin @capacitor-community/tcp-socket.');
  }
  let clientId=null;
  try{
    const conn=await Promise.race([
      TCP.connect({ipAddress:ip,port:Number(port)||9100}),
      new Promise((_,rej)=>setTimeout(()=>rej(new Error('Timeout koneksi ke '+ip+':'+port+'. Cek WiFi & IP Printer.')),timeout))
    ]);
    clientId=conn&&conn.client!=null?conn.client:0;
    const b64=stBytesToB64(bytes);
    // Kirim per chunk 512 byte agar buffer router/printer murah tidak meluap
    const chunkSize=512;
    for(let i=0;i<bytes.length;i+=chunkSize){
      const slice=bytes.slice(i,i+chunkSize);
      await TCP.write({client:clientId,data:stBytesToB64(slice),encoding:'base64'});
      await stSleep(25);
    }
    await stSleep(250);
  }finally{
    if(clientId!=null){try{await TCP.disconnect({client:clientId})}catch(e){}}
  }
}

// 2. Kirim via Local Print Bridge HTTP (Browser/HP -> Router -> PC/Raspberry/Termux Bridge -> TCP 9100)
async function stNetSendBridge(cfg,bytes,s){
  const url=(cfg.bridgeUrl||'').trim();
  if(!url)throw new Error('URL Print Bridge belum diisi.');
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),cfg.timeout||4500);
  try{
    const res=await fetch(url,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      signal:ctrl.signal,
      body:JSON.stringify({
        targetIp:cfg.ip,
        targetPort:Number(cfg.port)||9100,
        escposBase64:stBytesToB64(bytes),
        text:strukText(s),
        id:s.id
      })
    });
    if(!res.ok){
      const msg=await res.text().catch(()=>'');
      throw new Error('Bridge menolak ('+res.status+'): '+(msg||'Gagal meneruskan ke printer'));
    }
  }catch(e){
    if(e.name==='AbortError')throw new Error('Timeout menghubungi Print Bridge ('+url+'). Pastikan server bridge aktif di jaringan WiFi yang sama.');
    throw new Error('Gagal terhubung ke Print Bridge: '+stErr(e));
  }finally{clearTimeout(timer)}
}

// 3. Kirim via ePOS-Print / WebPRNT XML (Direct HTTP ke Printer Epson/Star jaringan)
async function stNetSendEpos(cfg,s){
  const ip=(cfg.ip||'').trim();
  if(!ip)throw new Error('Alamat IP Printer belum diisi.');
  const url='http://'+ip+'/cgi-bin/epos/service.cgi?devid=local_printer&timeout='+(cfg.timeout||4500);
  const lines=strukLines(s,stCols());
  let body='<epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">';
  lines.forEach(l=>{
    body+='<text em="'+(l.b?'true':'false')+'">'+stXmlEsc(stAscii(l.t))+'
</text>';
  });
  body+='<feed line="4"/>';
  if(cfg.cut)body+='<cut type="feed"/>';
  body+='</epos-print>';
  const soap='<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>'+body+'</s:Body></s:Envelope>';

  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),cfg.timeout||4500);
  try{
    const res=await fetch(url,{
      method:'POST',
      headers:{'Content-Type':'text/xml; charset=utf-8','SOAPAction':'""'},
      signal:ctrl.signal,
      body:soap
    });
    if(!res.ok)throw new Error('Printer merespons HTTP '+res.status);
  }catch(e){
    if(e.name==='AbortError')throw new Error('Timeout menghubungi printer ePOS di '+ip);
    throw new Error('Gagal kirim ePOS ke '+ip+' (pastikan ePOS-Print aktif atau gunakan mode Print Bridge): '+stErr(e));
  }finally{clearTimeout(timer)}
}

// Fungsi utama cetak jaringan dengan mekanisme retry otomatis
async function stPrintNet(s){
  const cfg=stNetCfg();
  if(!cfg.ip&&cfg.mode!=='bridge')throw new Error('Alamat IP Printer jaringan belum diatur. Buka tab Lainnya.');
  const bytes=strukEscpos(s,stCols(),cfg.cut);
  let lastErr=null;
  for(let attempt=1;attempt<=2;attempt++){
    try{
      if(cfg.mode==='tcp')await stNetSendTcp(cfg.ip,cfg.port,bytes,cfg.timeout);
      else if(cfg.mode==='bridge')await stNetSendBridge(cfg,bytes,s);
      else if(cfg.mode==='epos')await stNetSendEpos(cfg,s);
      return;
    }catch(e){
      lastErr=e;
      if(attempt<2)await stSleep(350);
    }
  }
  throw lastErr;
}

// Pemindai Subnet Lokal (mencari Bridge / WebPRNT aktif di 192.168.x.1-254)
async function stNetScanSubnet(prefix){
  const found=[];
  const cleanPrefix=(prefix||'192.168.1').replace(/\.$/,'');
  const probes=[];
  for(let i=1;i<=254;i++){
    const ip=cleanPrefix+'.'+i;
    probes.push((async()=>{
      const ctrl=new AbortController();
      const t=setTimeout(()=>ctrl.abort(),600);
      try{
        // Cek apakah ada Print Bridge di port 9101
        const r=await fetch('http://'+ip+':9101/ping',{signal:ctrl.signal});
        if(r.ok){found.push({ip,type:'Print Bridge (:9101)'});return}
      }catch(e){}finally{clearTimeout(t)}

      const ctrl2=new AbortController();
      const t2=setTimeout(()=>ctrl2.abort(),600);
      try{
        // Cek web admin printer jaringan port 80
        await fetch('http://'+ip+'/',{mode:'no-cors',signal:ctrl2.signal});
        found.push({ip,type:'Perangkat Web/Printer (:80)'});
      }catch(e){}finally{clearTimeout(t2)}
    })());
    // Batasi 32 koneksi paralel per gelombang agar router tidak macet
    if(probes.length>=32){await Promise.all(probes.splice(0,probes.length))}
  }
  if(probes.length)await Promise.all(probes);
  return found.sort((a,b)=>Number(a.ip.split('.')[3])-Number(b.ip.split('.')[3]));
}

/* ---------- Layar pratinjau struk ---------- */
function showStruk(id){stId=id;sheet='struk';drawSheet()}
function stMsg(t,lv){const e=$('stmsg');if(!e)return;e.textContent=t||'';e.style.color=lv===2?'var(--bad)':lv===1?'var(--ac)':''}
function strukSheetHtml(){
  const s=stSale(stId);
  if(!s)return '<div class="back" onclick="closeS()"></div><div class="pan"><h2>Struk</h2><p class="mut">Transaksi tidak ditemukan.</p><button class="btn" onclick="closeS()">Tutup</button></div>';
  const L=strukLines(s,stCols());
  const net=stNetCfg();
  const hasNet=!!(net.ip||(net.mode==='bridge'&&net.bridgeUrl));
  const paper='<div style="background:#fff;color:#111;border-radius:10px;padding:14px 10px;overflow-x:auto;box-shadow:inset 0 0 0 1px rgba(0,0,0,.1)"><pre style="margin:0 auto;width:max-content;font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;white-space:pre">'+L.map(l=>l.b?'<b>'+esc(l.t)+'</b>':esc(l.t)).join('\n')+'</pre></div>';
  return '<div class="back" onclick="closeS()"></div><div class="pan"><h2>Struk</h2>'+paper+
    '<div id="stmsg" class="mut" style="min-height:20px;margin:8px 0"></div><div class="f">'+
    (hasNet?'<button class="btn" onclick="stDo(\'net\')">Cetak via WiFi / Router ('+esc(net.ip||'Bridge')+')</button>':'')+
    '<button class="'+(hasNet?'':'btn')+'" onclick="stDo(\'bt\')">Cetak ke printer Bluetooth</button>'+
    '<div class="f2"><button onclick="stDo(\'share\')">Bagikan</button><button onclick="stDo(\'pdf\')">Simpan PDF</button></div>'+
    '<div class="f2"><button onclick="stDo(\'png\')">Simpan gambar</button>'+(stNative()?'<button onclick="closeS()">Tutup</button>':'<button onclick="stDo(\'print\')">Cetak (browser)</button>')+'</div>'+
    (stNative()?'':'<button onclick="closeS()">Tutup</button>')+'</div></div>';
}
async function stDo(k){
  const s=stSale(stId);if(!s||stBusy)return;
  stBusy=true;
  try{
    if(k==='net'){stMsg('Mengirim ke printer jaringan via router...');await stPrintNet(s);stMsg('Struk berhasil dicetak lewat jaringan.',1)}
    else if(k==='bt'){stMsg('Menghubungkan ke printer Bluetooth...');await stPrintBt(s);stMsg('Struk dikirim ke printer.',1)}
    else if(k==='share'){stMsg('');stMsg(await stShareText(s))}
    else if(k==='pdf'||k==='png'){stMsg('Membuat file...');stMsg(await stSaveShare(k,s))}
    else if(k==='print')printReceipt(s);
  }catch(e){stMsg(/cancel/i.test(stErr(e))?'':stErr(e),2)}
  stBusy=false;
}
function printReceipt(s){
  const p=$('print-area');if(!s||!p)return;
  p.innerHTML='<pre style="margin:0;font:12px/1.35 monospace;white-space:pre">'+esc(strukLines(s,stCols()).map(l=>l.t).join('\n'))+'</pre>';
  window.print();
}

/* ---------- Pengaturan di tab Lainnya ---------- */
function stMsg2(t,lv){const e=$('stmsg2');if(!e)return;e.textContent=t||'';e.style.color=lv===2?'var(--bad)':lv===1?'var(--ac)':''}
function stNetMsg(t,lv){const e=$('stnetmsg');if(!e)return;e.textContent=t||'';e.style.color=lv===2?'var(--bad)':lv===1?'var(--ac)':''}

function stSetInner(){
  const p=S.shop.prn,w=stCols(),net=stNetCfg();
  const found=prnList?(prnList.length?prnList.map((d,i)=>'<button class="sm" style="text-align:left" onclick="stPick('+i+')">'+esc(d.name||'(tanpa nama)')+' · '+esc(d.address)+'</button>').join(''):'<p class="mut">Tidak ada perangkat ditemukan. Pastikan printer menyala, atau ketik alamat MAC di bawah.</p>'):'';
  const netFound=netScanList?(netScanList.length?netScanList.map((d,i)=>'<button class="sm" style="text-align:left" onclick="stNetPick('+i+')">'+esc(d.ip)+' · '+esc(d.type)+'</button>').join(''):'<p class="mut">Tidak ada perangkat HTTP/Bridge terdeteksi di subnet tersebut.</p>'):'';

  return '<h2>Struk dan printer</h2><div class="f"><input id="sadr" placeholder="Alamat atau telepon toko (opsional)" value="'+esc(S.shop.addr||'')+'"><input id="sft" placeholder="Pesan di bawah struk" value="'+esc(S.shop.foot==null?'Terima kasih':S.shop.foot)+'"><select id="scol"><option value="32"'+(w===32?' selected':'')+'>Kertas 58 mm (32 kolom)</option><option value="48"'+(w===48?' selected':'')+'>Kertas 80 mm (48 kolom)</option></select><button onclick="stSaveSet()">Simpan pengaturan struk</button></div>'+

    /* Bagian Printer Jaringan WiFi -> Router -> Printer */
    '<div class="perf"></div><h2 style="font-size:16px">Printer Jaringan (WiFi → Router → Printer)</h2>'+
    '<p class="mut">Hubungkan HP/PC dan Printer ke router WiFi yang sama. Atur IP Statis pada printer agar tidak berubah saat router restart.</p>'+
    '<div class="f">'+
      '<select id="nmode" onchange="stNetModeUi()">'+
        '<option value="tcp"'+(net.mode==='tcp'?' selected':'')+'>1. Direct Raw TCP Port 9100 (APK Capacitor)</option>'+
        '<option value="bridge"'+(net.mode==='bridge'?' selected':'')+'>2. Local Print Bridge HTTP (Browser / Chrome)</option>'+
        '<option value="epos"'+(net.mode==='epos'?' selected':'')+'>3. Direct ePOS / WebPRNT XML (Epson/Star LAN)</option>'+
      '</select>'+
      '<div class="f2">'+
        '<input id="nip" placeholder="IP Printer (mis. 192.168.1.200)" value="'+esc(net.ip||'')+'">'+
        '<input id="nport" type="number" inputmode="numeric" placeholder="Port (9100)" value="'+esc(net.port||9100)+'">'+
      '</div>'+
      '<div id="nbridge-wrap" style="'+(net.mode==='bridge'?'':'display:none')+'">'+
        '<input id="nbridge" placeholder="URL Bridge (mis. http://192.168.1.100:9101/print)" value="'+esc(net.bridgeUrl||'')+'">'+
      '</div>'+
      '<label style="display:flex;align-items:center;gap:8px;font-size:14px"><input type="checkbox" id="ncut" style="width:auto"'+(net.cut?' checked':'')+'> Potong kertas otomatis (Auto-cutter ESC/POS)</label>'+
      '<div class="f2"><button onclick="stNetSave()">Simpan IP Printer</button><button onclick="stNetTest()">Tes Cetak WiFi</button></div>'+
      '<div class="f2" style="margin-top:4px"><input id="nsubnet" placeholder="Subnet (mis. 192.168.1)" value="'+esc((net.ip||'192.168.1.1').split('.').slice(0,3).join('.'))+'"><button class="sm" onclick="stNetScanUi()">Pindai Jaringan</button></div>'+
      netFound+
    '</div>'+
    '<div id="stnetmsg" class="mut" style="min-height:20px;margin-top:6px"></div>'+

    /* Bagian Printer Bluetooth */
    '<div class="perf"></div><h2 style="font-size:16px">Printer Bluetooth</h2><div class="mut">Terpilih: '+(p&&p.address?esc(p.name||'Printer')+' · '+esc(p.address):'belum dipilih')+'</div>'+
    '<p class="mut">Pasangkan printer dulu di Pengaturan Bluetooth HP (PIN biasanya 0000 atau 1234), lalu cari di sini.</p>'+
    '<div class="f2"><button onclick="stScanUi()">Cari printer</button><button onclick="stTestUi()">Tes cetak</button></div>'+
    '<div class="f" style="margin-top:8px">'+found+'<input id="smac" placeholder="Atau ketik alamat MAC, mis. 66:22:AB:CD:EF:01"><button class="sm" onclick="stMacUi()">Pakai alamat ini</button></div>'+
    '<div id="stmsg2" class="mut" style="min-height:20px;margin-top:6px"></div>';
}
const strukSettingsHtml=()=>'<div class="box" id="stbox">'+stSetInner()+'</div>';
function stSetRedraw(){const e=$('stbox');if(e)e.innerHTML=stSetInner()}
function stSaveSet(){
  S.shop.addr=$('sadr').value.trim();S.shop.foot=$('sft').value.trim();S.shop.cols=+$('scol').value===48?48:32;
  saveShop();stMsg2('Pengaturan struk disimpan.',1);
}

/* Handler UI Printer Jaringan */
function stNetModeUi(){
  const m=$('nmode').value,w=$('nbridge-wrap');
  if(w)w.style.display=m==='bridge'?'':'none';
}
function stNetSave(){
  const ip=($('nip').value||'').trim();
  const port=Number($('nport').value)||9100;
  const mode=$('nmode').value;
  const bridgeUrl=($('nbridge').value||'').trim();
  const cut=!!$('ncut').checked;
  if(ip&&!/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)){
    stNetMsg('Format IP tidak valid. Contoh: 192.168.1.200',2);return;
  }
  S.shop.netPrn={mode,ip,port,bridgeUrl,cut,timeout:4500};
  saveShop();
  stNetMsg('Pengaturan printer jaringan disimpan.',1);
}
async function stNetTest(){
  stNetSave();
  const t={id:'NET001',ts:Date.now(),cashier:'Tes WiFi',items:[{name:'Tes Koneksi Router',qty:1,price:15000},{name:'Printer LAN/WiFi ESC/POS',qty:2,price:10000}],sub:35000,disc:0,total:35000,paid:50000,change:15000,method:'Tunai'};
  try{stNetMsg('Menghubungkan via router ke printer...');await stPrintNet(t);stNetMsg('Tes cetak jaringan berhasil dikirim!',1)}
  catch(e){stNetMsg(stErr(e),2)}
}
async function stNetScanUi(){
  const sub=($('nsubnet').value||'192.168.1').trim();
  stNetMsg('Memindai jaringan '+sub+'.1 - 254 (sekitar 5 detik)...');
  try{
    netScanList=await stNetScanSubnet(sub);
    stSetRedraw();
    stNetMsg(netScanList.length?'Ditemukan '+netScanList.length+' perangkat aktif. Ketuk untuk memilih.':'Tidak ditemukan perangkat HTTP/Bridge. Masukkan IP printer secara manual.',netScanList.length?1:0);
  }catch(e){stNetMsg(stErr(e),2)}
}
function stNetPick(i){
  const d=netScanList&&netScanList[i];if(!d)return;
  const nip=$('nip');if(nip)nip.value=d.ip;
  if(d.type.includes('9101')){
    const nm=$('nmode'),nb=$('nbridge');
    if(nm)nm.value='bridge';
    if(nb)nb.value='http://'+d.ip+':9101/print';
    stNetModeUi();
  }
  stNetMsg('IP '+d.ip+' dipilih. Klik Simpan IP Printer.',1);
}

/* Handler UI Printer Bluetooth */
async function stScanUi(){
  stMsg2('Mencari printer... (sekitar 5 detik)');
  try{
    const BS=stPlug('BluetoothSerial');
    if(!BS)throw new Error('Fitur printer Bluetooth belum ada di aplikasi ini. Pasang APK versi terbaru.');
    let en;try{en=await BS.enable()}catch(e){throw new Error('Izin Bluetooth ditolak. Izinkan Bluetooth untuk aplikasi ini di pengaturan HP.')}
    if(!en||!en.enabled)throw new Error('Bluetooth belum aktif.');
    const r=await BS.scan();
    prnList=((r&&r.devices)||[]).filter(d=>d&&d.address).map(d=>({address:d.address,name:d.name||''}));
    stSetRedraw();stMsg2(prnList.length?'Ketuk nama printer untuk memilih.':'');
  }catch(e){stMsg2(stErr(e),2)}
}
function stPick(i){
  const d=prnList&&prnList[i];if(!d)return;
  S.shop.prn={address:d.address,name:d.name};saveShop();stSetRedraw();stMsg2('Printer dipilih. Coba Tes cetak.',1);
}
function stMacUi(){
  const m=($('smac').value||'').trim().toUpperCase();
  if(!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(m)){stMsg2('Alamat MAC tidak valid. Contoh: 66:22:AB:CD:EF:01',2);return}
  S.shop.prn={address:m,name:'Printer'};saveShop();stSetRedraw();stMsg2('Printer dipilih. Coba Tes cetak.',1);
}
async function stTestUi(){
  const t={id:'TEST00',ts:Date.now(),cashier:'Tes',items:[{name:'Contoh produk',qty:2,price:10000},{name:'Produk dengan nama yang cukup panjang',qty:1,price:25000}],sub:45000,disc:5000,total:40000,paid:50000,change:10000,method:'Tunai'};
  try{stMsg2('Mengirim tes cetak...');await stPrintBt(t);stMsg2('Tes cetak dikirim.',1)}
  catch(e){stMsg2(stErr(e),2)}
}