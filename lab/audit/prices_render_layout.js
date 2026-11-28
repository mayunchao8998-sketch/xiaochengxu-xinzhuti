// 实际指导价 WXML/WXSS：补价胶囊独立，不嵌进列表卡；两列价表保持同宽。
const fs=require('fs'),path=require('path'),assert=require('assert');
const {chromium}=require('playwright');const root=path.join(__dirname,'../../miniprogram');
const css=s=>s.replace(/(-?[\d.]+)rpx/g,'$1px').replace(/(^|\})\s*page\s*\{/g,'$1body{');
let w=fs.readFileSync(path.join(root,'pages/prices/index.wxml'),'utf8').replace(/<!--[\s\S]*?-->/g,'')
 .replace(/\{\{pending.length\}\}/g,'2').replace(/\{\{item.label\}\}/g,'25mmHRB400E').replace(/\{\{item.mill\}\}/g,'3045').replace(/\{\{item.net\}\}/g,'3420')
 .replace(/\{\{[\s\S]*?\}\}/g,'').replace(/\b(view|block|picker)\b(?=[\s>])/g,'div').replace(/<\/(view|block|picker)>/g,'</div>').replace(/<text\b/g,'<span').replace(/<\/text>/g,'</span>');
(async()=>{const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 try{const pg=await b.newPage({viewport:{width:750,height:1334}});
 await pg.setContent('<style>body{margin:0}div{display:block}input{min-width:0}'+css(fs.readFileSync(path.join(root,'app.wxss'),'utf8'))+css(fs.readFileSync(path.join(root,'pages/prices/index.wxss'),'utf8'))+'</style>'+w);
 const r=await pg.evaluate(()=>{const f=document.querySelector('[bindtap="saveAllPending"]'),pins=[...document.querySelectorAll('.pin')];return {inCard:!!f.closest('.g3'),width:f.getBoundingClientRect().width,height:f.getBoundingClientRect().height,pins:pins.map(x=>x.getBoundingClientRect().width),sw:document.documentElement.scrollWidth};});
 assert.strictEqual(r.inCard,false,'补齐胶囊按预览独立在待补列表卡下面');assert.strictEqual(r.height,88);assert(r.width>680);assert.strictEqual(r.pins[0],r.pins[1]);assert.strictEqual(r.sw,750);
 await pg.screenshot({path:'/tmp/closeout-prices-layout-20261009.png',fullPage:true});console.log('指导价补价胶囊独立、价表两列等宽，浏览器布局通过（非微信真机）');
 }finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
