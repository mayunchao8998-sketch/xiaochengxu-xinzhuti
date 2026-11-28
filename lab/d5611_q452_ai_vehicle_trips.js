// 演练 d5611（问452 漏洞3）：问 AI「某车牌拉了几趟」——三家各岗位交叉问三家的车牌，只许见自己该见的账
//   两单位（集采、本部）的人只见本单位寄存账；自营岗位里运维、公司领导、单位为空的共用库管（问452-6）见三家，注册到贸易的库管只见自营和本部、不见集采（问1018 补 keeperMay），其余自营岗位不见两单位寄存单
//   挂了 _lv（点名问某单位，只由 ai/index.js 判过资格后挂）的人只见被点名那家（问454 起运维除外：点名问也三家全看）
// 反证：把 ai/data.js vehicleTrips 换回修前「直接遍历 ordersAll()」，本部、自营物采必须串账
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { H, J, TRUCK, reset, meOf, books, fresh, ok, as } = F;
const ALLOW = {   // 允许出现的账
  a: ['自营', '集采', '本部'], kb: ['自营', '本部'], bm: ['自营', '集采', '本部'],
  sb: ['自营'], pb: ['自营'], bt: ['自营'],
  sh: ['本部'], ph: ['本部'], kh: ['本部'], bh: ['本部'],
  sj: ['集采'], pj: ['集采'], kj: ['集采'], bj: ['集采']
};
const FIX_NEW = "  const book = (await ordersAll()).filter(o => (lu ? String(o.stockOwner || '') === lu : ((threeBooks && keeperMay(me, o.stockOwner)) || !OUX.isConsignUnit(o.stockOwner))));\n  book.forEach(o => {";
const FIX_OLD = "  const book = null;\n  (await ordersAll()).forEach(o => {";
async function matrix(asst, extra) {
  const seen = {};
  for (const id of Object.keys(ALLOW).concat(extra || [])) {
    const me = typeof id === 'string' ? meOf(id) : id.me;
    const key = typeof id === 'string' ? id : id.key;
    seen[key] = [];
    for (const ow of ['', J, H]) {
      as(me._openid);
      let r; try { r = await asst.answer(me, 'vehicleTrips', { truck: TRUCK[ow], from: '2026-10-01', to: '2026-10-31' }, '2026-11-02', {}); } catch (e) { r = { text: 'THROW ' + e.message }; }
      books(r).forEach(b => { if (seen[key].indexOf(b) < 0) seen[key].push(b); });
    }
  }
  return seen;
}
(async () => {
  reset();
  console.log('══ ① 修后：14 个人 × 三家车牌，只见自己该见的账 ══');
  const asst = fresh('cloudfunctions/ai/assistant.js');
  const lvA = { key: 'a@本部', me: Object.assign({}, meOf('a'), { _lv: H }) };
  const lvB = { key: 'bm@集采', me: Object.assign({}, meOf('bm'), { _lv: J }) };
  const kc = { key: 'kc', me: Object.assign({}, meOf('kb'), { orgUnit: '' }) };   // 单位为空的共用库管
  const seen = await matrix(asst, [lvA, lvB, kc]);
  Object.keys(ALLOW).forEach(id => { const x = seen[id].filter(b => ALLOW[id].indexOf(b) < 0); ok(!x.length, id + ' 见到 [' + seen[id].join('、') + ']' + (x.length ? '，越界：' + x.join('、') : '')); });
  ok(seen.kh.indexOf('本部') >= 0 && seen.sh.indexOf('本部') >= 0, '本部库管、业务经理能问到本部自己的车（不是一律拒）');
  ok(['自营', '集采', '本部'].every(b => seen.kc.indexOf(b) >= 0), '单位为空的共用库管见三家的车（问452-6 库管例外）');
  ok(['自营', '本部'].every(b => seen.kb.indexOf(b) >= 0) && seen.kb.indexOf('集采') < 0, '注册到贸易的库管见自营和本部、不见集采（问1018 补）：' + seen.kb.join('、'));
  ok(seen.pb.indexOf('自营') >= 0, '自营物采照常见自营的车');
  // 问454 改判据（原判据：运维点名问本部只见本部）：运维点名问也三家全看
  ok(['自营', '集采', '本部'].every(b => seen['a@本部'].indexOf(b) >= 0), '运维点名问本部（_lv）也见三家：' + seen['a@本部'].join('、'));
  ok(seen['bm@集采'].every(b => b === '集采'), '公司领导点名问集采（_lv）不出别家：' + (seen['bm@集采'].join('、') || '无'));

  console.log('\n══ ② 反证：vehicleTrips 换回修前直接遍历 ordersAll() ══');
  reset();
  const asst0 = fresh('cloudfunctions/ai/assistant.js', { 'cloudfunctions/ai/data.js': { replace: [{ from: FIX_NEW, to: FIX_OLD }] } });
  const seen0 = await matrix(asst0, [lvA, kc]);
  const red = Object.keys(ALLOW).filter(id => seen0[id].some(b => ALLOW[id].indexOf(b) < 0));
  ok(red.indexOf('kh') >= 0 && red.indexOf('pb') >= 0, '撤掉修复后本部库管、自营物采串账（变红名单：' + red.join('、') + '）');
  ok(seen0['a@本部'].length > 1, '撤掉修复后运维点名本部也见到别家：' + seen0['a@本部'].join('、'));

  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d5611 有 ' + bad + ' 处不对') : '✅ d5611 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5611 异常'); process.exit(1); });
