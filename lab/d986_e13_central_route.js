// E13 预览闭环：搜索结果详情跳转必须走 E10 中央路由，并携带搜索上下文。
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }

const js = read('miniprogram/pages/search/index.js');
ck(/require\(['"]\.\.\/\.\.\/utils\/route\.js['"]\)/.test(js), '搜索页导入 E10 中央路由');
ck(/ROUTE\.open\(\{[\s\S]*?bizType:\s*r\.bizType,[\s\S]*?bizId:\s*r\.bizId,[\s\S]*?from:\s*'search'/.test(js), '搜索结果的单据类型、编号和来源传入中央路由');
ck(/page:\s*'\/pages\/search\/index',[\s\S]*?filter:\s*\{\s*q:\s*this\.data\.q,\s*kind:\s*this\.data\.kind\s*\},\s*scrollTop:\s*this\._top\s*\|\|\s*0/.test(js), '打开结果时保存关键词、类别和滚动位置');
ck(!/★ 接口位：E10 的 route\.open 合进来后/.test(js) && !/go\('navigateTo',\s*'\/pages\/detail\/index\?'.*from=search/.test(js), '不再保留直跳详情的临时占位实现');

const notice = read('miniprogram/pages/notices/index.js');
ck(/ROUTE\.open\(/.test(notice), '通知列表已走同一中央路由');
if (bad) process.exit(1);
