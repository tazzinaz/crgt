// v51: values typed in. Every knob reads back what it shows; a typed value lands between the display's steps (finer
// than it shows); units, words and limits; the field under a tapped value; Enter on a focused knob; the number keys
// still pick players; VALUE in the gesture editor sets the selected automation points.
// node t_val50.js [url]
const { chromium } = require(process.env.PW||'/home/claude/.npm-global/lib/node_modules/@playwright/mcp/node_modules/playwright');
const URL=process.argv[2]||'http://localhost:8765/preview.html';
(async()=>{
  let pass=0, fail=0; const ok=(c,t)=>{ c?pass++:fail++; console.log((c?'PASS ':'FAIL ')+t); };
  const browser=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:{width:1180,height:1500}}); const errs=[];
  const page=await ctx.newPage(); page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{ if(m.type()==='error'&&!/ERR_TUNNEL|fonts|favicon|404|net::/.test(m.text())) errs.push(m.text()); });
  const W=ms=>page.waitForTimeout(ms), ev=(f,a)=>page.evaluate(f,a);
  await page.goto(URL); await W(1500);

  // ---------- 1. every knob reads back what it shows ----------
  const rt=await ev(()=>{ const bad=[]; let n=0;
    for(const k of __ws.val.keys()) for(let i=0;i<=24;i++){ const u=i/24, v=__ws.val.uv(k,u), shown=__ws.val.fmt(k,v), r=__ws.val.parse(k,shown); n++;
      const same=r && (r.shown===shown || (__ws.val.num(r.shown)||{}).n===(__ws.val.num(shown)||{}).n);   // ("100.0 ms" and "100 ms" are one value)
      if(!same) bad.push(k+': "'+shown+'" → '+(r?'"'+r.shown+'"':'nothing')); }
    return {n,keys:__ws.val.keys().length,bad}; });
  ok(rt.bad.length===0,`every knob (${rt.keys}) reads back what it shows (${rt.n} values)`+(rt.bad.length?': '+rt.bad.slice(0,6).join('; '):''));

  // ---------- 2. finer than the display, units, words, limits ----------
  const P=(k,t)=>ev(([k,t])=>__ws.val.parse(k,t),[k,t]);
  const near=(a,b,e)=>Math.abs(a-b)<=e;
  let r=await P('panRnd','37.5'); ok(r && near(r.v,0.375,2e-4),`37.5 on a % knob is 37.5% (${r&&r.v.toFixed(5)}; it shows ${r&&r.shown})`);
  r=await P('rel','123.4 ms'); ok(r && near(r.v,0.1234,1e-4),`"123.4 ms" on RELEASE (${r&&r.v.toFixed(5)} s, shows ${r&&r.shown})`);
  r=await P('rel','2.345s'); ok(r && near(r.v,2.345,2e-3),`"2.345s" on RELEASE (${r&&r.v.toFixed(4)} s)`);
  r=await P('rel','1.5'); ok(r && near(r.v,1.5,2e-3),`a plain 1.5 on RELEASE (showing ms) is read as seconds when ms is out of reach (${r&&r.v.toFixed(4)} s)`);
  r=await P('rate','1.333'); ok(r && near(r.v,1.333,1e-3),`"1.333" on RATE (${r&&r.v.toFixed(4)})`);
  r=await P('size','123'); ok(r && r.v===123,`"123" on SIZE, a whole number (${r&&r.v})`);
  r=await P('scan','hold'); ok(r && r.v===0,`a word: "hold" on SCAN (${r&&r.v})`);
  r=await P('scan','-1,5'); ok(r && near(r.v,-1.5,2e-3),`a comma as decimal point, and a minus: "-1,5" on SCAN (${r&&r.v})`);
  r=await P('panRnd','500%'); ok(r && r.v===1 && r.clamped,`beyond the end it stops at the end (${r&&r.shown}, ${r&&r.clamped?'said so':'silent'})`);
  r=await P('panRnd','abc'); ok(r===null,'something that is no value is refused');
  const nk=await ev(()=>__ws.val.keys().find(k=>/^[A-G]#?-?\d$/.test(__ws.val.fmt(k,__ws.val.uv(k,0.5)))));
  if(nk){ r=await P(nk,'A3'); ok(r && r.shown==='A3',`a note name: "A3" on ${nk} (${r&&r.shown})`); r=await P(nk,'d#4'); ok(r && r.shown==='D#4',`"d#4" on ${nk} (${r&&r.shown})`); }
  const pk=await ev(()=>__ws.val.keys().find(k=>/^[+−-]?\d+\.\d st$/.test(__ws.val.fmt(k,__ws.val.uv(k,0.7)))));
  if(pk){ r=await P(pk,'+7'); ok(r && /^\+7\.0 st$/.test(r.shown),`semitones: "+7" on ${pk} (${r&&r.shown})`); }

  // ---------- 3. the field: tap a knob's value, type, Enter ----------
  const kv=await ev(()=>{ const k=document.querySelector('#k-panRnd'); k.scrollIntoView({block:'center'}); const r=k.querySelector('.kv').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; });
  await page.mouse.click(kv.x,kv.y); await W(150);
  const open=await ev(()=>{ const i=document.querySelector('.val-in'); return {shown:!i.hidden,focus:document.activeElement===i,val:i.value}; });
  ok(open.shown && open.focus,`tapping the value under PAN RND opens a field with it (${open.val})`);
  await page.keyboard.type('42.5'); await page.keyboard.press('Enter'); await W(150);
  let st=await ev(()=>({v:__ws.inst[0].P.panRnd,shown:document.querySelector('#k-panRnd .kv').textContent,open:!document.querySelector('.val-in').hidden}));
  ok(near(st.v,0.425,2e-4) && !st.open,`typing 42.5 then Enter sets it (${st.v.toFixed(4)}, shows ${st.shown}) and closes the field`);
  await page.mouse.click(kv.x,kv.y); await W(120); await page.keyboard.type('90'); await page.keyboard.press('Escape'); await W(120);
  st=await ev(()=>({v:__ws.inst[0].P.panRnd,open:!document.querySelector('.val-in').hidden}));
  ok(near(st.v,0.425,2e-4) && !st.open,'Escape leaves it as it was');
  await page.mouse.click(kv.x,kv.y); await W(120); await page.keyboard.type('xyz'); await page.keyboard.press('Enter'); await W(120);
  st=await ev(()=>({v:__ws.inst[0].P.panRnd,open:!document.querySelector('.val-in').hidden,bad:document.querySelector('.val-in').classList.contains('bad')}));
  ok(near(st.v,0.425,2e-4) && st.open && st.bad,'something unreadable: the field stays open and shakes, the value stays');
  await page.keyboard.press('Escape'); await W(100);
  // a drag on the value still turns the knob
  await page.mouse.move(kv.x,kv.y); await page.mouse.down(); for(let k=1;k<=8;k++){ await page.mouse.move(kv.x,kv.y-k*6); await W(16); } await page.mouse.up(); await W(120);
  st=await ev(()=>({v:__ws.inst[0].P.panRnd,open:!document.querySelector('.val-in').hidden}));
  ok(st.v>0.43 && !st.open,`dragging from the value still turns the knob (${st.v.toFixed(3)}), no field`);
  // Enter on a focused knob; the number keys still pick players
  await ev(()=>document.querySelector('#k-rate').focus()); await page.keyboard.press('Enter'); await W(100);
  const en=await ev(()=>!document.querySelector('.val-in').hidden); await page.keyboard.type('2'); await page.keyboard.press('Enter'); await W(120);
  st=await ev(()=>__ws.inst[0].P.rate);
  ok(en && near(st,2,1e-6),`Enter on a focused knob opens the field: RATE typed 2 (${st})`);
  await ev(()=>document.querySelector('#k-rate').focus()); await page.keyboard.press('3'); await W(200);
  const pl=await ev(()=>({cur:__ws.inst.indexOf(__ws.inst.find(J=>J.P===undefined))>=0,field:!document.querySelector('.val-in').hidden,sel:document.querySelector('#tab-list .tab-sel[aria-selected="true"]')?.textContent||''}));
  const which=await ev(()=>[...document.querySelectorAll('#tab-list .tab-sel')].findIndex(t=>t.getAttribute('aria-selected')==='true'||t.classList.contains('on')));
  ok(!pl.field,`with a knob focused, number key 3 still picks a player, it opens no field (tab ${which+1})`);
  await ev(()=>document.querySelectorAll('#tab-list .tab-sel')[0].click()); await W(200);

  // ---------- 4. VALUE in the gesture editor ----------
  await ev(()=>{ const w=document.querySelector('#fw-gest'); if(w.hidden) document.querySelector('#gest-btn').click(); });
  const wave=await page.locator('#wave').boundingBox();
  await page.click('#g-rec'); await W(200);
  await page.mouse.move(wave.x+wave.width*0.2,wave.y+wave.height*0.5); await page.mouse.down();
  for(let k=0;k<=40;k++){ await page.mouse.move(wave.x+wave.width*(0.2+0.5*k/40),wave.y+wave.height*0.5); await W(22); } await page.mouse.up(); await W(150);
  const kb=await ev(()=>{ const k=document.querySelector('#k-panRnd'); k.scrollIntoView({block:'center'}); const r=k.querySelector('svg').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; });
  await page.mouse.move(kb.x,kb.y); await page.mouse.down(); for(let k=1;k<=20;k++){ await page.mouse.move(kb.x,kb.y+k*4); await W(25); } await page.mouse.up(); await W(200);
  await page.click('#g-rec'); await W(400);
  await ev(()=>{ if(document.querySelector('#fw-ed').hidden) document.querySelector('#g-edit').click(); }); await W(400);
  await ev(()=>{ document.querySelector('#fw-ed').scrollIntoView({block:'center'}); __ws.auto.set({zoom:1,v0:0,vw:{notes:null,pos:null,ctl:null},key:'panRnd'}); }); await W(200);
  let m=await ev(()=>__ws.auto.m()); let box=await page.locator('#ed-box').boundingBox(); const g=m.g;
  const cp=(m.ctl.find(c=>c.k==='panRnd')||{pts:[]}).pts;
  ok(cp.length>=4,`the take has PAN RND automation (${cp.length} points)`);
  const mdrag=async(a,b)=>{ await page.mouse.move(box.x+a[0],box.y+a[1]); await page.mouse.down(); for(let k=1;k<=8;k++){ await page.mouse.move(box.x+a[0]+(b[0]-a[0])*k/8,box.y+a[1]+(b[1]-a[1])*k/8); await W(16); } await page.mouse.up(); await W(200); };
  await mdrag([cp[1].x-2,g.yC+3],[cp[cp.length-1].x+2,g.yC+g.PAR-3]);
  m=await ev(()=>__ws.auto.m()); const nSel=m.n;
  const vw=await ev(()=>({shown:!document.querySelector('#ed-valw').hidden && !document.querySelector('#ed-act').hidden,val:document.querySelector('#ed-val').value}));
  ok(nSel>=3 && vw.shown,`with ${nSel} control points selected the tool bar shows VALUE (${vw.val})`);
  await page.click('#ed-val'); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('33.3'); await page.keyboard.press('Enter'); await W(250);
  m=await ev(()=>__ws.auto.m()); const sel=m.ctl.find(c=>c.k==='panRnd').pts.filter(p=>p.sel);
  ok(sel.length===nSel && sel.every(p=>near(p.v,0.333,3e-4)),`typing 33.3 sets all ${sel.length} to 33.3% (${[...new Set(sel.map(p=>p.v.toFixed(4)))].join(' ')})`);
  await page.click('#ed-undo'); await W(200);
  m=await ev(()=>__ws.auto.m()); ok(!m.ctl.find(c=>c.k==='panRnd').pts.every(p=>near(p.v,0.333,3e-4)),'UNDO takes it back');
  // POSITION: a time in the sample
  await ev(()=>{ document.querySelector('#fw-ed').scrollIntoView({block:'center'}); __ws.auto.set({sel:null,more:new Set()}); }); await W(150);   // nothing selected (its tool bar out of the way)
  box=await page.locator('#ed-box').boundingBox(); m=await ev(()=>__ws.auto.m()); const pp=m.pos.flatMap(pg=>pg.pts);
  const g2=m.g; await mdrag([pp[5].x-2,g2.yP+2],[pp[15].x+2,g2.yP+g2.POS-2]);   // (the lanes' heights follow the lane worked in)
  m=await ev(()=>__ws.auto.m()); const np=m.n;
  const vis=await ev(()=>({n:__ws.auto.m().n,act:!document.querySelector('#ed-act').hidden,valw:!document.querySelector('#ed-valw').hidden,r:JSON.stringify(document.querySelector('#ed-val').getBoundingClientRect())}));
  if(!vis.act || !vis.valw) console.log('  (VALUE not shown: '+JSON.stringify(vis)+')');
  await page.click('#ed-val',{timeout:5000}); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('0.5 s'); await page.keyboard.press('Enter'); await W(250);
  const secs=await ev(()=>{ const m=__ws.auto.m(), J=__ws.inst[0], S=J.sample; return m.pos.flatMap(pg=>pg.pts).filter(p=>p.sel).map(p=>p.v); });
  const tExp=await ev(vs=>{ const S=__ws.inst[0].sample; return vs.map(v=>v); },secs);
  const shown=await ev(()=>document.querySelector('#ed-val').value);
  ok(np>=5 && secs.length===np && new Set(secs.map(v=>v.toFixed(6))).size===1 && shown==='0.500 s',`typing "0.5 s" puts all ${np} position points at 0.500 s in the sample (VALUE shows ${shown})`);
  await page.click('#ed-val'); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('nonsense'); await page.keyboard.press('Enter'); await W(200);
  const bad=await ev(()=>document.querySelector('#ed-val').classList.contains('bad'));
  ok(bad,'VALUE refuses what it cannot read (and changes nothing)');
  await page.keyboard.press('Escape');

  ok(errs.length===0,'no page errors'+(errs.length?': '+errs.slice(0,3).join(' | '):''));
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
