// Coordinates are local to the four transparent A2 prints. Only animated regions
// get a canvas. Use a single elapsed-time clock, independent of monitor refresh.
export function winterMotion(layers, actions, images) {
  const duration = { snow:4600, tree:2220, dog:1350, gift:2180, cat:1820, oven:2480 };
  const frames = { dog:[0,0,284,210,25], gift:[300,15,138,166,25], cat:[497,48,270,174,14] };
  const started = new Map(), sheets = {};
  let raf = 0, last = 0, time = 0, dirty = false, glass, halo;
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
  const pulse = (t,a,b,c,d) => ease((t-a)/(b-a))*ease((d-t)/(d-c));
  const phase = id => started.has(id) ? (time-started.get(id))/duration[id] : -1;
  const bulbs = [[61,484],[107,458],[54,407],[94,353],[166,334],[71,312],[106,271],[206,284],[144,243],[65,225],[163,193],[94,181],[127,143],[168,119],[136,58]];
  const bars = [308,441,575,687,791,1068,1178,1296,1434];
  let seed = 631;
  const random = () => (seed=seed*16807%2147483647)/2147483647;
  const flakes = Array.from({length:156},()=>[142+random()*1410,random()*277,12+random()*22,1+random()*2.1,random()*6.28]);
  function clear(layer) {
    if (layer.ctx) layer.ctx.clearRect(0,0,layer.w,layer.h);
    layer.img.style.opacity = '';
  }
  function paint(layer) {
    if (!layer.ctx) layer.ctx = layer.canvas.getContext('2d');
    layer.ctx.clearRect(0,0,layer.w,layer.h);
    return layer.ctx;
  }
  function glow(ctx,x,y,r,a) {
    if (!halo) {
      halo = document.createElement('canvas'); halo.width = halo.height = 128;
      const brush = halo.getContext('2d'), gradient = brush.createRadialGradient(64,64,0,64,64,64);
      gradient.addColorStop(0,'#fffbcc'); gradient.addColorStop(.25,'#ffd264bd'); gradient.addColorStop(1,'#ffc73d00');
      brush.fillStyle = gradient; brush.fillRect(0,0,128,128);
    }
    ctx.globalAlpha = a; ctx.drawImage(halo,x-r,y-r,r*2,r*2); ctx.globalAlpha = 1;
  }
  function star(ctx,x,y,r,a) {
    if (a <= 0) return;
    ctx.save(); ctx.translate(x,y); ctx.globalAlpha=a; ctx.fillStyle='#ffca55'; ctx.strokeStyle='#df923b';
    ctx.beginPath();
    for (let i=0;i<8;i++) {
      const s=i%2?r*.32:r;
      ctx.lineTo(Math.cos(i*Math.PI/4)*s,Math.sin(i*Math.PI/4)*s*1.24);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function heart(ctx,x,y,s,a) {
    if (a<=0) return;
    ctx.save(); ctx.globalAlpha=a; ctx.translate(x,y); ctx.rotate(-.18); ctx.scale(s,s);
    ctx.fillStyle='#e57856'; ctx.strokeStyle='#b54a2e'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.moveTo(0,11); ctx.bezierCurveTo(-24,-3,-7,-16,0,-7);
    ctx.bezierCurveTo(8,-18,22,-2,0,11); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-5,-5,2.3,1.4,-.76,0,7); ctx.fillStyle='#ffdab2'; ctx.fill(); ctx.restore();
  }
  function snow(ctx,t) {
    // Clip to glass, leaving the curtains, wooden bars, cookie jar and mug dry.
    if (!glass) glass = new Path2D('M212 24H897V290H433L379 247H320V168H175L152 149Z M952 24H1456L1534 152V210H1390L1310 290H952Z');
    const wind=pulse(phase('snow'),0,.2,.65,1);
    ctx.save(); ctx.clip(glass); ctx.fillStyle='#fffdf0';
    for (let i=0;i<(wind?flakes.length:62);i++) {
      const f=flakes[i], y=21+(f[1]+f[2]*t)%276, x=f[0]+Math.sin(t*.82+f[4])*12+wind*15;
      let bar=Math.abs(y-122)<5;
      for (let j=0;j<bars.length && !bar;j++) bar=Math.abs(x-bars[j])<6;
      if (bar) continue;
      ctx.globalAlpha=(i<62 ? .58 : wind*.84)*pulse(y,24,47,271,293)*(.76+.2*Math.cos(f[4]+t));
      ctx.beginPath(); ctx.arc(x,y,f[3],0,Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }
  function lights(ctx,t) {
    const p=phase('tree');
    for (let i=0;i<bulbs.length;i++) {
      const x=bulbs[i][0], y=bulbs[i][1], a=.18+.14*Math.sin(t*1.3+i*1.53), b=pulse(p-i*.033,0,.09,.18,.5);
      glow(ctx,x,y,20+17*b,a+b*.61); glow(ctx,x,y,6+b*5,a+.6*b);
      if (i===14 && b>0) { glow(ctx,x,y,58,b*.65); star(ctx,x+28,y-19,8,b); star(ctx,x-30,y+6,5,b); }
    }
  }
  function bake(ctx,o) {
    ctx.save(); ctx.beginPath(); ctx.roundRect(89,281,169,129,10); ctx.clip();
    glow(ctx,173,340,123,.56*pulse(o,0,.16,.67,1)); ctx.restore();
    for(let i=0;i<3;i++) {
      const u=(o-.11*i)/.78;
      if (u<=0 || u>=1) continue;
      const x=176+i*27+Math.sin(u*6+i)*7, y=108-u*91;
      ctx.save(); ctx.globalAlpha=pulse(u,0,.23,.56,1); ctx.lineCap='round'; ctx.lineWidth=4; ctx.strokeStyle='#b97b40a8';
      ctx.beginPath(); ctx.moveTo(x,y); ctx.bezierCurveTo(x+16,y-14,x-16,y-18,x+2,y-30); ctx.stroke(); ctx.restore();
    }
    star(ctx,280,132,10,pulse(o,.05,.17,.29,.53)); star(ctx,296,110,6,pulse(o,.13,.24,.35,.57));
  }
  function sprite(ctx,key,v) {
    const image=sheets[key];
    if (!image.naturalWidth) return;
    const [x,y,w,h,n]=frames[key], f=Math.round((key==='cat'?v:(v+1)/2)*(n-1));
    // Replace, don't superimpose: ears and tail change the silhouette.
    ctx.clearRect(x,y,w,h); ctx.drawImage(image,f%5*w,Math.floor(f/5)*h,w,h,x,y,w,h);
  }
  function pets(layer) {
    const d=phase('dog'), g=phase('gift'), c=phase('cat');
    if (d<0 && g<0 && c<0) { if (layer.img.style.opacity) clear(layer); return; }
    if (!layer.img.naturalWidth) return;
    const ctx=paint(layer); ctx.drawImage(layer.img,0,0); layer.img.style.opacity='0';
    if (d>=0) {
      sprite(ctx,'dog',Math.sin(d*6*Math.PI)*pulse(d,0,.1,.67,1));
      star(ctx,234,58,8,pulse(d,.1,.26,.36,.75)); star(ctx,252,38,5,pulse(d,.24,.43,.5,.9));
    }
    if (g>=0) {
      // Duck, peek out, then hold the closed-eye smile before looking up again.
      sprite(ctx,'gift',-pulse(g,0,.11,.14,.26)+pulse(g,.24,.43,.77,1));
      heart(ctx,423+5*g,85-46*g,1.05,pulse(g,.29,.45,.65,.9));
      star(ctx,437,80,5,pulse(g,.36,.5,.6,.78));
    }
    if (c>=0) {
      sprite(ctx,'cat',pulse(c,0,.27,.59,.94));
      heart(ctx,601+c*13,83-56*c,1.12,pulse(c,.09,.27,.58,.95)); heart(ctx,628,92-44*c,.62,pulse(c,.27,.4,.64,.99));
    }
  }
  function end(id) {
    started.delete(id); actions[id].removeAttribute('data-playing');
    if (id==='oven') clear(layers.oven);
  }
  function loop(stamp) {
    raf=0;
    if (stamp-last >= (started.size?26:58)) {
      time+=Math.min(100,stamp-last); last=stamp;
      for (const id of started.keys()) if (phase(id)>=1) end(id);
      if (layers.snow.visible) snow(paint(layers.snow),time/1000);
      if (layers.tree.visible) lights(paint(layers.tree),time/1000);
      if (started.has('oven')) bake(paint(layers.oven),phase('oven'));
      pets(layers.pets); dirty=true;
    }
    if (started.size || layers.snow.visible || layers.tree.visible) raf=requestAnimationFrame(loop);
  }
  function sync(running) {
    for (const id of started.keys()) if (!running || actions[id].hidden) end(id);
    if (!running) {
      if (raf) cancelAnimationFrame(raf);
      raf=0;
      if (dirty) { for (const layer of Object.values(layers)) clear(layer); dirty=false; }
    } else if (!raf && window.CanvasRenderingContext2D && (started.size || layers.snow.visible || layers.tree.visible)) {
      last=performance.now(); raf=requestAnimationFrame(loop);
    }
  }
  function loadSheet(id) {
    if (frames[id] && !sheets[id]) { sheets[id]=new Image(); sheets[id].src=images[id]; }
    return sheets[id];
  }
  function giftStill(show) {
    const layer=layers.pets;
    if (!show) return clear(layer);
    // Reduced motion: show one expression, without starting the animation clock.
    loadSheet('gift').decode().then(()=>{
      if (!actions.gift.hasAttribute('data-still') || actions.gift.hidden || !layer.img.naturalWidth) return;
      const ctx=paint(layer);
      ctx.drawImage(layer.img,0,0); sprite(ctx,'gift',1); layer.img.style.opacity='0';
    }).catch(()=>{}); // The CSS press feedback remains available without the sheet.
  }
  function play(id) {
    loadSheet(id);
    actions[id].dataset.playing='true'; started.set(id,time); sync(true);
  }
  return {play,sync,giftStill};
}
