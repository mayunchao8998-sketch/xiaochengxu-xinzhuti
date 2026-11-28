const fs = require('fs'), assert = require('assert');
const w = fs.readFileSync(require('path').join(__dirname, '../miniprogram/pages/binder/index.wxml'), 'utf8');
const entry = w.match(/<view class="card sfcrow"[\s\S]*?<\/view>\s*\n\s*<!--/);
assert(entry, '收发存弹层入口必须保留');
assert(entry[0].includes('bindtap="openSfc"'), '入口原地开弹层');
assert(!entry[0].includes('›'), '不跳页的弹层入口不能展示跳页箭头');
assert(entry[0].includes('导出 Excel'), '导出用途文字保留');
console.log('d1019：装订页收发存原地弹层不冒充跳页入口');
