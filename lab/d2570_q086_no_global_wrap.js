// 2026-11-08 问810：customer 与 pg-spot 起点改钉涨跌色提交 fa44e7938（其间只有各一行 wxss 涨红跌绿的色值，无换行／溢出相关改动），判据不变。
// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d2570 · 问086：app.wxss 不再有全局 .page{overflow-x:clip}、.page text{overflow-wrap:anywhere}
//   1 app.wxss 无这两条全局规则（闻喜库 wxtask、看板 stock、客户 customer、pg-spot 根节点都是 .page，不许被波及）
//   2 数字节点类（金额／吨数／数格值）没有 overflow-wrap:anywhere，数字不拆
//   3 名称类文本改在各页类上自己加 overflow-wrap:anywhere（有清单，缺一不可）
//   4 冻结页（wxtask、stock、customer、pg-spot）样式与现在 HEAD 零差异，没有被这次改动碰到
// 反证：把全局规则加回去、给数字类加 overflow-wrap、删掉一页名称类规则，套件必须变红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const R = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const rulesOf = txt => { const r = []; strip(txt).replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => { r.push([sel.trim(), body]); return m; }); return r; };
// 名称类清单：页面 → 必须带 overflow-wrap:anywhere 的选择器
const NAMES = {
  'pages/mine/index.wxss': ['.ww', '.swn', '.tgt'], 'pages/myplan/index.wxss': ['.st-n'], 'pages/plan/index.wxss': ['.pfixw.wide', '.ows-m'],
  'components/pg-approve/index.wxss': ['.pby', '.ap-by', '.ap-cust'], 'pages/planexport/index.wxss': ['.carhdt', '.bp-city', '.pmeta.top'],
  'pages/pickup-tool/index.wxss': ['.carhdt', '.bp-city', '.pmeta.top'], 'pages/salesplan/index.wxss': ['.cname']
};
// 数字节点类：任何出现在样式里的这些类，都不许带 overflow-wrap:anywhere
const NUM = /(^|[\s,>])\.(?:rq|rq-value|qty|amt|num[\w-]*|weight|money|price|cn|cv|kv|kc|mg|mv|uv|dv|tn|ton[\w-]*)(?=[\s,{.:\[]|$)/;
const hasWrap = b => /overflow-wrap\s*:\s*anywhere/.test(b);
function run(app, pages) {
  const r = [];
  const A = strip(app);
  r.push([!/\.page\s*\{[^}]*overflow-x\s*:\s*clip/.test(A), '1a app.wxss 无全局 .page{overflow-x:clip}']);
  r.push([!/\.page\s+text\s*\{[^}]*overflow-wrap/.test(A), '1b app.wxss 无全局 .page text{overflow-wrap}']);
  r.push([!/(^|[\n}])\s*(?:\.page|page)\s*(?:text|view)?\s*\{[^}]*overflow-wrap\s*:\s*anywhere/.test(A), '1c app.wxss 没有以 .page／page 为根的 overflow-wrap:anywhere']);
  // 2 数字类
  const numHit = [];
  for (const [f, txt] of [['app.wxss', app]].concat(Object.entries(pages))) for (const [sel, body] of rulesOf(txt)) if (hasWrap(body) && sel.split(',').some(x => NUM.test(' ' + x.trim()))) numHit.push(f + ' ' + sel);
  r.push([numHit.length === 0, '2 数字节点类没有 overflow-wrap:anywhere' + (numHit.length ? '：' + numHit.join('；') : '')]);
  // 3 名称类
  for (const f of Object.keys(NAMES)) for (const s of NAMES[f]) {
    const hit = rulesOf(pages[f]).some(([sel, body]) => sel.split(',').map(x => x.trim()).includes(s) && hasWrap(body));
    r.push([hit, '3 ' + f + ' ' + s + ' 带 overflow-wrap:anywhere']);
  }
  return r;
}
const app = R('app.wxss'), pages = {}; for (const f of Object.keys(NAMES)) pages[f] = R(f);
const base = run(app, pages); base.forEach(([c, m]) => ok(c, m));
// 4 冻结页对最老基线 690abb05 零差异（闻喜库、看板、客户现货、pg-spot 不被这次改动碰到）
// 2026-10-25 问107-06 只换基线（判定条件不变）：pages/stock 起点 690abb05 → 4b12ea39（问099 d792d88d 规格结存零库存不显示＋问093-6 6db513b0 用价对账展开区，均为用户令，台账有号；首屏结构、wxtask、ROLE_TABS 零差异）；其余三项仍对 690abb05。
// 2026-10-25 问108-13/14/15 只换基线（判定条件不变，与 d2560 同一钉点）：pages/stock 起点 4b12ea39 → ba324e88；中间改动全部来自有号已批提交——ba324e88 问108-13/14/15（Fable 裁定：看板 KPI 副标数格、预付额度卡按 fundSee 显隐、进货价格格撤 !bossOnly）、efe113a1 问093-6-02、983ee781 问108-41（用价对账开关改服务端 fundSee）、6db513b0 问093-6；首屏结构、wxtask、ROLE_TABS 零差异。
for (const p of ['pages/wxtask', 'pages/stock', 'pages/customer', 'components/pg-spot'])
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
  // 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 82fe878a；只换基线，判据不变
  ok((p === 'pages/stock' ? require('./_stock_pin.js').diff() : cp.execSync(`git -C ${ROOT} diff ${ (p === 'pages/customer' || p === 'components/pg-spot') ? '36fde6053' : '690abb05'} --stat -- miniprogram/${p}`).toString().trim()) === '' || (p === 'pages/wxtask' && require('./_wx1017.js').only1017('690abb05')), '4 ' + p + ' 对' + (p === 'pages/stock' ? '看板基线 15562093' : '最老基线 690abb05') + '零差异');
ok(cp.execSync(`git -C ${ROOT} diff 690abb05 --stat -- miniprogram/pages/aiask miniprogram/pages/unitstock`).toString().trim() !== '', '4 反证：对最老基线 aiask／unitstock 确有差异（零差异检查能识别差异）');
console.log('\n══ 反证 ══');
const cases = {
  '把 .page{overflow-x:clip} 加回去': () => run(app + '\n.page{ overflow-x:clip; }\n', pages),
  '把 .page text{overflow-wrap:anywhere} 加回去': () => run(app + '\n.page text{ overflow-wrap:anywhere; }\n', pages),
  '全局规则换个写法加回去（page text）': () => run(app + '\npage text{ overflow-wrap:anywhere; }\n', pages),
  '给数字类 .kv 加 overflow-wrap': () => run(app, Object.assign({}, pages, { 'pages/plan/index.wxss': pages['pages/plan/index.wxss'] + '\n.kv{ overflow-wrap:anywhere; }\n' })),
  '给 .amt 加 overflow-wrap': () => run(app + '\n.amt{ overflow-wrap:anywhere; }\n', pages),
  '删掉 salesplan 的名称类规则': () => run(app, Object.assign({}, pages, { 'pages/salesplan/index.wxss': pages['pages/salesplan/index.wxss'].replace(/\.cname\s*\{\s*overflow-wrap\s*:\s*anywhere\s*;\s*min-width\s*:\s*0\s*;?\s*\}/, '') })),
  '删掉 mine 的 .tgt 名称规则': () => run(app, Object.assign({}, pages, { 'pages/mine/index.wxss': pages['pages/mine/index.wxss'].replace(/\.ww,\s*\.swn,\s*\.tgt\s*\{\s*overflow-wrap\s*:\s*anywhere\s*;\s*min-width\s*:\s*0\s*;?\s*\}/, '') }))
};
ok(/\.cname\s*\{\s*overflow-wrap\s*:\s*anywhere\s*;\s*min-width\s*:\s*0/.test(pages['pages/salesplan/index.wxss']) && /\.ww,\s*\.swn,\s*\.tgt\s*\{\s*overflow-wrap\s*:\s*anywhere\s*;\s*min-width\s*:\s*0/.test(pages['pages/mine/index.wxss']), '撤修锚点：两处名称类规则原文真实存在（锚点失效即红）');
for (const k of Object.keys(cases)) { const res = cases[k](); ok(res.some(([c]) => !c), '撤修：' + k + ' → 报红（' + res.filter(([c]) => !c).length + ' 条）'); }
console.log(bad ? `\n【d2570】❌ ${bad} 条不过` : '\n【d2570】✅ 全过');
process.exit(bad ? 1 : 0);
