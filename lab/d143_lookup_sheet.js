// d143 — L1 查库存从全页跳转改成 add 页内半屏弹层（lookup-sheet 组件）
var fs = require('fs'), path = require('path');
var ok = (v, m) => { if (!v) throw new Error('FAIL: ' + m); console.log('  ✓ ' + m); };
var P = f => path.resolve(__dirname, '..', f);

console.log('d143 · lookup → 半屏弹层');

// 1. lookup-sheet 组件四文件存在
['index.js', 'index.json', 'index.wxml', 'index.wxss'].forEach(f => {
  ok(fs.existsSync(P('miniprogram/pages/add-tool/sheets/lookup-sheet/' + f)), 'lookup-sheet/' + f + ' 存在');
});

// 2. lookup-sheet 注册了 sheet 基座
var lsJson = fs.readFileSync(P('miniprogram/pages/add-tool/sheets/lookup-sheet/index.json'), 'utf8');
ok(/"sheet"/.test(lsJson), 'lookup-sheet 注册了 sheet 基座');

// 3. lookup-sheet JS 有核心方法
var lsJs = fs.readFileSync(P('miniprogram/pages/add-tool/sheets/lookup-sheet/index.js'), 'utf8');
ok(/chooseFile/.test(lsJs), 'lookup-sheet 有 chooseFile');
ok(/choosePic/.test(lsJs), 'lookup-sheet 有 choosePic');
ok(/lookupStock/.test(lsJs), 'lookup-sheet 调 lookupStock');
ok(/okSize/.test(lsJs), 'lookup-sheet 有大小闸');

// 4. lookup-sheet wxml 用 sheet 壳
var lsWxml = fs.readFileSync(P('miniprogram/pages/add-tool/sheets/lookup-sheet/index.wxml'), 'utf8');
ok(/<sheet/.test(lsWxml), 'lookup-sheet wxml 用 sheet 壳');
ok(/查库存/.test(lsWxml), '弹层标题是"查库存"');

// 5. add 页注册了 lookup-sheet
var addJson = fs.readFileSync(P('miniprogram/pages/add/index.json'), 'utf8');
ok(/"lookup-sheet"/.test(addJson), 'add 页注册了 lookup-sheet');

// 6. add 页 wxml 有 lookup-sheet 标签
var addWxml = fs.readFileSync(P('miniprogram/pages/add/index.wxml'), 'utf8');
ok(/<lookup-sheet/.test(addWxml), 'add wxml 有 lookup-sheet 标签');
ok(/lkOpen/.test(addWxml), 'add wxml 绑定 lkOpen');

// 7. add 页 JS goLookup 不再跳页
var addJs = fs.readFileSync(P('miniprogram/pages/add/index.js'), 'utf8');
ok(/goLookup[\s\S]{0,80}lkOpen:\s*true/.test(addJs), 'goLookup 改为开弹层');
ok(!/goLookup[\s\S]{0,80}navigateTo/.test(addJs), 'goLookup 不再 navigateTo');
ok(/closeLookup/.test(addJs), 'add 有 closeLookup');

console.log('d143 全部通过');
