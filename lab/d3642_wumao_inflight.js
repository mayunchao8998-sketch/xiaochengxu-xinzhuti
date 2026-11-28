// d3642 · F3-01 取消科室的业务经理并入物贸用户前，先查名下有没有在途单
// 正例：有在途计划 / 有已出库未开销售结算的订单 → 本次不并、记一条「并入物贸暂缓」审计；在途清了下次登录并入
//      无在途照并；物采、领导不受影响（照旧并）
// 反证（子进程）：M1 撤掉在途判断 → 有在途的也被并，红；M2 把条件改成对所有岗位生效 → 物采有在途也不并，红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3642_MUT ? JSON.parse(process.env.D3642_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const WU = '建投物贸用户';
const Uo = oid => S.users.find(u => u._openid === oid);
const hold = () => (S.oplogs || []).filter(l => /并入物贸暂缓/.test(String(l.act || l.action || ''))).length;
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [];
  const mk = (id, role, unit) => ({ _id: id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + id.length * 7 + id.charCodeAt(id.length - 1)), orgUnit: unit });
  S.users = [mk('a', 'admin', ''), mk('s1', 'sales', '电商分公司'), mk('s2', 'sales', '电商分公司'), mk('s3', 'sales', '电商分公司'),
    mk('p1', 'purchase', '资源供应部'), mk('b1', 'boss', '集采中心招标服务科')];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  S.plans = [
    { _id: 'P1', code: 'JH-1', status: 'pending', salesOpenid: 'o-s1', _openid: 'o-s1', items: [] },
    { _id: 'P3', code: 'JH-3', status: 'pending', salesOpenid: 'o-p1', _openid: 'o-p1', items: [] },
    { _id: 'P4', code: 'JH-4', status: 'pending', salesOpenid: 'o-b1', _openid: 'o-b1', items: [] }
  ];
  S.orders = [{ _id: 'O2', code: 'CK-2', mode: 'out', voided: false, salesOpenid: 'o-s2', saleSettleStatus: 'none', items: [] },
    { _id: 'O3', code: 'CK-3', mode: 'out', voided: false, salesOpenid: 'o-s3', saleSettleStatus: 'settled', items: [] }];
}
const MUTS = [
  ['M1', 'a1', { file: 'cloudfunctions/api/index.js', from: "try { busy = await openWorkCount(me); } catch (err) { busy = 1; }", to: "busy = 0;" }],
  ['M2', 'a5', { file: 'cloudfunctions/api/index.js', from: "if (me.role === 'sales') {\n    let busy = 1;", to: "if (true) {\n    let busy = 1;" }]
];
(async () => {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(ev); };
  seed();
  await call('o-s1', { action: 'me' });
  ok('a1', Uo('o-s1').role === 'sales' && Uo('o-s1').orgUnit === '电商分公司', '名下有在途计划：本次不并，岗位和科室不变');
  ok('a1b', hold() === 1, '记了一条暂缓审计（' + hold() + '）');
  await call('o-s2', { action: 'me' });
  ok('a2', Uo('o-s2').role === 'sales', '已出库未开销售结算的订单：不并');
  await call('o-s3', { action: 'me' });
  ok('a3', Uo('o-s3').role === 'guest' && Uo('o-s3').orgUnit === WU && Uo('o-s3').roleChangeFrom === 'sales', '订单都已开销售结算、无在途：照并');
  S.plans.find(p => p._id === 'P1').status = 'completed';
  await call('o-s1', { action: 'me' });
  ok('a4', Uo('o-s1').role === 'guest' && Uo('o-s1').orgUnit === WU, '在途清了，下次登录并入');
  await call('o-p1', { action: 'me' });
  ok('a5', Uo('o-p1').role === 'guest' && Uo('o-p1').roleChangeFrom === 'purchase', '物采名下有在途计划：照并，不受影响');
  await call('o-b1', { action: 'me' });
  ok('a6', Uo('o-b1').role === 'guest' && Uo('o-b1').roleChangeFrom === 'boss', '领导名下有在途计划：照并，不受影响');

  if (!MUT) {
    for (const [id, expect, m] of MUTS) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3642_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 120000 });
      const red = (String(r.stdout).match(/❌ (a\d\w*)/g) || []).map(x => x.slice(2));
      ok(id, r.status === 1 && red.some(x => x.indexOf(expect) === 0), id + ' 改坏后红了 ' + red.join(',') + '，应含 ' + expect);
    }
  }
  console.log(bad ? '\n❌ d3642 有 ' + bad + ' 处不对' : '\n✅ d3642 全部通过');
  process.exit(bad ? 1 : 0);
})();
