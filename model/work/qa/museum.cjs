const {chromium}=require('playwright-core'),path=require('path'),{pathToFileURL}=require('url'),assert=require('assert')
;(async()=>{
const browser=await chromium.launch({headless:true,executablePath:path.join(process.env.LOCALAPPDATA,'ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe'),args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
const page=await browser.newPage({reducedMotion:'reduce'}),errors=[]
page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
await page.goto(pathToFileURL(path.resolve('../../../index.html')).href)
await page.waitForSelector('#load',{state:'detached',timeout:10000})
const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:'tour-'+page.viewportSize().width+name+'.png'})}
const click=s=>page.locator(s).first().click({timeout:3500})
const pct=()=>page.locator('#narrative-bar').evaluate(e=>e.style.getPropertyValue('--progress'))
for(let i=2;i<process.argv.length;i+=2){
 const width=+process.argv[i],height=+process.argv[i+1]
 await page.setViewportSize({width,height})
 assert.equal(await page.locator('button:visible').count(),1);assert.equal(await page.locator('.spot').count(),0)
 await shot('intro');await click('#start-tour');await shot('one')
 let dims=await page.evaluate(()=>{
  let info=[],btn=s=>document.querySelector(s),rect=s=>btn(s).getBoundingClientRect()
  for(let mode of ['explore','explode']){
    btn('nav [data-mode='+mode+']').click()
    let n=mode==='explore'?5:4
    for(let i=0;i<n;i++){
      document.querySelectorAll('#parts button')[i].click()
      let val=btn('#narrative-bar').getAttribute('aria-valuenow')
      if(+val!==Math.round(i/(n-1)*100))throw Error('progress '+val)
      for(let j of [...document.querySelectorAll('.read-link'),null]){
        if(j)j.click()
        if(btn('#copy').innerText.includes('**'))throw Error('unformatted')
        info.push([mode,i,j?.textContent,Math.round((rect('#narrative-bar').top<100?rect('footer'):rect('#narrative-bar')).top-rect('#action').bottom),Math.round(rect('#story').top-rect('nav').bottom)])
      }
    }
  }return info
 })
 console.log(width,Math.min(...dims.map(r=>r[3])),Math.min(...dims.map(r=>r[4])),dims.filter(r=>r[3]<3||r[4]<3))
 await shot('inside')
 await click('nav [data-mode=explore]');await page.locator('.read-link').last().click();await shot('goal')
 await click('nav [data-mode=ride]');await click('#parts button:nth-child(2)');await page.waitForTimeout(1200);console.log('moving',await pct());assert.notEqual(await pct(),'0%')
 await click('#action .cta');assert.equal(await pct(),'100%');await click('#action .cta');assert.equal(await pct(),'0%')
}
assert.equal(errors.length,0)
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
