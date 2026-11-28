// d2045 · 2026-10-16 真机：问「Φ20×9000 8月1日到9月15日挂牌价」，起日早于该规格价格库最早一期，整段答「取不到」。
//   修：起日没有价、区间内有价时，起日收拢到区间内第一个有挂牌价的日子，文字写明实际起日，data 带 askedFrom（原起日）和 from（实际起日）；整段都没有价仍「取不到」。
//   m1 领导：8-01～9-15 有数、from=08-14、askedFrom=08-01，文字写明「08-01 到 08-13 没有挂牌价，从 08-14 起」
//   m2 整段在最早一期之前 → 仍「取不到」；起日本身有价 → 不收拢、无 askedFrom 差异
//   m3 客户、库管版：同样收拢，只有涨跌额和次数，不出任何一天的绝对价
//   m2b 整段在最早一期之前：说明价格库最早一期（data.earliest），规格根本无价：「价格库里没有…」；客户、库管同句式不出价
//   m4 反证：D2045_REVERT=1 在内存里去掉收拢（盘上不动），必须红
// 用法：node lab/d2045_pricefrom_clamp.js
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2045_REVERT === '1';
const ANCHORS = [["if (!P.millOf(ps, s, a0)) {", "if (false) {"], ["if (ear && b < ear.date) return", "if (false) return"]];   // 撤收拢、撤最早一期说明
if (REVERT) {
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    if (!/cloudfunctions\/ai\/tools2\.js$/.test(filename)) return js(mod, filename);
    const t = fs.readFileSync(filename, 'utf8');
    let u = t;
    for (const [from, to] of ANCHORS) { if (u.indexOf(from) < 0) { console.log('撤修锚点没找到：' + from); process.exit(3); } u = u.split(from).join(to); }
    mod._compile(u, filename);
  };
}
require('./load');
const T = require(path.join(__dirname, '../cloudfunctions/ai/tools2.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const row = (date, mill) => ({ diameter: 20, category: '螺纹钢', date, mill, spread: 100, createTime: date + 'T08:00:00Z' });
const ps = [row('2026-08-14', 3800), row('2026-08-20', 3850), row('2026-09-01', 3900), row('2026-09-10', 3880)];
const env = { prices: async () => ps };
const today = '2026-10-16', SPEC = 'Φ20×9000';
const boss = { role: 'boss' }, guest = { role: 'guest' }, keeper = { role: 'keeper' };
async function main() {
  const ph = (me, a) => T.ANSWER.priceHistory(me, Object.assign({ spec: SPEC }, a), today, env);
  console.log('m1 领导');
  let r = await ph(boss, { from: '2026-08-01', to: '2026-09-15' });
  console.log('  文字：' + r.text);
  ok(r.data && r.data.from === '2026-08-14' && r.data.askedFrom === '2026-08-01', 'from=08-14、askedFrom=08-01（' + JSON.stringify(r.data && [r.data.askedFrom, r.data.from]) + '）');
  ok(r.data && r.data.mill0 === 3800 && r.data.mill1 === 3880 && r.data.chg === 80 && r.data.hi === 3900, '有数：起 3800 止 3880 涨 80 最高 3900');
  ok(/08-01 到 08-13 没有指导价，从 08-14 起，指导价 2026-08-14 是 3,800\.00 元\/吨/.test(r.text), '文字写明实际起日');
  console.log('m2 取不到仍取不到、有价不收拢');
  r = await ph(boss, { from: '2026-07-01', to: '2026-08-10' });
  console.log('  文字：' + r.text);
  ok(r.text === 'Φ20×9000 价格库最早一期是 08-14，这段时间在那之前，没有指导价。' && r.data && r.data.earliest === '2026-08-14', '整段在最早一期之前：说明最早一期 08-14、data.earliest（不再笼统「取不到」）');
  r = await T.ANSWER.priceHistory(boss, { spec: 'Φ25×9000', from: '2026-08-01', to: '2026-09-15' }, today, env);
  console.log('  文字：' + r.text);
  ok(r.text === '价格库里没有 Φ25×9000 的指导价。', '该规格价格库里根本没有：价格库里没有…');
  r = await ph(boss, { from: '2026-08-20', to: '2026-09-15' });
  ok(r.data && r.data.from === '2026-08-20' && r.data.askedFrom === '2026-08-20' && !/没有指导价/.test(r.text), '起日本身有价不收拢（askedFrom=from）');
  console.log('m3 客户、库管版');
  for (const [nm, me] of [['客户', guest], ['库管', keeper]]) {
    r = await ph(me, { from: '2026-08-01', to: '2026-09-15' });
    console.log('  ' + nm + '文字：' + r.text);
    ok(r.data && r.data.from === '2026-08-14' && r.data.askedFrom === '2026-08-01' && r.data.chg === 80 && r.data.n >= 1, nm + '起日收拢、涨跌额 80、有变价次数');
    ok(!/3800|3850|3900|3880/.test(JSON.stringify(r)), nm + '不出任何一天的绝对价');
    ok(/08-01 到 08-13 没有挂牌价，从 08-14 起/.test(r.text), nm + '文字写明实际起日');
    r = await ph(me, { from: '2026-07-01', to: '2026-08-10' });
    ok(r.text === 'Φ20×9000 价格库最早一期是 08-14，这段时间在那之前，没有挂牌价。' && !/3800|3850|3900|3880/.test(JSON.stringify(r)), nm + '整段在最早一期之前同句式、只给日期不给价');
    r = await T.ANSWER.priceHistory(me, { spec: 'Φ25×9000', from: '2026-08-01', to: '2026-09-15' }, today, env);
    ok(r.text === '价格库里没有 Φ25×9000 的挂牌价。', nm + '规格无价：价格库里没有…');
  }
  console.log(bad ? ('d2045 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2045 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
