const {chromium}=require('playwright-core'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{
const browser=await chromium.launch({headless:true,executablePath:path.join(process.env.LOCALAPPDATA,'ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe'),args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 const page=await browser.newPage()
 page.on('pageerror',e=>console.log('ERROR',e.message,e.stack?.slice(0,240)))
 page.on('console',m=>{if(m.type()!=='log')console.log(m.type(),m.text().slice(0,240))})
 const size=async (width,height)=>page.setViewportSize({width,height})
 const click=async s=>page.locator(s).first().click({timeout:3500})
 const shot=async (name,ms=900)=>{
  await page.waitForTimeout(ms)
  await page.screenshot({path:name+'.png',fullPage:true,timeout:8000})
  console.log(name,await page.evaluate(()=>{let b=document.querySelector('#story').getBoundingClientRect(),f=document.querySelector('footer').getBoundingClientRect();return [b.left,b.width,b.y,b.bottom, f.top,document.body.scrollWidth,document.querySelector('#load')?.innerText]}))
 }
 await size(1180,750)
 await page.goto(pathToFileURL(path.resolve('../../../index.html')).href)
 await page.waitForSelector('#load',{state:'detached',timeout:9500}).catch(()=>{})
 let args=process.argv.slice(2)
 for(let arg of args){
 if(arg==='home')await shot('home')
 if(arg==='clicks'){
   await page.emulateMedia({reducedMotion:'reduce'})
   const check=async (s,cond)=>{const t=await page.locator(s).innerText();console.log(s,t,cond.test(t)?'PASS':'FAIL')}
   const wait=ms=>page.waitForTimeout(ms||470)
   const drag=async (x,y,dx,dy)=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:5});await wait(250)}
   await wait(1200);let spot=await page.locator('.spot').first().boundingBox();await page.mouse.click(spot.x+spot.width/2,spot.y+spot.height/2);await wait(250);await check('h2',/一高一低/);await wait()
   await drag(650,259,38,35);await check('#hint',/%/);await page.mouse.up();await wait(380)
   await click('#parts button:nth-child(2)');await wait();await click('#experiment button:nth-child(2)');await check('#experiment',/B/)
   await click('#parts button:nth-child(3)');await wait();await drag(725,345,15,15);await check('#hint',/方向/);await page.mouse.up()
   await click('#parts button:nth-child(4)');await shot('shoulder');await drag(978,300,0,51);await check('#experiment',/[1-9][0-9]%/);await page.mouse.up()
   await click('#parts button:nth-child(5)');await wait();await click('.switch')
   await click('nav button:nth-child(2)');await wait();await click('#fold');await page.waitForFunction(()=>['0','100'].includes(document.querySelector('.roller input').value)&&document.querySelector('.roller input').value===(document.querySelector('#fold').innerText==='展开'?'0':'100'),null,{timeout:4500});await check('#fold',/展开/);await check('#experiment',/0%/)
   await click('#fold');await page.waitForFunction(()=>['0','100'].includes(document.querySelector('.roller input').value)&&document.querySelector('.roller input').value===(document.querySelector('#fold').innerText==='展开'?'0':'100'),null,{timeout:4500});await check('#experiment',/100%/)
   await click('#parts button:nth-child(2)');await shot('rubber')
   await click('#parts button:nth-child(3)');await shot('axis')
   await page.keyboard.press('Escape');await check('h1',/不必低头/)
   await click('#sound');await click('#plus');await wait();await click('#reset')
   await click('nav button:nth-child(3)');await click('#parts button:nth-child(2)');await check('#parts',/继续/);await click('.cta');await click('#action .link');await check('h2',/前方/)
 }
 if(arg==='wide'){await size(1440,900);await shot('wide')}
 if(arg==='mobile'){await size(390,844);await click('#home');await shot('phone')}
 if(arg==='small'){await size(360,740);await click('#home');await shot('small')}
 if(arg==='desk'){await size(1180,750);await click('#home')}
 if(arg==='parts'){for(let i=1;i<=5;i++){await click('#parts button:nth-child('+i+')');await shot((page.viewportSize().width<822?'m':'')+'p'+i,1350)}}
 if(arg==='explode'){await click('nav button:nth-child(2)');await shot((page.viewportSize().width<822?'m':'')+'explode',1500);await click('#parts button:nth-child(4)');await shot((page.viewportSize().width<822?'m':'')+'motor',1200)}
 if(arg==='ride'){await click('nav button:nth-child(3)');await shot((page.viewportSize().width<822?'m':'')+'ride',1500);await click('.cta');await shot((page.viewportSize().width<822?'m':'')+'finish')}
 }
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
