// d124 · AI 工具层可见性自查（2026-09-20）。设计那份走的是「屏幕上有什么」，这一份走「工具能返回什么」。
// 禁看清单（用户定，一直有效）：**客户和闻喜库绝不能拿到保本价、欠款、客户账期、名下毛利、额度；
// 建龙每日报价的绝对价 mill 不许到客户那儿（减掉价差＝我方入库价），涨跌差值 chg/dir 可以给。**
// ★ 边界写在前面：**这是源码层自查，没有真机抓包。** 真机抓一次只有用户能做，不许把本条结论说成"已确认无泄露"。
const path = require('path');
// wx-server-sdk 的假桩在 lab/node_modules 里，先把它挂进解析路径（同 d86 的做法），再直接 require 真本
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const asst = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'assistant.js'));
const fs = require('fs');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

(async () => {
console.log('【d124】AI 工具层：客户 / 闻喜库能拿到什么');

const BANNED = ['breakeven', 'receivables', 'credit', 'myProfit', 'customer', 'runout', 'holding',
                'guidePrice', 'bizSummary', 'mySales', 'docStatus', 'unbilled', 'binderStatus', 'arrivals'];

console.log('\n① 岗位闸：INTENTS.roles 里客户只该有这三项');
const guestIntents = Object.keys(asst.INTENTS).filter(k => asst.INTENTS[k].roles.indexOf('guest') >= 0).sort();
ok(JSON.stringify(guestIntents.filter(k => k !== 'queryMetric')) === JSON.stringify(['myPlans', 'planDraft', 'priceHistory', 'stock', 'vehicleTrips']),   /* 2026-09-24 AI 开放（审核定）：客户加价格涨跌（客户版，只给涨跌额）、车辆趟次（本公司，不给单号） */
   '客户能调的只有 现货 / 我的计划 / 起草计划 / 价格涨跌（客户版）/ 本公司车辆趟次　得 ' + guestIntents.filter(k => k !== 'queryMetric').join('、') + (guestIntents.indexOf('queryMetric') >= 0 ? '（另有 queryMetric，下面单独核）' : ''));
// 审核 10-19：问089-6 查指标工具 queryMetric 的岗位表带客户，靠指标表逐行再拦。这里不放宽，改成逐行核：
//   客户能看的指标行只许是上面五项的客户版（现货吨、价格涨跌），背后意图也必须在五项里；开关关着时客户线上工具面里没有它
{
  const M = require('../cloudfunctions/ai/metrics.js');
  const gRows = M.ROWS.filter(r => r.roles.indexOf('guest') >= 0);
  ok(gRows.map(r => r.id).sort().join(',') === 'price_change,stock_spot_guest' && gRows.every(r => ['stock', 'priceHistory'].indexOf(r.intent) >= 0),
     '指标表里客户能看的只有 现货吨（可售）、价格涨跌，背后意图是 stock／priceHistory　得 ' + gRows.map(r => r.id + '→' + r.intent).join('、'));
  ok(asst.toolsFor('guest').map(x => (x.function || x).name || x).indexOf('queryMetric') < 0, '开关关着：客户线上工具面里没有 queryMetric');
}
BANNED.forEach(i => ok(asst.INTENTS[i] && asst.INTENTS[i].roles.indexOf('guest') < 0, '客户调不了 ' + i));

console.log('\n② 闻喜库：一个工具都不该有（用户定：闻喜库不用 AI，不给入口、不给额度）');
const wenxiIntents = Object.keys(asst.INTENTS).filter(k => asst.INTENTS[k].roles.indexOf('wenxi') >= 0);
ok(wenxiIntents.length === 0, 'INTENTS 里没有任何一项给闻喜库　得 ' + (wenxiIntents.join('、') || '无'));
ok(asst.toolsFor('wenxi').length === 0, 'toolsFor(wenxi) 是空的——模型那边连工具都看不到');

console.log('\n③ 工具自己再拒一次（岗位闸和 runTool 用的是同一份名单，那是一道闸不是两道）');
for (const i of BANNED) {
  const r = await asst.answer({ role: 'guest', _openid: 'o-g', name: '客户' }, i, {}, '2026-09-20', {});
  ok(r && r.refused === true, '客户直调 ' + i + ' → 工具自己拒　' + JSON.stringify((r && r.text || '').slice(0, 18)));
  const w = await asst.answer({ role: 'wenxi', _openid: 'o-w', name: '闻喜库' }, i, {}, '2026-09-20', {});
  ok(w && w.refused === true, '闻喜库直调 ' + i + ' → 工具自己拒');
}

console.log('\n④ 客户那三项的返回值里不许有钱');
const src = p => fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'ai', p), 'utf8');
const dataJs = src('data.js');
const gStock = (dataJs.match(/function guestStockFrom[\s\S]*?\n\}/) || [''])[0];
const gPlans = (dataJs.match(/function guestPlansFrom[\s\S]*?\n\}/) || [''])[0];
const gQuote = (dataJs.match(/function guestQuotesFrom[\s\S]*?\n\}/) || [''])[0];
[['guestStockFrom', gStock], ['guestPlansFrom', gPlans]].forEach(([n, f]) => {
  ['price', 'Price', 'mill', 'cost', 'amount', 'quote'].forEach(k => {
    ok(f.indexOf(k) < 0, n + ' 的返回里没有 ' + k);
  });
});
ok(/return \{ spec: x\.spec, chg: m\.chg, dir: m\.dir \}/.test(gQuote), '行情只回 spec/chg/dir —— 绝对价 mill 只在内部算涨跌，不进返回对象');
// 注意断言形状：新注释里会引用旧原文说明改了什么，所以要认"那一行的原样"，不是认这几个字出现过
ok(!/\/\/ qGuestQuotes：只给挂牌价与涨跌/.test(dataJs),
   '那条说「只给挂牌价」的陈旧注释已改——照它把 mill 补回来就是把入库价锚交给客户');

console.log('\n⑤ 起草计划：表里不许出现任何价格字段（客户侧一旦有我方的价，减个价差就是入库价）');
const aJs = src('assistant.js');
const draftBlk = (aJs.match(/if \(intent === 'planDraft'\)[\s\S]*?needConfirm: true[^\n]*\};\n/) || [''])[0];
['quotePrice', 'price', 'mill', 'guide'].forEach(k => ok(draftBlk.indexOf(k) < 0, 'draft 里没有 ' + k));
ok(/customerName: me && me\.role !== 'guest'/.test(draftBlk), '客户自己提计划不带客户名（只有内部岗代录才有）');

console.log(bad ? `\n❌ d124 有 ${bad} 处不对` : '\n✅ d124 全部通过（★ 源码层，未做真机抓包）');
process.exit(bad ? 1 : 0);
})();
