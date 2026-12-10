// v50: sound files of every kind. CRGT's own readers (AIFF and AIFC of every sample kind, CAF of PCM, A-law and mu-law,
// WAV the browser may refuse, Apple Lossless in .m4a and .caf) give the same samples as ffmpeg, bit for bit; a long
// Apple Lossless file loads in pieces; a session keeps such a sample; a file that can't be read says why.
// Needs ffmpeg (makes the files and the reference samples). node t_fmt50.js [url]
const { chromium } = require(process.env.PW||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright');
const fs=require('fs'), os=require('os'), path=require('path'), {execFileSync}=require('child_process');
const URL=process.argv[2]||'http://localhost:8765/preview.html';
const DIR=fs.mkdtempSync(path.join(os.tmpdir(),'crgt-fmt-'));
const ff=(...a)=>execFileSync('ffmpeg',['-loglevel','error','-y',...a]);
const P=f=>path.join(DIR,f);
(async()=>{
  let pass=0, fail=0; const ok=(c,t)=>{ c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+t); };
  try{ execFileSync('ffmpeg',['-version']); }catch(e){ console.log('FAIL ffmpeg is needed for this test'); process.exit(1); }
  // a 24-bit stereo source: noise on the left, a tone on the right, at 48 kHz; and a short mono one at 22.05 kHz
  ff('-f','lavfi','-i','anoisesrc=d=2:c=pink:r=48000:a=0.4','-f','lavfi','-i','sine=f=220:d=2:r=48000','-filter_complex','[0][1]amerge=inputs=2','-c:a','pcm_s24le',P('src.wav'));
  ff('-f','lavfi','-i','sine=f=330:d=1.5:r=22050','-c:a','pcm_s16le',P('mono.wav'));
  const own=[
    ['aiff_s16.aif',['-c:a','pcm_s16be']], ['aiff_s24.aif',['-c:a','pcm_s24be']], ['aiff_s32.aif',['-c:a','pcm_s32be']], ['aiff_s8.aif',['-c:a','pcm_s8']],
    ['aifc_f32.aifc',['-c:a','pcm_f32be','-f','aiff']], ['aifc_f64.aifc',['-c:a','pcm_f64be','-f','aiff']], ['aifc_sowt.aifc',['-c:a','pcm_s16le','-f','aiff']],
    ['aifc_ulaw.aifc',['-c:a','pcm_mulaw','-f','aiff']], ['aifc_alaw.aifc',['-c:a','pcm_alaw','-f','aiff']],
    ['caf_s16be.caf',['-c:a','pcm_s16be']], ['caf_s24le.caf',['-c:a','pcm_s24le']], ['caf_f32le.caf',['-c:a','pcm_f32le']], ['caf_f64be.caf',['-c:a','pcm_f64be']],
    ['caf_s8.caf',['-c:a','pcm_s8']], ['caf_ulaw.caf',['-c:a','pcm_mulaw']], ['caf_alaw.caf',['-c:a','pcm_alaw']],
    ['wav_alaw.wav',['-c:a','pcm_alaw']], ['wav_ulaw.wav',['-c:a','pcm_mulaw']], ['wav_f64.wav',['-c:a','pcm_f64le']], ['wav_rf64.wav',['-c:a','pcm_s24le','-rf64','always']],
    ['alac_16.m4a',['-c:a','alac','-sample_fmt','s16p']], ['alac_24.m4a',['-c:a','alac','-sample_fmt','s32p','-bits_per_raw_sample','24']],
    ['alac_fast.m4a',['-c:a','alac','-sample_fmt','s16p','-movflags','+faststart']], ['alac_24.caf',['-c:a','alac','-sample_fmt','s32p','-bits_per_raw_sample','24']],
    ['alac_16.mp4',['-c:a','alac','-sample_fmt','s16p','-f','mp4']], ['alac_mono.m4a',['-c:a','alac'],'mono.wav'], ['alac_mono.caf',['-c:a','alac'],'mono.wav'],
  ];
  for(const [f,a,src] of own) ff('-i',P(src||'src.wav'),...a,P(f));
  ff('-f','lavfi','-i','anoisesrc=d=1:c=white:r=44100:a=1','-ac','2','-c:a','alac','-sample_fmt','s16p',P('alac_noise.m4a'));   // full-scale noise: frames left uncompressed
  ff('-f','lavfi','-i','anoisesrc=d=1:c=pink:r=48000:a=0.5','-ac','6','-c:a','alac',P('alac_6ch.m4a'));                        // 5.1: left and right taken
  ff('-f','lavfi','-i','sine=f=440:d=0.05:r=44100','-c:a','alac',P('alac_tiny.m4a'));                                         // one short packet
  own.push(['alac_noise.m4a'],['alac_6ch.m4a'],['alac_tiny.m4a']);
  // what ffmpeg makes of each: float, interleaved, every channel
  const ref=f=>{ const b=execFileSync('ffmpeg',['-loglevel','error','-i',P(f),'-f','f32le','-c:a','pcm_f32le','-'],{maxBuffer:1<<28}); const n=execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_entries','stream=sample_rate,channels','-of','csv=p=0',P(f)]).toString().trim().split(',');
    const all=new Float32Array(b.buffer,b.byteOffset,b.length/4), C=+n[1], K=Math.min(2,C), F=all.length/C, d=new Array(F*K);
    for(let i=0;i<F;i++) for(let c=0;c<K;c++) d[i*K+c]=all[i*C+c];
    return {data:d,sr:+n[0],ch:K,all:C}; };

  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:{width:1180,height:1500}}); const errs=[];
  const page=await ctx.newPage(); page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{ if(m.type()==='error'&&!/ERR_TUNNEL|fonts|favicon|404|net::/.test(m.text())) errs.push(m.text()); });
  const W=ms=>page.waitForTimeout(ms), ev=(f,a)=>page.evaluate(f,a);
  await page.goto(URL); await W(1500);
  const acc=await ev(()=>document.querySelector('#file').accept);
  ok(['.aif','.aiff','.aifc','.caf','.m4a','.mp4','.mov','.flac','.ogg','.opus','.webm','.aac','.mp3','.wav'].every(x=>acc.split(',').includes(x)),'the file picker offers every kind: '+acc);

  // ---------- 1. CRGT's own readers against ffmpeg ----------
  for(const [f] of own){
    const R=ref(f), b64=fs.readFileSync(P(f)).toString('base64');
    const r=await ev(async([b64,R])=>{
      const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)), blob=new Blob([u]);
      const kind=await __ws.fmt.sniff(blob); let got; try{ got=await __ws.fmt.raw(blob); }catch(e){ return {kind,err:String(e)}; }
      if(!got) return {kind,err:'not read'};
      const C=got.ch.length, n=got.ch[0].length, rn=R.data.length/R.ch; let maxe=0, bad=-1;
      for(let i=0;i<Math.min(n,rn);i++) for(let c=0;c<C;c++){ const e=Math.abs(R.data[i*R.ch+c]-got.ch[c][i]); if(e>maxe) maxe=e; if(e>1e-7 && bad<0) bad=i; }
      return {kind,sr:got.sr,C,n,rn,maxe,bad};
    },[b64,R]);
    ok(!r.err && r.sr===R.sr && r.n===r.rn && r.C===R.ch && r.maxe<=1e-7,`${f} (${r.kind}): ${r.err||`${r.C}ch ${r.sr} Hz, ${r.n} frames (ffmpeg ${r.rn}), largest difference ${r.maxe.toExponential(1)}${r.bad>=0?' first at '+r.bad:''}`}`);
  }

  // ---------- 2. through the file picker: loads, plays, at its own rate ----------
  const load=async(f,timeout)=>{ await ev(()=>{ document.querySelector('#msg').textContent=''; }); await page.setInputFiles('#file',P(f));
    return await page.waitForFunction(n=>{ const J=__ws.inst[0], S=J.sample, m=document.querySelector('#msg').textContent; if(S && J.sampleName===n && /Loaded/.test(m)) return {ok:true,sr:S.sr,len:S.len,ch:S.chans.length,peak:S.peak,m}; if(/Could not|more than/.test(m)) return {ok:false,m}; return null; },f,{timeout:timeout||30000}).then(h=>h.jsonValue()).catch(e=>({ok:false,m:'timeout'})); };
  for(const f of ['aiff_s24.aif','caf_s16be.caf','alac_24.m4a','alac_24.caf','alac_16.mp4']){
    const r=await load(f);
    ok(r.ok && r.sr===48000 && Math.abs(r.len-96000)<=1 && r.ch===2,`${f} loads from the picker: ${r.ok?`${r.ch}ch ${r.sr} Hz ${r.len} frames`:r.m}`);
  }
  // ---------- 3. a long Apple Lossless file: read in pieces, cut at what CRGT holds ----------
  ff('-f','lavfi','-i','anoisesrc=d=420:c=pink:r=44100:a=0.3','-ac','2','-c:a','alac','-sample_fmt','s16p',P('alac_long.m4a'));
  const sz=fs.statSync(P('alac_long.m4a')).size;
  const m0=await ev(()=>performance.memory?performance.memory.usedJSHeapSize:0);
  const t0=Date.now(), rl=await load('alac_long.m4a',180000), secs=(Date.now()-t0)/1000;
  ok(rl.ok && rl.sr===44100 && Math.abs(rl.len-420*44100)<=1,`a 7-minute Apple Lossless file (${(sz/1048576).toFixed(0)} MB) loads in ${secs.toFixed(1)} s: ${rl.ok?`${rl.len} frames at ${rl.sr} Hz`:rl.m}`);
  const lg=await ev(()=>{ const S=__ws.inst[0].sample; return {cs:!!S.cs,i16:S.chans[0] instanceof Int16Array}; });
  ok(lg.cs && lg.i16,'it is kept as a long sample (16-bit on the page, float in the engine)');

  // ---------- 4. an Apple Lossless sample comes back after a reload, goes into a session file, and comes back from bytes ----------
  const ra=await load('alac_24.m4a');
  await page.reload(); await page.waitForFunction(()=>{ const J=window.__ws && __ws.inst[0]; return J && J.sample && J.sampleName==='alac_24.m4a'; },null,{timeout:60000}).catch(()=>{});
  const rb=await ev(()=>{ const J=__ws.inst[0], S=J.sample; return S?{len:S.len,sr:S.sr,name:J.sampleName}:null; });
  ok(rb && rb.len===96000 && rb.sr===48000,'after a reload the Apple Lossless sample comes back: '+JSON.stringify(rb));
  const zr=await ev(async()=>{ const z=await __ws.long.zip(__ws.gest.snapshot('Fmt')), ent=await __ws.unzipBlob(z), keys=[...ent.keys()], k=keys.find(k=>/\.m4a$/.test(k));
    return {keys,size:k?ent.get(k).size:0}; });
  ok(zr.size===fs.statSync(P('alac_24.m4a')).size,`a session file holds the .m4a file itself (${zr.keys.join(', ')})`);
  const ob=await ev(async b64=>{ const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
    const db=await new Promise((res,rej)=>{ const r=indexedDB.open('wavesetPlayer'); r.onsuccess=()=>res(r.result); r.onerror=rej; });
    await new Promise((res,rej)=>{ const tx=db.transaction('samples','readwrite'); tx.objectStore('samples').put({name:'as bytes.caf',type:'',bytes:u.buffer,date:Date.now()},'hALACBYTES'); tx.oncomplete=res; tx.onerror=rej; });
    const snap=JSON.parse(JSON.stringify(__ws.gest.snapshot(''))); snap.inst[2].sample={id:'hALACBYTES',name:'as bytes.caf'};
    await __ws.restoreSession(snap,id=>__ws.long.fromIdb(id));
    const S=__ws.inst[2].sample; return S?{len:S.len,sr:S.sr}:null; },fs.readFileSync(P('alac_mono.caf')).toString('base64'));
  ok(ob && ob.len===33075 && ob.sr===22050,'an Apple Lossless sample kept as bytes comes back too: '+JSON.stringify(ob));

  // ---------- 5. files that can't be read say why ----------
  fs.writeFileSync(P('junk.wav'),Buffer.from('this is not a sound file at all, just words'.repeat(40)));
  const rj=await load('junk.wav');
  ok(!rj.ok && /isn't a sound file CRGT knows/.test(rj.m),'a file that is no sound says so: '+rj.m);
  const bad=Buffer.from(fs.readFileSync(P('alac_16.m4a'))); const mdat=bad.indexOf('mdat'); for(let i=mdat+8;i<bad.length-200;i++) bad[i]=(i*2654435761)>>>24;   // the sound spoiled, the boxes kept
  fs.writeFileSync(P('spoilt.m4a'),bad);
  const rs=await load('spoilt.m4a');
  ok(!rs.ok && /MP4/.test(rs.m),'an Apple Lossless file whose sound is spoilt is refused, naming its kind: '+rs.m);
  const st=await ev(()=>({sample:!!__ws.inst[0].sample,name:__ws.inst[0].sampleName}));
  ok(st.sample && st.name==='alac_24.m4a','the player keeps the sample it had');

  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
  await browser.close(); try{ fs.rmSync(DIR,{recursive:true,force:true}); }catch(e){}
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
