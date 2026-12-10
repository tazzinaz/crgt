// v52: copy and paste automation points in the gesture editor. ⌘C copies the selected points of a lane as a stretch
// of time; a tap on empty space sets the insert marker; ⌘V puts the stretch there, replacing what the lane had in it;
// drags copied whole stay drags; CONTROL points pasted into another control keep their place on its travel; ⌘D puts a
// copy right after without touching the clipboard; COPY and PASTE buttons do the same.
// node t_paste52.js [url]
const { chromium } = require(process.env.PW||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright');
const URL=process.argv[2]||'http://localhost:8765/preview.html';
(async()=>{
  let pass=0, fail=0; const ok=(c,t)=>{ c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+t); };
  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:{width:1180,height:1500}}); const errs=[];
  const page=await ctx.newPage(); page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{ if(m.type()==='error'&&!/ERR_TUNNEL|fonts|favicon|404|net::/.test(m.text())) errs.push(m.text()); });
  const W=ms=>page.waitForTimeout(ms), ev=(f,a)=>page.evaluate(f,a), M=()=>ev(()=>__ws.auto.m());
  await page.goto(URL); await W(1500);
  await ev(()=>{ const w=document.querySelector('#fw-gest'); if(w.hidden) document.querySelector('#gest-btn').click(); });
  // a take: a drag across the first part of the waveform, then a knob turned; then some silence
  const wave=await page.locator('#wave').boundingBox();
  await page.click('#g-rec'); await W(200);
  await page.mouse.move(wave.x+wave.width*0.15,wave.y+wave.height*0.5); await page.mouse.down();
  for(let k=0;k<=30;k++){ await page.mouse.move(wave.x+wave.width*(0.15+0.5*k/30),wave.y+wave.height*0.5); await W(22); } await page.mouse.up(); await W(100);
  const kb=await ev(()=>{ const k=document.querySelector('#k-panRnd'); k.scrollIntoView({block:'center'}); const r=k.querySelector('svg').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; });
  await page.mouse.move(kb.x,kb.y); await page.mouse.down(); for(let k=1;k<=16;k++){ await page.mouse.move(kb.x,kb.y-k*5); await W(25); } await page.mouse.up(); await W(1600);
  await page.click('#g-rec'); await W(400);
  await ev(()=>{ if(document.querySelector('#fw-ed').hidden) document.querySelector('#g-edit').click(); }); await W(400);
  const fresh=async()=>{ await ev(()=>{ document.querySelector('#fw-ed').scrollIntoView({block:'center'}); }); await W(100); return {box:await page.locator('#ed-box').boundingBox(),m:await M()}; };
  await ev(()=>__ws.auto.set({zoom:1,v0:0,vw:{notes:null,pos:null,ctl:null},key:'panRnd',grid:'off'})); await W(150);
  let {box,m}=await fresh(); const g=()=>m.g, X=t=>m.g.x0+(t/m.S)*m.g.w;
  const mdrag=async(a,b)=>{ await page.mouse.move(box.x+a[0],box.y+a[1]); await page.mouse.down(); for(let k=1;k<=8;k++){ await page.mouse.move(box.x+a[0]+(b[0]-a[0])*k/8,box.y+a[1]+(b[1]-a[1])*k/8); await W(16); } await page.mouse.up(); await W(200); };
  const tap=async(x,y)=>{ await page.mouse.click(box.x+x,box.y+y); await W(380); };
  const ctl=m=>(m.ctl.find(c=>c.k==='panRnd')||{pts:[]}).pts, posPts=m=>m.pos.flatMap(p=>p.pts);
  const c0=ctl(m); ok(c0.length>=6 && posPts(m).length>10,`the take has a drag (${posPts(m).length} points) and PAN RND automation (${c0.length} points)`);
  const tEnd=Math.max(...c0.map(p=>p.t)), free=tEnd+(m.S-tEnd)*0.3;   // empty time after the knob
  ok(m.S-tEnd>300,`there is room after it (${Math.round(m.S-tEnd)} ms)`);

  // ---------- 1. CONTROL: copy, tap a place, paste ----------
  await mdrag([c0[0].x-2,g().yC+3],[c0[c0.length-1].x+2,g().yC+g().PAR-3]);
  m=await M(); const sel0=ctl(m).filter(p=>p.sel); const a0=Math.min(...sel0.map(p=>p.t));
  await page.keyboard.press('ControlOrMeta+c'); await W(150);
  const clip=await ev(()=>{ const c=__ws.ed.ED.aclip; return c?{lane:c.lane,n:c.pts.length,span:c.span}:null; });
  ok(clip && clip.lane==='ctl' && clip.n===sel0.length,`⌘C copies the ${sel0.length} selected control points (${clip&&Math.round(clip.span)} ms of them)`);
  await tap(X(free),g().yC+g().PAR*0.9);
  const cur=await ev(()=>__ws.ed.ED.cur); ok(Math.abs(cur-free)<m.S/m.g.w*2,`a tap on empty space in CONTROL sets the insert marker (${Math.round(cur)} ms)`);
  await page.keyboard.press('ControlOrMeta+v'); await W(250);
  m=await M(); let all=ctl(m), pasted=all.filter(p=>p.sel).sort((a,b)=>a.t-b.t), orig=sel0.slice().sort((a,b)=>a.t-b.t);
  const sameShape=pasted.length===orig.length && pasted.every((p,i)=>Math.abs((p.t-cur)-(orig[i].t-a0))<0.6 && Math.abs(p.v-orig[i].v)<1e-9);
  ok(sameShape,`⌘V puts them at the marker, same values, same spacing (${pasted.length} points from ${Math.round(pasted[0]&&pasted[0].t)} ms)`);
  ok(all.length===c0.length+orig.length,`the originals stay (${all.length} points in all)`);
  // pasting again on top replaces rather than doubles
  await ev(t=>{ __ws.ed.ED.cur=t; },cur); await page.keyboard.press('ControlOrMeta+v'); await W(250);
  m=await M(); ok(ctl(m).length===c0.length+orig.length,`pasting again on the same place replaces what is there (${ctl(m).length} points, not ${c0.length+2*orig.length})`);
  await page.click('#ed-undo'); await W(200); await page.click('#ed-undo'); await W(200);
  m=await M(); ok(ctl(m).length===c0.length,'UNDO takes each paste back');

  // ---------- 2. into another control: the same place on its travel ----------
  await ev(()=>__ws.auto.set({key:'rate'})); await W(150);
  await ev(t=>{ __ws.ed.ED.cur=t; },free); await page.keyboard.press('ControlOrMeta+v'); await W(250);
  m=await M(); const rp=(m.ctl.find(c=>c.k==='rate')||{pts:[]}).pts.filter(p=>p.sel).sort((a,b)=>a.t-b.t);
  ok(rp.length===orig.length && rp.every((p,i)=>Math.abs(p.u-orig[i].u)<0.002),`pasted into RATE they keep their place on its travel (${rp.map(p=>p.u.toFixed(2)).slice(0,4).join(' ')} …)`);
  await page.click('#ed-undo'); await W(200); await ev(()=>__ws.auto.set({key:'panRnd'})); await W(150);

  // ---------- 3. POSITION: part of a drag, as points; a whole drag, as a drag ----------
  ({box,m}=await fresh()); let pp=posPts(m);
  await mdrag([pp[3].x-2,g().yP+2],[pp[10].x+2,g().yP+g().POS-2]);
  m=await M(); const ps=posPts(m).filter(p=>p.sel).sort((a,b)=>a.t-b.t);
  await page.keyboard.press('ControlOrMeta+c'); await W(120);
  await tap(X(free),g().yP+g().POS*0.95); await page.keyboard.press('ControlOrMeta+v'); await W(250);
  m=await M(); const pj=posPts(m).filter(p=>p.sel).sort((a,b)=>a.t-b.t);
  ok(pj.length===ps.length && pj.every((p,i)=>Math.abs(p.v-ps[i].v)<1e-9) && pj[0].t>=free-1,`part of a drag pastes as ${pj.length} position points with the same values`);
  const drags0=m.pos.filter(p=>p.touch).length, touch0=await ev(()=>__ws.inst[0].G.layers[0].src.ev.filter(e=>e.k==='touch').length);
  await page.click('#ed-undo'); await W(200);
  ({box,m}=await fresh());
  await tap(X(m.S*0.98),g().yP+g().POS*0.97); await page.keyboard.press('ControlOrMeta+a'); await W(120);   // every point in POSITION
  await page.keyboard.press('ControlOrMeta+c'); await W(120);
  await tap(X(free),g().yP+g().POS*0.97); await page.keyboard.press('ControlOrMeta+v'); await W(250);
  m=await M(); const touch1=await ev(()=>__ws.inst[0].G.layers[0].src.ev.filter(e=>e.k==='touch').length);
  ok(m.pos.filter(p=>p.touch).length===drags0+1 && touch1===touch0+2,`a whole drag pastes as a drag (${m.pos.filter(p=>p.touch).length} drags, ${touch1} finger events)`);
  await page.click('#ed-undo'); await W(200);

  // ---------- 4. ⌘D: a copy right after, the clipboard kept ----------
  ({box,m}=await fresh()); const cc=ctl(m), half=cc.slice(0,Math.ceil(cc.length/2));
  await mdrag([half[0].x-2,g().yC+3],[half[half.length-1].x+2,g().yC+g().PAR-3]);
  m=await M(); const nd=ctl(m).filter(p=>p.sel).length, before=await ev(()=>__ws.ed.ED.aclip&&__ws.ed.ED.aclip.lane);
  await page.keyboard.press('ControlOrMeta+d'); await W(250);
  m=await M(); const after=await ev(()=>__ws.ed.ED.aclip&&__ws.ed.ED.aclip.lane);
  ok(nd>=2 && ctl(m).filter(p=>p.sel).length===nd && Math.min(...ctl(m).filter(p=>p.sel).map(p=>p.t))>Math.max(...half.map(p=>p.t))-1 && before===after,`⌘D puts the ${nd} points right after them (the clipboard still holds the ${after==='pos'?'position':'control'} points)`);
  await page.click('#ed-undo'); await W(200);

  // ---------- 5. the COPY and PASTE buttons ----------
  ({box,m}=await fresh()); const c5=ctl(m);
  await mdrag([c5[0].x-2,g().yC+3],[c5[2].x+2,g().yC+g().PAR-3]);
  const btn=await ev(()=>{ const b=t=>document.querySelector(`#ed-tools [data-t="${t}"], [data-t="${t}"]`); return {copy:!b('copy').disabled,paste:!b('paste').disabled}; });
  ok(btn.copy && btn.paste,'with points selected COPY is there, and PASTE (something copied)');
  await ev(()=>document.querySelector('[data-t="copy"]').click()); await W(120);
  await tap(X(free),g().yC+g().PAR*0.9); await ev(()=>document.querySelector('[data-t="paste"]').click()); await W(250);
  m=await M(); ok(ctl(m).filter(p=>p.sel).length===3 && ctl(m).length===c5.length+3,'COPY and PASTE do the same as ⌘C and ⌘V');

  // ---------- 6. notes still copy and paste as notes, after points were copied ----------
  const n0=await ev(()=>__ws.ed.put([{n:60,t:100,len:120},{n:64,t:300,len:120}]));
  await ev(()=>{ const ED=__ws.ed.ED; ED.sel=null; ED.more=new Set(); }); await ev(()=>__ws.ed.selRows([60,64])); await page.keyboard.press('ControlOrMeta+c'); await W(120);
  const lc=await ev(()=>__ws.ed.ED.lastClip); await ev(t=>{ __ws.ed.ED.cur=t; },free); await page.keyboard.press('ControlOrMeta+v'); await W(250);
  const n1=await ev(()=>__ws.inst[0].G.layers[0].src.ev.filter(e=>e.k==='on').length);
  ok(lc==='notes' && n1===n0+2,`after points, copied notes paste as notes (${n0} → ${n1} notes)`);
  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
