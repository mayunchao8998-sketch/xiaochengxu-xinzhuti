// d1840 · 2026-10-15：收发存报表换新样表后，导入页识别（settle.detectKind）新旧两版都认成 'sfc'，其他表不被误认。
const fs = require('fs'), path = require('path');
const XLSX = require('xlsx');
const { load } = require('./load.js');
const { KU, need } = require('./extdata');
const settle = load('cloudfunctions/settle/index.js');
let bad = 0;
function eq(name, got, want) {
  const ok = got === want;
  console.log((ok ? '  ✅ ' : '  ❌ ') + name + '  认成 ' + JSON.stringify(got) + (ok ? '' : '，应为 ' + JSON.stringify(want)));
  if (!ok) bad++;
}
function rawOf(p) {
  const wb = XLSX.read(fs.readFileSync(p), { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
}
const R = f => path.join(__dirname, '_ref', f);
console.log('\n══ ① 收发存：新旧版都认 ══');
eq('新样表副本 20261015', settle.detectKind(rawOf(R('收发存报表-样表-20261015.xlsx'))), 'sfc');
eq('新版导出成品 0901-0930', settle.detectKind(rawOf(R('sfc-newfmt-golden-0901-0930-20261015.xlsx'))), 'sfc');
eq('新版导出成品 0901-1031', settle.detectKind(rawOf(R('sfc-newfmt-golden-0901-1031-20261015.xlsx'))), 'sfc');
eq('旧样表 20260918', settle.detectKind(rawOf(R('收发存报表-样表-20260918.xlsx'))), 'sfc');
eq('旧版导出（装订前快照）0901-0930', settle.detectKind(rawOf(R('sfc-binder-before-0901-0930-20261010.xlsx'))), 'sfc');
console.log('\n══ ② 新版去掉标题行仍认（兜底）══');
const nr = rawOf(R('收发存报表-样表-20261015.xlsx'));
eq('新样表删标题行与分组行，只剩第 4 行列头起', settle.detectKind(nr.slice(3)), 'sfc');
console.log('\n══ ③ 其他表不误认 ══');
const D = need(KU) + '/';
eq('建龙发货表', settle.detectKind(rawOf(D + '07-建龙发货表/2026-08/建龙发货表-20260821.xlsx')), 'shipment');
eq('建龙结算单', settle.detectKind(rawOf(D + '02-钢厂结算单/2026-08/建龙结算单-20260824至20260830.xlsx')), 'settlement');
eq('华欣创提货计划表', settle.detectKind(rawOf(D + '09-我方销售结算单/2026-08/提货计划单-华欣创-20260831.xlsx')), 'plan');
eq('报价表（造）', settle.detectKind([['品名','规格材质','网价','建龙','长钢','涨跌'],['螺纹钢','12mmHRB400E',3590,3215,3305,10]]), 'price');
eq('空表', settle.detectKind([['']]), '');
console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ 全部通过');
process.exit(bad ? 1 : 0);
