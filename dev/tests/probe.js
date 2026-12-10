// Injected into the page before it loads (page.addInitScript({path})): taps CRGT's engine output with an AudioWorklet
// that sees every sample, and keeps what it found in window.__probe:
//   tot: frames seen, NaN/Infinity samples, the loudest sample, the longest run of exact silence (frames)
//   log: one entry per 0.1 s of audio (audio time t, frames f, peak, rms, NaN, the silence run at its end), with the
//        page's time when it arrived
//   ons: onsets (a block over the threshold after at least 4 quiet blocks): audio frame, zero crossings in its block
//        (a click is a sine: few; a noise burst: many) and its peak
// A new engine (LATENCY, sample rate, a restart) gets a new probe; ctx counts them.
(()=>{
  const SRC=`class CrgtProbe extends AudioWorkletProcessor{
    constructor(){ super(); this.z(); this.run=0; this.quiet=99; this.thr=0.02; this.acc=0;
      this.port.onmessage=e=>{ if(e.data && e.data.thr) this.thr=e.data.thr; }; }
    z(){ this.n=0; this.nan=0; this.pk=0; this.ss=0; this.mr=0; this.ons=[]; }
    process(ins){
      const i=ins[0], L=i&&i[0], R=(i&&i[1])||L, N=L?L.length:128;
      if(L){
        let e=0, zc=0, first=-1, bp=0;
        for(let j=0;j<N;j++){
          const x=L[j], y=R[j];
          if(x!==x || y!==y || x===Infinity || x===-Infinity || y===Infinity || y===-Infinity){ this.nan++; continue; }
          const a=Math.max(x<0?-x:x,y<0?-y:y); if(a>this.pk) this.pk=a; if(a>bp) bp=a;
          this.ss+=x*x+y*y; e+=x*x+y*y;
          if(a<1e-6) this.run++; else { if(this.run>this.mr) this.mr=this.run; this.run=0; }
          if(first<0 && a>this.thr) first=j;
          if(j && (L[j-1]<0)!==(x<0)) zc++;
        }
        e/=N;
        if(first>=0 && this.quiet>=4) this.ons.push([currentFrame+first,zc,bp]);
        if(e<this.thr*this.thr*0.02) this.quiet++; else this.quiet=0;
      } else this.run+=N;
      this.n+=N; this.acc+=N;
      if(this.acc>=sampleRate/10){
        this.acc=0; if(this.run>this.mr) this.mr=this.run;
        this.port.postMessage({t:currentTime,f:currentFrame,n:this.n,nan:this.nan,pk:this.pk,rms:Math.sqrt(this.ss/Math.max(1,2*this.n)),mr:this.mr,run:this.run,ons:this.ons});
        this.z();
      }
      return true;
    }
  }
  registerProcessor('crgt-probe',CrgtProbe);`;
  const P=window.__probe={tot:{n:0,nan:0,pk:0,maxRun:0},log:[],ons:[],ctx:0,sr:0,last:0,err:null,
    mark(){ return {n:P.tot.n,nan:P.tot.nan,log:P.log.length,ons:P.ons.length}; },
    since(m){ const L=P.log.slice(m.log); let pk=0, mx=0, nan=0; for(const e of L){ if(e.pk>pk) pk=e.pk; nan+=e.nan; } return {pk,nan,n:P.tot.n-m.n,entries:L.length,ons:P.ons.slice(m.ons)}; }};
  // the page's long tasks (over 50 ms: the loops' clock waits for them; over 300 ms it gives up and starts again)
  P.long=[]; try{ new PerformanceObserver(l=>{ for(const e of l.getEntries()){ P.long.push([performance.timeOrigin+e.startTime,e.duration]); if(P.long.length>20000) P.long.splice(0,5000); } }).observe({type:'longtask',buffered:true}); }catch(e){}
  const orig=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(dest,...rest){
    const r=orig.call(this,dest,...rest);
    try{
      if(dest instanceof AudioDestinationNode && typeof AudioWorkletNode!=='undefined' && this instanceof AudioWorkletNode && !this.__probed){
        this.__probed=true; const src=this, ctx=this.context, k=++P.ctx;
        const go=()=>{
          const p=new AudioWorkletNode(ctx,'crgt-probe',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]}), g=ctx.createGain(); g.gain.value=0;
          orig.call(src,p); orig.call(p,g); orig.call(g,ctx.destination); P.node=p; P.sr=ctx.sampleRate;
          p.port.onmessage=e=>{ const m=e.data; P.last=performance.now(); P.tot.n+=m.n; P.tot.nan+=m.nan; if(m.pk>P.tot.pk) P.tot.pk=m.pk; if(m.mr>P.tot.maxRun) P.tot.maxRun=m.mr;
            P.log.push({at:P.last,t:m.t,f:m.f,pk:m.pk,rms:m.rms,run:m.run,nan:m.nan,ctx:k}); if(P.log.length>40000) P.log.splice(0,10000);
            for(const o of m.ons) P.ons.push({f:o[0],zc:o[1],pk:o[2],sr:ctx.sampleRate,ctx:k}); if(P.ons.length>40000) P.ons.splice(0,10000); };
        };
        if(ctx.__probeReady) go();
        else ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([SRC],{type:'text/javascript'}))).then(()=>{ ctx.__probeReady=true; go(); }).catch(e=>{ P.err=String(e); });
      }
    }catch(e){ P.err=String(e); }
    return r;
  };
})();
