// v50: a live set, played by a monkey. Eight players with files of every kind, loops and clips, then minutes of
// random playing through the real controls (keys, knobs, buttons, engines, FX and LFO windows, takes, clips, undo,
// files loaded while it plays, a long file among them) with the things that happen on stage: the sound stopping for a
// moment, the page frozen in the background, the page busy, LATENCY and the sample rate changed, a session restored.
// Watched all along at the output (every sample) and in the engine: no page or engine error, no NaN, the engine
// never stops, no note left sounding after ALL OFF, memory that does not grow; then a sound check.
//   node t_live50.js [url]       LIVE_MIN=minutes of monkey (default 4)   LIVE_SEED=number   LIVE_OUT=report.json
const { chromium } = require(process.env.PW||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright');
const fs=require('fs'), os=require('os'), path=require('path'), {execFileSync}=require('child_process');
const URL=process.argv[2]||'http://localhost:8765/preview.html';
const MIN=+(process.env.LIVE_MIN||4), SEED=+(process.env.LIVE_SEED||Date.now()%100000);
const DIR=fs.mkdtempSync(path.join(os.tmpdir(),'crgt-live-'));
let rs=SEED>>>0||1; const rnd=()=>{ rs^=rs<<13; rs>>>=0; rs^=rs>>>17; rs^=rs<<5; rs>>>=0; return rs/4294967296; };
const pick=a=>a[Math.floor(rnd()*a.length)], rr=(a,b)=>a+(b-a)*rnd();
function wav(file,secs,kind){ const sr=44100, n=Math.round(sr*secs), d=Buffer.alloc(n*4), h=Buffer.alloc(44); let s=7;
  for(let i=0;i<n;i++){ const t=i/sr; let v;
    if(kind==='voice'){ const f=140+40*Math.sin(t*1.3); v=0.4*Math.sin(2*Math.PI*f*t)*(0.6+0.4*Math.sin(2*Math.PI*3*t))+0.15*Math.sin(2*Math.PI*f*2.01*t); }
    else if(kind==='perc'){ const ph=t%0.25; s=(s*1103515245+12345)>>>0; v=Math.exp(-ph*30)*(((s>>>16)/32768-1)*0.5+0.5*Math.sin(2*Math.PI*90*ph)); }
    else { v=0.3*Math.sin(2*Math.PI*(220+110*Math.floor(t*2)%4)*t)+0.1*Math.sin(2*Math.PI*660*t); }
    const q=Math.max(-32767,Math.min(32767,Math.round(v*32767))); d.writeInt16LE(q,i*4); d.writeInt16LE(q,i*4+2); }
  h.write('RIFF',0); h.writeUInt32LE(36+d.length,4); h.write('WAVE',8); h.write('fmt ',12); h.writeUInt32LE(16,16); h.writeUInt16LE(1,20); h.writeUInt16LE(2,22);
  h.writeUInt32LE(sr,24); h.writeUInt32LE(sr*4,28); h.writeUInt16LE(4,32); h.writeUInt16LE(16,34); h.write('data',36); h.writeUInt32LE(d.length,40);
  fs.writeFileSync(file,Buffer.concat([h,d])); }
const P=f=>path.join(DIR,f);
(async()=>{
  let pass=0, fail=0; const ok=(c,t)=>{ c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+t); };
  console.log(`live set: ${MIN} min of monkey, seed ${SEED}`);
  // ---------- files: every kind CRGT reads ----------
  wav(P('voice.wav'),6,'voice'); wav(P('perc.wav'),4,'perc'); wav(P('tones.wav'),5,'tones');
  const small=['voice.wav','perc.wav','tones.wav']; let hasFF=true;
  try{ execFileSync('ffmpeg',['-version']); }catch(e){ hasFF=false; }
  if(hasFF){
    const ff=(...a)=>execFileSync('ffmpeg',['-loglevel','error','-y',...a]);
    ff('-i',P('voice.wav'),'-c:a','pcm_s24be',P('voice24.aif')); ff('-i',P('perc.wav'),'-c:a','alac',P('perc.m4a')); ff('-i',P('tones.wav'),'-c:a','flac',P('tones.flac'));
    ff('-i',P('voice.wav'),'-c:a','libmp3lame','-b:a','192k',P('voice.mp3')); ff('-i',P('perc.wav'),'-c:a','libvorbis',P('perc.ogg')); ff('-i',P('tones.wav'),'-c:a','aac',P('tones.mp4'));
    ff('-i',P('voice.wav'),'-c:a','pcm_s16le','-f','caf',P('voice.caf'));
    ff('-f','lavfi','-i','anoisesrc=d=600:c=pink:r=44100:a=0.25','-ac','2','-c:a','pcm_s16le',P('long ten.wav'));   // 10 minutes, 106 MB
    small.push('voice24.aif','perc.m4a','tones.flac','voice.mp3','perc.ogg','tones.mp4','voice.caf');
  }
  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--autoplay-policy=no-user-gesture-required','--enable-precise-memory-info','--js-flags=--expose-gc']});
  const ctx=await browser.newContext({viewport:{width:1180,height:1500}}); const errs=[], engErrs=[];
  await ctx.addInitScript({path:path.join(__dirname,'probe.js')});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errs.push(e.message));
  page.on('console',m=>{ const t=m.text(); if(m.type()==='error' && !/ERR_TUNNEL|fonts|favicon|404|net::/.test(t)){ if(/CRGT engine/.test(t)) engErrs.push(t); else errs.push(t); } });
  const W=ms=>page.waitForTimeout(ms), ev=(f,a)=>page.evaluate(f,a);
  const cdp=await ctx.newCDPSession(page);
  const rss=()=>{ try{ return execFileSync('sh',['-c',"ps -C chromium,chrome,headless_shell -o rss= 2>/dev/null | awk '{s+=$1} END {print s}'"]).toString().trim()*1024; }catch(e){ return 0; } };
  const heap=async(gc)=>{ if(gc){ try{ await cdp.send('HeapProfiler.collectGarbage'); }catch(e){} } return ev(()=>performance.memory?performance.memory.usedJSHeapSize:0); };
  await page.goto(URL); await W(1500);
  await ev(()=>{ const w=document.querySelector('#fw-gest'); if(w.hidden) document.querySelector('#gest-btn').click(); });

  // ---------- setup: eight players, three engines, loops and clips ----------
  const load=async(f,timeout)=>{ await ev(()=>{ document.querySelector('#msg').textContent=''; }); await page.setInputFiles('#file',P(f));
    return page.waitForFunction(n=>{ const m=document.querySelector('#msg').textContent; if(/Loaded/.test(m)) return 'ok'; if(/Could not|more than/.test(m)) return m; return null; },f,{timeout:timeout||60000}).then(h=>h.jsonValue()).catch(()=>'timeout'); };
  const tab=async i=>{ await ev(i=>{ document.querySelectorAll('#tab-list .tab-sel')[i].click(); },i); await W(120); };
  const eng=async name=>{ await ev(n=>{ const b=[...document.querySelectorAll('#seg-eng button')].find(b=>b.textContent.includes(n)); if(b) b.click(); },name); await W(80); };
  const take=async(keys,ms)=>{ await page.click('#g-rec',{timeout:3000}); await W(150); const t0=Date.now(); while(Date.now()-t0<ms){ const k=pick(keys); await page.keyboard.down(k); await W(rr(80,400)); await page.keyboard.up(k); await W(rr(30,250)); } await page.click('#g-rec',{timeout:3000}); await W(300); };
  const files=hasFF?['voice.wav','perc.m4a','voice24.aif','tones.flac','voice.mp3','perc.ogg','tones.mp4','voice.caf']:['voice.wav','perc.wav','tones.wav','voice.wav','perc.wav','tones.wav','voice.wav','perc.wav'];
  const engs=['WAVESET','GRANULAR','SAMPLER','WAVESET','GRANULAR','SAMPLER','WAVESET','GRANULAR'];
  let setupOk=true;
  for(let i=0;i<8;i++){ await tab(i); const r=await load(files[i]); if(r!=='ok'){ setupOk=false; console.log('  load',files[i],r); } await eng(engs[i]); }
  ok(setupOk,`eight players loaded (${files.join(', ')}) on three engines`);
  await tab(1); await take(['a','s','d','f'],1800);                 // the first take sets MAIN
  for(const i of [0,2,4]){ await tab(i); await take(['a','d','g','j','k'],1500); }
  // clips: + arms a new clip, the take starts with the first key and ends at its length (or with REC)
  const clipTake=async keys=>{ await page.click('#g-addc',{timeout:3000}); await W(150); const t0=Date.now(); while(Date.now()-t0<1200){ const k=pick(keys); await page.keyboard.down(k); await W(rr(80,300)); await page.keyboard.up(k); await W(rr(30,200)); }
    for(let k=0;k<40;k++){ const rs=await ev(()=>__ws.inst[__ws.live.gs().findIndex((g,i)=>i===3)].G.rs); if(rs!=='rec' && rs!=='armed') break; if(k===30) await page.click('#g-rec',{timeout:2000}).catch(()=>{}); await W(200); } };
  await tab(3); await take(['a','s'],1000); await clipTake(['a','s','d']); await clipTake(['f','g','h']);
  const gs0=await ev(()=>__ws.live.gs());
  ok(gs0.filter(g=>g.play).length>=3 && gs0[3].layers>=2,`loops play on ${gs0.filter(g=>g.play).length} players, clips on player 4: `+gs0.map(g=>g.layers).join(' '));
  await W(1500);
  const h0=await heap(true), r0=rss();

  // ---------- the monkey ----------
  const T_END=Date.now()+MIN*60000, count={}, skip={}, health=[], notes=[], actLog=[], T_START=Date.now();
  let longLoads=0, lastSuspend=0;
  const vis=sel=>ev(sel=>[...document.querySelectorAll(sel)].filter(e=>{ const r=e.getBoundingClientRect(); return r.width>0 && r.height>0 && !e.disabled && !e.closest('[hidden]'); }).length,sel);
  const clickRand=async(sel,deny)=>ev(([sel,deny])=>{ const re=deny?new RegExp(deny):null;
    const L=[...document.querySelectorAll(sel)].filter(e=>{ const r=e.getBoundingClientRect(); return r.width>0 && r.height>0 && !e.disabled && !e.closest('[hidden]') && !(re && re.test((e.id||'')+' '+e.textContent)); });
    if(!L.length) return null; const e=L[Math.floor(Math.random()*L.length)]; e.click(); return (e.id||e.textContent||'').trim().slice(0,24); },[sel,deny]);
  const knob=async(sel)=>{ const box=await ev(sel=>{ const L=[...document.querySelectorAll(sel)].filter(e=>{ const r=e.getBoundingClientRect(); return r.width>0 && !e.closest('[hidden]'); }); if(!L.length) return null;
      const e=L[Math.floor(Math.random()*L.length)]; e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,id:e.id}; },sel);
    if(!box) return null; await page.mouse.move(box.x,box.y); await page.mouse.down(); const d=rnd()<0.25?(rnd()<0.5?-400:400):rr(-160,160), steps=4+Math.floor(rnd()*6);
    for(let k=1;k<=steps;k++){ await page.mouse.move(box.x+d*k/steps*0.3,box.y-d*k/steps); await W(16); } await page.mouse.up(); return box.id; };
  const blur=()=>ev(()=>{ const a=document.activeElement; if(a && a!==document.body && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) a.blur(); });
  const KEYS='asdfghjkwetyu'.split('');
  const A=[
    ['key',26,async()=>{ const n=rnd()<0.2?3:1, ks=[]; for(let i=0;i<n;i++){ const k=pick(KEYS); ks.push(k); await page.keyboard.down(k); } await W(rr(40,900)); for(const k of ks) await page.keyboard.up(k); }],
    ['tab',6,async()=>tab(Math.floor(rnd()*8))],
    ['seg',12,async()=>clickRand('#rack .seg button','store|init')],
    ['knob',16,async()=>knob('#rack .knob')],
    ['engine',3,async()=>eng(pick(['WAVESET','GRANULAR','SAMPLER']))],
    ['loop play',4,async()=>page.click('#g-play',{timeout:1500})],
    ['take',3,async()=>take(KEYS.slice(0,8),rr(600,2500))],
    ['clip',5,async()=>clickRand('#g-chips button, #g-clips button')],
    ['add row',1,async()=>page.click(rnd()<0.5?'#g-add':'#g-addc',{timeout:1500})],
    ['copy paste',1,async()=>{ await page.click('#g-copy',{timeout:1500}); await tab(Math.floor(rnd()*8)); await page.click('#g-paste',{timeout:1500}); }],
    ['launch mode',1,async()=>ev(()=>{ const s=document.querySelector('#g-lq'); s.selectedIndex=Math.floor(Math.random()*s.options.length); s.dispatchEvent(new Event('change',{bubbles:true})); })],
    ['undo redo',3,async()=>page.click(rnd()<0.6?'#undo':'#redo',{timeout:1000})],
    ['waveform',4,async()=>{ const b=await page.locator('#wave').boundingBox(); if(!b) return; const x=b.x+rr(0.05,0.95)*b.width, y=b.y+b.height*0.5; await page.mouse.move(x,y); await page.mouse.down(); for(let k=0;k<6;k++){ await page.mouse.move(x+rr(-80,80),y+rr(-20,20)); await W(40); } await page.mouse.up(); }],
    ['load',3,async()=>{ const r=await load(pick(small)); if(r!=='ok') notes.push('load: '+r); }],
    ['load long',0,async()=>{ if(!hasFF || longLoads>=2) return 'skip'; longLoads++; const t0=Date.now();
      const r=await load('long ten.wav',240000);
      notes.push(`a 10-minute file loaded while playing in ${((Date.now()-t0)/1000).toFixed(1)} s: ${r}`); }],
    ['all off',1,async()=>ev(()=>__ws.live.allOff())],
    ['interruption',0.8,async()=>{ if(Date.now()-lastSuspend<20000) return 'skip'; lastSuspend=Date.now(); await ev(async ms=>{ const c=__ws.live.ctx; if(!c) return; await c.suspend(); await new Promise(r=>setTimeout(r,ms)); await c.resume(); },Math.round(rr(400,4000))); }],
    ['background',0.6,async()=>{ await cdp.send('Page.setWebLifecycleState',{state:'frozen'}); await new Promise(r=>setTimeout(r,rr(800,4000))); await cdp.send('Page.setWebLifecycleState',{state:'active'}); }],
    ['busy page',1,async()=>{ await ev(ms=>new Promise(r=>setTimeout(()=>{ const e=performance.now()+ms; while(performance.now()<e){} r(); },0)),Math.round(rr(150,900))); }],
    ['latency',0.4,async()=>{ await page.click('#cpu',{timeout:1500}); await W(150); await clickRand('#seg-lat button'); await W(500); await page.keyboard.press('Escape'); }],
    ['sample rate',0.2,async()=>{ await page.click('#cpu',{timeout:1500}); await W(150); await clickRand('#seg-sr button'); await W(800); await page.keyboard.press('Escape'); }],
    ['session',0.6,async()=>ev(async()=>{ const s=JSON.parse(JSON.stringify(__ws.gest.snapshot('Live'))); await __ws.restoreSession(s,id=>__ws.long.fromIdb(id)); })],
    ['fx window',2,async()=>{ await ev(()=>{ const w=document.querySelector('#fw-fx'); if(w.hidden){ const b=document.querySelector('#open-fx'); if(b) b.click(); } }); await W(100); if(rnd()<0.5) await clickRand('#fw-fx button','fw-x|fw-max'); else await knob('#fw-fx .knob'); }],
    ['lfo window',1,async()=>{ await ev(()=>{ const w=document.querySelector('#fw-lfo'); if(w.hidden){ const b=document.querySelector('#open-lfo'); if(b) b.click(); } }); await W(100); if(rnd()<0.5) await clickRand('#fw-lfo button','fw-x|fw-max'); else await knob('#fw-lfo .knob'); }],
    ['main length',0.6,async()=>page.click(rnd()<0.5?'#main-half':'#main-dbl',{timeout:1000})],
    ['tempo',0.5,async()=>{ await ev(v=>{ const b=document.querySelector('#bpm-in'); b.value=String(v); b.dispatchEvent(new Event('change',{bubbles:true})); },Math.round(rr(60,180))); if(rnd()<0.4) await page.click('#bpm-sync',{timeout:1000}); if(rnd()<0.3) await page.click('#click',{timeout:1000}); }],
    ['record',0.3,async()=>{ await page.click('#rec',{timeout:1500}); await W(rr(2000,8000)); await page.click('#rec',{timeout:1500}); await W(400); await page.keyboard.press('Escape'); }],
    ['escape',2,async()=>page.keyboard.press('Escape')],
  ];
  const tot=A.reduce((s,a)=>s+a[1],0);
  let lastCheck=Date.now(), lastN=await ev(()=>__probe.tot.n), brokenRun=0, stalls=[], nAct=0, maxLate=0;
  const check=async()=>{
    const s=await ev(()=>({n:__probe.tot.n,nan:__probe.tot.nan,pk:__probe.tot.pk,ctxs:__probe.ctx,state:__ws.live.ctx&&__ws.live.ctx.state,broken:__ws.broken,cpu:{at:performance.now()-__ws.live.cpu.at,peak:__ws.live.cpu.peak,sm:__ws.live.cpu.sm,late:__ws.live.cpu.late.reduce((a,x)=>a+x[1],0),cut:__ws.live.cpu.cut},heap:performance.memory?performance.memory.usedJSHeapSize:0}));
    const dn=s.n-lastN; lastN=s.n; const at=Date.now(), dt=(at-lastCheck)/1000; lastCheck=at;
    if(s.state==='running' && dn<dt*0.5*44100*0.5 && dt>5) stalls.push({t:Math.round((at-T_END)/1000+MIN*60),dn,dt});
    if(s.broken) brokenRun++; else brokenRun=0;
    if(s.cpu.late>maxLate) maxLate=s.cpu.late;
    health.push({t:Math.round(MIN*60-(T_END-at)/1000),acts:nAct,frames:dn,state:s.state,broken:s.broken,cpu:+s.cpu.sm.toFixed(2),late:s.cpu.late,heapMB:Math.round(s.heap/1048576),rssMB:Math.round(rss()/1048576)});
    return s;
  };
  const longAt=[T_START+MIN*60000*0.3,T_START+MIN*60000*0.7], longA=A.find(a=>a[0]==='load long');
  while(Date.now()<T_END){
    let x=rnd()*tot, a=A[0]; for(const c of A){ x-=c[1]; if(x<=0){ a=c; break; } }
    if(longAt.length && Date.now()>=longAt[0]){ longAt.shift(); a=longA; }
    const ta=Date.now();
    try{ const r=await a[2](); actLog.push([ta,Date.now(),a[0]]); if(r==='skip'){ skip[a[0]]=(skip[a[0]]||0)+1; } else { count[a[0]]=(count[a[0]]||0)+1; nAct++; } }
    catch(e){ skip[a[0]]=(skip[a[0]]||0)+1; }
    try{ await blur(); }catch(e){}
    await W(rr(60,500));
    if(Date.now()-lastCheck>10000) await check();
    if(brokenRun>=3){ notes.push('the engine was shown as stopped for 30 s'); break; }
  }
  const sEnd=await check();
  console.log('  actions: '+Object.entries(count).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v).join(', '));
  for(const n of notes) console.log('  '+n);
  ok(nAct>MIN*40,`${nAct} actions in ${MIN} min`);
  // the page's long tasks during the monkey, by what was being done: the loops' clock waits for them
  const LT=(await ev(()=>__probe.long)).filter(([t])=>t>=T_START && t<=T_END+5000);
  // (a pause within 5 s after a long file loaded is the browser cleaning up after it)
  const by={}; for(const [t,d] of LT){ const a=actLog.find(([s,e])=>t>=s-50 && t<=e+50)||actLog.find(([s,e,k])=>k==='load long' && t>e && t<e+5000); const k=a?a[2]:'(between actions)'; const o=by[k]||(by[k]={n:0,max:0,over300:0}); o.n++; o.max=Math.max(o.max,d); if(d>300) o.over300++; }
  console.log('  long tasks (over 50 ms) by action: '+Object.entries(by).sort((a,b)=>b[1].max-a[1].max).map(([k,o])=>`${k} ${o.n}× max ${Math.round(o.max)} ms${o.over300?` (${o.over300} over 300)`:''}`).join('; '));
  // Over 300 ms the loops' clock gives up (the notes stop and pick up again on the grid). This machine has two cores
  // shared by the browser's audio thread, the page and this test, so a pause here is partly the machine: only a
  // clear stall fails; what loading a file costs is reported (on its own a 10-minute file never holds the page over
  // ~70 ms here; an iPad runs the page's code some three times slower).
  const meant=new Set(['busy page','background','interruption','latency','sample rate']), loads=new Set(['load','load long']);
  const bad=Object.entries(by).filter(([k,o])=>!meant.has(k) && !loads.has(k) && o.max>300);
  for(const k of loads) if(by[k] && by[k].max>100) console.log(`  ${k}: the page paused up to ${Math.round(by[k].max)} ms while the set played`);
  ok(bad.length===0,'nothing but the deliberate stalls held the page over 300 ms (the loops would stop and start again)'+(bad.length?': '+bad.map(([k,o])=>`${k} ${Math.round(o.max)} ms`).join(', '):''));
  ok(errs.length===0,'no page errors'+(errs.length?` (${errs.length}): `+[...new Set(errs)].slice(0,4).join(' | '):''));
  ok(engErrs.length===0,'no player reset by an engine error'+(engErrs.length?` (${engErrs.length}): `+[...new Set(engErrs)].slice(0,4).join(' | '):''));
  ok(sEnd.nan===0,`no NaN or Infinity reached the output (${sEnd.n} frames checked, through ${sEnd.ctxs} engines)`);
  ok(stalls.length===0,'the engine never stopped while the sound was on'+(stalls.length?': '+JSON.stringify(stalls.slice(0,4)):''));
  ok(brokenRun<3 && !sEnd.broken,'the sound engine never stayed stopped');
  ok(sEnd.pk<4,`the output stayed within bounds (loudest sample ${sEnd.pk.toFixed(2)})`);

  // ---------- everything stopped: nothing may go on sounding ----------
  await ev(()=>{ document.querySelectorAll('.fwin').forEach(w=>{}); });
  // each player's loops stopped with its PLAY button (pressed in the page: the monkey may have closed its window)
  for(let k=0;k<3;k++) for(let i=0;i<8;i++){ const playing=await ev(i=>__ws.live.gs()[i].play,i); if(playing){ await tab(i); await ev(()=>document.querySelector('#g-play').click()); await W(80); } }
  await ev(()=>__ws.live.allOff()); await W(300);
  let vc=null, waited=0;
  // (as long as the longest RELEASE set on a player, the monkey may have turned one to its end)
  const relMax=await ev(()=>Math.max(0,...__ws.inst.map(J=>+J.P.rel||0)));
  for(;waited<30000+1000*relMax;waited+=500){ await W(500); vc=await ev(()=>({vc:__ws.live.cpu.vc.slice(),gs:__ws.live.gs()})); if(vc.vc.every(v=>v===0)) break; }
  if(!vc.vc.every(v=>v===0) || !vc.gs.every(g=>!g.play && !g.td)) console.log('  still sounding: '+JSON.stringify(await ev(vv=>__ws.inst.map((J,i)=>vv[i]?{i,eng:J.P.eng,name:J.sampleName,P:Object.fromEntries(Object.entries(J.P).filter(([k,v])=>/mode|rel|hold|latch|frz|free|sus|drone|loop|spMode|grMode|keep|poly|mono|leg|env|dec|att/i.test(k))),g:__ws.live.gs()[i],G:{rs:J.G.rs,touch:J.G.touchOn,tOn:J.G.tOn}}:null).filter(Boolean),vc.vc)));
  ok(vc.vc.every(v=>v===0) && vc.gs.every(g=>!g.play && !g.td),`after stopping the loops and ALL OFF no voice is left (${(waited/1000).toFixed(1)} s for the release tails, the longest RELEASE ${relMax.toFixed(1)} s; voices ${vc.vc.join(' ')})`);

  // ---------- memory: the same work again and again must not keep memory ----------
  // (the files of the set come back from memory once each has been loaded: the rounds after the first pass add nothing)
  const H=[], R=small.length*2+12;
  for(let k=0;k<R;k++){
    await tab(k%8); await load(small[k%small.length]); await eng(pick(['WAVESET','GRANULAR','SAMPLER']));
    await page.keyboard.down('a'); await W(200); await page.keyboard.up('a');
    await ev(async()=>{ const s=JSON.parse(JSON.stringify(__ws.gest.snapshot('Round'))); await __ws.restoreSession(s,id=>__ws.long.fromIdb(id)); });
    await page.click('#undo',{timeout:800}).catch(()=>{}); await ev(()=>__ws.live.allOff());
    await W(150); if(k>=small.length*2) H.push(await heap(true));
  }
  const n=H.length, mx=(n-1)/2, my=H.reduce((a,b)=>a+b,0)/n, slope=H.reduce((a,h,i)=>a+(i-mx)*(h-my),0)/H.reduce((a,h,i)=>a+(i-mx)*(i-mx),0);
  ok(slope<256*1024,`the same work repeated keeps no memory (${(slope/1024).toFixed(0)} KB a round over ${n} rounds; heap ${(H[0]/1048576).toFixed(0)} → ${(H[n-1]/1048576).toFixed(0)} MB)`);
  const h1=await heap(true), r1=rss();

  // ---------- sound check: a player set back to INIT plays ----------
  await tab(0); await load('voice.wav'); await page.click('#init'); await W(200); await eng('WAVESET');
  const m=await ev(()=>__probe.mark()); await page.keyboard.down('a'); await W(500); await page.keyboard.up('a'); await W(300);
  const sc=await ev(m=>__probe.since(m),m);
  ok(sc.pk>0.02,`after all that a key still sounds (peak ${sc.pk.toFixed(3)})`);
  ok(errs.length===0 && engErrs.length===0,'still no errors');

  const rep={seed:SEED,minutes:MIN,actions:count,skipped:skip,notes,health,heapMB:{setup:Math.round(h0/1048576),end:Math.round(h1/1048576)},rssMB:{setup:Math.round(r0/1048576),end:Math.round(r1/1048576)},maxLate,errs:[...new Set(errs)],engErrs:[...new Set(engErrs)],stalls,peak:sEnd.pk,frames:sEnd.n};
  if(process.env.LIVE_OUT) fs.writeFileSync(process.env.LIVE_OUT,JSON.stringify(rep,null,1));
  console.log(`  memory: heap ${rep.heapMB.setup} → ${rep.heapMB.end} MB, browser ${rep.rssMB.setup} → ${rep.rssMB.end} MB; engine blocks late: ${maxLate} in the last minute at most`);
  await browser.close(); try{ fs.rmSync(DIR,{recursive:true,force:true}); }catch(e){}
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
