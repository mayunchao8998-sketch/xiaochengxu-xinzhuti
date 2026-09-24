// 演练十一：一个计划多批货、多个司机 —— 识别、归车、导出提货申请单
const { mkPage } = require('./mpload');
const path=require('path'), fs=require('fs'), vm=require('vm'), Module=require('module');
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};

// 直接取真本里的 parseDriverList
const F = path.join(__dirname, '..', 'miniprogram', 'pages', 'planexport', 'index.js');
const src = fs.readFileSync(F,'utf8') + '\n;module.exports.__parse = parseDriverList;';
globalThis.Page = ()=>{}; globalThis.getApp = ()=>({globalData:{}});
// 直接复用 mpload 里那份 wx 桩（它带 cloud.database()，utils/user.js 加载时要用）
require('./mpload');
const m = new Module(F,null); m.filename=F; m.paths=Module._nodeModulePaths(path.dirname(F));
const fn = vm.runInThisContext(Module.wrap(src),{filename:F});
fn.call(m.exports,m.exports,(id)=>{
  if (/utils\/api(\.js)?$/.test(id)) return { call: async()=>({}), dropCache(){} };
  return m.require(id);
}, m, F, path.dirname(F));
const parse = m.exports.__parse;

console.log('\n【演练十一】多车多司机识别 · 归车 · 分批');

// ① 微信里最常见的发法：四行一组，连发三车
let g = parse(`晋M05377D
张仁贵
13850000005
142729199001013917
晋M06865D
李平安
13850000013
142729199001013933
晋M07730D
王建军
13850000015
142729199001013714`);
console.log('  ① 三车四行一组 → 识别', g.length, '车');
g.forEach((x,i)=>console.log(`     车${i+1} ${x.truck} / ${x.driver} / ${x.driverPhone} / ${x.driverIdNo}`));
ok(g.length===3, '识别出 3 车');
ok(g[2].truck==='晋M07730D' && g[2].driver==='王建军', '第三车信息完整');

// ② 只发车牌+姓名（缺电话身份证）—— 常见，不能丢
g = parse('晋M05377D 张仁贵\n晋M06865D 李平安');
console.log('  ② 只给车牌+姓名 → 识别', g.length, '车');
ok(g.length===2, '缺电话身份证也认得出 2 车：'+g.length);
ok(g[0].truck==='晋M05377D' && g[0].driver==='张仁贵' && !g[0].driverPhone, '缺的字段留空不瞎填');

// ③ 一行一车、逗号分隔
g = parse('晋M05377D,张仁贵,13850000005；晋M06865D,李平安,13850000013');
console.log('  ③ 逗号分号混排 → 识别', g.length, '车');
ok(g.length===2, '逗号分号混排也拆得开');

// ④ 夹着闲聊（微信实况）
g = parse(`师傅明天早上到
晋M05377D 张仁贵 13850000005
好的收到
晋M06865D 李平安 13850000013
辛苦了`);
console.log('  ④ 夹闲聊 → 识别', g.length, '车');
g.forEach((x,i)=>console.log(`     车${i+1} ${x.truck} / ${x.driver} / ${x.driverPhone}`));
ok(g.length===2, '闲聊被滤掉，只留 2 车：'+g.length);
ok(g.every(x=>x.truck), '每组都有车牌，没把"师傅明天早上到"当成一车');

// ⑤ 带前缀标签
g = parse('车号：晋M05377D 司机：张仁贵 电话：13850000005');
console.log('  ⑤ 带「车号：」「司机：」标签 → 识别', g.length, '车');
ok(g.length===1 && g[0].truck==='晋M05377D' && g[0].driver==='张仁贵', '标签被剥掉，值取对');

// ⑥ 四车
g = parse('晋M05377D 张仁贵 13850000005\n晋M06865D 李平安 13850000013\n晋M07730D 王建军 13850000015\n晋M08418D 赵德柱 13500001111');
console.log('  ⑥ 四车 → 识别', g.length, '车');
ok(g.length===4, '四车全认出');

console.log('\n  ——— 演练十一结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
