// d7416 · 问1173 提计划：业务经理名单只列服务所选出货单位的人，服务端复核
// ① qSalesNames 带 owner：自营＝不在集采、本部的人；本部＝本部＋贸易分公司；集采＝集采分公司；不带 owner 的老调用回全员不变
// ② 客户账号服务端按所属账本收窄（不信前端）③ 非字符串 owner 拒
// ④ submitPlan 指名的业务经理不服务所选出货单位：拒；服务的：放（每条带反证）
// ⑤ 前端：换出货单位重取名单、已选名字不在新名单清掉（静态核）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MUT = process.env.D7416_MUT === '1';
const _rd = fs.readFileSync;
if (MUT) fs.readFileSync = function (f) {
  const t = _rd.apply(fs, arguments);
  if (!/cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) return t;
  const A = "  if (o === TB.HQ_UNIT) return ou === TB.HQ_UNIT || ou === TB.TRADE_UNIT;";
  if (String(t).indexOf(A) < 0) throw new Error('变异钩子找不到原文');
  return String(t).replace(A, "  if (o === TB.HQ_UNIT) return true;").replace("  if (OU.isConsignUnit(o)) return ou === o;", "  if (OU.isConsignUnit(o)) return true;");
};
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const TRADE = '贸易分公司', CS = '集采分公司', HQ = '物资贸易总部';
const ROW = [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }];
const names = r => (Array.isArray(r.data) ? r.data : (r.data && r.data.names) || []).slice().sort();
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b.slice().sort());
(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const u = (id, name, role, orgUnit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, phone: '1390000' + (1000 + Math.abs(id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 8999), orgUnit: orgUnit }, extra || {});
  S.users = [
    u('a', '运维', 'admin', ''),
    u('st', '贸易经理', 'sales', TRADE), u('sc', '集采经理', 'sales', CS), u('sh', '本部经理', 'sales', HQ), u('sn', '无单位经理', 'sales', ''),
    u('g0', '自营客户', 'guest', '', { company: '自营客户公司', companyKey: '自营客户公司' }),
    u('gc', '集采客户', 'guest', CS, { company: '集采客户公司', companyKey: '集采客户公司' })
  ];
  S.plans = []; S.orders = []; S.counters = [];
  console.log('\n【d7416】问1173 业务经理名单按出货单位');

  console.log('\n① qSalesNames 带 owner');
  let r = await call('o-a', { action: 'qSalesNames' });
  ok(r.ok && eq(names(r), ['贸易经理', '集采经理', '本部经理', '无单位经理']), '不带 owner（老调用）：回全员四人，一字不变');
  r = await call('o-st', { action: 'qSalesNames', owner: '' });
  ok(r.ok && eq(names(r), ['贸易经理', '无单位经理']), '自营：只列贸易、无单位的人（不含集采、本部）');
  r = await call('o-st', { action: 'qSalesNames', owner: HQ });
  ok(r.ok && eq(names(r), ['本部经理']), '本部：贸易业务经理点本部账，名单只列本部的人（问1192 名单不串账，不含贸易、集采、无单位）');
  r = await call('o-st', { action: 'qSalesNames', owner: CS });
  ok(!r.ok, '集采：贸易业务经理点集采账（碰不到那本账）：拒，不回名单（问1192 名单不串账）');
  r = await call('o-a', { action: 'qSalesNames', owner: CS });
  ok(r.ok && eq(names(r), ['集采经理']), '集采：运维点集采账，只列集采分公司的人');
  r = await call('o-a', { action: 'qSalesNames', owner: HQ });
  ok(r.ok && eq(names(r), ['本部经理']), '本部：运维点本部账，只列本部的人');
  r = await call('o-a', { action: 'qSalesNames', owner: CS, people: true });
  ok(r.ok && r.data && eq(r.data.names, ['集采经理']) && r.data.people.length === 1 && r.data.people[0].name === '集采经理', '运维 people:true 同样按 owner 收窄（names、people 一致）');

  console.log('\n② 客户账号服务端按所属账本收窄');
  r = await call('o-g0', { action: 'qSalesNames' });
  ok(r.ok ? eq(names(r), ['贸易经理', '无单位经理']) : /权限|没有/.test(String(r.msg || '')), '自营客户不带 owner：只看到自营的人（或按原闸被拒，不得回全员）：' + JSON.stringify(r).slice(0, 80));
  r = await call('o-gc', { action: 'qSalesNames', owner: '' });
  ok(r.ok ? eq(names(r), ['集采经理']) : /权限|没有/.test(String(r.msg || '')), '集采客户硬带 owner:"" 也只看到集采的人（客户传的不认）：' + JSON.stringify(r).slice(0, 80));

  console.log('\n③ 非字符串 owner');
  r = await call('o-st', { action: 'qSalesNames', owner: { x: 1 } });
  ok(!r.ok, '对象 owner 拒');

  console.log('\n④ submitPlan 服务端复核');
  const plan = x => Object.assign({ action: 'submitPlan', customerName: '演练客户', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW }, x);
  const WRONG = '所选业务经理不负责这个出货单位，请重新选择';
  r = await call('o-gc', plan({ salesManager: '贸易经理' }));
  ok(!r.ok && r.msg === WRONG, '集采客户指名贸易经理：拒（' + String(r.msg).slice(0, 30) + '）');
  r = await call('o-gc', plan({ salesManager: '集采经理' }));
  ok(!(r && r.msg === WRONG), '反证：集采客户指名集采经理：不因业务经理被拒（' + String(r.msg || 'ok').slice(0, 30) + '）');
  r = await call('o-g0', plan({ salesManager: '集采经理' }));
  ok(!r.ok && r.msg === WRONG, '自营客户指名集采经理：拒');
  r = await call('o-g0', plan({ salesManager: '贸易经理' }));
  ok(!(r && r.msg === WRONG), '反证：自营客户指名贸易经理：不因业务经理被拒（' + String(r.msg || 'ok').slice(0, 30) + '）');
  r = await call('o-a', plan({ salesUid: 'sc', salesManager: '集采经理' }));
  ok(!r.ok && r.msg === WRONG, '运维代录：自营单选集采经理：拒');
  r = await call('o-a', plan({ salesUid: 'st', salesManager: '贸易经理' }));
  ok(!(r && r.msg === WRONG), '反证：运维代录：自营单选贸易经理：放行到后续校验（' + String(r.msg || 'ok').slice(0, 30) + '）');

  console.log('\n⑤ 前端静态核');
  const src = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/plan/index.js'), 'utf8');
  ok(/call\('qSalesNames', Object\.keys\(arg\)\.length \? arg : undefined\)/.test(src) && /owner: this\.ownUnit\(\)/.test(src), 'plan：取名单带 owner＝所选出货单位');
  // 2026-11-22 问1293-02：问1300-12 去掉页内出货单位分段／选择器／半屏确定（ownerSeg／pickOwner／ownerOk），出货单位只跟看板所选账；
  //   重取点改为三处：跟账（_followBook）、进页、货源名单回来；三处都在、旧三个页内换单位入口一个都不许回来
  ok((src.match(/this\.loadSalesNames\(\)/g) || []).length >= 3 && /_followBook\(\) \{[^\n]*[\s\S]*?this\.loadSalesNames\(\)/.test(src) && /ownerExt: hasExt \}, \(\) => \{ this\.loadSalesNames\(\)/.test(src) && /this\.loadMru\(\);\s*this\.loadSalesNames\(\);/.test(src) && !/\bownerSeg\(e\)|\bpickOwner\(e\)|\bownerOk\(\) \{/.test(src), 'plan：跟账、进页、货源回来三处重取名单，且无页内换出货单位入口');
  ok(/list\.indexOf\(mgr\) < 0\) \{ mgr = ''; uid = ''; \}/.test(src), 'plan：已选名字不在新名单里就清掉（含运维代录的 uid）');
  const lp = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/add-tool/logic-plan.js'), 'utf8');
  ok(/owner: this\.ownUnit\(\)/.test(lp), '录入计划／帮提计划镜像 add-tool/logic-plan 同步');
  console.log('\n共 ' + (MUT ? '' : '') + '失败 ' + bad);
  if (MUT) { console.log('变异下失败 ' + bad); process.exit(bad > 0 ? 0 : 1); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
