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
// d2001 · G27 毛利率下滑：价差＋销量＋结构＋压库利息 恒等于总变化（点）；命中与不命中
const doc = F.sealed(); let r = run(doc); const g = r.sections.g27, p = g.exact.parts;
ok(g.hit && g.curRate === 2 && g.prevRate === 5.9 && g.deltaPts === -3.8, "1 本周 2.0% 上周 5.9% 降 3.8 点（实得 " + g.curRate + "/" + g.prevRate + "/" + g.deltaPts + "）");
// 夹具：本期 Φ20 90 吨＋老客户X 无（Φ25 本周无出库）；上期 Φ20 20 吨。销量 =（90−20）×上期每吨毛利 100 元 = 7,000；价差 = 90×（本期每吨毛利 − 100）
ok(Math.abs(p.volume - 700000) < 1e-6, "2 销量 =（本期总吨 − 上期总吨）× 上期每吨毛利 = 7,000 元（实得 " + p.volume / 100 + "）");
const cur = F.sealed().rtrend.g27;
const k20 = cur.specs.find(x => x.q > 0 && x.q0 > 0);
ok(k20 && Math.abs(p.price - k20.q * (k20.g / k20.q - k20.g0 / k20.q0)) < 1e-6, "2b 价差 = 两期都卖的规格 Σ 本期吨 ×（本期每吨毛利 − 上期每吨毛利）");
const sum = p.price + p.volume + p.mix + p.funding;
ok(Math.abs(sum - g.exact.totalFen) < 1e-6 && Math.abs(g.exact.totalFen - ((cur.cur.grossFen - cur.cur.fundingFen) - (cur.prev.grossFen - cur.prev.fundingFen))) < 1e-6, "3 四项相加恒等于毛利（扣压库利息后）变化（误差 < 1e-6 分）");
ok(g.alert.cells.map(c => c.k).join() === "价差（点）,销量（点）,结构（点）,压库利息（点）" && Math.abs(g.partsPts.reduce((n, x) => n + x.pts, 0) - g.deltaPts) < 1e-9, "3b 数格四项「点」相加恒等于变化点数 " + g.deltaPts + "（实得 " + g.partsPts.map(x => x.pts).join("/") + "）");
ok(!/元/.test(JSON.stringify(g.alert)) && g.alert.cells[0].hot === true && g.alert.cells.filter(c => c.hot).length === 1, "3b2 提醒不带元、只有价差是琥珀数");
ok(/先进先出/.test(g.alert.source) && g.alert.action && g.alert.title === "毛利率比上周降了 3.8 个点", "3c 标口径并带处理建议；标题只写降了几个点（实得 " + g.alert.title + "）");
// 结构：构造两期规格结构不同的快照，结构项必须是「其余」
const d2 = clone(doc); d2.rtrend.g27.specs = [{ k: "a", s: 1000000, g: 100000, q: 1000, s0: 500000, g0: 50000, q0: 500 }, { k: "b", s: 1000000, g: 200000, q: 1000, s0: 1500000, g0: 300000, q0: 1500 }];
d2.rtrend.g27.cur = { saleFen: 2000000, grossFen: 300000, fundingFen: 0 }; d2.rtrend.g27.prev = { saleFen: 2000000, grossFen: 350000, fundingFen: 0 };
const g2 = run(d2).sections.g27;
ok(Math.abs(g2.exact.parts.volume) < 1e-9 && Math.abs(g2.exact.parts.price) < 1e-9 && Math.abs(g2.exact.parts.mix + 50000) < 1e-6, "4 总吨不变、各规格每吨毛利不变、只是吨数占比移动：销量 0、价差 0、结构 = 全部变化 -500 元（实得 " + g2.exact.parts.mix / 100 + "）");
r = run(doc, { cfg: { marginDropPt: 5 } });
ok(!r.sections.g27.hit && r.sections.g27.status === "ok" && r.sections.g27.cells.length === 3, "5 门槛调到 5 点：不命中，数格照出");
const nop = clone(doc); nop.rtrend.g27.prev = null; r = run(nop);
ok(r.sections.g27.status === "unavailable", "6 读不到上周：暂不可用，不编");
const old = clone(doc); old.rtrend.g27.specs.forEach(x => { delete x.q; delete x.q0; }); r = run(old);
ok(r.sections.g27.status === "unavailable", "6b 事实里没有吨数：暂不可用，不编");

end();
