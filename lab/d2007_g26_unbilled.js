process.env.FIXED_NOW = "2026-10-12T02:00:00Z";
const path = require("path");
process.env.NODE_PATH = [path.join(__dirname, "node_modules"), path.join(__dirname, "vendor/node_modules")].join(path.delimiter);
require("module").Module._initPaths();
require("./clock_fixed");
const F = require("./g22_fixture");
const RT = require("../cloudfunctions/ai/remind_trend.js");
const LD = require("../cloudfunctions/ai/ledgerdraft.js");
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? "  ✅ " : "  ❌ ") + m); if (!c) bad++; };
const clone = x => JSON.parse(JSON.stringify(x));
const run = (doc, o) => RT.serve(doc, Object.assign({ orders: F.orders(), today: "2026-10-12", credit: null, hour: 10, sentToday: 0 }, o || {}));
const end = () => { console.log("\n" + (n - bad) + "/" + n + " 通过" + (bad ? "（有失败）" : "")); process.exit(bad ? 1 : 0); };
// d2007 · G26 已出库未开票：金额＝出库吨数×本单售价、最久天数、出处「出库单 … 起」、动作「去开票」；取不到写「暂不可用」；封存事实 → 出账稿 G07 一节 ＋ 主动提醒卡
// 期望值在演练里独立从订单算（不读被测代码）：本周封存日 10-11 前已出库、自营、未作废、未开票的单。
const ords = F.orders();
const want = ords.filter(o => !o.voided && !o.stockOwner && o.mode === "out" && o.saleInvoiceStatus !== "invoiced" && o.date <= "2026-10-11");
const wantTons = want.reduce((a, o) => a + o.totalWeight, 0), wantYuan = want.reduce((a, o) => a + o.items.reduce((b, i) => b + i.saleAmount, 0), 0);
const oldest = want.map(o => o.date).sort()[0], oldCode = want.filter(o => o.date === oldest).map(o => o.code).sort()[0];
const days = Math.round((Date.parse("2026-10-11") - Date.parse(oldest)) / 86400000);
const money = x => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const money2 = x => { const p = Number(x).toFixed(2).split("."); return money(p[0]) + "." + p[1]; };   // 问160-续：元两位千分位
const doc = F.sealed(); const u = doc.risk.unbilled;
ok(u.count === want.length && u.milli === wantTons * 1000 && u.amountFen === wantYuan * 100 && u.oldestDate === oldest && u.firstCode === oldCode,
  "1 封存事实：" + want.length + " 单 " + wantTons + " 吨，金额＝各单吨数×本单售价合计 " + money(wantYuan) + " 元，最早 " + oldest + " " + oldCode + "（实得 " + JSON.stringify(u) + "）");
let r = run(doc), g = r.sections.g26;
ok(g.status === "ok" && g.hit && g.amountYuan === wantYuan && g.days === days, "2 提醒：金额 " + money(wantYuan) + "、最久 " + days + " 天");
ok(g.alert.title === "已出库但还没开票的单" && g.alert.cells.map(c => c.k).join() === "单数（单）,吨数（吨）,金额（元）,最久（天）" && g.alert.source === "出库单 " + oldCode + " 起" && g.alert.action === "去开票", "3 结论卡照预览：四格 单数/吨数/金额/最久、出处「出库单 … 起」、动作「去开票」");
ok(g.card.id === "G26" && g.card.title === "已出库未开票的单" && g.card.cells.map(c => c.k).join() === "单数（单）,最久（天）" && g.card.source === "出库单" && g.card.action === "去开票", "4 主动提醒卡：两格 单数/最久，出处「出库单」，动作「去开票」");
const d = LD.draft(doc, null, {});
ok(d.unbilled.alert && d.unbilled.alert.cells[2].v === money2(wantYuan) && d.unbilled.alert.cells[3].v === String(days) && d.unbilled.cells.map(c => c.k).join() === "单数（单）,吨数（吨）,金额（元）" && d.unbilled.alert.source === "出库单 " + oldCode + " 起", "5 出账稿一节：三格＋结论卡，同一份数");
ok(/已出库未开票：.*金额 [\d,]+.*最久 \d+ 天.*出处 出库单 /.test(d.text), "6 出账稿文本带金额、最久、出处");
// 已开票不进
let dd = F.sealed({ orders: ords.map(o => (o.code === "A1" ? Object.assign({}, o, { saleInvoiceStatus: "invoiced" }) : o)) });
const a1 = ords.find(o => o.code === "A1").items[0].saleAmount;
ok(dd.risk.unbilled.count === want.length - 1 && dd.risk.unbilled.amountFen === (wantYuan - a1) * 100, "7 已开票的单不进数（单数、金额都少这一单）");
// 取不到金额：整项写暂不可用，不编
const noAmt = ords.map(o => (o.code === "H0" ? Object.assign({}, o, { items: [{ spec: o.items[0].spec, weight: 10 }] }) : o));
dd = F.sealed({ orders: noAmt });
ok(dd.risk.unbilled.amountFen === null, "8 有一单没售价金额：封存金额为空");
r = run(dd); g = r.sections.g26;
ok(g.amountYuan === null && g.alert.cells[2].v === "暂不可用" && g.card.title === "已出库未开票的单" && !/NaN|undefined/.test(JSON.stringify(g)), "9 提醒里金额写暂不可用，标题不带金额，没有 NaN");
ok(LD.draft(dd, null, {}).unbilled.alert.cells[2].v === "暂不可用", "9b 出账稿一节同样写暂不可用");
// 旧快照（没有新字段）
const old = clone(doc); delete old.risk.unbilled.amountFen; delete old.risk.unbilled.oldestDate; delete old.risk.unbilled.firstCode;
g = run(old).sections.g26;
ok(g.status === "ok" && g.alert.cells[2].v === "暂不可用" && g.alert.cells[3].v === "暂不可用" && g.alert.source === "暂不可用", "10 旧快照：金额、最久、出处都写暂不可用");
// 没触发
const none = clone(doc); none.risk.unbilled = { count: 0, milli: 0, amountFen: 0, oldestDate: null, firstCode: null };
g = run(none).sections.g26;
ok(g.status === "ok" && !g.hit && g.alert === null && g.card === null && g.cells.map(c => c.v).join() === "0,0.000,0.00" && g.cells.map(c => c.k).join() === "单数（单）,吨数（吨）,金额（元）", "11 没有未开票：三格 0/0.000/0.00，不出卡");
ok(LD.draft(none, null, {}).unbilled.alert === null, "11b 出账稿没有结论卡");
// 没有 risk
const nr = clone(doc); delete nr.risk;
ok(run(nr).sections.g26.status === "unavailable", "12 没有 risk：整节暂不可用，不回落实时");
// 门槛走配置
ok(run(doc, { cfg: { g22_unbilledCount: 99 } }).sections.g26.hit === false, "13 门槛 unbilledMinCount 走配置：调到 99 不触发");
// 先款后货：没有回款字样
ok(!/回款|欠款|未收/.test(JSON.stringify(run(doc).sections.g26) + d.text), "14 先款后货：没有回款、欠款字样");
end();
