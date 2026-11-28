// d782 · 2026-10-05 用户通过 24/25/26 号页预览后的视觉落地：九页关键结构与类名静态核对。
// 24 lookup / outimport / saleinvoice；25 market / prices；26 aistats / dayin / invoice / sfc。
// 只读文件，不碰数据；闻喜库页面（wxtask、millstock）不在检查范围，另有零差异命令。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, 'miniprogram/pages', f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const has = (f, re) => re.test(rd(f));

console.log('\n【d782】24～26 号页 V2 视觉落地');
const PAGES = ['lookup', 'outimport', 'saleinvoice', 'market', 'prices', 'aistats', 'dayin', 'invoice', 'sfc'];
console.log('\n① 九页共性：.lite 降级、玻璃块、页内基础类');
PAGES.forEach(p => {
  ok(has(p + '/index.wxml', /class="(?:vb?\d+ )?page \{\{lite\s*\?\s*'lite'/), p + ' 根节点带 lite 类');
  ok(has(p + '/index.js', /require\('\.\.\/\.\.\/utils\/lite\.js'\)\.lite\(\)/) && has(p + '/index.js', /lite: false|lite:false/), p + ' js 走统一 lite 判定且有 lite 初值');
  ok(has(p + '/index.wxss', /\.g3(,\.foot)?\{/) && has(p + '/index.wxss', /\.lite \.g3(,\.lite \.foot)?[,{]/), p + ' wxss 有 .g3 与 .lite .g3');
  ok(!/\}\}[^<{]*·[^<{]*\{\{[^}]*\}\}\s*(元|吨|车|张|条|次)/.test(rd(p + '/index.wxml').replace(/<!--[\s\S]*?-->/g, '')), p + ' wxml 无「 · 」串联数字');
});

console.log('\n② 逐页关键结构');
ok(has('lookup/index.wxml', /class="[^"]*\brlist g3/) && has('lookup/index.json', /emptydraw/), 'lookup 结果列表为玻璃块，空态走 emptydraw');
ok(has('outimport/index.wxml', /class="foot \{\{kb/) && has('outimport/index.wxss', /\.g3,\.foot\{/) && has('outimport/index.wxml', /fb cap main/), 'outimport 悬浮底栏为玻璃 + 主胶囊');
ok(has('outimport/index.wxml', /donebox tint/), 'outimport 完成块为着色玻璃');
ok(has('saleinvoice/index.wxml', /class="nq/), 'saleinvoice 用数格');
ok(has('market/index.wxml', /hero tint/) && has('market/index.wxml', /judge g3/), 'market 头块着色玻璃、研判块玻璃');
ok(has('prices/index.wxml', /okbanner tint/) && has('prices/index.wxml', /class="nq okq"/), 'prices 保存成功横幅为着色玻璃 + 数格（生效日期、条数）');
ok(has('prices/index.wxml', /submit cap main/) && has('prices/index.wxml', /fixall cap sub/), 'prices 保存键为主胶囊，补齐键为次胶囊');
ok(has('aistats/index.wxml', /kgrid tint/) && has('aistats/index.wxml', /wx:for="\{\{item\.subs\}\}"/), 'aistats 四指标合进着色玻璃，副项为数格');
ok(has('aistats/index.wxml', /class="bar"/) && has('aistats/index.js', /barW:/), 'aistats 岗位额度有细进度条');
ok(has('dayin/index.wxml', /hero tint/) && has('dayin/index.wxml', /class="nq hq"/), 'dayin 合计块着色玻璃，车／吨为数格');
ok(has('invoice/index.wxml', /card tint headc/) && has('invoice/index.wxml', /apply cap main/), 'invoice 批次头着色玻璃，核销键为主胶囊');
ok(has('invoice/index.wxss', /\.apply\.cap\.main\{[^}]*position:fixed/), 'invoice 核销键悬浮');
ok(has('sfc/index.wxml', /save cap main/) && has('sfc/index.wxml', /seg g3/), 'sfc 生成键为主胶囊，分段为玻璃');

console.log('\n③ 不动的东西');
ok(!has('lookup/index.js', /wxtask|uploadWarehouseBill|wxFilesOk|custWxTaskOf/), 'lookup 不沾闻喜库');
const app = fs.readFileSync(path.join(ROOT, 'miniprogram/app.wxss'), 'utf8');
ok(!/\.nq\b|\.cap\.main/.test(app), 'app.wxss 未被加全局令牌（本次只写页内）');
ok(has('prices/index.wxml', /bindtap="save"/) && has('prices/index.wxml', /bindtap="saveAllPending"/) && has('prices/index.wxml', /bindtap="delDate"/), 'prices 保存／补齐／删除的绑定不变');
ok(has('invoice/index.wxml', /bindtap="apply"/) && has('invoice/index.wxml', /bindtap="unapply"/), 'invoice 核销／撤销绑定不变');
ok(has('sfc/index.wxml', /bindtap="exportIt"/), 'sfc 生成绑定不变');
ok(has('saleinvoice/index.js', /alert\(''\s*,\s*err\s*\)/) &&   // 终版合并 10-05：依 §八-48 取 wsf 写法（弹层原字照留＋三条出路带 form），原断言 alert('还没确认是否提交上', err) 过时
   has('saleinvoice/index.js', /const \{[^}]*\balert\b[^}]*\} = require\('\.\.\/\.\.\/utils\/api\.js'\)/), 'saleinvoice 结果未明接共用三选项弹层');
ok(has('prices/index.js', /alert\('保存失败', err\)/), 'prices 保存失败 alert 不带 form（问085-e4 照 25 预览）');

console.log(bad ? '\n❌ d782 失败 ' + bad + ' 项' : '\n✅ d782 全部通过');
process.exit(bad ? 1 : 0);
// P084 Codex0003§二7：降级判定统一走 utils/lite.js（低端 b<20 与安卓都在里面判），页面 js 只认统一调用
