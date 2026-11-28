// d2316 · 2026-10-17 外部单位寄存隔离审查：绑了外部货主的客户账号（users.extConsignor）不走 AI 问答
// 漏洞原样：AI getStock 读的是自营池，外部货主客户问「查库存」拿到公司自营现货（api 侧 qGuestQuotes 已拒外部货主，AI 没对齐）
// 钉住：assistant / quickList / qDaily 对 extConsignor 账号一律回「无权限或不存在」；aiConfig 照常；普通客户不受影响
// 反证：撤掉 ai/index.js 那一行拦截，断言必须变红（锚点找不到算失败）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOPE = '无权限或不存在。';
const CO = '山西甲钢铁有限公司';

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-ge', _openid: 'o-ge', name: '外部客户', role: 'guest', status: 'active', phoneVerified: true, phone: '13900001001', company: CO, companyKey: CO, extConsignor: 'ext1' },
    { _id: 'u-gp', _openid: 'o-gp', name: '普通客户', role: 'guest', status: 'active', phoneVerified: true, phone: '13900001002', company: CO + '二', companyKey: CO + '二' }
  ];
  S.orders = []; S.plans = []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
  S.switches = [{ _id: 'guestRead', open: true }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ailogs = []; S.aidaily = [];
}
const msgOf = r => String((r && (r.msg || r.message)) || '');
async function runAll(ai) {
  const res = [], k = (c, m) => res.push({ c: !!c, m });
  for (const action of ['assistant', 'quickList', 'qDaily']) {
    seed(); as('o-ge');
    const r = await ai.main({ action: action, q: '查库存' });
    k(r && r.ok === false && msgOf(r) === NOPE, '外部货主客户 ' + action + '：拒（' + msgOf(r) + '）');
  }
  seed(); as('o-ge');
  const c = await ai.main({ action: 'aiConfig' });
  k(msgOf(c) !== NOPE, '外部货主客户 aiConfig：不被这道闸拦（' + msgOf(c) + '）');
  seed(); as('o-gp');
  const q = await ai.main({ action: 'quickList' });
  k(msgOf(q) !== NOPE, '普通客户 quickList：不被这道闸拦（' + msgOf(q) + '）');
  return res;
}
(async () => {
  console.log('\n【d2316】外部货主客户账号不走 AI 问答');
  const base = await runAll(load('cloudfunctions/ai/index.js'));
  base.forEach(x => ok(x.c, x.m));
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
  const a1 = "if (me.role === 'guest' && me.extConsignor && ['assistant', 'quickList', 'qDaily'].indexOf(action) >= 0) return fail(NOPE_MSG);";
  if (src.indexOf(a1) < 0) { console.log('  ❌ 反证：锚点没找到'); bad++; }
  else {
    const red = (await runAll(load('cloudfunctions/ai/index.js', { replace: [{ from: a1, to: '' }] }))).filter(x => !x.c).length;
    ok(red >= 3, '反证 撤掉拦截：' + red + ' 条变红（应 ≥3）');
  }
  console.log('\n' + (bad ? '❌ d2316 有 ' + bad + ' 处不对' : '✅ d2316 全部通过'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
