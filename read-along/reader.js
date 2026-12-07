(function(){
const $ = id => document.getElementById(id);
const audio=$('audio'), book=$('book'), stage=$('stage'), measure=$('measure'), sel=$('chap');
let chapters=[], CH=1, data=null, words=[], timed=[], pages=[], wordPage=[];
let spread=false, short=false, view=0, scale=1, cur=-1, turning=false, pageW=0, pageH=0, started=false, autoNext=false;
const store={ get(k){ try{return localStorage.getItem(k)}catch(e){return null} }, set(k,v){ try{localStorage.setItem(k,v)}catch(e){} }, del(k){ try{localStorage.removeItem(k)}catch(e){} } };
scale=parseFloat(store.get('ra_scale'))||1;
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');

// ---------- layout ----------
function sizeBook(){
  const W=stage.clientWidth, H=stage.clientHeight;
  short = window.innerHeight < 520;
  document.body.classList.toggle('short', short);
  spread = W/H > 1.15 && !short;
  const pad = Math.min(W,H) < 600 ? 8 : 24, aw=W-pad*2, ah=H-pad*2;
  if(spread){ const r=0.80; pageH=Math.min(ah, aw/2/r); pageW=pageH*r }
  else{ const r=Math.min(Math.max(aw/ah,0.52), short?2.6:0.78); pageH=Math.min(ah, aw/r); pageW=pageH*r }
  pageW=Math.floor(pageW); pageH=Math.floor(pageH);
}
function fontPx(){ return (spread? pageH/27 : Math.min(pageH/(pageW>pageH?15:31), pageW/19))*scale }
function boxStyle(){ const mx=pageW*0.10, mt=pageH*0.075, mb=pageH*0.07; return {left:mx, top:mt, width:pageW-2*mx, height:pageH-mt-mb} }
function wordHTML(i){ return '<span class="w" data-i="'+i+'">'+esc(words[i].t)+'</span>' }
function paginate(){
  const b=boxStyle(), fs=fontPx();
  measure.innerHTML='';
  const box=document.createElement('div'); box.className='text';
  Object.assign(box.style,{position:'relative',width:b.width+'px',height:b.height+'px',fontSize:fs+'px'});
  measure.appendChild(box);
  pages=[]; wordPage=new Array(words.length);
  if(data.blocks[0].type==='title') pages.push({title:true});
  else if(spread) pages.push({blank:true});           // chapters open on a right-hand page
  let curHTML='';
  const flush=()=>{ pages.push({html:curHTML}); curHTML=''; box.innerHTML='' };
  const fits=()=>box.scrollHeight<=box.clientHeight+1;
  for(const blk of data.blocks){
    if(blk.type==='title') continue;
    if(blk.type==='part'){
      if(curHTML) flush();
      const a=blk.idx.slice(0,blk.split), c=blk.idx.slice(blk.split);
      pages.push({html:'<div class="partp"><div class="a">'+a.map(wordHTML).join(' ')+'</div><div class="b">'+c.map(wordHTML).join(' ')+'</div></div>', part:true});
      blk.idx.forEach(i=>wordPage[i]=pages.length-1);
      continue;
    }
    if(blk.newpage && curHTML) flush();
    if(blk.newpage){ curHTML+='<div class="spacer"></div>'; box.innerHTML=curHTML }
    if(blk.type==='head' && curHTML) flush();
    const tag = blk.type==='head'?'h1': blk.type==='sub'?'h2':'p';
    const cls = ({from:'from',hymn:'hymn',attr:'attr',sig:'sig'})[blk.type]||'';
    let idx=blk.idx.slice(), first=true;
    while(idx.length){
      const c2=(cls+(first?'':' cont')).trim();
      const open='<'+tag+(c2?' class="'+c2+'"':'')+'>', close='</'+tag+'>';
      const html=n=>open+idx.slice(0,n).map(wordHTML).join(' ')+close;
      box.innerHTML=curHTML+html(idx.length);
      if(fits()){ curHTML+=html(idx.length); idx.forEach(i=>wordPage[i]=pages.length); idx=[]; break }
      let lo=0, hi=idx.length;
      while(lo<hi){ const m=Math.ceil((lo+hi)/2); box.innerHTML=curHTML+html(m); if(fits()) lo=m; else hi=m-1 }
      if(lo===0 && !curHTML) lo=1;
      if(lo>0){ curHTML+=html(lo); idx.slice(0,lo).forEach(i=>wordPage[i]=pages.length); idx=idx.slice(lo); first=false }
      flush();
    }
  }
  if(curHTML) flush();
  if(spread && pages.length%2) pages.push({blank:true});
}
function pageEl(p,side){
  const d=document.createElement('div'); d.className='page '+side;
  d.style.width=pageW+'px'; d.style.height=pageH+'px'; d.style.fontSize=fontPx()+'px';
  if(!p||p.blank) return d;
  if(p.title){
    const t=document.createElement('div'); t.className='title';
    t.innerHTML=data.blocks[0].lines.map(([s,c])=>'<div class="'+c+'">'+esc(s)+'</div>').join('').replace('</div><div class="sub">Saved','</div><div class="gap"></div><div class="sub">Saved');
    d.appendChild(t); return d;
  }
  if(p.part){ const t=document.createElement('div'); t.innerHTML=p.html; d.appendChild(t.firstChild); return d }
  const b=boxStyle(), t=document.createElement('div'); t.className='text';
  Object.assign(t.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px'});
  t.innerHTML=p.html; d.appendChild(t); return d;
}
const viewOf=pn=> spread? Math.floor(pn/2) : pn;
function render(v){
  view=v; book.innerHTML='';
  if(spread){ book.appendChild(pageEl(pages[2*v],'left')); book.appendChild(pageEl(pages[2*v+1],'right')) }
  else book.appendChild(pageEl(pages[v],'single'));
  markCurrent(true);
}
function turnTo(v){
  if(turning) return;
  if(v===view){ render(v); return }
  if(v<view || Math.abs(v-view)>1){ render(v); return }
  turning=true; const old=view; book.innerHTML='';
  const card=document.createElement('div'); card.className='card';
  card.style.width=pageW+'px'; card.style.height=pageH+'px'; card.style.transformOrigin='0 50%';
  const front=document.createElement('div'); front.className='face front';
  const back=document.createElement('div'); back.className='face back';
  if(spread){
    book.appendChild(pageEl(pages[2*old],'left')); book.appendChild(pageEl(pages[2*v+1],'right'));
    front.appendChild(pageEl(pages[2*old+1],'right')); back.appendChild(pageEl(pages[2*v],'left'));
    card.style.left=pageW+'px';
  }else{
    book.appendChild(pageEl(pages[v],'single'));
    front.appendChild(pageEl(pages[old],'single')); back.appendChild(pageEl(null,'single'));
    card.style.left='0px';
  }
  const shade=document.createElement('div'); shade.className='shade'; front.appendChild(shade);
  card.appendChild(front); card.appendChild(back); book.appendChild(card);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(!spread) card.style.transition='transform .9s cubic-bezier(.45,.05,.35,1), opacity .9s ease-in';
    card.style.transform= spread?'rotateY(-180deg)':'rotateY(-110deg)';
    shade.style.opacity=1; if(!spread) card.style.opacity=0;
  }));
  setTimeout(()=>{ turning=false; render(v) }, 920);
}
function relayout(){
  if(!data) return;
  sizeBook(); paginate();
  const anchor = cur>=0? cur : ((audio.currentTime||0)>0.5? firstTimedAfter(audio.currentTime) : -1);
  render(anchor>=0 && wordPage[anchor]!=null ? viewOf(wordPage[anchor]) : 0);
}
// ---------- timing ----------
function firstTimedAfter(t){ for(const i of timed) if(words[i].s>=t) return i; return timed.length? timed[timed.length-1] : -1 }
function findWord(t){
  let lo=0, hi=timed.length-1, ans=-1;
  while(lo<=hi){ const m=(lo+hi)>>1; if(words[timed[m]].s<=t){ ans=m; lo=m+1 } else hi=m-1 }
  if(ans<0) return {i:-1,k:-1};
  const i=timed[ans], next= ans+1<timed.length? words[timed[ans+1]].s : Infinity;
  return { i: t < Math.min(next, words[i].e+0.6) ? i : -1, k: ans };
}
let spanMap=new Map(), lit=null;
function indexSpans(){ spanMap=new Map(); book.querySelectorAll('.w').forEach(e=>{ if(!e.closest('.card')) spanMap.set(+e.dataset.i,e) }); lit=null }
function markCurrent(force){
  if(force) indexSpans();
  const el = cur>=0? spanMap.get(cur) : null;
  if(el===lit && !force) return;
  if(lit) lit.classList.remove('hl');
  if(el) el.classList.add('hl');
  lit=el;
}
const fmt=s=>{ s=Math.max(0,Math.floor(s||0)); const h=Math.floor(s/3600), m=Math.floor(s%3600/60), x=String(s%60).padStart(2,'0'); return h? h+':'+String(m).padStart(2,'0')+':'+x : m+':'+x };
// Phones report the playing position in coarse steps; fill in between them so the highlight stays tight.
const LEAD = (window.matchMedia && matchMedia('(pointer:coarse)').matches) ? 0.15 : 0.03;
let lastRep=-1, lastAt=0, est=0, seeking=false;
audio.addEventListener('seeking',()=>{ lastRep=-1; est=0 });
function clock(){
  const r=audio.currentTime, now=performance.now();
  if(audio.paused||audio.seeking){ lastRep=r; lastAt=now; est=r; return r }
  if(r!==lastRep){ lastRep=r; lastAt=now }
  const guess=r+Math.min(0.5,(now-lastAt)/1000*(audio.playbackRate||1));
  est=Math.max(Math.min(est, r+0.5), guess);
  return est;
}
function tick(){
  if(data){
    const t=clock()+(audio.paused?0:LEAD);
    const {i,k}=findWord(t);
    const pw = i>=0? i : (k>=0? timed[k] : -1);
    if(pw>=0 && wordPage[pw]!=null){ const v=viewOf(wordPage[pw]); if(v!==view && !turning) turnTo(v) }
    if(i!==cur){ cur=i; if(!turning) markCurrent() }
    if(!seeking && audio.duration){ const a=audio.currentTime; $('prog').value=Math.round(1000*a/audio.duration); $('time').textContent=fmt(a)+' / '+fmt(audio.duration) }
  }
  requestAnimationFrame(tick);
}
// ---------- chapters ----------
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toast.h); toast.h=setTimeout(()=>t.classList.remove('on'),3500) }
function savePos(){ if(data && audio.currentTime>1) store.set('ra_pos_'+CH, audio.currentTime) }
function loadChapter(n, opts={}){
  n=Math.min(Math.max(1,n), chapters.length||13);
  if(data) savePos();
  return fetch('data/'+String(n).padStart(2,'0')+'.json').then(r=>r.json()).then(d=>{
    CH=n; data=d; words=[]; timed=[]; cur=-1; lit=null;
    for(const blk of d.blocks){ if(!blk.w) continue; blk.idx=[]; for(const [t,s,e] of blk.w){ blk.idx.push(words.length); words.push({t,s,e}) } }
    words.forEach((w,i)=>{ if(w.s!=null) timed.push(i) });
    timed.sort((a,b)=>words[a].s-words[b].s);
    sel.value=String(n); store.set('ra_ch', n);
    try{ history.replaceState(null,'','?ch='+n) }catch(e){}
    document.title=d.title+' — Read Along — Brother Paul';
    audio.src=d.audio;
    const resume = opts.fromStart? 0 : parseFloat(store.get('ra_pos_'+n))||0;
    const go=()=>{ if(resume>0) audio.currentTime=resume; relayout(); if(opts.play) play() };
    if(audio.readyState>=1) go(); else audio.addEventListener('loadedmetadata', go, {once:true});
    relayout();
    $('startLabel').innerHTML = resume>0 && !started ? '&#9654;&nbsp; Pick up where you left off' : '&#9654;&nbsp; Read along with Brother Paul';
    if('mediaSession' in navigator){ try{ navigator.mediaSession.metadata=new MediaMetadata({title:d.title,artist:'Brother Paul',album:"The Blood: Emmanuel's Veins"}) }catch(e){} }
  });
}
// ---------- controls ----------
let wake=null;
async function keepAwake(on){ try{ if(on && 'wakeLock' in navigator){ wake=await navigator.wakeLock.request('screen') } else if(!on && wake){ wake.release(); wake=null } }catch(e){} }
const setPlayIcon=()=>{ $('play').innerHTML = audio.paused? '&#9654;' : '&#10074;&#10074;' };
function play(){ started=true; $('start').style.display='none'; audio.play().catch(()=>{}) }
$('startBtn').onclick=play;
$('play').onclick=()=> audio.paused? play() : audio.pause();
$('back').onclick=()=>{ audio.currentTime=Math.max(0,audio.currentTime-10) };
$('fwd').onclick=()=>{ audio.currentTime=Math.min(audio.duration||0,audio.currentTime+10) };
$('prog').oninput=()=>{ seeking=true; if(audio.duration) $('time').textContent=fmt(audio.duration*$('prog').value/1000)+' / '+fmt(audio.duration) };
$('prog').onchange=()=>{ if(audio.duration) audio.currentTime=audio.duration*$('prog').value/1000; seeking=false };
const setScale=s=>{ scale=Math.min(1.6,Math.max(0.75,s)); store.set('ra_scale',scale); relayout() };
$('smaller').onclick=()=>setScale(scale-0.1);
$('bigger').onclick=()=>setScale(scale+0.1);
$('full').onclick=()=>{ const d=document.documentElement; if(!document.fullscreenElement){ (d.requestFullscreen||d.webkitRequestFullscreen||function(){}).call(d) } else document.exitFullscreen() };
sel.onchange=()=>{ const wasPlaying=!audio.paused||started; loadChapter(+sel.value,{play:wasPlaying}) };
book.addEventListener('click',e=>{ const w=e.target.closest('.w'); if(!w) return; const i=+w.dataset.i; if(words[i] && words[i].s!=null){ audio.currentTime=words[i].s; play() } });
audio.addEventListener('play',()=>{ setPlayIcon(); keepAwake(true) });
audio.addEventListener('pause',()=>{ setPlayIcon(); keepAwake(false); savePos() });
audio.addEventListener('ended',()=>{
  store.del('ra_pos_'+CH);
  if(CH<chapters.length){ const nx=chapters[CH]; toast('Next: '+nx.title); setTimeout(()=>loadChapter(CH+1,{play:true,fromStart:true}),1200) }
  else toast('The end. Thank you for reading along.');
});
setInterval(()=>{ if(!audio.paused) savePos() }, 5000);
document.addEventListener('keydown',e=>{ if(e.target===sel) return; if(e.code==='Space'){ e.preventDefault(); audio.paused?play():audio.pause() } if(e.key==='ArrowLeft') $('back').click(); if(e.key==='ArrowRight') $('fwd').click() });
let rt; window.addEventListener('resize',()=>{ clearTimeout(rt); rt=setTimeout(relayout,150) });
if('mediaSession' in navigator){ try{ navigator.mediaSession.setActionHandler('play',play); navigator.mediaSession.setActionHandler('pause',()=>audio.pause()) }catch(e){} }
// ---------- start ----------
fetch('data/chapters.json').then(r=>r.json()).then(list=>{
  chapters=list;
  sel.innerHTML=list.map(c=>'<option value="'+c.n+'">'+esc(c.title)+' ('+fmt(c.dur)+')</option>').join('');
  const q=new URLSearchParams(location.search);
  const n=parseInt(q.get('ch'))||parseInt(store.get('ra_ch'))||1;
  return (document.fonts? document.fonts.ready : Promise.resolve()).then(()=>loadChapter(n));
}).then(()=>requestAnimationFrame(tick));
})();
