// v49: COPY PLAYER pastes into another session, after a reload and in another window (the copy is kept in storage
// with its sample); a finger on the waveform replayed by a loop sounds only if it did when recorded, and a touch left
// on by a clip that stops does not go on sounding.
// node t_clip49.js [url]
const { chromium } = require(process.env.PW||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright');
const fs=require('fs'), os=require('os'), path=require('path');
const URL=process.argv[2]||'http://localhost:8765/preview.html';
const DIR=fs.mkdtempSync(path.join(os.tmpdir(),'crgt-clip-'));
function wav(file,secs){ const sr=44100, n=sr*secs, d=Buffer.alloc(n*2), h=Buffer.alloc(44);
  for(let i=0;i<n;i++){ const t=i/sr; d.writeInt16LE(Math.round(Math.sin(2*Math.PI*(180+60*Math.floor(t*4))*t)*0.5*32767),i*2); }
  h.write('RIFF',0); h.writeUInt32LE(36+d.length,4); h.write('WAVE',8); h.write('fmt ',12); h.writeUInt32LE(16,16); h.writeUInt16LE(1,20); h.writeUInt16LE(1,22);
  h.writeUInt32LE(sr,24); h.writeUInt32LE(sr*2,28); h.writeUInt16LE(2,32); h.writeUInt16LE(16,34); h.write('data',36); h.writeUInt32LE(d.length,40);
  fs.writeFileSync(file,Buffer.concat([h,d])); }
(async()=>{
  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--autoplay-policy=no-user-gesture-required']});
  let pass=0, fail=0; const ok=(c,t)=>{ c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+t); };
  const ctx=await browser.newContext({viewport:{width:1180,height:1500}}); const errs=[];
  const hook=p=>{ p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error'&&!/ERR_TUNNEL|fonts|favicon|404|net::/.test(m.text())) errs.push(m.text()); }); };
  let page=await ctx.newPage(); hook(page);
  const W=ms=>page.waitForTimeout(ms), ev=(f,a)=>page.evaluate(f,a);
  const st=i=>ev(i=>{ const J=__ws.inst[i]; return {name:J.sample&&J.sample.name,vol:J.P.master,eng:J.P.eng,L:J.G.layers.map(L=>({cl:L.cl,n:L.src?L.src.ev.length:0,sync:L.sync}))}; },i);
  await page.goto(URL); await W(1500);
  await ev(()=>{ const w=document.querySelector('#fw-gest'); if(w.hidden) document.querySelector('#gest-btn').click(); });

  // ---------- 1. a player copied, pasted after a reload, in another window, into a new session ----------
  const file=path.join(DIR,'steps.wav'); wav(file,3);
  await page.setInputFiles('#file',file);
  await page.waitForFunction(()=>{ const S=__ws.inst[0].sample; return S && S.name==='steps.wav'; },null,{timeout:60000});
  await ev(()=>{ const J=__ws.inst[0]; J.P.master=0.41; J.P.eng='gr'; });
  await page.click('#g-rec'); await W(120); await page.keyboard.down('a'); await W(300); await page.keyboard.up('a'); await W(500); await page.click('#g-rec'); await W(300);
  const main=await ev(()=>__ws.M.len);
  await page.click('#g-addc'); await W(120); await page.keyboard.down('s'); await W(300); await page.keyboard.up('s'); await W(main-350); await page.click('#g-rec'); await W(300);
  await page.click('#g-play'); await W(150);
  const src=await st(0);
  ok(src.L.length===2 && !src.L[0].cl && src.L[1].cl,`player 1: steps.wav, layer A1 and clip B1 (${JSON.stringify(src.L)})`);
  await page.click('#pl-copy'); await W(1200);
  // a reload: the copy is still there
  await page.reload(); await W(2500);
  ok(await ev(()=>!document.querySelector('#pl-paste').disabled),'after a reload PASTE is ready');
  await page.keyboard.press('3'); await W(300);
  await page.click('#pl-paste');
  await page.waitForFunction(()=>{ const S=__ws.inst[2].sample; return S && S.name==='steps.wav'; },null,{timeout:30000}); await W(300);
  let t=await st(2);
  ok(t.name==='steps.wav' && t.vol===0.41 && t.eng==='gr',`pasted into player 3 after the reload: its sample and its settings (${t.name}, MASTER ${t.vol}, ${t.eng})`);
  ok(JSON.stringify(t.L)===JSON.stringify(src.L),`with its layer and its clip, take for take (${JSON.stringify(t.L)})`);
  const plays=await ev(async()=>{ const J=__ws.inst[2]; document.querySelector('#g-play').click(); await new Promise(r=>setTimeout(r,250)); const on=J.G.play && J.G.layers.every(L=>L.run); document.querySelector('#g-play').click(); return on; });
  ok(plays,'and its loops play');
  // another window
  const p2=await ctx.newPage(); hook(p2); await p2.goto(URL); await p2.waitForTimeout(2500);
  ok(await p2.evaluate(()=>!document.querySelector('#pl-paste').disabled),'another window can paste it too');
  await p2.keyboard.press('4'); await p2.waitForTimeout(300); await p2.click('#pl-paste');
  await p2.waitForFunction(()=>{ const S=__ws.inst[3].sample; return S && S.name==='steps.wav'; },null,{timeout:30000});
  ok(true,'… and does');
  await p2.close();
  // a new session (nothing uses the sample any more), then a reload: the copy keeps its sample
  await ev(async()=>{ await __ws.restoreSession({v:3,inst:[],main:{}},async()=>null); }); await W(2500);
  await ev(async()=>{ if(window.__ws.gcNow) await __ws.gcNow(); }); await W(500);
  await page.reload(); await W(2500);
  await page.keyboard.press('2'); await W(300);
  await page.click('#pl-paste');
  await page.waitForFunction(()=>{ const S=__ws.inst[1].sample; return S && S.name==='steps.wav'; },null,{timeout:30000}).catch(()=>{});
  t=await st(1);
  ok(t.name==='steps.wav' && t.L.length===2,`into a new session, after a reload, with its sample kept for it (${t.name})`);

  // ---------- 2. fingers on the waveform in loops ----------
  // a fresh player with the demo: A1 is empty of notes; touches recorded with a key held, then without
  await page.keyboard.press('5'); await W(300); await page.click('#demo'); await W(400);
  const wave=await page.locator('#wave').boundingBox();
  const drag=async(ms)=>{ await page.mouse.move(wave.x+wave.width*0.3,wave.y+90); await page.mouse.down(); for(let k=0;k<8;k++){ await page.mouse.move(wave.x+wave.width*(0.3+k*0.05),wave.y+90); await W(ms/8); } await page.mouse.up(); };
  // B1: a drag while a key sounds (the drag is silent: the key note plays from it)
  await page.click('#g-addc'); await W(120);
  await page.keyboard.down('d'); await W(150); await drag(500); await W(100); await page.keyboard.up('d'); await W(400);
  await page.click('#g-rec'); await W(300);
  let s5=await ev(()=>{ const G=__ws.inst[4].G; return G.layers.map(L=>({cl:L.cl,t:L.src.ev.filter(e=>e.k==='touch').map(e=>e.on?(e.snd?'on+':'on-'):'off')})); });
  ok(s5.length===1 && s5[0].t[0]==='on-',`a drag made while a key sounds is kept as silent (${JSON.stringify(s5[0].t)})`);
  // its notes removed (a clip of positions only), it loops: the waveform must not sound in the gaps
  await ev(()=>{ const G=__ws.inst[4].G, L=G.layers[0]; L.src=Object.assign({},L.src,{ev:L.src.ev.filter(e=>e.k!=='on'&&e.k!=='off')}); __ws.gest.refit(4,0); });
  await W(900);   // the note that was sounding fades
  const quiet=await ev(async()=>{ const J=__ws.inst[4]; let td=false, pk=0, touch=false; for(let k=0;k<60;k++){ await new Promise(r=>setTimeout(r,40)); if(J.td) td=true; if(J.G.touchOn) touch=true; if(J.st) pk=Math.max(pk,J.st.pkL||0,J.st.pkR||0); } return {td,pk,touch}; });
  ok(quiet.touch && !quiet.td && quiet.pk<0.01,`replayed with no key held, it moves the position but does not sound (${JSON.stringify(quiet)})`);
  await page.click('#g-play'); await W(200);
  // B2: a drag with no key held (it sounds while recorded) sounds when replayed
  await page.click('#g-addc'); await W(120);
  await drag(500); await W(300);
  await page.click('#g-rec'); await W(300);
  s5=await ev(()=>__ws.inst[4].G.layers.map(L=>L.src.ev.filter(e=>e.k==='touch').map(e=>e.on?(e.snd?'on+':'on-'):'off')));
  ok(s5[1] && s5[1][0]==='on+',`a drag that sounded while recorded is kept as sounding (${JSON.stringify(s5[1])})`);
  const loud=await ev(async()=>{ const J=__ws.inst[4]; let td=false; for(let k=0;k<60;k++){ await new Promise(r=>setTimeout(r,40)); if(J.td) td=true; } return td; });
  ok(loud,'and sounds when the clip replays it');
  const kept=await ev(()=>__ws.gest.snapshot('').inst[4].G.layers.map(l=>l.src.ev.filter(e=>e.k==='touch'&&e.on).map(e=>e.snd)));
  ok(JSON.stringify(kept)==='[[false],[true]]',`a session keeps whether each touch sounded (${JSON.stringify(kept)})`);
  // switch from B2 while its touch is on to B1's positions: B2's touch must not go on sounding
  await page.selectOption('#g-lq','now'); await W(50);
  const sw=await ev(async()=>{ const J=__ws.inst[4], G=J.G, chips=[...document.querySelectorAll('#g-clips .gc.cl')];
    for(let k=0;k<80 && !J.G.touchOn;k++) await new Promise(r=>setTimeout(r,10));
    const before=J.G.touchOn;
    // B1 has no touch at all now: its touch events removed, positions only
    const B1=G.layers[0]; B1.src=Object.assign({},B1.src,{ev:B1.src.ev.filter(e=>e.k!=='touch')}); __ws.gest.refit(4,0);
    chips[0].click(); await new Promise(r=>setTimeout(r,30)); chips[0].click(); await new Promise(r=>setTimeout(r,300));
    return {before,act:G.act===G.layers[0].id,touch:J.G.touchOn,td:J.td}; });
  ok(sw.before && sw.act && !sw.touch && !sw.td,`a clip taking over the position ends the touch the other one left on (${JSON.stringify(sw)})`);
  await page.click('#g-play'); await W(150);
  // a take from before v49 (no word on sound): its touches only move the position
  const old=await ev(async()=>{ const J=__ws.inst[4], G=J.G, L=G.layers[1]; L.src=Object.assign({},L.src,{ev:L.src.ev.map(e=>{ const c=Object.assign({},e); delete c.snd; return c; })}); __ws.gest.refit(4,1);
    document.querySelector('#g-play').click(); let td=false; for(let k=0;k<50;k++){ await new Promise(r=>setTimeout(r,40)); if(J.td) td=true; } document.querySelector('#g-play').click(); return td; });
  ok(!old,'a touch in an older take only moves the position');
  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
  await browser.close(); try{ fs.rmSync(DIR,{recursive:true,force:true}); }catch(e){}
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
