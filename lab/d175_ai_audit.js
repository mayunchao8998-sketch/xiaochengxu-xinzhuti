// d175 · 待办 4.8（L2）AI 查询审计（2026-09-23）：记用户、岗位、数据范围、工具名和参数；运维 / 公司领导能查「谁查了谁的数据」，分公司领导、业务经理不能查。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ai = load('cloudfunctions/ai/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return ai.main(ev); };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }
  ];
  ['aichecks', 'aipredicts', 'aidocs', 'aidaily', 'orders', 'plans', 'prices', 'oplogs'].forEach(c => { S[c] = []; });
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }];
  S.ailogs = [
    { _id: 'l1', day: today(), at: new Date(), openid: 'o-s', user: '杨晓锋', role: 'sales', action: 'assistant', dataScope: '业务经理名下:o-s',
      toolArgs: [{ tool: 'getMySales', args: { customer: '山西立昂钢铁有限公司', period: 'month' } }], calls: [{ prompt: '立昂这个月拉了多少' }] },
    { _id: 'l2', day: today(), at: new Date(), openid: 'o-bE', user: '电商领导', role: 'boss', action: 'assistant', dataScope: '单位:电商分公司',
      toolArgs: [{ tool: 'getBizSummary', args: { period: 'week' } }], calls: [{ prompt: '本周利润' }] },
    { _id: 'l3', day: today(), at: new Date(), openid: 'o-s', user: '杨晓锋', role: 'sales', action: 'aiConfig', pending: false }
  ];
  console.log('\n【d175】AI 查询审计');
  let r = await call('o-a', { action: 'aiAudit' });
  ok(r.ok && r.data.rows.length === 2, '运维：查到两条问过话 / 调过工具的（配置读取那条不算）');
  r = await call('o-b', { action: 'aiAudit', kw: '立昂' });
  ok(r.ok && r.data.rows.length === 1 && r.data.rows[0].user === '物资贸易总部 · 杨晓锋'   /* 2026-09-23 待办 1.10（D13）：审计里的人「单位 · 姓名」 */ && r.data.rows[0].args[0].customer === '山西立昂钢铁有限公司' && r.data.rows[0].dataScope === '业务经理名下:o-s',
     '公司领导按「立昂」查：谁（杨晓锋）、什么范围、调了什么、查的是哪家');
  r = await call('o-b', { action: 'aiAudit', who: '电商领导' });
  ok(r.ok && r.data.rows.length === 1 && r.data.rows[0].tools[0] === 'getBizSummary', '按人查');
  r = await call('o-bE', { action: 'aiAudit' });
  ok(!r.ok, '分公司领导不能查（会看到别单位的人在查什么）');
  r = await call('o-s', { action: 'aiAudit' });
  ok(!r.ok, '业务经理不能查');
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'index.js'), 'utf8');
  ok(/outs\.push\(\{ tool: name, result: r, args: safe \}\)/.test(src) && /dataScope: aiScopeOf\(me\), toolArgs: ctx\.toolArgs \|\| \[\]/.test(src), '问答时记下工具参数和完整范围');
  ok(/if \(me\.role === 'boss'\) return u \? \('单位:' \+ u\) : '公司领导:全部';/.test(src) && /'客户公司:'/.test(src), '范围写全：名下 / 客户公司 / 单位');
  console.log(bad ? ('\n❌ d175 有 ' + bad + ' 处不对') : '\n✅ d175 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
