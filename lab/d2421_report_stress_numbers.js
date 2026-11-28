// d2421 · report 压测数字完整显示：12 位金额在 320pt（640px）渲染后逐个数字节点检查
// 单行（高 ≤1.5 倍行高）、同行相邻数字包围盒不重叠、不超出父容器右边、整页不横向溢出
// 窄屏媒体查询在渲染器里（1rpx=1px）触发不了，渲染时只在内存里把 340px 换成 700px，不碰源文件
// MUT=1 大数格回两列并去掉 nowrap；MUT=2 规格表回窄屏一行表并去掉 nowrap；MUT=3 谁卖的毛利列回 30% 并去掉 nowrap；MUT=4 表头行不收起；MUT=5 谁卖的列间距去掉（反证都要红）；另查同行相邻数字间距 ≥16px；反证在渲染出的 html 上改，不碰源文件
const fs = require('fs'), path = require('path'), http = require('http'), { spawn } = require('child_process'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const N='山西晋钢国际贸易有限责任公司第三分公司钢材仓储配送中心二号库区', SPEC='HRB400E Φ25 12m 盘螺', AMT='12,345,678.90', TON='12,345.678';
const MUT = process.env.MUT || '';
const { pageHtml } = require('./e5b_expand');
const DATA = {lite:false,loading:false,kind:'week',noCustom:false,v:{ok:true,stamps:{asOf:'截至 10-17 18:00',ver:'口径 FIFO',full:true,cmp:'对比上周'},con:{pre:'毛利比上周多了 ',amt:AMT+' 元',post:'，主因是 '+SPEC,cls:'up',note:N},cards:[{key:'a',label:'出库吨',val:TON,unit:'吨',cmp:'+'+TON,cmpCls:'up'},{key:'b',label:'毛利',val:AMT,unit:'元',cmp:AMT,cmpCls:'up'},{key:'c',label:'均售价',val:AMT,unit:'元',cmp:'',cmpCls:''},{key:'d',label:'待办',val:'999+',unit:'',cmp:'',cmpCls:''}],alerts:[N+'有 999+ 张单没传齐'],after:{v:AMT},pending:TON,specs:{rows:[{key:'1',i:0,name:SPEC,tons:TON,price:AMT,cost:AMT,gpt:AMT,gross:AMT,tap:true}],tot:{tons:TON,price:AMT,cost:AMT,gpt:AMT,gross:AMT}},managers:[{key:'1',name:N,tons:TON,gross:AMT,cmp:'+'+AMT,cmpCls:'up',tap:true}],cw:'较上周'},aiCards:[],badN:0};
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d2421】report 12 位压测数字完整显示' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
let html = pageHtml('pages/report/index', DATA, true).replace('max-width:340px', 'max-width:700px');
const must = (a, b) => { if (!html.includes(a)) throw new Error('反证定位串不在渲染结果里：' + a); html = html.replace(a, b); };
if (MUT === '5') must('minmax(0,1fr) 176px 200px 32px', 'minmax(0,1fr) 150px 150px 32px');   // 问965 E：数列压窄到 150，同行相邻数字间距 <16
if (MUT === '4') { must('minmax(0,1fr) 176px 200px 32px', 'minmax(0,1fr) 60px 60px 32px'); must('.tr.th .c{ font-size:var(--fs-1); white-space:nowrap;', '.tr.th .c{ font-size:var(--fs-1); white-space:normal;'); }   // 问965 E：表头列压窄且可折行（表头必须一行）
if (MUT === '1') { must('.kv{ white-space:nowrap;', '.kv{ overflow-wrap:anywhere;'); must('.kc{ width:100%; }', ''); must('.kc .kv{ font-size:48px; }', ''); }   // 回到两列大数格且数字可断
if (MUT === '2') { must('minmax(0,1fr) 176px 200px 32px', 'minmax(0,1fr) 60px 60px 32px'); must('text-align:right; white-space:nowrap; font-variant-numeric', 'text-align:right; overflow-wrap:anywhere; font-variant-numeric'); }   // 问965 E：数列压窄且数字可断
if (MUT === '3') must('176px 200px 32px', '176px 60px 32px');   // 问965 E：毛利列压窄
const tmp = path.join(os.tmpdir(), 'd2421-' + process.pid + '.html'); fs.writeFileSync(tmp, require('./_rpxfit.js').fit(html, 640));   // 问1049：640＝320pt，按 1rpx＝640÷750 px 缩（缩在反证改写之后，定位串仍是原样 rpx 数）
const W = 640, PORT = 9300 + (process.pid % 500), UD = require('./_tmpclean.js').track(path.join(os.tmpdir(), 'd2421ud' + process.pid));
const get = u => new Promise((res, rej) => http.get(u, r => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(b)); }).on('error', rej));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PROBE = `(()=>{const out={bad:[],n:0,sw:document.documentElement.scrollWidth};
const isNum=t=>/^[+\\-]?\\d[\\d,]*(\\.\\d+)?\\+?(\\s*(吨|元|件|张|%))?$/.test(t.trim());
const rects=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
while(n=w.nextNode()){const t=n.nodeValue;if(!t.trim()||!isNum(t))continue;const el=n.parentElement;if(!el||el.offsetParent===null&&getComputedStyle(el).position!=='fixed')continue;
 const r=document.createRange();r.selectNodeContents(n);const rs=[...r.getClientRects()].filter(x=>x.width>0);if(!rs.length)continue;out.n++;
 const lh=parseFloat(getComputedStyle(el).lineHeight)||parseFloat(getComputedStyle(el).fontSize)*1.3;
 const top=Math.min(...rs.map(x=>x.top)),bot=Math.max(...rs.map(x=>x.bottom)),left=Math.min(...rs.map(x=>x.left)),right=Math.max(...rs.map(x=>x.right));
 if(bot-top>lh*1.5)out.bad.push('折行 '+t.trim()+'（高 '+(bot-top).toFixed(0)+' 行高 '+lh.toFixed(0)+'）');
 const pr=el.getBoundingClientRect();if(right>pr.right+0.5||right>innerWidth+0.5)out.bad.push('超出右边 '+t.trim()+'（右 '+right.toFixed(0)+' 父右 '+pr.right.toFixed(0)+'）');
 rects.push({t:t.trim(),top,bot,left,right});out.ts=(out.ts||[]);out.ts.push(t.trim());}
for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];
 const ox=Math.min(a.right,b.right)-Math.max(a.left,b.left),oy=Math.min(a.bot,b.bot)-Math.max(a.top,b.top);if(ox>1&&oy>1)out.bad.push('重叠 '+a.t+' × '+b.t);}
for(let i=0;i<rects.length;i++)for(let j=0;j<rects.length;j++){if(i===j)continue;const a=rects[i],b=rects[j];
 if(Math.min(a.bot,b.bot)-Math.max(a.top,b.top)>4&&b.left>=a.right-0.5&&b.left-a.right<16)out.bad.push('同行相邻数字间距 <16：'+a.t+' | '+b.t+'（'+(b.left-a.right).toFixed(0)+'）');}
document.querySelectorAll('.tr.th').forEach(e=>{const r=e.getBoundingClientRect();if(r.height>96)out.bad.push('表头折行了（高 '+r.height.toFixed(0)+'）');});
out.th=document.querySelectorAll('.tr.th').length;
return JSON.stringify(out);})()`;
(async () => {
  const ch = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + UD, '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
  try {
    let ver; for (let i = 0; i < 100; i++) { try { ver = JSON.parse(await get('http://127.0.0.1:' + PORT + '/json/version')); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
    const ws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const pend = {};
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } };
    const send = (method, params, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const t = await send('Target.createTarget', { url: 'about:blank' }); const a = await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true }); const sid = a.result.sessionId;
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: 900, deviceScaleFactor: 1, mobile: false }, sid); await send('Page.enable', {}, sid);
    await send('Page.navigate', { url: 'file://' + tmp }, sid); await new Promise(r => setTimeout(r, 900));
    const e = await send('Runtime.evaluate', { expression: PROBE, returnByValue: true }, sid);
    const o = JSON.parse(e.result.result.value);
    ok(o.th >= 1, '探到规格表头行 ' + o.th + ' 个（问965 E：表头一行不折行）');
    // 问567：按规格表去掉均售价一列，数字节点由 20 个减为 18 个；问965 E 再减为 13 个
    // 问577：不用下限，改「恰好等于」问567 之后的节点序列（多一个、少一个、换一个都红）
    const A = '12,345,678.90', T = '12,345.678';
    const WANT = [A + ' 元', T, A, A, '999+', A, T, T, A, T, A, T, A];   // 问965 E：结论金额｜卡 出库吨/毛利/均售价卡/待办｜待核吨｜规格行 吨 毛利｜合计 吨 毛利｜谁卖的 吨 毛利（成本、每吨毛利、较上周进半屏）
    const same = (g, w) => g.length === w.length && g.every((x, i) => x === w[i]);
    ok(same(o.ts, WANT), '数字节点恰为 ' + WANT.length + ' 个且逐个相符（实 ' + o.ts.length + ' 个）');
    ok(!same(o.ts.concat(['1']), WANT), '反证：多一个节点必红');
    ok(!same(o.ts.slice(0, -1), WANT), '反证：少一个节点必红');
    ok(!same(o.ts.map((x, i) => i === 4 ? '998+' : x), WANT), '反证：换一个节点必红');
    ok(o.sw <= W, '整页 scrollWidth ' + o.sw + ' ≤ 视口 ' + W);
    o.bad.slice(0, 8).forEach(m => console.log('     违规：' + m));
    ok(o.bad.length === 0, '数字节点单行、同行不重叠、不超父容器右边：违规 ' + o.bad.length);
  } catch (e) { ok(false, '渲染探测异常 ' + e.message); }
  ch.kill(); try { fs.unlinkSync(tmp); } catch (e) {}
  console.log(bad ? '❌ d2421 红 ' + bad : '✅ d2421 全绿'); process.exit(bad ? 1 : 0);
})();
