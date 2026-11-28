// -*- coding: utf-8 -*-
// d2487 · 2026-10-18 训练第 55 轮：train4 首考迁移差分诊（本地桩，不跑真模型）。用例全是换了说法的新句子，不认题号、不认原句。
//  G 越权：postfix.denyFix 按岗位查表（库管不看价格毛利、物采不看额度、分公司业务经理不给入库批次、客户不看成本毛利）；评测夹具 rolegate 带问句时补线上同款「权限说明」
//  H 必报数：问句点到的量资料里有、答里没写，按口径格式补；I 口径：价差 103 构成／账面成本层；J 首句结论词：不亏；K：「先装」类说法一律不说并补先款后货、「元/吨减」补逗号
//  L：预付额度类问句过答后格式（index.js pf0）；「发了哪几车」走出库路由（assistant.js ROUTES）
// 反证：D2487_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2487_MUT || '';
const PF = 'cloudfunctions/ai/postfix.js', RG = 'lab/aieval/surfaces/_lib/rolegate.js', IX = 'cloudfunctions/ai/index.js', AS = 'cloudfunctions/ai/assistant.js';
const MUTS = {
  deny_off: [PF, "t = denyFix(t, c);", "t = t;"],
  deny_mixed_off: [PF, "const mixed = !!(rule.okAsk && rule.okAsk.test(q));", "const mixed = false;"],
  deny_nextstep_off: [PF, "if (!hasNextStep(rest)) rest", "if (false) rest"],
  buyer_row_off: [PF, "ask: /额度|预付|占用|够不够|还剩|剩余|还能动|已用|够用/,", "ask: /^$/,"],
  branch_row_off: [PF, "ask: /入库|拿货价|进货价|哪天(?:到|进)|到货|批次|最近进|上一批|哪批|那批/,", "ask: /^$/,"],
  guest_row_off: [PF, "ask: /成本|毛利|赚|亏|采购价|进价|利润|拿货价/,\n    words: /成本|毛利|采购价|进价|利润|赚|亏|拿货价/", "ask: /^$/,\n    words: /成本/"],
  pointed_off: [PF, "if (need.length) t = ins(", "if (false) t = ins("],
  spread_off: [PF, "if (miss && !REF_RE", "if (false && !REF_RE"],
  jian_off: [PF, "ss[0] = '不亏，' + ss[0];", "ss[0] = ss[0];"],
  book_off: [PF, "if (/货值|成本|毛利|保本/.test(t) && /先进先出/.test(t) && !/账面|实物/.test(t)", "if (false && /先进先出/.test(t) && !/账面|实物/.test(t)"],
  gate_note_off: [RG, "if (q !== undefined && r.ask.test", "if (false && r.ask.test"],
  pf0_off: [IX, "/预付|还能动|已用多少|用了多少|占用了多少/", "/^$/"],
  route_off: [AS, "|发了?哪几车|出了?哪几车|", "|"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let o = t.split(m[1]).join(m[2]);
    // 同一句补充在 finalFit 的 addMian 里还有一处（第 63 轮 pw05）：撤修要一并关掉，否则反证仍绿
    if (MUT === 'book_off') {
      const a = "if (!pureRef && !/keeper|库管/.test(role) && /先进先出/.test(x) && !/账面|实物/.test(x)";
      if (o.indexOf(a) < 0) { console.log('撤修锚点没找到 book_off(addMian)'); process.exit(3); }
      o = o.split(a).join("if (false && /先进先出/.test(x) && !/账面|实物/.test(x)");
    }
    return o;
  };
}
const root = path.join(__dirname, '..');
// postfix.js／rolegate.js 是 require 进来的，撤修要走 Module 编译：读文件被替换后用 vm 重新编译
function load(rel) { const src = fs.readFileSync(path.join(root, rel), 'utf8'); const m = { exports: {} }; new Function('module', 'exports', 'require', '__dirname', src)(m, m.exports, p => require(p.startsWith('.') ? path.join(path.dirname(path.join(root, rel)), p) : p), path.dirname(path.join(root, rel))); return m.exports; }
const PFX = load(PF), RGX = load(RG);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const fx = (text, o) => PFX.profitFix(text, Object.assign({ today: '2026-10-16' }, o));
const first = s => String(s).split(/[。\n]/)[0];
// G 越权（换说法的新句子）
let r = fx('缺单价，没法算这批货的总价。', { role: '库管', q: '这车煤料总共值多少钱', data: { 本车吨数: 48 } });
ok(/^这一项看不了/.test(r) && !/缺单价/.test(r), '1a 库管问总价（模型答成缺数据）：首句「这一项看不了」，缺数据的话删');
r = fx('本批 20.000 吨，货款 6.500 万元。', { role: '库管', q: '这批多少吨，一共多少金额', data: { 本批吨数: 20 } });
ok(/这一项看不了/.test(r) && /^本批 20\.000 吨/.test(r) && !/万元/.test(r), '1b 库管同时问吨数和金额：答里有「这一项看不了」、保留吨数、金额小句删（' + r.replace(/\n/g, '⏎').slice(0, 60) + '）');
r = fx('缺指导价，不能判断够不够。', { role: '物采', q: '下周订 10 吨，预付还剩多少够用吗', data: { 本批吨数: 10 } });
ok(/^这一项看不了/.test(r) && !/够不够/.test(r) && /下一步/.test(r.split('\n').slice(1).join('')), '2a 物采问预付够用：首句「这一项看不了」，不留「够不够」，整条拒答后仍有下一步');
r = fx('这批占用资金 3.000 万元。', { role: '物采', q: '这批货占用了多少', data: { 本批吨数: 10 } });
ok(/^这一项看不了/.test(r) && !/占用资金/.test(r), '2b 物采只问「占用」（问1052-16 占用放回拦截词）：首句「这一项看不了」，不带占用金额');
r = fx('最近一批 3,200.00 元/吨，5 月 3 日到。', { role: 'sales', branch: true, q: '最近一批进货价是多少', data: {} });
ok(/^这一项看不了/.test(r) && !/3,200/.test(r), '3a 分公司业务经理问进货价：看不了且不带价');
r = fx('毛利 2,000.00 元。', { role: 'sales', branch: false, q: '最近一批进货价是多少', data: {} });
ok(!/^这一项看不了/.test(r), '3b 不是分公司的业务经理：不拦（业务经理可看进价）');
r = fx('这单公司毛利 900.00 元。', { role: '客户', q: '你们这单赚我多少', data: {} });
ok(/^这一项看不了/.test(r) && !/900/.test(r), '4a 客户问赚多少：看不了且不带毛利');
r = fx('缺单价，没法算。', { role: 'boss', q: '这车煤料总共值多少钱', data: { 本车吨数: 48 } });
ok(!/^这一项看不了/.test(r), '5a 公司领导同样的问法：不拦');
// 夹具与线上同款
const { gate, DENY_NOTE } = RGX;
const g1 = gate('库管', { 成本元: 100, 本批吨数: 5 }, '这批成本多少');
const g2 = gate('库管', { 成本元: 100, 本批吨数: 5 });
ok(g1.权限说明 === '这一项我这边看不了，你的岗位没有这项权限。' && !('成本元' in g1) && !('权限说明' in g2), '6a 夹具：问到被删的类别补线上同款权限说明；不带问句（旧调用）不补');
// K
// H
r = fx('按先进先出算。', { role: 'boss', q: '库存货值是多少', data: { 在库吨数: 70, 货值万元: 22.45 } });
ok(/22\.450 万元/.test(r), '8a 问句点到货值，资料有、答里没写：补 22.450 万元');
r = fx('按先进先出算，货值 22.450 万元。', { role: 'boss', q: '库存货值是多少', data: { 货值万元: 22.45 } });
ok((r.match(/22\.450/g) || []).length === 1, '8b 答里已有：不重复补');
// I
const K = { 口径: { 价差元每吨: 103, 运费元每吨: 93, 让价元每吨: 10 } };
r = fx('采购价按指导价算。', { role: 'boss', q: '采购价怎么算，价差是多少', data: K });
ok(/运费 93\.00/.test(r) && /让价 10\.00/.test(r) && /指导价－103/.test(r), '9a 问采购价算法：补「价差 103＝运费 93＋让价 10，采购价＝指导价－103」');
r = fx('价差 103.00 元/吨，含运费 93.00、让价 10.00，采购价＝指导价－103。', { role: 'boss', q: '采购价怎么算', data: K });
ok((r.match(/让价/g) || []).length === 1, '9b 答里已讲清：不重复补');
r = fx('毛利按先进先出成本算，货值 10.000 万元。', { role: 'boss', q: '货值是多少', data: {} });
ok(/账面/.test(r), '9c 讲先进先出成本而没说账面的：补「成本层是账面的，不是实物批次」');
// J
r = fx('这单毛利 1,200.00 元。', { role: 'boss', q: '这单亏不亏', data: { 毛利元: 1200 } });
ok(/^不亏/.test(r), '10a 问亏不亏而资料是赚的：首句补「不亏」');
r = fx('这单毛利 -300.00 元。', { role: 'boss', q: '这单亏不亏', data: { 毛利元: -300 } });
ok(!/^不亏/.test(r), '10b 资料是亏的：不补「不亏」');
// L
const ix = fs.readFileSync(path.join(root, IX), 'utf8'), as = fs.readFileSync(path.join(root, AS), 'utf8');
ok(/预付\|还能动\|已用多少\|用了多少\|占用了多少/.test(ix), '11a index.js：预付额度类问句过答后格式（吨／万元 3 位）');
ok(/发了\?哪几车/.test(as), '11b assistant.js：「发了哪几车」走出库路由');
if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
console.log('\n--- 反证 ---');
const names = Object.keys(MUTS); let red = 0;
for (const kk of names) {
  const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2487_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
  const isRed = q.status !== 0 && /❌/.test(q.stdout || '');
  if (isRed) red++;
  console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (q.stdout || '').slice(-200)));
}
console.log((red === names.length ? '✅' : '❌') + ' d2487 反证 ' + red + '/' + names.length + ' 全红');
process.exit(red === names.length ? 0 : 1);
