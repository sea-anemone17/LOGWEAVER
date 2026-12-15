/* Studio extension: loaded before app.js; state and operations are supplied by the editor. */
function installStudio(api){
  const $=id=>document.getElementById(id), esc=api.esc;
  let owner=null, selected=new Set(), base=-1, ticket=0, cropBounds=null;
  const p=()=>api.project(), valid=api.validImage;
  const standing=id=>api.standingFor(id), source=id=>standing(id)||p().images[id];
  const thumb=id=>api.thumbnailFor(id);
  const load=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
  function assets(){
    const names=new Map();
    for(const m of p().messages)if(valid(p().images[m.icon])){
      if(!names.has(m.icon))names.set(m.icon,new Set());
      names.get(m.icon).add(m.speaker||'시스템');
    }
    const q=$('assetSearch').value.trim().toLowerCase();
    return [...names].map(([id,n])=>({id,name:[...n].join(' / ')})).filter(a=>a.name.toLowerCase().includes(q));
  }
  function settings(){return {x:+$('cropX').value,y:+$('cropY').value,z:+$('cropZoom').value};}
  function restoreSettings(){
    const v=p().cropSettings[base]||{x:50,y:35,z:1};
    $('cropX').value=v.x;$('cropY').value=v.y;$('cropZoom').value=v.z;
  }
  function rect(i,v){
    const w=i.naturalWidth,h=i.naturalHeight,s=Math.min(w,h)/v.z;
    return {x:Math.max(0,Math.min(w-s,w*v.x/100-s/2)),y:Math.max(0,Math.min(h-s,h*v.y/100-s/2)),s};
  }
  async function draw(){
    const t=++ticket,v=settings();
    try{
      const i=await load(source(base));if(t!==ticket)return;
      const c=$('cropSource'),ctx=c.getContext('2d'),pv=$('cropPreview'),pc=pv.getContext('2d'),r=rect(i,v);
      const scale=Math.min(c.width/i.naturalWidth,c.height/i.naturalHeight),w=i.naturalWidth*scale,h=i.naturalHeight*scale,x=(c.width-w)/2,y=(c.height-h)/2;
      cropBounds={x,y,w,h};ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(i,x,y,w,h);
      const rx=x+r.x*scale,ry=y+r.y*scale,rs=r.s*scale;
      ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(x,y,w,ry-y);ctx.fillRect(x,ry+rs,w,y+h-ry-rs);ctx.fillRect(x,ry,rx-x,rs);ctx.fillRect(rx+rs,ry,x+w-rx-rs,rs);
      ctx.strokeStyle='#83d5ff';ctx.lineWidth=2;ctx.strokeRect(rx,ry,rs,rs);
      pc.clearRect(0,0,pv.width,pv.height);pc.drawImage(i,r.x,r.y,r.s,r.s,0,0,pv.width,pv.height);
    }catch(e){if(t===ticket)for(const id of ['cropSource','cropPreview']){const c=$(id);c.getContext('2d').clearRect(0,0,c.width,c.height);}}
  }
  function renderAssets(){
    if(owner!==p()){owner=p();selected=new Set();base=-1;$('assetSearch').value='';}
    const rows=assets();if(base<0&&rows.length){base=rows[0].id;selected.add(base);restoreSettings();}
    $('assetList').innerHTML=rows.map(a=>'<div class="asset-item '+(a.id===base?'active':'')+'"><input type="checkbox" data-asset-check="'+a.id+'" '+(selected.has(a.id)?'checked':'')+' aria-label="'+esc(a.name)+' 선택"><button type="button" data-asset-base="'+a.id+'"><img alt="" src="'+thumb(a.id)+'"><span>'+esc(a.name)+'<small>#'+a.id+(standing(a.id)?' · 스탠딩':'')+'</small></span></button></div>').join('')||'<p>이미지가 없습니다.</p>';
    $('assetCount').textContent=selected.size+'개 선택';$('cropControls').hidden=base<0;
    $('applyCrop').disabled=!selected.size;$('resetCrop').disabled=!selected.size;
    if(base>=0)draw();
  }
  async function apply(){
    const target=p(),v=settings(),ids=[...selected];$('applyCrop').disabled=true;let done=0,failed=0;
    for(const id of ids){
      const src=source(id);
      try{const i=await load(src);if(p()!==target)return;if(src!==source(id)){failed++;continue;}
        const r=rect(i,v),c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(i,r.x,r.y,r.s,r.s,0,0,256,256);
        target.crops[id]=c.toDataURL('image/png');target.cropSettings[id]={...v};done++;
      }catch(e){failed++;}
    }
    if(p()===target){api.changed();api.toast(done+'개 크롭 적용'+(failed?' · '+failed+'개 실패':''));}
  }
  function renderTabs(){
    const el=$('channelTabs'),current=api.channel(),items=['*',...p().includedChannels.filter(c=>p().messages.some(m=>m.channel===c))];
    const sig=JSON.stringify([items,current]);if(el.dataset.sig===sig)return;el.dataset.sig=sig;
    el.innerHTML=items.map(c=>'<button type="button" data-tab="'+esc(c)+'" aria-pressed="'+(current===c)+'">'+esc(c==='*'?'전체':c)+'</button>').join('');
  }
  function sync(){
    $('emptyToggle').checked=p().hideEmpty;$('emptyCount').textContent=p().messages.filter(api.emptyMessage).length+'개 빈 대사';
    renderTabs();if(api.panel()==='images')renderAssets();
  }
  $('emptyToggle').addEventListener('change',e=>{p().hideEmpty=e.target.checked;api.changed();});
  $('deleteEmpty').addEventListener('click',api.deleteEmpty);
  $('docsExportBtn').addEventListener('click',api.docsExport);
  $('channelTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)api.setChannel(b.dataset.tab);});
  $('assetSearch').addEventListener('input',renderAssets);
  $('selectAssets').addEventListener('click',()=>{assets().forEach(a=>selected.add(a.id));renderAssets();});
  $('clearAssets').addEventListener('click',()=>{selected.clear();renderAssets();});
  $('assetList').addEventListener('change',e=>{if(e.target.dataset.assetCheck===undefined)return;const id=+e.target.dataset.assetCheck;if(e.target.checked)selected.add(id);else selected.delete(id);renderAssets();});
  $('assetList').addEventListener('click',e=>{const b=e.target.closest('[data-asset-base]');if(b){base=+b.dataset.assetBase;restoreSettings();renderAssets();}});
  for(const id of ['cropX','cropY','cropZoom'])$(id).addEventListener('input',draw);
  $('applyCrop').addEventListener('click',apply);
  $('resetCrop').addEventListener('click',()=>{selected.forEach(id=>{delete p().crops[id];delete p().cropSettings[id];});restoreSettings();api.changed();});
  $('viewAsset').addEventListener('click',e=>api.openAvatarViewer(base,e.currentTarget));
  $('assetStandingInput').addEventListener('change',e=>{
    const f=e.target.files[0],target=p(),id=base;e.target.value='';if(!f||id<0)return;
    if(!/^image\/(?:png|jpeg|webp|gif)$/.test(f.type)||f.size>12*1024*1024)return api.toast('지원 이미지 형식, 최대 12MB를 확인해 주세요.');
    const reader=new FileReader();reader.onload=()=>{if(p()!==target||!valid(reader.result))return;target.standings[id]=reader.result;delete target.crops[id];delete target.cropSettings[id];restoreSettings();api.changed();api.toast('스탠딩 등록 완료');};reader.onerror=()=>api.toast('이미지 읽기 실패');reader.readAsDataURL(f);
  });
  const canvas=$('cropSource');
  function moveCrop(e){
    if(!cropBounds)return;
    const b=canvas.getBoundingClientRect(),v=cropBounds;
    const x=(e.clientX-b.left)*canvas.width/b.width,y=(e.clientY-b.top)*canvas.height/b.height;
    $('cropX').value=Math.max(0,Math.min(100,(x-v.x)/v.w*100));
    $('cropY').value=Math.max(0,Math.min(100,(y-v.y)/v.h*100));draw();
  }
  canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);moveCrop(e);});
  canvas.addEventListener('pointermove',e=>{if(canvas.hasPointerCapture(e.pointerId))moveCrop(e);});
  const layout=document.querySelector('.studio-layout');
  for(const side of ['left','right']){
    const handle=document.createElement('div'),dock=side==='left'?document.querySelector('.studio-sidebar'):$('inspector');
    handle.className='dock-resize '+side;handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-label',side==='left'?'왼쪽 패널 너비':'오른쪽 패널 너비');handle.setAttribute('aria-orientation','vertical');
    handle.setAttribute('aria-valuemin','210');handle.setAttribute('aria-valuemax','480');handle.setAttribute('aria-valuenow',side==='left'?'296':'260');
    layout.append(handle);
    const setWidth=n=>{const other=side==='left'?$('inspector'):document.querySelector('.studio-sidebar');const max=Math.max(210,Math.min(480,layout.clientWidth-other.getBoundingClientRect().width-320));n=Math.round(Math.max(210,Math.min(max,n)));layout.style.setProperty('--'+side,n+'px');handle.setAttribute('aria-valuenow',String(n));};
    let start=0,width=0;
    handle.addEventListener('pointerdown',e=>{start=e.clientX;width=dock.getBoundingClientRect().width;handle.setPointerCapture(e.pointerId);});
    handle.addEventListener('pointermove',e=>{if(handle.hasPointerCapture(e.pointerId))setWidth(width+(e.clientX-start)*(side==='left'?1:-1));});
    handle.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();setWidth(dock.getBoundingClientRect().width+(e.key==='ArrowRight'?16:-16)*(side==='left'?1:-1));}});
  }
  $('collapseLeft').addEventListener('click',()=>{layout.classList.add('left-closed');$('expandLeft').hidden=false;});
  $('expandLeft').addEventListener('click',()=>{layout.classList.remove('left-closed');$('expandLeft').hidden=true;});
  $('collapseRight').addEventListener('click',()=>{layout.classList.add('right-closed');$('inspector').classList.remove('is-open');});
  $('expandRight').addEventListener('click',()=>{layout.classList.remove('right-closed');$('inspector').classList.add('is-open');});
  return {sync,renderAssets};
}
function logShareSearch(){
  const entries=[...document.querySelectorAll('.share-entry')],q=document.getElementById('shareSearch'),ch=document.getElementById('shareChannel'),only=document.getElementById('shareOnly'),count=document.getElementById('shareCount');
  let hits=[],index=0;
  function activate(scroll){entries.forEach(e=>e.classList.remove('active-hit'));if(hits.length){hits[index].classList.add('active-hit');if(scroll)hits[index].scrollIntoView({block:'center'});}count.textContent=hits.length?(index+1)+' / '+hits.length:'0 / 0';}
  function update(){
    const term=q.value.trim().toLowerCase();hits=[];index=0;
    for(const entry of entries){
      entry.querySelectorAll('mark').forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));entry.normalize();
      const allowed=!ch.value||entry.dataset.channel===ch.value;
      const nodes=[...entry.querySelectorAll('.log-name,.log-text,.log-system')];let match=false;
      if(term&&allowed)for(const node of nodes){
        const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),parts=[];while(walker.nextNode())parts.push(walker.currentNode);
        for(const t of parts){const s=t.nodeValue,low=s.toLowerCase();let at=0,pos=low.indexOf(term);if(pos<0)continue;match=true;const f=document.createDocumentFragment();while(pos>=0){f.append(s.slice(at,pos));const m=document.createElement('mark');m.textContent=s.slice(pos,pos+term.length);f.append(m);at=pos+term.length;pos=low.indexOf(term,at);}f.append(s.slice(at));t.replaceWith(f);}
      }
      entry.hidden=!allowed||(only.checked&&!!term&&!match);if(match)hits.push(entry);
    }
    activate(false);
  }
  [q,ch,only].forEach(e=>e.addEventListener(e===q?'input':'change',update));
  for(const [id,delta] of [['sharePrev',-1],['shareNext',1]])document.getElementById(id).addEventListener('click',()=>{if(hits.length){index=(index+delta+hits.length)%hits.length;activate(true);}});
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&hits.length){e.preventDefault();index=(index+(e.shiftKey?-1:1)+hits.length)%hits.length;activate(true);}});
  update();
}
function logDocsHtml(p,rows,api){
  const esc=api.esc,br=s=>esc(s).replace(/\r\n|\r|\n/g,'<br>');
  const ink=p.ink,paper=p.paper,accent=p.accent;
  const ts='font-family:Arial,Malgun Gothic,sans-serif;font-size:11pt;line-height:1.6;color:'+ink+';';
  const block=s=>s?'<p style="'+ts+'">'+br(s)+'</p>':'';
  const content=rows.map(m=>{
    const chapter=p.chapters[m.id]?'<h2 style="color:'+accent+';font-size:16pt">'+br(p.chapters[m.id])+'</h2>':'';
    const st=api.channelStyle(m.channel),color=api.safeColor(m.color,accent),src=api.thumbnailFor(m.icon),bg=st.mode==='normal'||st.mode==='muted'?api.safeColor(st.color,paper):paper;
    const meta=(p.showTime&&m.time?' · '+m.time:'')+(p.showChannel?' · '+m.channel:'');
    const avatar=api.validImage(src)&&p.layout!=='minimal'&&!m.system?'<td width="64" valign="top" style="padding:8px"><img src="'+src+'" width="'+p.avatar+'" height="'+p.avatar+'" alt=""></td>':'';
    return chapter+'<table width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;background-color:'+bg+';margin:0 0 8px"><tr>'+avatar+'<td valign="top" style="padding:8px;border-bottom:1px solid '+p.line+'"><p style="margin:0 0 4px;font-size:10pt;color:'+color+'"><strong>'+esc(m.speaker||'시스템')+'</strong><span style="color:'+ink+'">'+esc(meta)+'</span></p><p style="margin:0;'+ts+'">'+br(m.text)+'</p></td></tr></table>';
  }).join('');
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>'+esc(p.title)+'</title></head><body style="background-color:'+paper+';'+ts+'"><h1 style="font-size:24pt;color:'+accent+'">'+br(p.title)+'</h1>'+block(p.subtitle)+block(p.author)+(api.validImage(p.coverImage)?'<p><img src="'+p.coverImage+'" width="400" alt="표지"></p>':'')+p.coverObjects.map(o=>block(o.text)).join('')+block(p.preface)+content+block(p.postface)+'</body></html>';
}
