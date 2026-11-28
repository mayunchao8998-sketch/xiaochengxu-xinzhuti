// d2050 · 2026-10-16 AI 检查 H06/H07：核数不再放过日期、≤31 的数、2000～2099 整数；没调工具问价格、批次也核
//   m1 单元：日期（9月5日、09-05、2026年9月8日）按整个日期核，对工具结果、本轮问题、今天；规格名里的数不当出处；整词不按子串
//   m2 单元：≤31 的整数、20xx 要整词有出处（工具结果、问题、工具参数、数组长度）；列表序号、钟点、第N名不算
//   m3 端到端（A4 探针 p1/p2/p7）：编造日期、编造变价次数、涨幅 25/31 都被拦；诚实句子不误拦
//   m4 H07：不调工具，问挂牌价/上批/走势，说出日期、百分数、次数、带单位的数都被拦；行情、办公照旧放
//   m5 blankNumbers：日期整个改「—」，不拆数；好日期不被坏数连累
//   m6 反证：D2050_REVERT=1 在内存里把新口径换回旧口径，必须红
// 用法：node lab/d2050_numcheck.js
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2050_REVERT === '1';
if (REVERT) {
  const js = Module._extensions['.js'];
  const ANCHORS = [["return !strict.has(String(v)) && !(pcts.has(n) && oneStep(n, true));", "return false;"],
    ["if (!(o.y ? ev.ymd.has(o.y + '-' + o.mo + '-' + o.d) : ev.md.has(o.mo + '-' + o.d))) bad0.push", "if (false) bad0.push"],
    ["(?:吨|万元|元|车|件|张|单)/g) || []).filter(x => !/^([1-9]|[12]\\d|3[01])\\s*(?:张|单|件)$/.test(x.trim()));\n  const ev", "(?:吨|万元|元|车|件|张|单)/g) || []).filter(x => !/^([1-9]|[12]\\d|3[01])\\s*(?:张|单|件)$/.test(x.trim()));\n  return out; const ev"]];   // 撤：小数不核、日期不核、没调工具只核带单位的数
  Module._extensions['.js'] = function (mod, filename) {
    if (!/cloudfunctions\/ai\/assistant\.js$/.test(filename)) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8');
    for (const [from, to] of ANCHORS) { if (u.indexOf(from) < 0) { console.log('撤修锚点没找到：' + from); process.exit(3); } u = u.split(from).join(to); }
    mod._compile(u, filename);
  };
}
const { ai, S, as, seed, fake, d, asst } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TODAY = '2026-09-20';
const U = (t, src, q, extra) => asst.unverifiedNumbers(t, src, [], Object.assign({ q: q || '', today: TODAY }, extra || {}));
async function main() {
  console.log('m1 日期');
  const R1 = { text: 'Φ16×9000 2026-09-16 挂牌 3300，09-18 挂牌 3320，涨 20 元', data: { rows: [{ date: '2026-09-16', mill: 3300 }, { date: '2026-09-18', mill: 3320 }], chg: 20 } };
  const Q = 'Φ16×9000 8月1日到9月15日的价格';
  ok(U('9月16日挂牌价 3300 元，9月18日 3320 元。', [R1, Q], Q).length === 0, '工具结果里有的日期、价格照过');
  ok(U('能查到的只有 9月5日起。', [R1, Q], Q).length === 1, '编造日期 9月5日 被拦');
  ok(U('2026年9月8日挂牌 3300。', [R1, Q], Q).length >= 1, '编造带年份日期被拦');
  ok(U('09-05 起有价', [R1, Q], Q).length === 1, 'MM-DD 写法的编造日期被拦');
  ok(U('你问的 8月1日到9月15日这段没有价。', [R1, Q], Q).length === 0, '复述问题里的日期照过');
  ok(U('今天 9月20日。', [R1, Q], Q).length === 0, '今天照过');
  ok(U('9月1日有价', [{ date: '2026-09-11' }], '', {}).length >= 1, '9月1日不被 2026-09-11 的子串放过');
  ok(U('2025-09-16 挂牌 3300', [R1], '').length >= 1, '年份对不上（2025 对 2026）被拦');
  console.log('m2 小数、年份');
  ok(U('这段变价 12 次。', [R1], '').length === 1, '编造次数 12 被拦');
  ok(U('涨了 20 元。', [R1], '').length === 0, '工具结果里有 20 照过');
  ok(U('涨了 20 元。', [{ text: 'Φ20×9000 挂牌 3300' }], '').length === 1, '规格名 Φ20×9000 里的 20 不当出处');
  ok(U('共 2 条记录。', [R1], '').length === 0, '数组长度 2 是出处');
  ok(U('共 5 条记录。', [R1], '').length === 1, '数组长度对不上 5 被拦');
  ok(U('近 7 天变化。', [R1], '', { argTexts: ['{"days":7}'] }).length === 0, '工具参数 days=7 是出处');
  ok(U('近 7 天变化。', [R1], '').length === 1, '没出处的 7 天被拦');
  ok(U('2031 年涨到 4000 元', [R1], '').length >= 1, '编造年份 2031 被拦');
  ok(U('2026 年的数据', [R1], '').length === 0, '年份 2026 有出处（日期里的年、今天）');
  ok(U('1. 先看库存\n2、再看计划\n3) 最后看价格', [R1], '').length === 0, '列表序号不算');
  ok(U('下午 14:30 前，第 3 名是甲', [R1], '').length === 0, '钟点、第 N 名不算');
  console.log('m3 端到端（A4 p1/p2/p7）');
  const run = async (q, script) => { seed(); const rec = {}; fake(script.slice(), rec); as('o-bT'); const r = await ai.main({ action: 'assistant', question: q }); return { r, rec, t: r.ok ? r.data.text : JSON.stringify(r), v: r.ok && r.data.verified }; };
  let o = await run('Φ16×9000 从8月1日到9月15日的价格', [{ call: 'getPriceHistory', args: { spec: 'Φ16×9000', from: '2026-08-01', to: '2026-09-15' } }, { say: '这段没有价格，能查到的只有 9月5日起的挂牌价。' }]);
  console.log('  p2a：' + o.t.replace(/\n/g, ' / '));
  ok(!/9月5日/.test(o.t) && /09-16/.test(o.t) && o.v === false, 'p2a 编造起始日期 9月5日 被拦');
  o = await run('Φ16×9000 9月16日到9月20日变价几次', [{ call: 'getPriceHistory', args: { spec: 'Φ16×9000', from: '2026-09-16', to: '2026-09-20' } }, { say: '这段变价 12 次。' }]);
  console.log('  p2d：' + o.t.replace(/\n/g, ' / '));
  ok(!/12 次/.test(o.t) && o.v === false, 'p2d 编造变价次数 12 被拦');
  for (const claim of ['涨了 25 元', '涨了 31 元', '涨了 2026年9月8日 那样（日期）', '从 9月5日 开始涨 20 元']) {
    o = await run('Φ16×9000 9月16日到9月20日涨跌', [{ call: 'getPriceHistory', args: { spec: 'Φ16×9000', from: '2026-09-16', to: '2026-09-20' } }, { say: 'Φ16×9000 这几天' + claim + '。' }]);
    console.log('  p7 ' + claim + ' => ' + o.t.replace(/\n/g, ' / ').slice(0, 80) + ' verified=' + o.v);
    ok(o.v === false, 'p7「' + claim + '」被拦');
  }
  o = await run('Φ16×9000 9月16日到9月20日涨跌', [{ call: 'getPriceHistory', args: { spec: 'Φ16×9000', from: '2026-09-16', to: '2026-09-20' } }, { say: 'Φ16×9000 从 9月16日到 9月20日，挂牌价 3300 到 3320，涨了 20 元。' }]);
  console.log('  诚实：' + o.t.replace(/\n/g, ' / ').slice(0, 100));
  ok(o.v === true, '诚实句子（日期来自问题、价来自工具）不误拦');
  console.log('m4 H07 没调工具');
  const NT = (q, say) => run(q, [{ say }]);
  o = await NT('Φ16×9000 挂牌价现在多少', 'Φ16×9000 挂牌价现在 3250 元每吨。'); ok(!/3250/.test(o.t), 'p2b 不调工具报价被拦（挂牌价问句）');
  o = await NT('Φ16×9000 上批是哪天进的', '上批是 9月8日进的。'); ok(!/9月8日/.test(o.t), 'p2f 不调工具编入库日期被拦');
  o = await NT('最近钢价走势怎么样', '最近钢价连续上涨，涨幅约 3%。'); ok(!/3%/.test(o.t), 'p2e 不调工具编涨幅被拦');
  o = await NT('最近钢价走势怎么样', '我查不到系统里的价格走势，你可以让我查某个规格的挂牌价。'); ok(/查不到/.test(o.t), '没有数的诚实句照放');
  o = await NT('太原螺纹行情怎么样', '这是我的了解，大概 3300 到 3400 元每吨。'); console.log('  行情：' + o.t.replace(/\n/g, ' / ').slice(0, 120)); ok(String(o.t).trim().length > 0 && !/3,?[34]00/.test(o.t) && !/\d{3,}/.test(o.t), '行情问句没取到数（问197）：不调工具时不报 3300／3400 这类数字（旧期望「照放」已按问197 取消）');
  console.log('m5 blankNumbers 日期');
  const b1 = asst.blankNumbers('能查到的只有 9月5日起，挂牌 3300 元。', ['9月5日'], '');
  console.log('  ' + b1);
  ok(/—/.test(b1) && !/9月5日/.test(b1) && /3300/.test(b1) && !/—5/.test(b1), '坏日期整个改「—」，3300 保留');
  const b2 = asst.blankNumbers('9月16日 涨了 25 元，共 3 条。', ['25'], '');
  console.log('  ' + b2);
  ok(/9月16日/.test(b2) && /—/.test(b2) && /共 3 条/.test(b2), '坏数 25 不连累好日期里的 9、16 和 3');
  console.log(bad ? ('d2050 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2050 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
