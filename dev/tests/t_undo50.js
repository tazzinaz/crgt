// v50: UNDO does not keep every sample in memory. Ten different 70-second files loaded one after another into the same
// player (as in a set) leave the page holding about UNDO_KEEP of the earlier ones, not all of them; UNDO still goes
// all the way back, reading the let-go ones from their files; loading a file UNDO still holds shares it.
// node t_undo50.js [url]
const { chromium } = require(process.env.PW||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright');
const fs=require('fs'), os=require('os'), path=require('path');
const URL=process.argv[2]||'http://localhost:8765/preview.html';
const DIR=fs.mkdtempSync(path.join(os.tmpdir(),'crgt-undo-'));
function wav(file,secs,f0){ const sr=44100, n=Math.round(sr*secs), d=Buffer.alloc(n*4), h=Buffer.alloc(44);
  for(let i=0;i<n;i++){ const t=i/sr, v=0.3*Math.sin(2*Math.PI*f0*t*(1+0.1*Math.sin(t)))+0.1*Math.sin(2*Math.PI*f0*3.1*t), q=Math.round(v*32767); d.writeInt16LE(q,i*4); d.writeInt16LE(-q,i*4+2); }
  h.write('RIFF',0); h.writeUInt32LE(36+d.length,4); h.write('WAVE',8); h.write('fmt ',12); h.writeUInt32LE(16,16); h.writeUInt16LE(1,20); h.writeUInt16LE(2,22);
  h.writeUInt32LE(sr,24); h.writeUInt32LE(sr*4,28); h.writeUInt16LE(4,32); h.writeUInt16LE(16,34); h.write('data',36); h.writeUInt32LE(d.length,40);
  fs.writeFileSync(file,Buffer.concat([h,d])); }
(async()=>{
  let pass=0, fail=0; const ok=(c,t)=>{ c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+t); };
  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--autoplay-policy=no-user-gesture-required','--enable-precise-memory-info']});
  const ctx=await browser.newContext({viewport:{width:1180,height:1500}}); const errs=[];
  await ctx.addInitScript({path:path.join(__dirname,'probe.js')});
  const page=await ctx.newPage(); page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{ if(m.type()==='error'&&!/ERR_TUNNEL|fonts|favicon|404|net::/.test(m.text())) errs.push(m.text()); });
  const W=ms=>page.waitForTimeout(ms), ev=(f,a)=>page.evaluate(f,a), cdp=await ctx.newCDPSession(page);
  const heap=async()=>{ await cdp.send('HeapProfiler.collectGarbage'); await W(200); await cdp.send('HeapProfiler.collectGarbage'); return ev(()=>performance.memory.usedJSHeapSize/1048576); };
  await page.goto(URL); await W(1500);
  const load=async f=>{ await ev(()=>{ document.querySelector('#msg').textContent=''; }); await page.setInputFiles('#file',path.join(DIR,f));
    return page.waitForFunction(n=>{ const J=__ws.inst[0]; return J.sampleName===n && /Loaded/.test(document.querySelector('#msg').textContent); },f,{timeout:60000}).then(()=>true).catch(()=>false); };
  const names=[]; for(let k=0;k<10;k++){ const f=`part ${k+1}.wav`; wav(path.join(DIR,f),70,110*(k+1)); names.push(f); }
  const h0=await heap();
  await load(names[0]); const one=(await heap())-h0;
  let loaded=1; for(let k=1;k<10;k++) if(await load(names[k])) loaded++;
  const h1=await heap(), held=h1-h0;
  ok(loaded===10,'ten 70-second files loaded one after another into player 1');
  ok(held<one*7.5,`the page holds ${held.toFixed(0)} MB for them (one file: ${one.toFixed(0)} MB; all ten would be ${(one*10).toFixed(0)} MB)`);
  // UNDO all the way back: the let-go ones are read again from their files
  const back=[];
  for(let k=9;k>=1;k--){
    await ev(()=>{ document.querySelector('#msg').textContent=''; document.querySelector('#undo').click(); });
    const r=await page.waitForFunction(n=>{ const J=__ws.inst[0]; return J.sampleName===n && J.sample ? J.sample.len : null; },names[k-1],{timeout:30000}).then(h=>h.jsonValue()).catch(()=>null);
    back.push(r?'ok':'no');
  }
  ok(back.every(x=>x==='ok'),`UNDO goes back through all ten (${back.join(' ')})`);
  const st=await ev(()=>{ const J=__ws.inst[0]; return {name:J.sampleName,len:J.sample&&J.sample.len}; });
  ok(st.name===names[0] && st.len===70*44100,'and ends on the first file, whole: '+JSON.stringify(st));
  const m=await ev(()=>__probe.mark()); await page.keyboard.down('a'); await W(400); await page.keyboard.up('a'); await W(200);
  const sc=await ev(m=>__probe.since(m),m);
  ok(sc.pk>0.02,`it plays (peak ${sc.pk.toFixed(3)})`);
  // REDO forward again
  for(let k=1;k<10;k++){ await ev(()=>document.querySelector('#redo').click()); await page.waitForFunction(n=>__ws.inst[0].sampleName===n && !!__ws.inst[0].sample,names[k],{timeout:30000}).catch(()=>{}); }
  const st2=await ev(()=>__ws.inst[0].sampleName);
  ok(st2===names[9],'REDO comes forward to the last one: '+st2);
  const h2=await heap();
  ok(h2-h0<one*8,`after going back and forth the page holds ${(h2-h0).toFixed(0)} MB`);
  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
  await browser.close(); try{ fs.rmSync(DIR,{recursive:true,force:true}); }catch(e){}
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
