// v50: automation points edited together, after Live. In the gesture editor's POSITION and CONTROL lanes: a box on
// empty space selects the points in it, ⇧-click adds or drops one, ⌘A takes the lane; dragging one moves them all by
// the same time and value; ⌫ removes them all (a drag on the waveform left with no points goes whole). DRAW replaces
// whatever it passes over, the points of drags recorded on the waveform included.
// node t_auto51.js [url]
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

  // ---------- a take: a slow drag across the waveform, then a knob turned ----------
  const wave=await page.locator('#wave').boundingBox();
  await page.click('#g-rec'); await W(200);
  await page.mouse.move(wave.x+wave.width*0.15,wave.y+wave.height*0.5); await page.mouse.down();
  for(let k=0;k<=60;k++){ await page.mouse.move(wave.x+wave.width*(0.15+0.7*k/60),wave.y+wave.height*0.5); await W(22); }
  await page.mouse.up(); await W(150);
  const kb=await ev(()=>{ const k=[...document.querySelectorAll('#rack .knob')].find(e=>{ const r=e.getBoundingClientRect(); return r.width>0 && r.top>0; }); k.scrollIntoView({block:'center'}); const r=k.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,id:k.id}; });
  await page.mouse.move(kb.x,kb.y); await page.mouse.down(); for(let k=1;k<=25;k++){ await page.mouse.move(kb.x,kb.y-k*4); await W(25); } await page.mouse.up(); await W(200);
  await page.click('#g-rec'); await W(400);
  await ev(()=>{ if(document.querySelector('#fw-ed').hidden) document.querySelector('#g-edit').click(); }); await W(400);
  await ev(()=>{ document.querySelector('#fw-ed').scrollIntoView({block:'center'}); });
  // the editor's own scale: whole take, no lane zoom
  await ev(()=>__ws.auto.set({zoom:1,v0:0,vw:{notes:null,pos:null,ctl:null}})); await W(200);
  let m=await M();
  const drag=m && m.pos.find(p=>p.touch && p.pts.length>20), ck=m && m.ctl.find(c=>c.pts.length>=5);
  ok(!!drag,`a drag on the waveform with ${drag?drag.pts.length:0} points is in POSITION`);
  ok(!!ck,`a knob turned is in CONTROL (${ck?ck.k+', '+ck.pts.length+' points':'none'})`);
  if(!drag || !ck){ console.log(JSON.stringify(m&&{pos:m.pos.map(p=>p.pts.length),ctl:m.ctl.map(c=>[c.k,c.pts.length])})); await browser.close(); process.exit(1); }
  await ev(k=>__ws.auto.set({key:k}),ck.k); await W(100);
  const box=await page.locator('#ed-box').boundingBox();
  const P=(x,y)=>({x:box.x+x,y:box.y+y});
  const mdrag=async(a,b,mods,steps)=>{ for(const k of mods||[]) await page.keyboard.down(k); await page.mouse.move(a.x,a.y); await page.mouse.down(); const n=steps||8; for(let k=1;k<=n;k++){ await page.mouse.move(a.x+(b.x-a.x)*k/n,a.y+(b.y-a.y)*k/n); await W(16); } await page.mouse.up(); for(const k of mods||[]) await page.keyboard.up(k); await W(150); };
  const click=async(p,mods)=>{ for(const k of mods||[]) await page.keyboard.down(k); await page.mouse.click(p.x,p.y); for(const k of mods||[]) await page.keyboard.up(k); await W(380); };
  const allPos=m=>m.pos.flatMap(pg=>pg.pts);
  const g=m.g;

  // ---------- 1. a box in POSITION selects the points in it ----------
  const xa=drag.pts[Math.floor(drag.pts.length*0.35)].x, xb=drag.pts[Math.floor(drag.pts.length*0.6)].x;
  await mdrag(P(xa-2,g.yP+2),P(xb+2,g.yP+g.POS-2));
  m=await M(); let pts=allPos(m), want=pts.filter(p=>p.x>=xa-2 && p.x<=xb+2).length, got=pts.filter(p=>p.sel).length;
  ok(got>4 && got===want && m.n===got,`a box on empty space selects the ${want} points in it (${got} selected)`);

  // ---------- 2. dragging one of them moves them all, by the same time and value ----------
  const before=pts.map(p=>({t:p.t,v:p.v,sel:p.sel})), lead=pts.filter(p=>p.sel)[2];
  await mdrag(P(lead.x,lead.y),P(lead.x+30,lead.y-18),[],10);
  m=await M(); pts=allPos(m);
  const sb=before.filter(p=>p.sel).sort((a,b)=>a.t-b.t), sa=pts.filter(p=>p.sel).sort((a,b)=>a.t-b.t);
  const dts=sa.map((p,i)=>p.t-sb[i].t), dvs=sa.map((p,i)=>p.v-sb[i].v);
  const same=a=>a.length && Math.max(...a)-Math.min(...a)<1e-6;
  const key=p=>p.t.toFixed(3)+'|'+p.v.toFixed(6), ub=new Set(before.filter(p=>!p.sel).map(key)), ua=pts.filter(p=>!p.sel).map(key);
  ok(sa.length===sb.length && same(dts) && same(dvs) && dts[0]>1 && Math.abs(dvs[0])>0.005,`all ${sa.length} move together: ${dts[0].toFixed(1)} ms later, value ${dvs[0]>0?'+':''}${dvs[0].toFixed(3)}, shape kept`);
  ok(ua.length===ub.size && ua.every(k=>ub.has(k)),`the ${ua.length} points not selected stay where they were`);
  ok(m.n===sa.length,'they stay selected');

  // ---------- 3. UNDO brings them back in one step ----------
  await page.click('#ed-undo'); await W(250);
  m=await M(); pts=allPos(m);
  const back=new Set(before.map(key)); ok(pts.length===before.length && pts.every(p=>back.has(key(p))),'UNDO puts them back where they were (one step)');

  // ---------- 4. ⌫ removes them all; the drag keeps its other points ----------
  await mdrag(P(xa-2,g.yP+2),P(xb+2,g.yP+g.POS-2));
  m=await M(); const nSel=m.n, nAll=allPos(m).length;
  await page.keyboard.press('Backspace'); await W(250);
  m=await M(); pts=allPos(m);
  ok(nSel>4 && pts.length===nAll-nSel && m.pos.some(p=>p.touch && p.pts.length===drag.pts.length-nSel),`⌫ removes the ${nSel} selected points; the drag keeps its other ${nAll-nSel}`);
  await page.click('#ed-undo'); await W(250);

  // ---------- 5. ⇧-click adds a point and drops it again ----------
  m=await M(); let p1=allPos(m)[5], p2=allPos(m)[30];
  await click(P(p1.x,p1.y)); await click(P(p2.x,p2.y),['Shift']);
  let n2=(await M()).n; await click(P(p2.x,p2.y),['Shift']); const n1=(await M()).n;
  ok(n2===2 && n1===1,`⇧-click adds a point to the selection (${n2}) and drops it again (${n1})`);

  // ---------- 6. ⌘A takes the whole lane; ⌫ then removes the drag itself ----------
  await click(P(g.x0+g.w*0.98,g.yP+g.POS*0.95)); await page.keyboard.press('ControlOrMeta+a'); await W(200);
  m=await M(); ok(m.focus==='pos' && m.n===allPos(m).length,`⌘A in POSITION selects every point there (${m.n})`);
  await page.keyboard.press('Delete'); await W(250);
  m=await M(); const ev0=await ev(()=>{ const L=__ws.inst[0].G.layers[0]; return L.src.ev.filter(e=>e.k==='touch').length; });
  ok(m.pos.length===0 && ev0===0,'⌫ removes them all, and with no points left the drag goes whole (no stray touch)');
  await page.click('#ed-undo'); await W(250);

  // ---------- 7. CONTROL: a box, a move up, ⌫ ----------
  m=await M(); let cp=m.ctl.find(c=>c.k===ck.k).pts;
  const ca=cp[1].x-2, cb=cp[cp.length-2].x+2;
  await mdrag(P(ca,g.yC+3),P(cb,g.yC+g.PAR-3));
  m=await M(); cp=m.ctl.find(c=>c.k===ck.k).pts; const cs=cp.filter(p=>p.sel), cn=cp.filter(p=>p.x>=ca && p.x<=cb).length;
  ok(cs.length===cn && cs.length>=3,`a box in CONTROL selects its ${cn} points (${cs.length})`);
  const cu0=cs.map(p=>p.u), cl=cs[0];
  await mdrag(P(cl.x,cl.y),P(cl.x,cl.y+10),[],6);
  m=await M(); const cs2=m.ctl.find(c=>c.k===ck.k).pts.filter(p=>p.sel), du=cs2.map((p,i)=>p.u-cu0[i]);
  ok(cs2.length===cs.length && Math.max(...du)<-0.01 && Math.max(...du)-Math.min(...du)<0.02,`dragging one down lowers them all together (${du.map(x=>x.toFixed(3)).join(' ')})`);
  await page.keyboard.press('Backspace'); await W(250);
  m=await M(); ok(m.ctl.find(c=>c.k===ck.k).pts.length===cp.length-cs.length,`⌫ removes the ${cs.length} control points`);
  await page.click('#ed-undo'); await W(200); await page.click('#ed-undo'); await W(200);

  // ---------- 8. DRAW replaces what it passes over: the drag's own points too ----------
  m=await M(); const d0=m.pos.find(p=>p.touch && p.pts.length>20);
  const ta=d0.t0+(d0.t1-d0.t0)*0.3, tb=d0.t0+(d0.t1-d0.t0)*0.6, X=t=>g.x0+(t/m.S)*g.w, yv=g.yP+g.POS*0.2;
  await page.click('#ed-draw'); await W(100);
  await mdrag(P(X(ta),yv),P(X(tb),yv),[],24);
  m=await M(); const dv=m.pos.flatMap(pg=>pg.pts).filter(p=>p.t>ta+60 && p.t<tb-60), vals=[...new Set(dv.map(p=>p.v.toFixed(4)))];
  ok(dv.length>=2 && vals.length===1,`DRAW over a recorded drag leaves only what was drawn there (${dv.length} points, values ${vals.slice(0,5).join(' ')})`);
  const outside=m.pos.flatMap(pg=>pg.pts).filter(p=>p.t<ta-80 || p.t>tb+80).length;
  ok(outside>5,`the drag's points outside the stroke stay (${outside})`);
  // CONTROL with GRID OFF: along the finger
  await ev(()=>{ const s=document.querySelector('#ed-grid'); s.value='off'; s.dispatchEvent(new Event('change',{bubbles:true})); }); await W(150);
  m=await M(); cp=m.ctl.find(c=>c.k===ck.k).pts; const c0=cp[0].t, c1=cp[cp.length-1].t, tc=c0+(c1-c0)*0.25, td=c0+(c1-c0)*0.75, yc=g.yC+g.PAR*0.7;
  await mdrag(P(X(tc),yc),P(X(td),yc),[],20);
  m=await M(); const inC=m.ctl.find(c=>c.k===ck.k).pts.filter(p=>p.t>tc+15 && p.t<td-15), uv=[...new Set(inC.map(p=>p.u.toFixed(3)))];
  ok(inC.length>=3 && uv.length===1,`DRAW in CONTROL (GRID OFF) replaces the recorded points it passes over (${inC.length} points, ${uv.join(' ')})`);
  await page.click('#ed-draw'); await W(100);

  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
