// v50: the loops and the CLICK stay together. A loop plays on the page's clock and the CLICK (and LFOs on CLOCK MAIN)
// on the engine's, counted in audio frames: they must not part when the audio stops for a moment (an interruption,
// the page frozen in the background), when the page is busy, or when the engine is rebuilt (LATENCY).
// Heard at the output: a loop of one noise burst on BPM SYNC 120 with CLICK on; the time from each burst back to the
// last click, and to the last bar's click, must stay what it was.
// node t_clock50.js [url]
const { chromium } = require(process.env.PW||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright');
const fs=require('fs'), os=require('os'), path=require('path');
const URL=process.argv[2]||'http://localhost:8765/preview.html';
const DIR=fs.mkdtempSync(path.join(os.tmpdir(),'crgt-clock-'));
function burst(file){ const sr=48000, n=Math.round(sr*0.6), d=Buffer.alloc(n*2), h=Buffer.alloc(44); let s=12345;
  for(let i=0;i<n;i++){ const t=i/sr; let v=0; if(t>=0.02 && t<0.03){ s=(s*1103515245+12345)>>>0; v=((s>>>16)/32768-1)*0.9*Math.exp(-(t-0.02)/0.003); } d.writeInt16LE(Math.round(v*32767),i*2); }
  h.write('RIFF',0); h.writeUInt32LE(36+d.length,4); h.write('WAVE',8); h.write('fmt ',12); h.writeUInt32LE(16,16); h.writeUInt16LE(1,20); h.writeUInt16LE(1,22);
  h.writeUInt32LE(sr,24); h.writeUInt32LE(sr*2,28); h.writeUInt16LE(2,32); h.writeUInt16LE(16,34); h.write('data',36); h.writeUInt32LE(d.length,40);
  fs.writeFileSync(file,Buffer.concat([h,d])); }
(async()=>{
  let pass=0, fail=0; const ok=(c,t)=>{ c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+t); };
  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:{width:1180,height:1500}}); const errs=[];
  await ctx.addInitScript({path:path.join(__dirname,'probe.js')});
  const page=await ctx.newPage(); page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{ if(m.type()==='error'&&!/ERR_TUNNEL|fonts|favicon|404|net::/.test(m.text())) errs.push(m.text()); });
  const W=ms=>page.waitForTimeout(ms), ev=(f,a)=>page.evaluate(f,a);
  await page.goto(URL); await W(1500);
  const file=path.join(DIR,'burst.wav'); burst(file);
  await page.setInputFiles('#file',file);
  await page.waitForFunction(()=>{ const J=__ws.inst[0]; return J.sample && J.sampleName==='burst.wav'; },null,{timeout:30000});
  await ev(()=>{ [...document.querySelectorAll('#seg-eng button')].find(b=>/SAMPLER/.test(b.textContent)).click(); const w=document.querySelector('#fw-gest'); if(w.hidden) document.querySelector('#gest-btn').click(); });
  await ev(()=>{ const M=__ws.live.M; M.bpm=120; M.bars=1; M.sig='4/4'; document.querySelector('#bpm-sync').click(); });
  await W(300);
  await ev(()=>{ if(!__ws.live.M.click) document.querySelector('#click').click(); });
  // a take with one burst on the second half of a beat
  await page.click('#g-rec'); await W(900); await page.keyboard.down('a'); await W(60); await page.keyboard.up('a'); await W(2600); await page.click('#g-rec'); await W(500);
  const st=await ev(()=>({M:{len:__ws.live.M.len,on:__ws.live.M.on,click:__ws.live.M.click,sync:__ws.live.M.sync},g:__ws.live.gs()[0]}));
  ok(st.M.len===2000 && st.M.click && st.g.play && st.g.layers>0,'a one-bar loop plays at 120 BPM with CLICK on: '+JSON.stringify(st));

  // the burst's time back to the last click and to the last bar, for the onsets heard in [from, to] (page ms)
  const offsets=async(from,to)=>ev(([from,to])=>{
    const P=__probe, L=P.log; let f0=null, f1=null, k=null;
    for(const e of L){ if(e.at>=from && f0===null){ f0=e.f; k=e.ctx; } if(e.at<=to && e.ctx===k) f1=e.f; }
    if(f0===null) return {n:0};
    const on=P.ons.filter(o=>o.ctx===k && o.f>=f0 && o.f<=f1), sr=P.sr, cl=on.filter(o=>o.zc<24), bu=on.filter(o=>o.zc>=24);
    const acc=cl.filter(o=>o.pk>0.26), d=[], db=[];
    for(const b of bu){ const c=cl.filter(o=>o.f<b.f).pop(), a=acc.filter(o=>o.f<b.f).pop(); if(c && b.f-c.f<0.6*sr) d.push((b.f-c.f)/sr*1000); if(a && b.f-a.f<2.1*sr) db.push((b.f-a.f)/sr*1000); }
    return {n:bu.length,clicks:cl.length,acc:acc.length,d,db};
  },[from,to]);
  const now=()=>ev(()=>performance.now());
  const med=a=>{ const s=[...a].sort((x,y)=>x-y); return s.length?s[s.length>>1]:NaN; }, spread=a=>a.length?Math.max(...a)-Math.min(...a):NaN;
  // (the page's timers here wobble by up to ~20 ms now and then: the checks look for jumps and drift beyond that)
  const p90=a=>{ if(!a.length) return NaN; const m=med(a), d=a.map(x=>Math.abs(x-m)).sort((x,y)=>x-y); return d[Math.min(d.length-1,Math.floor(d.length*0.9))]; };
  // each note reaches the engine at the start of a block of sound: it wobbles by up to a block (about baseLatency)
  const blk=async()=>ev(()=>1000*((__ws.live.ctx&&__ws.live.ctx.baseLatency)||0.01));
  let t0=await now(); await W(12000); let t1=await now();
  const base=await offsets(t0+3000,t1);
  const b0=med(base.d), bb=med(base.db); console.log('   (at rest, each burst: '+base.d.map(x=>x.toFixed(1)).join(' ')+'; corrections '+(await ev(()=>__ws.live.cpu.mfix))+')');
  ok(base.n>=4 && base.clicks>=16 && base.acc>=4 && p90(base.d)<2*(await blk())+12,`at rest the bursts fall ${b0.toFixed(1)} ms after a click (${bb.toFixed(1)} ms after the bar), spread ${spread(base.d).toFixed(1)} ms over ${base.n} loops (${base.clicks} clicks, ${base.acc} on the bar)`);
  // the loops' notes reach the engine when the page sends them, a block of sound at a time: with a longer LATENCY
  // the blocks are longer and the notes wobble by up to one (tol)
  const after=async(what,fn,wait,tol)=>{
    await fn(); const a=await now(); await W(wait||9000); const b=await now();
    const r=await offsets(a+3000,b), m=med(r.d), mb=med(r.db), sp=spread(r.d), bl=await blk(), tl=12+2*bl;
    const fx=await ev(()=>({n:__ws.live.cpu.mfix,last:+(__ws.live.cpu.mlast||0).toFixed(1),bl:+(1000*(__ws.live.ctx.baseLatency||0)).toFixed(1),ol:+(1000*(__ws.live.ctx.outputLatency||0)).toFixed(1)})); console.log('   (clock corrections '+JSON.stringify(fx)+', each burst: '+r.d.map(x=>x.toFixed(1)).join(' ')+')');
    ok(r.n>=2 && Math.abs(m-b0)<tl && Math.abs(mb-bb)<tl && sp<2*bl+24,`${what}: the bursts fall ${isNaN(m)?'?':m.toFixed(1)} ms after a click (${isNaN(mb)?'?':mb.toFixed(1)} after the bar; was ${b0.toFixed(1)} / ${bb.toFixed(1)}; within ${tl.toFixed(0)} ms with blocks of ${bl.toFixed(0)} ms), spread ${isNaN(sp)?'?':sp.toFixed(1)} ms, ${r.n} loops`);
  };
  // the audio stops for 5 s while the loop goes on: what the loop played meanwhile must not all sound at once when it
  // comes back (and nothing may be left sounding)
  let back=0;
  await after('the audio stopped for 5 s (an interruption) and came back',async()=>{ back=await ev(async()=>{ const c=__ws.live.ctx, port=__ws.live.node.port, pm=port.postMessage, cnt={on:0,off:0,other:0};
    port.postMessage=function(m,t){ if(c.state!=='running'){ if(m&&m.type==='on') cnt.on++; else if(m&&m.type==='off') cnt.off++; else cnt.other++; } return pm.call(this,m,t); };
    await c.suspend(); await new Promise(r=>setTimeout(r,5000)); __ws.__sentOff=Object.assign({},cnt); await c.resume(); await new Promise(r=>setTimeout(r,500)); port.postMessage=pm; return performance.now(); }); });
  const sent=await ev(()=>__ws.__sentOff);
  ok(sent && sent.on===0,`while the sound is stopped the loop sends the engine no notes to pile up (${JSON.stringify(sent)})`);
  const quiet=await ev(()=>{ const r=__ws.live.gs()[0]; return r; });
  const cdp=await ctx.newCDPSession(page);
  await after('the page frozen for 2 s (in the background) and back',async()=>{ await cdp.send('Page.setWebLifecycleState',{state:'frozen'}); await new Promise(r=>setTimeout(r,2000)); await cdp.send('Page.setWebLifecycleState',{state:'active'}); });
  await after('the page busy for 0.7 s',async()=>{ await ev(()=>{ const e=performance.now()+700; while(performance.now()<e){} }); });
  const lat=async l=>{ await ev(()=>{ document.querySelector('#cpu').click(); }); await W(200); await ev(l=>{ document.querySelector(`#seg-lat button[data-lat="${l}"]`).click(); },l); await W(400); await ev(()=>{ document.querySelector('#cpu').click(); }); };
  await after('LATENCY MEDIUM (the engine rebuilt)',()=>lat('mid'),9000);
  await after('LATENCY SAFE (rebuilt again)',()=>lat('safe'),9000);
  await after('LATENCY back to LOW',()=>lat('low'),9000);
  // a long run: the two clocks must not drift apart
  t0=await now(); await W(30000); t1=await now();
  const lr=await offsets(t0,t1); console.log('   (30 s: each burst: '+lr.d.map(x=>x.toFixed(1)).join(' ')+'; corrections '+JSON.stringify(await ev(()=>[__ws.live.cpu.mfix,__ws.live.cpu.mlast]))+')');
  // no drift: the first loops and the last ones of the 30 s sit where they did (this machine's audio clock runs about
  // 100 ppm off its system clock: 0.2 ms a loop, 180 ms in half an hour without the correction)
  const bl=await blk(), d1=med(lr.d.slice(0,5)), d2=med(lr.d.slice(-5)), q90=p90(lr.d);
  ok(lr.n>=10 && Math.abs(d2-d1)<10 && Math.abs(med(lr.d)-b0)<12+2*bl && q90<2*bl+12,`over 30 s more the bursts stay ${med(lr.d).toFixed(1)} ms after a click: first loops ${d1.toFixed(1)}, last ${d2.toFixed(1)}; 9 in 10 within ${q90.toFixed(1)} ms of that (${lr.n} loops, blocks of ${bl.toFixed(0)} ms)`);
  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
  await browser.close(); try{ fs.rmSync(DIR,{recursive:true,force:true}); }catch(e){}
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
