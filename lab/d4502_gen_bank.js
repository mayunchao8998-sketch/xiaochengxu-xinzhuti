// -*- coding: utf-8 -*-
// d4502 · 问197-6：生成器 gen.js 内存生成 ≥5000 句，逐句判「该展开的工具都展开、不该展开的没展开」，并核程序算的标准答案（采购价＝指导价−103、出库＝闻喜库填数、毛利 FIFO）。
// 反证：把一个展开词撤掉重载，必须有句子变红。
const fs = require('fs'), path = require('path'), Module = require('module');
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js');
const SEL = require('../cloudfunctions/ai/toolsel.js');
const gen = require('./ai_bank/gen.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const toolsOf = role => asst.toolsFor(role).map(t => t.name);
const { items, stub } = gen.generate({ seed: 1031, toolsOf });
console.log('\n【d4502】生成器问法库');
ok(items.length >= 5000, '生成 ' + items.length + ' 句 ≥ 5000');
ok(gen.generate({ seed: 1031, toolsOf }).items.length === items.length && JSON.stringify(gen.generate({ seed: 1031, toolsOf }).items.slice(0, 50)) === JSON.stringify(items.slice(0, 50)), '同一种子两次生成一致');
ok(new Set(items.map(i => i.岗位)).size === 5 && new Set(items.map(i => i.意图)).size >= 9, '覆盖 5 个岗位、≥9 类意图');
// 标准答案
const sp = Object.keys(stub).filter(k => !/^__/.test(k));   // 问1276：桩里 __fund 是额度桩不是规格（问197-3 加的），不参与规格标准答案
ok(sp.every(k => gen.answers.purchasePrice(stub[k]) === stub[k].guide - 103), '采购价＝指导价−103，' + sp.length + ' 个规格全部成立');
ok(sp.every(k => gen.answers.outboundTons(stub[k]) === stub[k].outs.reduce((a, o) => a + o.filledT, 0)) && sp.some(k => stub[k].outs.some(o => o.filledT !== o.planT)), '出库以闻喜库填数为准（桩里有填数≠计划数的单）');
{ const d = { guide: 3300, sellPrice: 3320, lots: [{ t: 10, cost: 3000 }, { t: 10, cost: 3100 }], outs: [{ planT: 20, filledT: 12 }] };
  ok(gen.answers.fifoMargin(d) === 10 * 320 + 2 * 220, 'FIFO：先耗第一批 10 吨再耗第二批 2 吨（3640）'); }
const run = SELM => {
  const red = [];
  items.forEach(it => {
    const s = SELM.create(it.岗位, asst.toolsFor(it.岗位), it.问句, []);
    const res = SEL.RESIDENT[it.岗位], miss = it.期望.filter(x => !s.vis.has(x)), extra = it.不应展开.filter(x => s.vis.has(x) && res.indexOf(x) < 0);   // 常驻工具本来就在，不算多展开
    if (miss.length || extra.length) red.push(it.岗位 + '｜' + it.问句 + '｜缺 ' + miss.join(',') + (extra.length ? '｜多 ' + extra.join(',') : ''));
  });
  return red;
};
const red = run(SEL);
red.slice(0, 30).forEach(x => console.log('  ❌ ' + x));
ok(red.length === 0, '逐句判工具展开：红 ' + red.length + ' / ' + items.length);
// 反证：撤掉「库存」展开词里的「库存」，必须有句子变红（库存岗位里 getStock 是常驻，改撤出库词更直接）
{
  const f = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'toolsel.js');
  let src = fs.readFileSync(f, 'utf8'); const a = '/出库|直发|发了|出了|几车|拉走|发给|提货/';
  ok(src.indexOf(a) >= 0, '反证锚点在');
  src = src.split(a).join('/NEVERMATCH/').replace("'发车|发货|[卖发出].{0,3}多少[吨车屯货]|填的?数|提了多少'", "'NEVERMATCH2'");
  const mod = new Module(f, module); mod.filename = f; mod.paths = Module._nodeModulePaths(path.dirname(f)); mod._compile(src, f);
  const n = run(mod.exports).length; ok(n > 0, '反证：撤掉出库词后红 ' + n + ' 句');
}
// 问1276 反证：两处选工具补词（报价多少不归 getQuoteRoom、待开票张数问法专用词先行）各撤一次，必须有句子变红；另验「报价空间」类问法仍点到 getQuoteRoom
{
  const f = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'toolsel.js');
  const base = fs.readFileSync(f, 'utf8');
  const mut = (name, from, to) => {
    ok(base.indexOf(from) >= 0, '反证锚点在：' + name);
    const src = base.split(from).join(to);
    const mod = new Module(f, module); mod.filename = f; mod.paths = Module._nodeModulePaths(path.dirname(f)); mod._compile(src, f);
    const n = run(mod.exports).length; ok(n > 0, '反证：撤掉' + name + '后红 ' + n + ' 句');
  };
  mut('「报价多少」不归 getQuoteRoom', "报价(?!(?:是)?(?:多少|几))", '报价');
  mut('待开票张数问法专用词先行', "getDocStatus: R('(?:没|未|待)开票|开票.{0,3}(?:几|多少)[单张]'),", 'getDocStatus: null,');
  ok(SEL.KW.getQuoteRoom.test('这个报价还有多少空间') && SEL.KW.getQuoteRoom.test('报价合适吗') && !SEL.KW.getQuoteRoom.test('螺纹钢报价多少'), '报价空间、报价合适吗仍点到 getQuoteRoom，「报价多少」不点');
}
console.log(bad ? '\n❌ d4502 有 ' + bad + ' 项不过' : '\n✅ d4502 全部通过：' + items.length + ' 句');
process.exit(bad ? 1 : 0);
