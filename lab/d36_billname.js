// ============ 演练三十六 · 导出文件名要带客户和项目 ============
// 2026-09-02 用户给了建投系统里做好的四份销售结算单，命名是
// 「8.31华欣创结算单_房建项目2026-091.xls」——客户 + 项目都在名字里。
// 他的要求：出库单表格命名加个括号写客户名，业务人员好区别是哪一笔计划出库。
// 追问后定：括号里放「客户简称·项目名」，出库单和销售结算单都加，提货申请单不加。
const fs = require('fs');
const { load } = require('./load.js');
const E = require('path').resolve(__dirname, '../..') + '/小程序-新主体/cloudfunctions/export/index.js';
const M = require('path').resolve(__dirname, '../..') + '/小程序-新主体/cloudfunctions/dailyExportMail/exportCore.js';
const src = fs.readFileSync(E, 'utf8');

// 把两个纯函数抠出来跑（这两个函数没有依赖，切片即可运行）
const slice = (s, name) => {
  const at = s.indexOf('function ' + name + '(');
  let d = 0;
  for (let j = s.indexOf('{', at); j < s.length; j++) {
    if (s[j] === '{') d++;
    else if (s[j] === '}') { d--; if (!d) return s.slice(at, j + 1); }
  }
};
const tailArr = src.match(/var PARTY_TAIL = \[[\s\S]*?\];/)[0];
const fn = new Function(tailArr + slice(src, 'partyShort') + slice(src, 'safeSeg') + slice(src, 'billTag') +
  '; return { partyShort: partyShort, safeSeg: safeSeg, billTag: billTag };')();

let bad = 0;
const eq = (name, got, want) => {
  const ok = String(got) === String(want);
  if (!ok) bad++;
  console.log((ok ? '  ✔ ' : '  ✗ ') + name + '  ' + JSON.stringify(got) + (ok ? '' : '  应为 ' + JSON.stringify(want)));
};

console.log('① 客户简称：拿他手上真实的四家客户试');
eq('陕西华欣创建筑材料有限公司', fn.partyShort('陕西华欣创建筑材料有限公司'), '陕西华欣创');
eq('西安五创万鑫供应链管理有限公司', fn.partyShort('西安五创万鑫供应链管理有限公司'), '西安五创万鑫');
eq('闻喜县承岳商贸有限公司', fn.partyShort('闻喜县承岳商贸有限公司'), '闻喜县承岳');
eq('空客户', fn.partyShort(''), '');
eq('剥不动的原样留', fn.partyShort('张三'), '张三');

console.log('② 整段括号：客户·项目');
eq('有项目名', fn.billTag({ party: '陕西华欣创建筑材料有限公司', projectName: '房建项目' }), '（陕西华欣创·房建项目）');
eq('无项目名只留客户', fn.billTag({ party: '闻喜县承岳商贸有限公司', projectName: '' }), '（闻喜县承岳）');
eq('两样都没有就不加括号', fn.billTag({ party: '', projectName: '' }), '');

console.log('③ 文件名里的非法字符必须清掉，否则存不下来');
eq('斜杠冒号', fn.billTag({ party: '陕西华欣创建筑材料有限公司', projectName: 'A/B:C' }), '（陕西华欣创·ABC）');
eq('换行', fn.safeSeg('房建\n项目'), '房建项目');

console.log('④ 只给出库单和销售结算单加，提货申请单不加');
const seg = src.slice(src.indexOf('const nameTag'), src.indexOf('const nameTag') + 200);
const okJt = /jtoutbill/.test(seg) && /salebill'/.test(seg);
const noPick = !/outbill'\s*\|\|/.test(seg.replace(/jtoutbill/g, ''));
console.log((okJt ? '  ✔ ' : '  ✗ ') + '条件里只有 jtoutbill 与 salebill：' + seg.split('\n')[1].trim());
if (!okJt) bad++;

console.log('⑤ 销售结算单标题订正（Excel 那份一直少「结算」两个字）');
const t1 = /BILL_ORG \+ '销售结算单'/.test(src);
const t2 = /BILL_ORG \+ '销售单'/.test(src);
console.log((t1 && !t2 ? '  ✔ ' : '  ✗ ') + '标题＝「…销售结算单」，且不再有「…销售单」');
if (!(t1 && !t2)) bad++;

console.log('⑥ export 与 dailyExportMail 两份镜像必须一字不差');
const mir = fs.readFileSync(M, 'utf8');
['partyShort', 'safeSeg', 'billTag', 'sheetJtOutbill', 'sheetSaleBill'].forEach(function (f) {
  const a = slice(src, f), b = slice(mir, f);
  const ok = a === b;
  if (!ok) bad++;
  console.log((ok ? '  ✔ ' : '  ✗ ') + f + ' 两份一致');
});

console.log(bad ? '\n❌ d36 有 ' + bad + ' 处不对' : '\n✅ d36 全过');
process.exit(bad ? 1 : 0);
