/* Studio extension: loaded before app.js; state and operations are supplied by the editor. */
function installStudio(api){
  const $=id=>document.getElementById(id), esc=api.esc;
  let owner=null, selected=new Set(), base=-1, ticket=0, cropBounds=null, assetPage=0, assetIndex=null, assetMessages=null, assetSignature='', drawFrame=0, decodedSrc='', decodedImage=null, decodedPromise=null, applying=false;
  const p=()=>api.project(), valid=api.validImage;
  const standing=id=>api.standingFor(id), source=id=>standing(id)||p().images[id];
  const thumb=id=>api.thumbnailFor(id);
  const load=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
  function assets(){
    if(assetMessages!==p().messages||!assetIndex){
      assetMessages=p().messages;const names=new Map();
      for(const m of p().messages)if(p().images[m.icon]){if(!names.has(m.icon))names.set(m.icon,new Set());names.get(m.icon).add(m.speaker||'시스템');}
      assetIndex=[...names].map(([id,n])=>({id,name:[...n].join(' / ')}));
    }
    const q=$('assetSearch').value.trim().toLowerCase();
    return assetIndex.filter(a=>a.name.toLowerCase().includes(q));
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
  function draw(){if(!drawFrame)drawFrame=requestAnimationFrame(()=>{drawFrame=0;paint();});}
  async function paint(){
    const t=++ticket,v=settings(),src=source(base);
    try{
      if(decodedSrc!==src){decodedSrc=src;decodedImage=null;decodedPromise=load(src);}
      const i=decodedImage||await decodedPromise;if(t!==ticket||decodedSrc!==src)return;decodedImage=i;
      const c=$('cropSource'),ctx=c.getContext('2d'),pv=$('cropPreview'),pc=pv.getContext('2d'),r=rect(i,v);
      const scale=Math.min(c.width/i.naturalWidth,c.height/i.naturalHeight),w=i.naturalWidth*scale,h=i.naturalHeight*scale,x=(c.width-w)/2,y=(c.height-h)/2;
      cropBounds={x,y,w,h};ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(i,x,y,w,h);
      const rx=x+r.x*scale,ry=y+r.y*scale,rs=r.s*scale;
      ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(x,y,w,ry-y);ctx.fillRect(x,ry+rs,w,y+h-ry-rs);ctx.fillRect(x,ry,rx-x,rs);ctx.fillRect(rx+rs,ry,x+w-rx-rs,rs);
      ctx.strokeStyle='#83d5ff';ctx.lineWidth=2;ctx.strokeRect(rx,ry,rs,rs);
      pc.clearRect(0,0,pv.width,pv.height);pc.drawImage(i,r.x,r.y,r.s,r.s,0,0,pv.width,pv.height);
    }catch(e){if(t===ticket)for(const id of ['cropSource','cropPreview']){const c=$(id);c.getContext('2d').clearRect(0,0,c.width,c.height);}}
  }
  function renderAssets(force=false){
    if(owner!==p()){owner=p();selected=new Set();base=-1;assetPage=0;assetIndex=null;assetSignature='';decodedSrc='';decodedImage=null;decodedPromise=null;cropBounds=null;ticket++;$('assetSearch').value='';}
    const rows=assets(),pages=Math.max(1,Math.ceil(rows.length/40));
    assetPage=Math.max(0,Math.min(assetPage,pages-1));
    if(base<0&&rows.length){base=rows[0].id;selected.add(base);restoreSettings();}
    const shown=rows.slice(assetPage*40,(assetPage+1)*40);
    const sig=JSON.stringify([shown.map(a=>[a.id,a.name,selected.has(a.id),!!standing(a.id),!!p().crops[a.id]]),base,assetPage]);
    if(force||sig!==assetSignature){
      assetSignature=sig;
      $('assetList').innerHTML=shown.map(a=>{
        const url=api.previewImageUrl(a.id);
        return '<div class="asset-item '+(a.id===base?'active':'')+'"><input type="checkbox" data-asset-check="'+a.id+'" '+(selected.has(a.id)?'checked':'')+' aria-label="'+esc(a.name)+' 선택"><button type="button" data-asset-base="'+a.id+'"><img alt="" loading="lazy" data-preview-icon="'+a.id+'" '+(url?'src="'+url+'"':'')+'><span>'+esc(a.name)+'<small>#'+a.id+(standing(a.id)?' · 스탠딩':'')+'</small></span></button></div>';
      }).join('')||'<p class="help-text">이미지가 없습니다.</p>';
    }else for(const img of $('assetList').querySelectorAll('img[data-preview-icon]')){const url=api.previewImageUrl(Number(img.dataset.previewIcon));if(url&&img.getAttribute('src')!==url)img.src=url;}
    $('assetCount').textContent=selected.size+'개 선택 · '+rows.length+'개 이미지';
    $('assetPageLabel').textContent=(assetPage+1)+' / '+pages;
    $('assetPrev').disabled=assetPage===0;$('assetNext').disabled=assetPage>=pages-1;
    $('cropControls').hidden=base<0;
    $('applyCrop').disabled=applying||!selected.size;$('resetCrop').disabled=applying||!selected.size;
    if(base>=0&&(force||decodedSrc!==source(base)))draw();
  }
  async function apply(){
    if(applying)return;applying=true;
    const target=p(),v=settings(),ids=[...selected];$('applyCrop').disabled=true;let done=0,failed=0;
    try{for(const id of ids){
      const src=source(id);
      try{const i=await load(src);if(p()!==target)return;if(src!==source(id)){failed++;continue;}
        const r=rect(i,v),c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(i,r.x,r.y,r.s,r.s,0,0,256,256);
        target.crops[id]=c.toDataURL('image/png');target.cropSettings[id]={...v};done++;
      }catch(e){failed++;}
    }
    if(p()===target){api.changed();api.toast(done+'개 크롭 적용'+(failed?' · '+failed+'개 실패':''));}
    }finally{applying=false;renderAssets(true);}
  }
  function renderTabs(channels){
    const el=$('channelTabs'),current=api.channel(),items=['*',...p().includedChannels.filter(c=>channels.has(c))];
    const sig=JSON.stringify([items,current]);if(el.dataset.sig===sig)return;el.dataset.sig=sig;
    el.innerHTML=items.map(c=>'<button type="button" data-tab="'+esc(c)+'" aria-pressed="'+(current===c)+'">'+esc(c==='*'?'전체':c)+'</button>').join('');
  }
  function sync(stats){
    $('emptyToggle').checked=p().hideEmpty;$('emptyCount').textContent=stats.empty+'개 빈 대사';
    renderTabs(stats.channels);if(api.panel()==='images'&&!document.querySelector('.studio-layout').classList.contains('left-closed'))renderAssets();
  }
  $('emptyToggle').addEventListener('change',e=>{p().hideEmpty=e.target.checked;api.changed();});
  $('deleteEmpty').addEventListener('click',api.deleteEmpty);
  $('docsExportBtn').addEventListener('click',api.docsExport);
  $('docxExportBtn').addEventListener('click',api.docxExport);
  $('channelTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)api.setChannel(b.dataset.tab);});
  let assetSearchTimer=0;$('assetSearch').addEventListener('input',()=>{clearTimeout(assetSearchTimer);assetSearchTimer=setTimeout(()=>{assetPage=0;renderAssets();},120);});
  $('assetPrev').addEventListener('click',()=>{assetPage--;renderAssets();});$('assetNext').addEventListener('click',()=>{assetPage++;renderAssets();});
  $('selectAssets').addEventListener('click',()=>{assets().forEach(a=>selected.add(a.id));renderAssets();});
  $('clearAssets').addEventListener('click',()=>{selected.clear();renderAssets();});
  $('assetList').addEventListener('change',e=>{if(e.target.dataset.assetCheck===undefined)return;const id=+e.target.dataset.assetCheck;if(e.target.checked)selected.add(id);else selected.delete(id);renderAssets();});
  $('assetList').addEventListener('click',e=>{const b=e.target.closest('[data-asset-base]');if(b){base=+b.dataset.assetBase;restoreSettings();renderAssets(true);}});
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
  const narrow=matchMedia('(max-width: 1000px)');
  const setLeft=open=>{layout.classList.toggle('left-closed',!open);$('expandLeft').setAttribute('aria-expanded',String(open));if(open&&api.panel()==='images')renderAssets(true);if(!open){ticket++;decodedSrc='';decodedImage=null;decodedPromise=null;cropBounds=null;if(drawFrame){cancelAnimationFrame(drawFrame);drawFrame=0;}}};
  const setRight=open=>{layout.classList.toggle('right-closed',!open);$('inspector').classList.toggle('is-open',open);};
  function adapt(){setLeft(!narrow.matches);setRight(false);}
  adapt();narrow.addEventListener('change',adapt);
  $('collapseLeft').addEventListener('click',()=>setLeft(false));
  $('expandLeft').addEventListener('click',()=>{const open=layout.classList.contains('left-closed');if(open&&narrow.matches)setRight(false);setLeft(open);});
  $('collapseRight').addEventListener('click',()=>setRight(false));
  $('expandRight').addEventListener('click',()=>{const open=layout.classList.contains('right-closed');if(open&&narrow.matches)setLeft(false);setRight(open);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('avatarViewer').hidden)return;if(e.key==='Escape'&&narrow.matches){setLeft(false);setRight(false);}});
  return {sync,renderAssets:()=>renderAssets(true)};

}
function logShareSearch(){
  const entries=[...document.querySelectorAll('.share-entry')],q=document.getElementById('shareSearch'),ch=document.getElementById('shareChannel'),only=document.getElementById('shareOnly'),count=document.getElementById('shareCount');
  let hits=[],index=0,active=null,searchTimer=0;
  function activate(scroll){if(active)active.classList.remove('active-hit');active=null;if(hits.length){active=hits[index];active.classList.add('active-hit');if(scroll)hits[index].scrollIntoView({block:'center'});}count.textContent=hits.length?(index+1)+' / '+hits.length:'0 / 0';}
  function update(){
    const term=q.value.trim().toLowerCase();hits=[];index=0;
    for(const entry of entries){
      const marks=entry.querySelectorAll('mark');if(marks.length){marks.forEach(m=>m.replaceWith(document.createTextNode(m.textContent)));entry.normalize();}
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
  q.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(update,180);});
  [ch,only].forEach(e=>e.addEventListener('change',()=>{clearTimeout(searchTimer);update();}));
  for(const [id,delta] of [['sharePrev',-1],['shareNext',1]])document.getElementById(id).addEventListener('click',()=>{if(hits.length){index=(index+delta+hits.length)%hits.length;activate(true);}});
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&hits.length){e.preventDefault();index=(index+(e.shiftKey?-1:1)+hits.length)%hits.length;activate(true);}});
  update();
}
function logDocsHtml(p,rows,api){
  const esc=api.esc,br=s=>esc(s).replace(/\r\n|\r|\n/g,'<br>');
  const ink='#333333',paper='#ffffff';
  const readable=c=>{const hex=api.safeColor(c,'#555555');const v=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));return '#'+v.map(x=>Math.round(x*.62).toString(16).padStart(2,'0')).join('');};
  const accent=readable(p.accent);
  const ts='font-family:Arial,Malgun Gothic,sans-serif;font-size:11pt;line-height:1.6;color:'+ink+';';
  const block=s=>s?'<p style="'+ts+'">'+br(s)+'</p>':'';
  const content=rows.map(m=>{
    const chapter=p.chapters[m.id]?'<h2 style="color:'+accent+';font-size:16pt">'+br(p.chapters[m.id])+'</h2>':'';
    const st=api.channelStyle(m.channel),color=readable(m.color),src=api.thumbnailFor(m.icon),channelColor=api.safeColor(st.color,paper),bg=st.mode==='normal'||st.mode==='muted'?'#'+[1,3,5].map(i=>Math.round(255*.8+parseInt(channelColor.slice(i,i+2),16)*.2).toString(16).padStart(2,'0')).join(''):paper;
    const date=m.timestamp&&Number.isFinite(Date.parse(m.timestamp))?new Date(m.timestamp).toLocaleDateString('sv-SE').replaceAll('-','/'):m.time;
    const meta=(p.showTime&&date?' · '+date:'')+(p.showChannel?' · '+m.channel:'');
    if(m.centered)return chapter+'<p style="text-align:center;white-space:pre-wrap;'+ts+'">'+br(m.text)+'</p>';
    const avatar=api.validImage(src)&&p.layout!=='minimal'&&!m.system?'<td width="64" valign="top" style="padding:8px"><img src="'+src+'" width="'+p.avatar+'" height="'+p.avatar+'" alt=""></td>':'';
    return chapter+'<table width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;background-color:'+bg+';margin:0 0 8px"><tr>'+avatar+'<td valign="top" style="padding:8px;border-bottom:1px solid '+p.line+'"><p style="margin:0 0 4px;font-size:10pt;color:'+color+'"><strong>'+esc(m.speaker||'시스템')+'</strong><span style="color:'+ink+'">'+esc(meta)+'</span></p><p style="margin:0;'+ts+'">'+br(m.text)+'</p></td></tr></table>';
  }).join('');
  return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>'+esc(p.title)+'</title></head><body style="background-color:'+paper+';'+ts+'"><h1 style="font-size:24pt;color:'+accent+'">'+br(p.title)+'</h1>'+block(p.subtitle)+block(p.author)+(api.validImage(p.coverImage)?'<p><img src="'+p.coverImage+'" width="400" alt="표지"></p>':'')+p.coverObjects.map(o=>block(o.text)).join('')+block(p.preface)+content+block(p.postface)+'</body></html>';
}

/* Editable Word export: real embedded images instead of HTML data-URI imports. */
async function logDocsDocx(p,rows,api,Zip){
  if(!Zip)throw Error('DOCX 라이브러리가 로딩되지 않았습니다.');
  const zip=new Zip(),esc=s=>api.esc(String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,''));
  const hex=(c,f='#333333')=>api.safeColor(c,f).slice(1).toUpperCase();
  const text=(s,opt={})=>{
    const prop='<w:rPr>'+(opt.bold?'<w:b/>':'')+'<w:color w:val="'+hex(opt.color)+'"/><w:sz w:val="'+(opt.size||22)+'"/></w:rPr>';
    return String(s??'').split(/\r\n|\r|\n/).map((line,i)=>(i?'<w:r><w:br/></w:r>':'')+'<w:r>'+prop+'<w:t xml:space="preserve">'+esc(line)+'</w:t></w:r>').join('');
  };
  const para=(s,opt={})=>'<w:p><w:pPr><w:spacing w:after="'+(opt.after??100)+'"/>'+(opt.center?'<w:jc w:val="center"/>':'')+'</w:pPr>'+text(s,opt)+'</w:p>';
  const rels=[],media=new Map();let picId=0,failed=0;
  async function image(key,src,maxW,maxH,square=false){
    if(!api.validImage(src))return '';
    if(!media.has(key)){
      try{
        const im=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src;});
        const w=im.naturalWidth,h=im.naturalHeight,side=Math.min(w,h),sw=square?side:w,sh=square?side:h;
        const scale=Math.min(1,(square?512:1600)/Math.max(sw,sh)),canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
        canvas.getContext('2d').drawImage(im,square?(w-side)/2:0,square?(h-side)/2:0,sw,sh,0,0,canvas.width,canvas.height);
        const n=media.size+1,rid='rId'+n,name='image'+n+'.png';
        zip.file('word/media/'+name,canvas.toDataURL('image/png').split(',')[1],{base64:true});
        rels.push('<Relationship Id="'+rid+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/'+name+'"/>');
        media.set(key,{rid,w:canvas.width,h:canvas.height});
      }catch(e){failed++;media.set(key,null);}
    }
    const im=media.get(key);if(!im)return '';
    const scale=Math.min(maxW/im.w,maxH/im.h,1),cx=Math.round(im.w*scale*9525),cy=Math.round(im.h*scale*9525),id=++picId;
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+id+'" name="Picture '+id+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+id+'" name="Image '+id+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+im.rid+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  // White document paper avoids invisible text when Docs ignores page background.
  function readable(c){
    const h=hex(c),v=[0,2,4].map(n=>parseInt(h.slice(n,n+2),16));
    const lum=v.reduce((s,x,i)=>s+[.2126,.7152,.0722][i]*(x/255<=.04045?x/255/12.92:((x/255+.055)/1.055)**2.4),0);
    return lum>.18?'#'+v.map(x=>Math.round(x*.58).toString(16).padStart(2,'0')).join(''):'#'+h;
  }
  const content=[para(p.title,{bold:true,size:42,center:true,color:readable(p.accent)}),para(p.subtitle,{center:true}),para(p.author,{center:true})];
  const cover=await image('cover',p.coverImage,480,480);
  if(cover)content.push('<w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+cover+'</w:p>');
  for(const o of p.coverObjects)content.push(para(o.text,{center:true,color:readable(o.color)}));
  if(p.preface)content.push(para(p.preface));
  for(const m of rows){
    if(p.chapters[m.id])content.push(para(p.chapters[m.id],{bold:true,size:30,color:readable(p.accent),after:180}));
    if(m.centered){content.push(para(m.text,{center:true,size:26,after:180}));continue;}
    const src=api.thumbnailFor(m.icon),avatar=!m.system&&p.layout!=='minimal'?await image('icon'+m.icon,src,p.avatar,p.avatar,true):'';
    const date=m.timestamp&&Number.isFinite(Date.parse(m.timestamp))?new Date(m.timestamp).toLocaleDateString('sv-SE').replaceAll('-','/'):m.time;
    const meta=(p.showTime&&date?' · '+date:'')+(p.showChannel?' · '+m.channel:'');
    const body='<w:p><w:pPr><w:spacing w:after="50"/></w:pPr>'+text(m.speaker||'시스템',{bold:true,color:readable(m.color),size:20})+text(meta,{color:'#666666',size:18})+'</w:p>'+para(m.text,{after:100});
    const tc=(w,inside)=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>'+inside+'</w:tc>';
    content.push('<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="4" w:color="DDDDDD"/></w:tblBorders></w:tblPr><w:tblGrid>'+(avatar?'<w:gridCol w:w="1200"/>':'')+'<w:gridCol w:w="'+(avatar?7800:9000)+'"/></w:tblGrid><w:tr>'+(avatar?tc(1200,'<w:p>'+avatar+'</w:p>'):'')+tc(avatar?7800:9000,body)+'</w:tr></w:tbl><w:p><w:pPr><w:spacing w:after="0" w:line="40" w:lineRule="exact"/></w:pPr></w:p>');
  }
  if(p.postface)content.push(para(p.postface));
  const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  zip.file('[Content_Types].xml',xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels',xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels',xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rels.join('')+'</Relationships>');
  zip.file('word/document.xml',xml+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+content.join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>');
  return {blob:await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'}),failed};
}
