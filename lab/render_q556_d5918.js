// -*- coding: utf-8 -*-
// 问556 D 预览：校对失败 375 设备宽（750 画布 2 倍图）「改前／改后」。改前＝老行为（兜底句＋数格＋出处＋表格照出）；改后＝一行原因＋编号＋「重试」。
// 展开器会把缺字段的条件分支画成示例块（.rem/.fcd），改后图里隐掉，只留真实出现的。用法：node lab/render_q556_d5918.js <输出目录>
// 问584-①8：原名 d5918_render.js，是出图脚本不是演练（runall 里 120 秒超时 124），改名出 d*.js 清单
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const OUT = process.argv[2] || '/Volumes/尿袋/渲染/问556';
const NEW = '这条回答没有通过校对，我先不报。', OLD = '这条回答没有通过校对，我先不报，请换个问法再问一次。';
const TBL = [{ 品种: '三级螺纹 25', 出库: '58.400' }, { 品种: '三级螺纹 32', 出库: '15.500' }];
const SRC = [{ code: 'CK-0001', id: 'o1', t: 12.3 }];
const me = { id: 'u1', who: 'me', text: '11 月出了多少货' };
const USED = { used: '库存、出库', usedR: [{ n: '库存', c: 1 }, { n: '出库', c: 2 }], usedL: ['库存', '出库'], usedOpen: false };
const before = Object.assign({}, USED, { id: 'a1', who: 'ai', kind: 'answer', text: OLD, blocks: aiText.parse(OLD).blocks, options: [], tbl: TBL, tbv: aiText.tblView(TBL), origin: aiText.originOf([{ tool: 'getStock' }], ''), grid: [{ k: '合计出库', v: '73.900', u: '吨', src: SRC }, { k: '待审批', v: '8.000', u: '吨', src: SRC }], rows: [], files: {}, pick: null, cfm: null, form: null, sh: null, wk: null, long: false, done: true, foot: true, tsig: 'x', ttl: '品种出库', used: '库存', readAt: '09:41' });
const after = Object.assign({}, USED, { id: 'f1', who: 'ai', kind: 'fail', text: NEW, blocks: aiText.parse(NEW).blocks, canRetry: true, done: true, foot: true, eid: 'E-07YV' });
const RS = require('./render_safe');
// 顶栏取 iPhone 刘海真值（页内 _calcNav 公式：sb47、胶囊 32 高顶 51 → navH 87；750 画布 ×2），没有这个会让返回键压住钟表（问571）
const NAV = { sbH: 94, navH: 174, capR: 204 };
async function shot(b, name, msgs, hide) {
  const data = Object.assign({ lite: false, narrow: true, on: true, ready: true, live: false, quicks: [], welcome: [], small: false, chips: [], incog: false, actsId: '', msgs }, NAV);
  let html = pageHtml('pages/aiask/index', data, false, { tpl: true, tplSh: true, tplObj: true }).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"');
  const r = await RS.shot(b, html, { w: 750, png: path.join(OUT, name), tag: name });
  console.log('已渲染（自检过：相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、被盖 ' + r.chk.hideN + '）' + r.png);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    await shot(b, '问556-D-改前-375.png', [me, before], false);
    await shot(b, '问556-D-改后-375.png', [me, after], true);
  } finally { await b.close(); }
})().catch(e => { console.log('出图被自检拦下：' + e.message); process.exit(1); });
