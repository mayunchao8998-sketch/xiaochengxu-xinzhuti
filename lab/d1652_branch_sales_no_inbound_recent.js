// d1652 · 2026-10-10 隔离必修 F3：分公司业务经理不给入库单据（qStock.recent / qBoot 带的 recent；AI inboundBatches）
//   a 分公司业务经理 qBoot、qStock：搜不到 3122、RK-G1、建龙供应商甲
//   b 公司领导单位业务经理 qBoot、qStock：仍能看到入库单（G1 不回退）
//   c ai inboundBatches：分公司业务经理 refused；公司领导单位业务经理照常出
//   c2 问677-集采②：集采业务经理放行但只看集采本账（看不到 3122／RK-G1 这些公司领导单位的入库单）；集采领导（问1093-01）同岗同权：给本账、不串别家
//   d 反证：子进程内存里把两处改回原样（盘上不动），必须红
const fs = require('fs'), path = require('path'), Module = require('module'), cp = require('child_process');
const REV = process.env.D1652_REVERT || '';
const UNDO = {
  api: ['cloudfunctions/api/index.js', "(o.mode === 'in' && salesSeesInbound(me, o))", "o.mode === 'in'"],
  ai: ['cloudfunctions/ai/tools2.js', "if (me.role === 'sales' && !require('./orgunits.js').isFullUnit(me.orgUnit) && !data.ledgerUnit(me)) return", "if (false) return"],
  aiboss: ['cloudfunctions/ai/tools2.js', "if (me.role === 'boss' && data.unitScope(me) && !data.ledgerUnit(me)) return", "if (me.role === 'boss' && data.unitScope(me)) return"]   // 问677-集采②（440b105fd）：闸改为「非公司领导单位、且不是集采」才拒；撤修锚点跟着换
};
if (REV) {
  process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
  Module._initPaths();
  const us = REV.split(',').map(k => UNDO[k]);
  const hit = f => us.filter(u => String(f).replace(/\\/g, '/').endsWith(u[0]));
  const swap = (t, h) => { for (const u of h) { if (t.indexOf(u[1]) < 0) { console.log('撤修锚点没找到：' + u[0]); process.exit(3); } t = t.split(u[1]).join(u[2]); } return t; };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments), h = typeof f === 'string' ? hit(f) : [];
    if (!h.length) return s;
    const t = swap(String(s), h);
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, fn) { const h = hit(fn); if (!h.length) return js(mod, fn); mod._compile(swap(orig.call(fs, fn, 'utf8'), h), fn); };
}
const C = require('./d1500_common'); const { seed, raw, has, ok, S, today } = C;
(async () => {
  const asst = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'assistant.js'));
  for (const a of ['qStock', 'qBoot']) {
    seed(); let r = await raw('e', a, {});
    ok('a', r.ok && !has(r, 3122) && !has(r, 'RK-G1') && !has(r, '建龙供应商甲'), '分公司业务经理 ' + a + '：无 3122／RK-G1／建龙供应商甲');
  }
  for (const a of ['qStock', 'qBoot']) {
    seed(); const r = await raw('s', a, {});
    ok('b', r.ok && has(r, 'RK-G1') && has(r, 3122) && has(r, '建龙供应商甲'), '公司领导单位业务经理 ' + a + '：仍有入库单（G1 不回退）');
  }
  seed();
  const env = { orders: async () => S.orders, prices: async () => [], asOf: () => '' };
  const ib = async who => asst.answer(Object.assign({}, S.users.find(u => u._id === who)), 'inboundBatches', { n: 5 }, today, env);
  const ie = await ib('e'), is = await ib('s');
  ok('c', ie && ie.refused === true && ie.text === '无权限或不存在。' && !has(ie, 3122), '分公司业务经理问上批进价：refused');
  ok('c', is && !is.refused && has(is, 3122), '公司领导单位业务经理问上批进价：照常出');
  // c2 集采业务经理：只看集采本账；集采领导仍拒（同分公司领导）
  seed();
  S.users.push({ _id: 'jcs', _openid: 'o-jcs', name: '集采业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'jcb', _openid: 'o-jcb', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' });
  S.orders.push({ _id: 'jc-in-1652', code: 'JC-IN-1652', mode: 'in', date: today, voided: false, stockOwner: '集采分公司', orgUnit: '集采分公司', totalWeight: 50, items: [{ spec: 'Φ16×9000', weight: 50, settled: true, costPrice: 3097, costAmount: 50 * 3097 }] });
  const ledEnv = who => Object.assign({}, env, { ledgerOrders: async () => require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'data.js')).ledgerOrders(who) });
  const ibj = async who => { const u = Object.assign({}, S.users.find(x => x._id === who)); return asst.answer(u, 'inboundBatches', { n: 5 }, today, ledEnv(u)); };
  const ij = await ibj('jcs'), ijb = await ibj('jcb');
  ok('c2', ij && !ij.refused && has(ij, 'JC-IN-1652') && !has(ij, 3122) && !has(ij, 'RK-G1') && !has(ij, '建龙供应商甲'), '集采业务经理问上批进价：只看集采本账（有 JC-IN-1652，无 3122／RK-G1／建龙供应商甲）');
  ok('c2', ijb && !ijb.refused && has(ijb, 'JC-IN-1652') && !has(ijb, 3122) && !has(ijb, 'RK-G1') && !has(ijb, '建龙供应商甲'), '问1093-01 集采领导问上批进价：有自己账，给本账、不串别家（撤闸即拒、串账即红）');
  if (!REV) {
    for (const k of ['api', 'ai', 'aiboss']) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1652_REVERT: k }), encoding: 'utf8' });
      ok('d', r.status === 1, '反证：撤掉「' + k + '」那处后本演练变红（退出码 ' + r.status + '）');
      if (r.status !== 1) console.log(r.stdout.slice(-600));
    }
  }
  C.done('d1652');
})();
