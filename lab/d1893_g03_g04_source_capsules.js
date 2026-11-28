// (基于 d1890 的样本) d1890 · 2026-10-15 G03 卖还是压 / G04 先处理哪个规格·纯算层（core.sellOrHold / core.specPriority / core.claimsOf）
// 样本（纸笔手算，今天 2026-10-15；Φ20×12000 一吨没出，剩余即入库量）：层 A 40 吨@1000（库龄 30 天）、层 B 25 吨@900（20 天）、层 C 60 吨@1010（10 天）；先进先出 A→B→C。
//   整规格保本价（G00）＝993.08（均价 984.80＋资金 8.28）。新增利息＝吨×0.45×天数。
//   甲 30 吨@910：取 A 30 吨，成本 30000，销售 27300，现在卖 −2700；压 30 天 利息 405 → −3105；压 60 天 利息 810 → −3510。
//   乙 30 吨@1100：销售 33000，现在卖 +3000；−405 → 2595；−810 → 2190。
//   丙 70 吨@1000（三层剩余不同）：A40＋B25＋C5＝40000+22500+5050＝67550（965.00/吨），销售 70000，现在卖 +2450；利息 945／1890 → 1505／560。
//   丁 待审计划抢同一批成本：P1 50 吨＋P2 50 吨共 100 吨先扣，A40＋B25＋C35 → 剩 C 25 吨；本次 20 吨@1100：成本 20×1010＝20200，销售 22000，现在卖 +1800；利息 270／540 → 1530／1260。
//   戊 另一组：待审只占 50 吨（A40＋B10）→ 剩 B15、C60；本次 30 吨@1000：B15＋C15＝13500+15150＝28650（955/吨），销售 30000，+1350；利息 405／810 → 945／540。
//       此时整规格剩余保本价＝(13500+60600)/75＝988.00＋0.45×(15×20+60×10)/75＝5.40 → 993.40；先进先出成本线 955。售价 940 在两线之下、970 在两线之间、1000 在两线之上。
//   己 运费 12 元/吨：甲 30 吨@910 → −2700−360＝−3060；压 30 天 −3465。
//   分公司／科室领导（甲）：整规格均价 984.80 取整到 10 → 980；成本 29400，销售 27300，现在卖 −2100；−405 → −2505；−810 → −2910。
//   G04：S12（A、B、C，剩 125 吨）每日利息 56.25→56.3；S14 一层 80 吨@1000 库龄 70 天 → 36.0；S16 一层 45 吨@950 库龄 5 天 → 20.25→20.3。
//        无报价：按每日利息 S12(56.3)>S14(36.0)>S16(20.3)，无盈亏数；有报价：S12 30 吨@910 → (910−993.08)×30＝−2492.40；S14 20 吨@1000 保本 1000+0.45×70＝1031.5 → −630；S16 10 吨@1000 保本 950+2.25＝952.25 → +477.50；按盈亏差×吨从高到低 S16>S14>S12。
//        S12 待审占 50 吨 → 剩 75 吨 → 每日利息 33.75→33.8。
// 撤修反证（本演练写在末尾，逐条用 load 的 replace 去掉修复，对应断言必须红）。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load } = require('./load');
const ROOT = path.join(__dirname, '..');
const PRICE = require(path.join(ROOT, 'cloudfunctions/ai/price.js'));
const { bjDayNo } = require(path.join(ROOT, 'cloudfunctions/api/bjday.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 1e-6;
const SPEC = 'Φ20×12000', TODAY = '2026-10-15', TN = bjDayNo(TODAY);
const IN = (code, date, w, pr, spec) => ({ _id: code, code, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec: spec || SPEC, weight: w, settled: true, costAmount: w * pr, costPrice: pr }] });
const layersOf = os => { const p = PRICE.stockLayers(os, [], TODAY); return p.specs[Object.keys(p.specs)[0]].layers; };
const ORD = [IN('A', '2026-09-15', 40, 1000), IN('B', '2026-09-25', 25, 900), IN('C', '2026-10-05', 60, 1010)];
const LY = layersOf(ORD);
const base = (x) => Object.assign({ tons: 30, quote: 910, quoteSource: 'manual', layers: LY, claims: [], feePerTon: 0, fifoReady: true, todayNo: TN, unit: false, range: { low: 880, high: 940 } }, x || {});
const pn = r => r.cases.map(c => c.pnl).join('/');

// d1893 · 2026-10-15 G03/G04 退回补：「出处 ›」与「复制／再问」。
// 出处：公司级给取走的账面成本层（层号、单据、吨、进价）；分公司／科室级只给五个键 spec/tons/band/daily/basis，不带层、单据、入库日、进价。
// 再问＝上一句原话当普通提问再发（run({question})），不新增接口。反证：撤掉修复，对应断言必须红。
const fs = require('fs');
const R = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
function core_(rep) { return load('cloudfunctions/ai/core.js', rep ? { replace: [rep] } : undefined); }
function suite(core, tag) {
  const r = core.sellOrHold(base());
  const s = r.sources || [];
  ok(s.length === 1 && s[0].id === 'A' && s[0].no === 1 && s[0].tons === 30 && s[0].price === 1000, tag + '公司级出处：取 A 层 30 吨 @1000（层号、单据、吨、进价）');
  const r3 = core.sellOrHold(base({ tons: 70 }));
  ok((r3.sources || []).map(x => x.id + ':' + x.tons).join() === 'A:40,B:25,C:5', tag + '公司级出处三层 A40/B25/C5');
  const u = core.sellOrHold(base({ unit: true, spec: 'S12' }));
  const us = u.sources || [];
  // 问770 新口径：分公司／科室不给层级成本，整条暂不可算（UNIT_NO_FIFO），出处一条都不给；比旧「只五个键」更严
  ok(us.length === 0 && u.status === 'unavailable' && (u.reasons || []).indexOf('UNIT_NO_FIFO') >= 0 && !u.fifoLine, tag + '分公司／科室不给出处（问770 暂不可算，实得 ' + us.length + ' 条出处，状态 ' + u.status + '）');
  const blob = JSON.stringify(u);
  ok(!/"A"|"B"|"C"|"id"|"date"|1000|900|1010|2026-09/.test(blob.replace(/"(spec)":"S12"/, '')) , tag + '分公司／科室整个结果不含单据、层、日期、进价');
  const pr = core.specPriority({ specs: [{ spec: 'S12', layers: LY, claims: [], tons: 30 }], todayNo: TN, unit: false, fifoReady: true });
  ok(pr.rows[0].layers[0].id === 'A', tag + 'G04 公司级层带单据');
  const pu = core.specPriority({ specs: [{ spec: 'S12', layers: LY, claims: [], tons: 30 }], todayNo: TN, unit: true, fifoReady: true });
  ok(Object.keys(pu.rows[0]).sort().join() === 'band,basis,daily,spec,tons', tag + 'G04 分公司／科室仍只五个键');
  const na = core.sellOrHold(base({ quote: 0 }));
  ok(!na.sources, tag + '缺报价不给出处');
}
suite(core_(), '');
// 前端
const askJs = R('miniprogram/pages/aiask/index.js'), askW = R('miniprogram/pages/aiask/index.wxml'), prioW = R('miniprogram/pages/aiprio/index.wxml'), prioJs = R('miniprogram/pages/aiprio/index.js');
const FE = (a, w, pw, pj) => {
  ok(/class="shs"[^>]*bindtap="toggleSrc">出处 <text class="zf">/.test(w), '前端：G03 卡头有「出处 ›」（箭头已改图标 zf）');
  ok(/toggleSrc\(e\)/.test(a) && /srcOpen/.test(a), '前端：toggleSrc 翻本条消息');
  ok(/wx:if="\{\{!item\.sh\.unit\}\}"/.test(w) && /wx:if="\{\{item\.sh\.unit\}\}"/.test(w), '前端：出处分公司级／单位级两种排法');
  // 10-18 问303／问436 用户定稿：操作行只留图标（复制、赞、踩、重新回答），不带字；「复制」「再问」文字胶囊已由此取代。
  // 本条按新结构钉：复制＝i-copy 图标 bindtap=copyMsg 且有 aria-label；重新回答＝i-retry 图标 rtMenuTap 且菜单里有 rtModes；旧文字胶囊不许回来
  ok(/class="ic i-copy[^"]*"[^>]*bindtap="copyMsg"[^>]*aria-label="复制"/.test(w) && /class="ic i-retry"[^>]*rtMenuTap[^>]*aria-label="重新回答"/.test(w) && /rtm-r" wx:for="\{\{rtModes\}\}"[^>]*rtMenuPick/.test(w) && !/class="cap[^"]*"[^>]*bindtap="(?:copyMsg|reask)"/.test(w), '前端：操作行是复制图标＋重新回答菜单（问303／436 定稿，无文字胶囊）');
  ok(/reask\(e\)[\s\S]{0,420}this\.run\(\{ question: q \}, q\)/.test(a), '前端：再问＝普通提问 run({question})');
  ok(!/askFull\('(?:reask|sellHold|g03)/.test(a), '前端：没有新增接口调用');
  ok(/bindtap="toggleSrc">出处 <text class="zf">/.test(pw) && /toggleSrc\(\)/.test(pj), '前端：G04 页有「出处 ›」（箭头已改图标 zf）');
  ok(/wx:if="\{\{unit\}\}"/.test(pw) && /<block wx:else>/.test(pw), '前端：G04 出处单位级只五项、公司级带层');
};
FE(askJs, askW, prioW, prioJs);
// 反证
function red(tag, fn) { const b = bad, n0 = n, log = console.log; let r = 0; console.log = s => { if (/❌/.test(s)) r++; }; try { fn(); } catch (e) { r++; } console.log = log; bad = b; n = n0; ok(r > 0, '反证 ' + tag + '：去掉修复后红了 ' + r + ' 条'); }
red('公司级不给单据', () => suite(core_({ from: "taken.push({ id: L.id, milli", to: "taken.push({ milli" }), ''));
red('分公司不再被拦（给出带层出处）', () => suite(core_({ from: "if (o.unit) { reasons.push('UNIT_NO_FIFO'); return fail(); }", to: "" }), ''));
red('G04 层丢单据', () => suite(core_({ from: "no: i + 1, id: String(l.id || '').split('#')[0],", to: "no: i + 1," }), ''));
red('去掉出处标签', () => FE(askJs, askW.split('toggleSrc">出处 <text class="zf">').join('toggleSrc"><text class="zf">'), prioW, prioJs));
// 10-19 修红：reask 之后的相邻函数从 copyMsg 换成了步骤卡（stepGo），撤修锚点跟到新位置「if (q) this.run({ question: q }, q);」；先核锚点真替换到了，免得空改后「红 0 条」
const askJsBad = askJs.replace('if (q) this.run({ question: q }, q);\n  },', "if (q) { askFull('reask', { q }); this.run({ question: q }, q); }\n  },");
ok(askJsBad !== askJs, '反证锚点：reask 里的 run 调用在源码中找得到');
red('再问新开接口', () => FE(askJsBad, askW, prioW, prioJs));
red('去掉复制图标', () => FE(askJs, askW.replace('bindtap="copyMsg" aria-role="button" aria-label="复制"', 'bindtap="x" aria-role="button" aria-label="复制"'), prioW, prioJs));
red('去掉重新回答菜单', () => FE(askJs, askW.replace('catchtap="rtMenuTap"', 'catchtap="x"'), prioW, prioJs));
red('G04 页去出处', () => FE(askJs, askW, prioW.replace('bindtap="toggleSrc">出处 <text class="zf">', 'bindtap="toggleSrc"><text class="zf">'), prioJs));
console.log(bad ? '❌ d1893 有失败（' + bad + '）' : '✅ d1893 全部通过（共 ' + n + ' 条）');
process.exit(bad ? 1 : 0);
