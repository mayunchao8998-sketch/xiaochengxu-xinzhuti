// 演练 d5613（问452 第7条）：新版 AI 记忆（memx）按记下时所在的账隔开，同旧版 memory.js（问200 漏G）
//   put 记下时写 lu（本人当时的账：两单位＝单位名，点名问＝被点名单位，自营＝空）；block 注入只取同一本账记下的
//   场景：本部业务经理记过本部的事，后来调到自营（或反过来），旧账的记忆不再注入；运维（问454 三家全看）点名不点名，各本账下记的都注入
// 反证：block 去掉 lu 过滤、put 不写 lu，跨账记忆必须被注入
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { H, J, reset, meOf, fresh, ok, as, S } = F;
const { stub } = require('./load');
const db = stub.database();
const coll = n => db.collection(n);
const ST = { keepDays: 365 };
const PUT_NEW = ", lu: require('./data.js').ledgerUnit(me) } });";
const BLK_NEW = "\n  if (me.role !== 'admin') rows = rows.filter(r => String((r && r.lu) || '') === lu);";   // 问454：运维各本账下记的都注入
async function run(MX, title) {
  console.log('\n══ ' + title + ' ══');
  reset();
  const sh = meOf('sh');
  as(sh._openid);
  await MX.put(coll, sh, '本部记号ZZH 客户偏好周三提货', { zone: 'main' });
  const row = (S.ai_memory || []).find(r => r.userId === sh._id);
  const now = Date.now();
  const inH = await MX.block(coll, sh, '客户偏好', 'main', ST, now);
  const moved = Object.assign({}, sh, { orgUnit: '贸易分公司' });   // 同一人调到自营
  const inS = await MX.block(coll, moved, '客户偏好', 'main', ST, now);
  const a = meOf('a');
  as(a._openid);
  await MX.put(coll, Object.assign({}, a, { _lv: J }), '集采记号ZZJ 点名问集采时记下', { zone: 'unit' });
  await MX.put(coll, a, '自营记号ZZS 运维自己记下', { zone: 'unit' });
  const aJ = await MX.block(coll, Object.assign({}, a, { _lv: J }), '记下', 'unit', ST, now);
  const aS = await MX.block(coll, a, '记下', 'unit', ST, now);
  return { row, inH, inS, aJ, aS };
}
(async () => {
  const MX = fresh('cloudfunctions/ai/memx.js');
  const r = await run(MX, '① 修后');
  ok(r.row && r.row.lu === H, '本部业务经理记下的记忆带 lu=' + (r.row && r.row.lu));
  ok(/ZZH/.test(r.inH), '本人仍在本部：本部记忆照常注入');
  ok(!/ZZH/.test(r.inS), '调到自营后：本部记忆不注入（' + (r.inS ? '注入了：' + r.inS.slice(0, 40) : '空') + '）');
  // 问454 改判据（原判据：运维点名集采只注入点名时记的；不点名不注入点名时记的）：运维两种情况两本账的都注入
  ok(/ZZJ/.test(r.aJ) && /ZZS/.test(r.aJ), '运维点名集采：点名时记的、自己记的都注入');
  ok(/ZZS/.test(r.aS) && /ZZJ/.test(r.aS), '运维不点名：点名集采时记的也注入');

  const MX0 = fresh('cloudfunctions/ai/memx.js', { 'cloudfunctions/ai/memx.js': { replace: [{ from: PUT_NEW, to: ' } });' }, { from: BLK_NEW, to: '' }] } });
  const r0 = await run(MX0, '② 反证：put 不写 lu、block 不按 lu 筛');
  ok(/ZZH/.test(r0.inS), '撤掉修复后调到自营仍注入本部记忆');
  ok(r0.row && !r0.row.lu, '撤掉修复后记忆不带 lu（原「点名与不点名互串」在问454 后对运维恒真，换成这条）');
  const MXA = fresh('cloudfunctions/ai/memx.js', { 'cloudfunctions/ai/memx.js': { replace: [{ from: BLK_NEW, to: "\n  rows = rows.filter(r => String((r && r.lu) || '') === lu);" }] } });
  const rA = await run(MXA, '③ 反证：撤掉问454 运维豁免');
  ok(!/ZZS/.test(rA.aJ) && !/ZZJ/.test(rA.aS), '撤掉运维豁免后运维点名、不点名各只见一本账（问454 撤修变红）');
  ok(!/ZZH/.test(rA.inS), '撤掉运维豁免不影响普通岗位：调到自营仍不注入本部记忆');

  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d5613 有 ' + bad + ' 处不对') : '✅ d5613 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5613 异常'); process.exit(1); });
