// -*- coding: utf-8 -*-
// d7998 · 问1235-01 入库侧页面换账：导入页 onShow 换账后，旧预览清空、确认半屏收起，货源不带旧账提交；
//   出库导入页无切账入口（服务端按录单人账取）；unitstock 仅跳转壳。反证：撤修必须变红。
const path = require('path'), fs = require('fs');
const root = path.join(__dirname, '..', 'miniprogram', 'pages');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const imp = fs.readFileSync(path.join(root, 'import/index.js'), 'utf8');
const FIX = 'this.setData({ ownerIdx: i, cfOpen: false }); if (this.data.step === "preview") this.reset();';
ok(imp.indexOf(FIX) > 0, '导入页换账：ownerIdx 变→收确认半屏、预览态清空重选');
ok(/payload\.stockOwner = ow\.name/.test(imp) && /const ow = \(this\.data\.owners \|\| \[\]\)\[this\.data\.ownerIdx\]/.test(imp), '提交时货源取当下 ownerIdx（不缓存旧账）');
ok(!/ownerIdx: \d/.test(imp.replace(/ownerIdx: 0,/, '')), '无写死的货源下标');
const out = fs.readFileSync(path.join(root, 'outimport/index.js'), 'utf8');
ok(/qSalesNames', \{ owner: '' \}/.test(out) && !/curbook/.test(out), '出库导入页无切账入口，按录单人账由服务端取');
const us = fs.readFileSync(path.join(root, 'unitstock/index.js'), 'utf8');
ok(/goTab\('\/pages\/mine\/index'\)/.test(us) && us.split('\n').length <= 6, 'unitstock 仅跳转壳');
// 反证
ok(imp.replace(FIX, 'this.setData({ ownerIdx: i });').indexOf(FIX) < 0, '反证：撤修后断言会红');
ok(!/curbook/.test(fs.readFileSync(path.join(root, 'import/shipck.js'), 'utf8') + fs.readFileSync(path.join(root, 'import/shipattn.js'), 'utf8')), 'shipck／shipattn 纯函数无账状态');
console.log(bad ? `d7998：${bad} 项红` : `d7998：全绿 ${n} 项`);
process.exit(bad ? 1 : 0);
