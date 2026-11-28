// d7417 · 问1174 提计划页「我的计划」只列所选出货单位的单，服务端按 owner／自营收窄
// ① myPlans 带 owner=集采：只回寄存集采的单；带 owner=''＋scoped：只回自营（无 stockOwner）的单；不带 scoped 的老调用不变
// ② 越权：owner 不在货源名单拒；客户账号带 scoped 不被收窄成别的样子（客户不走此口径）
// ③ 前端：换出货单位重取列表（静态核）；镜像一致
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MUT = process.env.D7417_MUT === '1';
const _rd = fs.readFileSync;
if (MUT) fs.readFileSync = function (f) {
  const t = _rd.apply(fs, arguments);
  if (!/cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) return t;
  const A = "(!selfOnly || !String(p.stockOwner || '').trim())";
  if (String(t).indexOf(A) < 0) throw new Error('变异钩子找不到原文');
  return String(t).replace(A, 'true');
};
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const CS = '集采分公司', HQ = '物资贸易总部';
const codes = r => ((r && r.data) || []).map(p => p.schemeCode).sort();
(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, phone: '13800000001', orgUnit: '' }];
  const pl = (id, code, so) => Object.assign({ _id: id, _openid: 'o-a', schemeCode: code, status: 'pending', totalWeight: 10, createTime: Date.now() }, so === undefined ? {} : { stockOwner: so });
  S.plans = [pl('p1', 'SELF-1'), pl('p2', 'SELF-2', ''), pl('p3', 'CS-1', CS), pl('p4', 'HQ-1', HQ)];
  S.orders = []; S.counters = []; S.requests = [];
  console.log('\n【d7417】问1174 我的计划按出货单位');
  let r = await call('o-a', { action: 'myPlans', owner: CS });
  ok(r.ok && JSON.stringify(codes(r)) === '["CS-1"]', '① owner=集采 只列集采的单：' + JSON.stringify(codes(r)));
  r = await call('o-a', { action: 'myPlans', owner: '', scoped: true });
  ok(r.ok && JSON.stringify(codes(r)) === '["SELF-1","SELF-2"]', '① 自营(scoped)只列自营的单（含老单没有 stockOwner）：' + JSON.stringify(codes(r)));
  r = await call('o-a', { action: 'myPlans', owner: HQ });
  ok(r.ok && JSON.stringify(codes(r)) === '["HQ-1"]', '① owner=本部 只列本部的单');
  r = await call('o-a', { action: 'myPlans' });
  ok(r.ok && codes(r).length === 4, '① 反证：不带 scoped 的老调用照旧全列 4 张：' + codes(r).length);
  r = await call('o-a', { action: 'myPlans', scoped: true });
  ok(r.ok && JSON.stringify(codes(r)) === '["SELF-1","SELF-2"]', '① scoped 不带 owner 等同自营');
  r = await call('o-a', { action: 'myPlans', owner: '不存在的单位' });
  ok(!r.ok, '② owner 不在货源名单拒');

  console.log('\n③ 前端静态核');
  const js = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/plan/index.js'), 'utf8');
  const mir = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/add-tool/logic-plan.js'), 'utf8');
  ok(/_plansArg\(\)[\s\S]{0,260}scoped: true/.test(js) && /call\('myPlans', this\._plansArg\(\)\)/.test(js), '③ loadPlans 用 _plansArg（所选出货单位＋scoped）');
  ok(/_followBook\(\) \{[\s\S]{0,400}loadPlans\(null, \{ silent: true \}\)/.test(js) && !/ownerSeg\(|pickOwner\(|ownerOk\(/.test(js), '③ 换账（跟看板当前账）重取列表，页内换出货单位入口已撤');
  ok(/_plansArg\(\)/.test(mir), '③ 镜像 logic-plan.js 同步');
  console.log(bad ? '\n❌ 共 失败 ' + bad : '\n共 失败 0');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 崩', e && e.stack || e); process.exit(1); });
