// d1768 · 2026-10-11 审核自做第二轮复核查出的两处，各带撤修反证。
//   甲 在库吨重复计：先进先出 booking 认不了（冲过头）退回逐单模式时，找不到原单的负出库既另建了未计价层、又被并进「冲过头没有层」那一层，同一批吨算两遍。
//      样本：入 100、出 60、冲回 70（指回出库单，冲过头 10）、再冲回 5（没指回原单）→ 实物 100−60+70+5＝115 吨（修前 120）。
//   乙 AI 按规格／客户／单看毛利（tools2 margin）没接失败关闭：先进先出来源有误时仍给确定毛利。修后整体待核，不出数。
// 撤修反证：把修的那一句换回去，对应断言必须红。
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
require('./clock_after_launch');
require('./load');   // 装 wx-server-sdk 桩的解析钩子
const ROOT = path.join(__dirname, '..');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'HRB400E 12';
const o = (id, mode, date, w, extra) => Object.assign({ _id: id, code: id, mode: mode, wxStatus: (mode === 'out' ? 'done' : undefined),  date: date, voided: false, party: '甲', items: [{ spec: SP, weight: w, saleAmount: mode === 'out' ? w * 3500 : 0, costPrice: 3000, costAmount: mode === 'in' ? w * 3000 : 0, settled: mode === 'in' }] }, extra || {});
const BASE = [o('A', 'in', '2026-09-01', 100), o('B', 'out', '2026-09-02', 60), o('C', 'out', '2026-09-03', -70, { correctsCode: 'B' })];
const WITH = BASE.concat([o('D', 'out', '2026-09-04', -5)]);
const PRICE_FILES = ['miniprogram/utils/price.js', 'cloudfunctions/api/price.js', 'cloudfunctions/ai/price.js', 'cloudfunctions/settle/price.js', 'cloudfunctions/export/price.js', 'cloudfunctions/dailyExportMail/price.js', 'cloudfunctions/aitrade/runtime/price.js'];
const FIX_A = "else { st.back += is.left; st.backX += is.left; }", OLD_A = "else { st.back += is.left; st.backX += is.left + st.back; }";

function wOf(P, list) { const r = P.stockRemain(list, [], '2026-09-30'); const k = Object.keys(r)[0]; return r[k]; }
function loadCopy(rel, from, to) {   // 把一份文件连同同目录依赖拷到临时目录，换掉一句再加载
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd1768-')), src = path.join(ROOT, path.dirname(rel));
  fs.readdirSync(src).forEach(f => { if (/\.js$/.test(f)) fs.copyFileSync(path.join(src, f), path.join(dir, f)); });
  const p = path.join(dir, path.basename(rel)), t = fs.readFileSync(p, 'utf8');
  if (t.indexOf(from) < 0) throw new Error('撤修锚点不在 ' + rel);
  fs.writeFileSync(p, t.split(from).join(to));
  return { dir: dir, file: p };
}

(async () => {
  console.log('\n【d1768】审核复核补漏：在库吨不重复计、AI 按维度毛利失败关闭');

  console.log('\n── 甲 在库吨 ──');
  PRICE_FILES.forEach(f => {
    const P = require(path.join(ROOT, f));
    const b = wOf(P, BASE), w = wOf(P, WITH);
    ok(b.weight === 110 && b.pendOutW === 10, f + '：只有冲过头 → 在库 110 吨、出库待核 10 吨（实得 ' + b.weight + '／' + b.pendOutW + '）');
    ok(w.weight === 115, f + '：再加一张没指回原单的冲回 5 吨 → 在库 115 吨，不是 120（实得 ' + w.weight + '）');
    ok(w.unpricedW === 115 - w.pricedW && w.pendOutW === 15 && w.corrPendW === 15, f + '：未计价吨＝在库−有价吨，出库待核 15、订正待核 15（实得 ' + [w.unpricedW, w.pricedW, w.pendOutW, w.corrPendW].join('／') + '）');
    ok(w.cost >= 0, f + '：货值不为负');
  });
  ok(new Set(PRICE_FILES.slice(0, 6).map(f => fs.readFileSync(path.join(ROOT, f), 'utf8'))).size === 1, '六份 price.js 镜像逐字一致');
  {
    const c = loadCopy('cloudfunctions/api/price.js', FIX_A, OLD_A);
    const w = wOf(require(c.file), WITH);
    ok(w.weight !== 115, '撤修反证：把找不到原单的冲回再并进无层那一层 → 在库吨不再是 115（实得 ' + w.weight + '），上面的断言会红');
    fs.rmSync(c.dir, { recursive: true, force: true });
  }

  console.log('\n── 乙 AI 按维度毛利 ──');
  const GOOD = [o('I', 'in', '2026-09-01', 10), o('O', 'out', '2026-09-02', 5)];
  const BADS = GOOD.concat([o('X', 'out', '2026-09-03', -1, { correctsCode: 'NOPE' })]);
  const me = { role: 'boss', name: '领导' };
  const envOf = list => ({ orders: async () => list, prices: async () => [], ownOrders: async () => list, asOf: () => '' });
  const ask = (T2, list, by) => T2.ANSWER.margin(me, { groupBy: by, start: '2026-09-01', end: '2026-09-30' }, '2026-09-30', envOf(list));
  const T2 = require('../cloudfunctions/ai/tools2.js');
  for (const by of ['spec', 'party', 'order']) {
    const g = await ask(T2, GOOD, by), b = await ask(T2, BADS, by);
    ok(g.table.length > 0 && !/待核（成本核算未就绪）/.test(g.text), '对照（按 ' + by + '）：正常数据照给毛利表（' + g.table.length + ' 行）');
    ok(/缺成本核算结果，成本、毛利不报/.test(b.text) && b.text.indexOf('待核') < 0 && b.table.length === 0 && !b.data, '来源有误（按 ' + by + '）：整体不报（不出待核），不出表、不出数（实得：' + String(b.text).slice(0, 40) + '）');
    ok(!/\d+(\.\d+)?\s*(万元|元|%)/.test(b.text), '来源有误（按 ' + by + '）：话里没有任何金额或毛利率');
  }
  {
    const anchor = "if (FP.ready === false) return";   // 2026-10-16 H03：fifoPeriod 结果先存进 FP 再判
    const c = loadCopy('cloudfunctions/ai/tools2.js', anchor, "if (FP.ready === false) FP.R = require('./fifo.js').fifoBuild(await env.orders(), (it, o) => P.lineCost(it, o.date, ps)); if (false) return");
    const b = await ask(require(c.file), BADS, 'spec');
    ok(!/待核（成本核算未就绪）/.test(b.text) && b.table.length > 0, '撤修反证：去掉失败关闭那一句 → 来源有误仍给出毛利表（' + b.table.length + ' 行），上面的断言会红');
    fs.rmSync(c.dir, { recursive: true, force: true });
  }

  console.log('\n' + (bad ? '❌ 失败 ' + bad + ' 条' : '✅ 全过 ' + n + ' 条'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
