const fs=require('fs'),path=require('path'),assert=require('assert');const {chromium}=require('playwright');
const root=path.join(__dirname,'../../miniprogram');
const css=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/(-?[\d.]+)rpx/g,'$1px').replace(/(^|\})\s*page\s*\{/g,'$1body{');
let w=fs.readFileSync(path.join(root,'pages/inventory/index.wxml'),'utf8');
assert(w.indexOf('class="hero"')<w.indexOf('class="findrow"'));assert(w.indexOf('class="findrow"')<w.indexOf('class="btnrow"'));assert(w.includes('!loading && !error'));
w=w.replace(/<!--[\s\S]*?-->/g,'').replace(/\{\{[\s\S]*?\}\}/g,'').replace(/<\/?block\b[^>]*>/g,'').replace(/<([a-z][\w-]*)([^>]*?)\/>/g,(m,t,a)=>t==='input'?m:'<'+t+a+'></'+t+'>').replace(/\b(view|picker)\b(?=[\s>])/g,'div').replace(/<\/(view|picker)>/g,'</div>').replace(/<text\b/g,'<span').replace(/<\/text>/g,'</span>');
(async()=>{const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});try{const p=await b.newPage({viewport:{width:750,height:1334}});await p.setContent('<style>body{margin:0}div{display:block}'+css('app.wxss')+css('pages/inventory/index.wxss')+'</style>'+w);
const widths=await p.evaluate(()=>['.lookuplite','.expbtn'].map(q=>document.querySelector(q).getBoundingClientRect().width));assert(Math.abs(widths[0]-widths[1])<1);
await p.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}'});await p.evaluate(()=>document.querySelector('.page').classList.add('stale'));assert.strictEqual(await p.locator('.hero').evaluate(e=>getComputedStyle(e).opacity),'0.55');
await p.evaluate(()=>document.querySelector('.page').classList.add('lite'));for(const q of ['.hero','.house','.sheet','.stbar','.stbtn']){const s=await p.locator(q).first().evaluate(e=>{const c=getComputedStyle(e);return [c.backdropFilter,c.boxShadow];});assert.deepStrictEqual(s,['none','none'],q);}
console.log('库存：首屏/搜索/并排等宽工具/旧内容淡化/全部lite样式；辅助HTML非微信真机');}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
