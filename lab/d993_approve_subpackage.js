// 审批中心不是物理页签，也没有被主包组件 require；移入分包须保留原路由。
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.resolve(__dirname, '../miniprogram');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
assert(!app.tabBar.list.some(x => x.pagePath === 'pages/approve/index'));
assert(!app.pages.includes('pages/approve/index'), '独立审批中心应从主包移出');
assert(app.subpackages.some(x => x.root === 'pages/approve' && x.pages.includes('index')), '原审批路由必须保留');
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.js')) assert(!/require\(['"][^'"]*pages\/approve\//.test(fs.readFileSync(p, 'utf8')), '主包不能 require 审批分包：' + p);
  }
}
walk(path.join(root, 'components')); walk(path.join(root, 'utils'));
console.log('d993 审批中心分包：路由保留、非物理页签、无主包跨包 require');
