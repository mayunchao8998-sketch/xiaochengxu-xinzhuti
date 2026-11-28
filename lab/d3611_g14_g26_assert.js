// d3611 · 补做：G14 去原单钮有出处、G26 吨数 3 位小数（CLAUDE.md 口径）并带反证
// G14 定稿（编号预览-20261015/G/G14-磅差损耗）：磅差卡带「去原单」；aitrade 详情 keeper 行 B('查看原单','src')，aiask 进度卡 goOrigin「去原单 ›」，提醒条按钮 act:'去原单'。
// G26 定稿原文吨数写「142」无小数位，CLAUDE.md 定吨 3 位——两者冲突，代码按 CLAUDE.md（3 位），冲突已在交回报告里报出，本演练只钉 3 位。
process.env.FIXED_NOW = "2026-10-12T02:00:00Z";
const path = require("path"), fs = require("fs");
process.env.NODE_PATH = [path.join(__dirname, "node_modules"), path.join(__dirname, "vendor/node_modules")].join(path.delimiter);
require("module").Module._initPaths();
require("./clock_fixed");
const F = require("./g22_fixture");
const RT = require("../cloudfunctions/ai/remind_trend.js");
const LD = require("../cloudfunctions/ai/ledgerdraft.js");
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? "  ✅ " : "  ❌ ") + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const T3 = /^\d+\.\d{3}$/;
function checks(src) {
  const r = [];
  const t = (c, m) => r.push([!!c, m]);
  const g14 = src("cloudfunctions/api/remind_order.js");
  const m = g14.match(/id: 'g14'[\s\S]{0,900}/);
  t(m && /act: '去原单'/.test(m[0]), "G14 磅差提醒条动作是「去原单」");
  t(/B\('查看原单', 'src'/.test(src("miniprogram/pages/aitrade/detail.js")), "G14 aitrade 详情有「查看原单」钮");
  // 2026-11-15 问1081-38：箭头「›」字符后改图标字体 <text class="zf">（页面箭头统一走 zf），字面「去原单」＋zf 箭头即现行写法；仍要求 goOrigin 绑定、文字「去原单」在钮内
t(/<view class="tbtn"[^>]*bindtap="goOrigin"[^>]*>去原单 <text class="zf"><\/text><\/view>/.test(src("miniprogram/pages/aiask/index.wxml")), "G14 aiask 进度卡有「去原单」钮（带 zf 箭头）");
  t(/act === '去原单'/.test(src("miniprogram/pages/detail/index.js")), "G14 计划详情接了「去原单」跳转");
  t(/hideGo && item\.act === '去原单'/.test(src("miniprogram/components/remind-strip/index.wxml")), "G14 提醒条按钮仅在已进原单时隐藏");
  const lt = src("cloudfunctions/ai/ledgerdraft.js"), rt = src("cloudfunctions/ai/remind_trend.js");
  t(/const tons3 = m => \(m \/ 1000\)\.toFixed\(3\)/.test(lt), "G26 出账稿吨数 tons3 三位");
  t(/tons = \(r\.milli \/ 1000\)\.toFixed\(3\)/.test(rt), "G26 提醒吨数三位");
  return r;
}
console.log("── 正例 ──");
for (const [c, mm] of checks(rd)) ok(c, mm);
const doc = F.sealed();
const r = RT.serve(doc, { orders: F.orders(), today: "2026-10-12", credit: null, hour: 10, sentToday: 0 }), g = r.sections.g26;
// 2026-10-29 问160-续（用户「单位写进标签」数格规矩）：吨数格标签改「吨数（吨）」、数值不再带「 吨」后缀；断言跟到新写法，仍要求三位小数且单位在标签里（后缀回头、单位丢失、位数不对都红）
const tc = cs => cs.find(c => c.k === "吨数（吨）");
const tcell = tc(g.alert.cells) || {};
ok(tc(g.cells) && T3.test(tc(g.cells).v) && T3.test(tcell.v || "") && !/吨/.test(tcell.v), "G26 提醒卡吨数格三位小数、单位在标签（实得 " + tcell.v + "）");
const d = LD.draft(doc, null, {});
ok(tc(d.unbilled.cells) && T3.test(tc(d.unbilled.cells).v) && tc(d.unbilled.alert.cells) && T3.test(tc(d.unbilled.alert.cells).v), "G26 出账稿一节吨数三位小数、单位在标签");
console.log("── 反证（撤修必转红）──");
const muts = [
  ["去原单被改名", s => s.replace(/act: '去原单'/g, "act: '看测算'"), "cloudfunctions/api/remind_order.js"],
  ["查看原单钮被删", s => s.replace("B('查看原单', 'src'", "B('查看', 'x'"), "miniprogram/pages/aitrade/detail.js"],
  ["吨数改回一位", s => s.replace("toFixed(3);   // 问085 G26", "toFixed(1);   // 问085 G26"), "cloudfunctions/ai/remind_trend.js"],
  ["出账稿吨数改回一位", s => s.replace("(m / 1000).toFixed(3)", "(m / 1000).toFixed(1)"), "cloudfunctions/ai/ledgerdraft.js"]
];
for (const [name, fn, file] of muts) {
  const red = checks(f => f === file ? fn(rd(f)) : rd(f)).filter(([c]) => !c).length;
  ok(red > 0, name + "：转红 " + red + " 项");
}
console.log("\n" + (n - bad) + "/" + n + " 通过" + (bad ? "（有失败）" : ""));
process.exit(bad ? 1 : 0);
