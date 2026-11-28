// ============ 演练三十二 · 认表不能靠一个词 ============
// 2026-08-31 用户传华欣创的提货计划表，报「识别不出来」。
// 查下来解析本身好好的（5 行全对），是**认表**认错了：
// 计划表的「生产厂家」列填的就是「建龙」两个字，而报价表的判据当时是
// 「前 8 行里出现过建龙」——于是计划表被判成报价表，导到报价那条路上直接报错，
// 提示还说「表里找不到『建龙』这一列」，把人往完全相反的方向指。
//
// 教训：认表的判据必须是**这张表独有的**，不能是「某个字出现过」。
// 报价表现在直接问 findPriceHeader——认表和解析用同一份判据。
const fs = require('fs');
const XLSX = require('xlsx');
const { load } = require('./load.js');
const settle = load('cloudfunctions/settle/index.js');

let bad = 0;
function eq(name, got, want) {
  const ok = got === want;
  console.log((ok ? '  ✅ ' : '  ❌ ') + name + '  认成 ' + JSON.stringify(got) +
              (ok ? '' : '，应为 ' + JSON.stringify(want)));
  if (!ok) bad++;
}
function kindOfFile(p) {
  const wb = XLSX.read(fs.readFileSync(p), { type: 'buffer' });
  const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  return settle.detectKind(raw);
}

const { KU, need } = require('./extdata');   // 厂边库位置可用 KU 改
const D = need(KU) + '/';
console.log('\n══ ① 真件：认成什么 ══');
eq('华欣创提货计划表（生产厂家写着「建龙」）',
   kindOfFile(D + '09-我方销售结算单/2026-08/提货计划单-华欣创-20260831.xlsx'), 'plan');
eq('建龙结算单 8.24–8.30',
   kindOfFile(D + '02-钢厂结算单/2026-08/建龙结算单-20260824至20260830.xlsx'), 'settlement');

console.log('\n══ ② 造几张边界表 ══');
const K = raw => settle.detectKind(raw);
eq('报价表：建龙和规格在同一行做列头',
   K([['品名','规格材质','网价','建龙','长钢','涨跌'],['螺纹钢','12mmHRB400E',3590,3215,3305,10]]), 'price');
eq('「建龙」只出现在数据格里，不是列头 → 不许认成报价表',
   K([['序号','产品名称','规格','数量','生产厂家'],['1','三级抗震螺纹钢','Φ12',9.376,'建龙']]), '');
eq('发货明细',
   K([['发货通知单号','规格','结算重量'],['SFN260824984','Φ20×12000',35.266]]), 'shipment');
eq('计划表：只有中文表头也要认出来',
   K([['序号','产品名称','材质','规格','米数','数量','到货日期'],
      ['1','三级抗震螺纹钢','HRB400E','Φ12',12,9.376,'2026-09-01']]), 'plan');
eq('计划表：建投那套英文字段行',
   K([['serial','breed','material','spec','length','weight'],
      ['1','三级抗震螺纹钢','HRB400E','Φ12',12,9.376]]), 'plan');
eq('什么都认不出的空表',
   K([['甲','乙','丙'],['1','2','3']]), '');

console.log('\n══ ③ 计划解析本身没被动坏 ══');
const wb = XLSX.read(fs.readFileSync(D + '09-我方销售结算单/2026-08/提货计划单-华欣创-20260831.xlsx'), { type: 'buffer' });
const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
const rows = settle.parsePlanRaw(raw);
eq('认出行数', rows.length, 5);
eq('第一行规格', rows[0] && rows[0].spec, 'Φ12×12000');
eq('第一行吨数', rows[0] && rows[0].weight, 9.376);
eq('客户名', rows[0] && rows[0].customerName, '陕西华欣创建筑材料有限公司');
eq('五行都没有 flag', rows.filter(r => r.flags.length).length, 0);

console.log(bad ? ('\n❌ d32 不通过：' + bad + ' 项') : '\n✅ d32 全过');
process.exit(bad ? 1 : 0);
