// 演练七：单号 SJTH-YYYYMM-NNN + 售价只认库管填的
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad=0; const ok=(c,m)=>{console.log((c?'  ✅ ':'  ❌ ')+m); if(!c)bad++;};

S.users=[{_id:'u1',_openid:'o-ma',name:'马超',role:'boss',status:'active'},
         {_id:'u3',_openid:'o-k',name:'张库管',role:'keeper',status:'active', orgUnit: '贸易分公司'},
         {_id:'u6',_openid:'o-s',name:'王业务',role:'sales',status:'active', orgUnit: '贸易分公司'}];
S.prices=[{_id:'p1',date:'2026-08-27',spread:103,items:[
  {diameter:28,category:'螺纹钢',mill:3175,net:3550},
  {diameter:32,category:'螺纹钢',mill:3175,net:3550}]}];
S.orders = [require('./seedstock').order()]; S.requests=[]; S.plans=[]; S.counters=[]; S.millstock=[];

const plan = async (code, rows) => {
  const r = await call('o-s', { action:'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode:code,
    customerName:'西安五创万鑫供应链管理有限公司', delivery:'self',
    rows: rows.map(r => Object.assign({ quotePrice: 3100 }, r)) });   // 09-09 起每行必须有价
  if (!r.ok) throw new Error('提计划失败 '+r.msg);
  return r.data.id;
};
const R = (spec,w,q) => ({ cat:'螺纹钢', spec, grade:'HRB400E', weight:w, quotePrice:q });
// 批准建单的日期是「今天」（云函数 beijingToday），单号里的年月跟着走。
// 原来把 202608 写死，一过月底就全红——2026-09-01 翻月当天抓到。按北京时间算当月。
const YM = (function () { const t = new Date(Date.now() + 8 * 3600000);
  return String(t.getUTCFullYear()) + String(t.getUTCMonth() + 1).padStart(2, '0'); })();

(async()=>{
console.log('\n【演练七】提货单号 SJTH-YYYYMM-NNN ＋ 售价只认库管填的');

// ① 8 月第一单：库管填了报价 3100
let id = await plan('SH-A', [R('Φ28×12000',19.472,3100), R('Φ32×12000',17.493,3100)]);
let r = await call('o-ma', { action:'reviewPlan', id, pass:true });
console.log('  ① 8月第一单:', JSON.stringify(r.data));
ok(r.data.code === 'SJTH-'+YM+'-001', '单号 = SJTH-'+YM+'-001，实得 '+r.data.code);
ok(r.data.saleCode === 'XS-'+YM+'-001', '销售单号 = XS-'+YM+'-001，实得 '+r.data.saleCode);
let o = S.orders[1];
ok(o.items[0].salePrice === 3100, '售价用库管填的 3100');
ok(Math.abs(o.items[0].saleAmount - 19.472*3100) < 0.01, '销售额 = 19.472×3100 = '+o.items[0].saleAmount);

// ② 同月第二单 → 序号递增，不因换天而重来
id = await plan('SH-B', [R('Φ32×9000',35.784,3100)]);
r = await call('o-ma', { action:'reviewPlan', id, pass:true });
console.log('  ② 同月第二单:', JSON.stringify(r.data));
ok(r.data.code === 'SJTH-'+YM+'-002', '递增到 SJTH-'+YM+'-002，实得 '+r.data.code);

// ③ 换一天再开一单 —— 按月发号，绝不能回到 001
S.counters.forEach(c=>{});          // 计数器照常
const realToday = require('child_process').execSync('date +%F').toString().trim();
console.log('     （建单日期取服务端当天 '+realToday+'，同月内序号必须继续往下走）');
id = await plan('SH-C', [R('Φ28×12000',10,3100)]);
r = await call('o-ma', { action:'reviewPlan', id, pass:true });
console.log('  ③ 再开一单:', JSON.stringify(r.data));
ok(r.data.code === 'SJTH-'+YM+'-003', '继续递增到 SJTH-'+YM+'-003，实得 '+r.data.code);
ok(!/^CK/.test(r.data.code), '不再出现 CK 开头的出库单号');

// ④ 库管没填报价 → 2026-09-02 起直接不许批准（原来是「售价留空、等库管补」，
//    立昂那车 37.678 吨就是这么漏出去的：货发了、系统里没价、两天后对账才发现）
const before = S.orders.length;
// 2026-09-09 起：没价在「提计划」这一步就拦（谁提谁填价），到不了审批
r = await call('o-s', { action:'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode:'SH-D',
    customerName:'西安五创万鑫供应链管理有限公司', delivery:'self', rows: [{ cat:'螺纹钢', spec:'Φ32×12000', grade:'HRB400E', weight:20, quotePrice: 0 }] });
console.log('  ④ 没填报价:', JSON.stringify(r).slice(0,160));
ok(!r.ok, '没价的计划提交就被拒（不再等到审批）');
ok(/没有销售单价/.test(String(r.msg||'')), '报错说清楚是缺单价：'+r.msg);
ok(/Φ32×12000/.test(String(r.msg||'')), '点名到具体规格');
ok(S.orders.length === before, '一张单都没建出来（'+before+' → '+S.orders.length+'）');
ok(!S.plans.some(x => x.extCode === 'SH-D'), '没价的计划根本没落库');

// ⑤ 入库单号不受影响，仍按日 RK+YYYYMMDD
r = await call('o-k', { action:'addOrder', order:{ mode:'in', date:'2026-08-28', truck:'晋M07730D',
  party:'山西建龙实业有限公司', grade:'HRB400E', items:[{ spec:'Φ25×12000', weight:35.574, pieces:14 }] } });
console.log('  ⑤ 入库:', JSON.stringify(r).slice(0,120));
const rk = S.orders.filter(x=>x.mode==='in')[0];
ok(rk && /^RK\d{8}-\d+$/.test(rk.code||''), '入库仍是 RK+日期 格式，实得 '+(rk&&rk.code));

console.log('\n  ——— 演练七结果：' + (bad ? bad+' 处不通过' : '全通过'));
process.exit(bad?1:0);
})().catch(e=>{console.error('崩了：',e);process.exit(2);});
