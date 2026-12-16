// The carrier owns the phase, greeting, card observer and panel boundaries.
// This module owns the hero prints and only listens on the current hero card.
export function winterHome(floor, images, locales, reduced, animate) {
  const doc=floor.ownerDocument;
  const actions={}, layers={};
  function action(parent,id) {
    const b=doc.createElement('button'); b.type='button'; b.hidden=true;
    b.dataset.snowAction=id; parent.append(b); actions[id]=b;
    b.addEventListener('click',()=>id==='pause' ? toggle() : play(id));
    // A pointer tap on a pet need not interrupt the user's current selection.
    b.addEventListener('mousedown',event=>{ if (card?.contains(doc.activeElement)) event.preventDefault(); });
  }
  function print(id,name,w,h,ids) {
    const root=doc.createElement('div'), img=doc.createElement('img'), canvas=doc.createElement('canvas');
    root.className=name; img.alt=''; img.draggable=false; img.src=images[id];
    canvas.width=w; canvas.height=h; canvas.setAttribute('aria-hidden','true'); root.append(img,canvas);
    for (const key of ids) action(root,key);
    if (id==='snow') floor.before(root); else floor.append(root);
    layers[id]={root,img,canvas,w,h,ids,visible:false};
  }
  print('snow','cozy-window',1658,343,['snow']);
  action(layers.snow.root,'pause');
  print('tree','dsh-home-chair',500,670,['tree']);
  print('pets','cozy-guests',808,269,['dog','gift','cat']);
  print('oven','dsh-home-drawer',402,492,['oven']);
  const motion=animate(layers,actions,images), pause=actions.pause;
  let paused=false, card=null, typing=0, token='', typed=0, copy, flash=0;
  const keys=[['gift',/奶牛猫?|礼物|礼盒|\b(?:gift|present|tuxedo)\b/i],['dog',/小狗|西高地|汪|狗狗|\b(?:westie|dog|puppy)\b/i],
    ['cat',/橘猫?|喵|猫|\b(?:cat|kitten)\b/i],['oven',/姜饼|烤|饼干|\b(?:cookie|oven|gingerbread)\b/i],
    ['tree',/圣诞树?|树|\b(?:tree|christmas)\b/i],['snow',/雪|\bsnow\b/i]];
  // Consume 奶牛猫 as a single phrase; use the latest whole match in the draft.
  const keywords=new RegExp(keys.map(([,pattern])=>pattern.source).join('|'),'gi');
  function cancelTyping() { clearTimeout(typing); typing=0; }
  function respond(e) {
    if (!e.target.matches('textarea,input[type="text"],[contenteditable]:not([contenteditable="false"])')) return;
    cancelTyping();
    if (paused || doc.hidden || reduced?.matches || e.isComposing) return;
    const editor=e.target;
    typing=setTimeout(()=>{
      if (!card?.contains(editor) || !editor.isConnected || doc.hidden) return;
      const text=(editor.value ?? editor.textContent).trim();
      if (!text) { token=''; return; }
      const word=text.match(keywords)?.at(-1);
      const id=word ? keys.find(([,pattern])=>pattern.test(word))[0] : 'dog';
      if (id!==token || performance.now()-typed>7000) {
        if (play(id)) { token=id; typed=performance.now(); }
      }
    },680);
  }
  function bind(next) {
    if (card===next) return;
    cancelTyping(); token=''; motion.sync(false);
    card?.removeEventListener('input',respond); card?.removeEventListener('compositionstart',cancelTyping);
    card?.removeEventListener('compositionend',respond); card=next;
    card?.addEventListener('input',respond); card?.addEventListener('compositionstart',cancelTyping);
    card?.addEventListener('compositionend',respond);
  }
  function clearFlash() {
    clearTimeout(flash); flash=0;
    if (actions.gift.hasAttribute('data-still')) motion.giftStill(false);
    for (const b of Object.values(actions)) b.removeAttribute('data-still');
  }
  function play(id) {
    if (!card || actions[id].hidden || doc.hidden) return false;
    if (reduced?.matches) {
      clearFlash(); actions[id].dataset.still=''; flash=setTimeout(clearFlash,900);
      if (id==='gift') motion.giftStill(true);
    } else motion.play(id);
    return true;
  }
  function toggle() { paused=!paused; sync(); }
  function sync() {
    const running=!!card && !doc.hidden && !paused && !reduced?.matches;
    if (!running) cancelTyping();
    if (flash && (!card || doc.hidden || !reduced?.matches)) clearFlash();
    for (const layer of Object.values(layers)) {
      for (const id of layer.ids) {
        // Pausing motion must not disable the static alternative. Preserve the
        // user's pause choice when the OS switches back to regular motion.
        const hide=!layer.visible || (paused && !reduced?.matches) || doc.hidden;
        if (actions[id].hidden!==hide) actions[id].hidden=hide;
      }
    }
    const host=layers.snow.visible ? layers.snow : layers.tree.visible ? layers.tree : layers.pets.visible ? layers.pets : layers.oven;
    const hidden=!host.visible || doc.hidden || !!reduced?.matches;
    if (pause.hidden!==hidden) pause.hidden=hidden;
    if (!hidden && pause.parentNode!==host.root) host.root.append(pause);
    pause.setAttribute('aria-pressed',String(paused));
    if (copy) {
      for (const [id,b] of Object.entries(actions)) {
        const text=copy[id==='pause' && paused ? 'resume' : id];
        if (b.title!==text) { b.title=text; b.setAttribute('aria-label',text); }
      }
    }
    motion.sync(running);
  }
  function hide() {
    if (!card) return;
    bind(null);
    for (const layer of Object.values(layers)) layer.visible=false;
    layers.snow.root.dataset.visible='0'; floor.dataset.visible='0'; floor.removeAttribute('data-compact'); sync();
  }
  function layout(next,center,left,right,top,headline,vineEdge) {
    const c=center.getBoundingClientRect(), r=next.getBoundingClientRect();
    const width=right-left, bottom=Math.min(c.bottom,innerHeight)-12, height=bottom-r.bottom-18;
    if (!r.width || !r.height || width<200 || r.right<left || r.left>right) return hide();
    bind(next);
    copy=locales[(doc.documentElement.lang || navigator.language || 'en').toLowerCase().split(/[-_]/)[0]] || locales.en;
    const scale=Math.min(1,width/750,height/310), room=scale>=.4;
    const obstacles=[];
    for (const el of center.querySelectorAll('button,a,input,textarea,select,[role="button"],[role="tab"],[contenteditable="true"]')) {
      if (next.contains(el)) continue;
      const box=el.getBoundingClientRect();
      if (box.width && box.height && !el.closest('[hidden]')) obstacles.push(box);
    }
    const occupied=(box,tree=false)=>obstacles.some(b=>{
      // The upper-right corner of the chair print is clear paper. Reserve
      // the tree silhouette above the armrest, and the entire area below it.
      const edge=tree && b.bottom<=r.top && b.bottom<=box.top+box.height*.45 ? box.left+box.width*.54 : box.right;
      return b.left<edge && b.right>box.left && b.top<box.bottom && b.bottom>box.top;
    });
    const sky=layers.snow, limit=Math.min(r.top,headline?.top ?? r.top)-8;
    const skyRoom=Math.min(width,vineEdge-left);
    const skyW=Math.min(1470,skyRoom-8,(limit-top)*sky.w/sky.h);
    sky.visible=skyW>=220;
    if (sky.visible) {
      const skyH=skyW*sky.h/sky.w;
      const gap=limit-top-skyH;
      Object.assign(sky.root.style,{width:skyW+'px',height:skyH+'px',left:left+(skyRoom-skyW)/2+'px',top:top+gap*(width<540 ? .68 : .34)+'px'});
      sky.visible=!occupied(sky.root.getBoundingClientRect());
    }
    sky.root.dataset.visible=sky.visible?'1':'0';
    floor.dataset.visible=room?'1':'0';
    const {tree,pets,oven}=layers;
    // Below the floor's 300 × 124 threshold a tall phone can still host the
    // single guest print at a comfortable scale, without tiny furniture.
    const compact=width<300 && height>=160;
    floor.toggleAttribute('data-compact',compact);
    if (room || compact) {
      const unit=compact?1:scale;
      floor.style.setProperty('--pause-scale',1/unit);
      Object.assign(floor.style,{left:left+'px',top:bottom-310*unit+'px',width:width/unit+'px',transform:`scale(${unit})`});
      // A tall tree may rise beside the card only where the upper half of the
      // print is empty on the seat side. The sofa and all three pets stay below.
      const treeW=Math.min(330,width*.263,Math.max(height*tree.w/tree.h,
        Math.min((r.left-left-6)/.54,height/.76,(bottom-limit)*tree.w/tree.h)));
      const ovenW=Math.min(254,width*.209,height*oven.w/oven.h);
      const petW=Math.min(510,width*.44,height*pets.w/pets.h,width-2*treeW-8);
      function place(layer,x,w) {
        const h=w*layer.h/layer.w;
        Object.assign(layer.root.style,{left:x/unit+'px',width:w/unit+'px',height:h/unit+'px'});
        layer.visible=!occupied(layer.root.getBoundingClientRect(),layer===tree);
        layer.root.style.visibility=layer.visible?'':'hidden';
      }
      if (compact) {
        tree.visible=oven.visible=false;
        place(pets,4,width-8);
      } else {
        place(tree,0,treeW); place(pets,(width-petW)/2,petW); place(oven,width-ovenW,ovenW);
      }
    } else tree.visible=pets.visible=oven.visible=false;
    sync();
  }
  doc.addEventListener('visibilitychange',sync);
  reduced?.addEventListener?.('change',sync);
  function dispose() {
    hide(); clearFlash(); layers.snow.root.remove();
    doc.removeEventListener('visibilitychange',sync); reduced?.removeEventListener?.('change',sync);
  }
  return {layout,hide,dispose};
}
