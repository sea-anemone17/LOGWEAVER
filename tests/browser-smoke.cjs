const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const server=http.createServer((req,res)=>{
  const filename=new URL(req.url,'http://localhost').pathname.replace(/^\/+/,'')||'index.html';
  const file=path.resolve(filename);
  if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',filename.endsWith('.js')?'text/javascript':filename.endsWith('.css')?'text/css':'text/html; charset=utf-8');
  res.end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try{
    for(const width of [1440,850,390]){
      const context=await browser.newContext({viewport:{width,height:850}});
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('https://cdn.jsdelivr.net/**',route=>route.abort());
      await page.goto(url);
      await page.waitForFunction(()=>document.getElementById('saveStatus').textContent.includes('준비'));
      const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=120;c.height=240;const x=c.getContext('2d');x.fillStyle='#d99aab';x.fillRect(0,0,120,240);return c.toDataURL();});
      const fixture={messages:Array.from({length:1001},(_,i)=>({name:'PC',text:i===1000?'PRIVATE_ONLY':'message '+i,channelName:i===1000?'HO1':'메인',iconImage:'a',createdAt:1795219200000+i})),images:{a:image}};
      await page.locator('#sourceInput').setInputFiles({name:'session.json.txt',mimeType:'text/plain',buffer:Buffer.from(JSON.stringify(fixture))});
      await page.waitForFunction(()=>document.querySelectorAll('#previewRows [data-msg-id]').length===100);
      await page.waitForFunction(()=>document.querySelector('#previewRows [data-avatar-id]').style.backgroundImage.includes('blob:'));
      assert.equal(await page.locator('#pageLabel').innerText(),'1 / 10 · 1,000개');
      await page.locator('#loadMoreBtn').click();
      assert.equal(await page.locator('#previewRows [data-msg-id]').count(),100);
      assert.ok((await page.locator('#previewRows').innerText()).includes('message 100'));
      await page.locator('#searchInput').fill('message 999');
      await page.waitForFunction(()=>document.querySelectorAll('#previewRows [data-msg-id]').length===1);
      await page.locator('#previewRows [data-msg-id]').click();
      await page.locator('#editMessageText').fill('updated');
      await page.locator('#saveMessageBtn').click();
      await page.locator('#collapseRight').click();
      await page.locator('#searchInput').fill('');
      await page.waitForFunction(()=>document.querySelectorAll('#previewRows [data-msg-id]').length===100);
      await page.waitForFunction(()=>document.getElementById('saveStatus').textContent.includes('자동 저장됨'));
      await page.reload();
      await page.waitForFunction(()=>document.querySelectorAll('#previewRows [data-msg-id]').length===100);
      await page.locator('#searchInput').fill('updated');
      await page.waitForFunction(()=>document.querySelector('#previewRows').innerText.includes('updated'));
      if(width<=1000){await page.locator('#expandLeft').click();assert.ok(await page.locator('.studio-sidebar').isVisible());}
      await page.locator('[data-panel="images"]').click();
      await page.waitForFunction(()=>document.querySelector('#assetList img')?.getAttribute('src')?.startsWith('blob:'));
      await page.locator('#applyCrop').click();
      await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('크롭 적용'));
      await page.locator('#collapseLeft').click();
      await page.locator('#previewRows [data-avatar-id]').click();
      assert.ok(await page.locator('#avatarViewer').isVisible());
      await page.locator('#avatarViewerClose').click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errors,[]);
      await context.close();
      console.log('Passed viewport',width);
    }
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
