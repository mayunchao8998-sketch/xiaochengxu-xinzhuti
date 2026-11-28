// 27-binder 分图A空态：没有单据时不画两块零数格与标记按钮。
const assert = require('assert'), fs = require('fs'), path = require('path');
const w = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/binder/index.wxml'), 'utf8');
for (const book of ['out', 'pickup']) {
  assert(w.includes('wx:if="{{stat && stat.n > 0 && stat.' + book + '}}"'), book + ' 仅非空月份显示数格');
}
assert(w.includes('stat && !stat.n && !loading && !err'), '保留独立空态');
assert(w.includes('这个月不用装订'), '保留有用的空态说明');
assert(w.includes('bindtap="openSfc"'), '空态不删收发存导出入口');
console.log('d1008：装订空月份只出空态，不显示零数格和装订写入口');
