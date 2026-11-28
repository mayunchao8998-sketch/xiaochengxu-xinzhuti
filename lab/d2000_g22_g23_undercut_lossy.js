process.env.FIXED_NOW = "2026-10-12T02:00:00Z";
const path = require("path");
process.env.NODE_PATH = [path.join(__dirname, "node_modules"), path.join(__dirname, "vendor/node_modules")].join(path.delimiter);
require("module").Module._initPaths();
require("./clock_fixed");
const F = require("./g22_fixture");
const RT = require("../cloudfunctions/ai/remind_trend.js");
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? "  ✅ " : "  ❌ ") + m); if (!c) bad++; };
const clone = x => JSON.parse(JSON.stringify(x));
const run = (doc, o) => RT.serve(doc, Object.assign({ orders: F.orders(), today: "2026-10-12", credit: null, hour: 10, sentToday: 0 }, o || {}));
const end = () => { console.log("\n" + (n - bad) + "/" + n + " 通过" + (bad ? "（有失败）" : "")); process.exit(bad ? 1 : 0); };
// d2000 · G22 压价最狠（只一条，不含欠款）＋ G23 近 90 天亏损客户：命中、门槛、没命中、读不到
const RV = require("../miniprogram/pages/report/remindtrend.js");
const doc = F.sealed(); let r = run(doc); const a = r.sections.g22, b = r.sections.g23;
ok(a.hit && a.rows.length === 1 && a.rows[0].name === "宏远" && a.rows[0].gapYuan === 83 && a.alert.cells[2].v === "2,500.00" && a.alert.cells[2].k === "让利合计（元）", "1 G22 宏远比均价低 83 元/吨、让利 2,500（实得 " + (a.alert && a.alert.title) + "）");
ok(a.alert.source === "本周成交 9 笔" && a.alert.action === "看客户", "1b G22 带出处和处理建议");
ok(!/欠款|未回款|回款/.test(JSON.stringify(r)), "1c 全文没有欠款／回款（先款后货）");
ok(b.hit && b.negCount === 1 && b.rows[0].name === "宏远" && b.rows[0].grossYuan === -600 && b.card.cells[0].v === "-600.00" && b.card.cells[0].k === "累计毛利（元）", "2 G23 宏远近 90 天毛利 -600（实得 " + (b.card && b.card.title) + "）");
r = run(doc, { cfg: { g22_undercutGapYuan: 200 } });
ok(!r.sections.g22.hit && r.sections.g22.status === "ok", "3 领导把压价门槛调到 200 元/吨：G22 不命中但仍出数");
r = run(doc, { cfg: { g22_undercutTrades: 4 } });
ok(!r.sections.g22.hit, "3b 最少成交 4 笔：宏远只有 3 笔，不命中");
r = run(doc, { cfg: { g22_lossTrades: 4 } });
{ const sc = RV.view(run(doc)).secs.find(x => x.id === "g23"), sq = RV.view(run(doc, { cfg: { g22_lossTrades: 1 } })).secs.find(x => x.id === "g23");
  ok(sc.rows.length === 0 && sc.cells.length >= 1 && sc.cells.length <= 3 && sc.cells.every(c => c.k && /^-?[\d,]+\.\d{2}$/.test(c.v)) && sc.cells[0].k === b.rows[0].name, "2b G23 周报「客户毛利」是数格：客户名在上、毛利在下，最多 3 格，不再是三行列表（实得 " + sc.cells.map(c => c.k + c.v).join("/") + "）");
  ok(b.block.action === "看客户" && b.block.cells.every(c => c.hot === true), "2d G23 周报提醒块：客户数、合计是琥珀数，带「看客户」");
  ok(sq.cells.length <= 3, "2c 客户多于 3 家只取前 3（实得 " + sq.cells.length + "）"); }
ok(!r.sections.g23.hit, "3c 亏损客户最少 4 笔：不命中");
r = run(doc, { cfg: { g22_undercutGapYuan: "abc", g22_perDayMax: 99 } });
ok(r.th.undercutMinGapFen === 2000 && r.th.perDayMax === 3, "3d 写坏的门槛落回默认，每天条数最多 3");
{
  const src = require("fs").readFileSync(__dirname + "/../cloudfunctions/ai/index.js", "utf8");
  const h = src.slice(src.indexOf("qRemindTrend: async"), src.indexOf("qRemindTrend: async") + 1800);
  ok(/aiColl\(C\.cfg\)\.doc\('CONFIG'\)[\s\S]*\.remind/.test(h) && !/remindTrend/.test(src), "3e 门槛读 aiconfig/CONFIG.remind（与 G15～G20 同一份），不另起存储");
  const RT = require("../cloudfunctions/ai/remind_trend.js");
  ok(Object.keys(RT.CFG_KEYS).filter(k => !/^g22_/.test(k)).sort().join() === "creditUsedPct,marginDropPt" && Object.keys(RT.CFG_KEYS).length === 14, "3f 本组 14 个门槛 key：12 个 g22_ 前缀，另 creditUsedPct／marginDropPt 沿用 G10 配置页定名");
}
const old = clone(doc); delete old.rtrend; r = run(old);
ok(r.status === "unavailable" && r.sections.g22.status === "unavailable" && r.sections.g23.status === "unavailable" && !r.sections.g22.rows, "4 旧快照没有 rtrend：整节暂不可用，不回落实时数");
end();
