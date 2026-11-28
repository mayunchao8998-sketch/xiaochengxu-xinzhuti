// -*- coding: utf-8 -*-
// 问1024-02：动效三档（low／mid／high）判定、注入、样式、冻结区零改动。反证：改坏判定即红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
let bad = 0;
function ok(c, m) { console.log((c ? '  ✓ ' : '  ❌ ') + m); if (!c) bad++; }
const R = p => path.resolve(__dirname, '../miniprogram', p);
function tier(dev) { global.wx = { getDeviceInfo: () => dev }; delete require.cache[R('utils/lite.js')]; return require(R('utils/lite.js')); }
ok(tier({ platform: 'ios', benchmarkLevel: 40 }).motionCls() === '', 'iOS 高性能：不加类');
ok(tier({ platform: 'android', benchmarkLevel: 30 }).motionCls() === 'mo-mid', 'Android 性能够：mo-mid');
ok(tier({ platform: 'android', benchmarkLevel: 10 }).motionCls() === 'mo-low', 'Android 低端：mo-low');
ok(tier({ platform: 'ios', benchmarkLevel: 5 }).motionCls() === 'mo-low', 'iOS 低端：mo-low');
ok(tier({ platform: 'android', benchmarkLevel: -1 }).motionCls() === 'mo-mid', '取不到分数的 Android：mo-mid');
global.wx = { getDeviceInfo() { throw new Error('x'); }, getSystemInfoSync() { throw new Error('x'); } }; delete require.cache[R('utils/lite.js')];
ok(require(R('utils/lite.js')).motionCls() === '', '取设备信息失败：不加类（不影响页面）');
const app = fs.readFileSync(R('app.js'), 'utf8');
ok(/mo: LITE \? MOTION_CLS : ''/.test(app) && (app.match(/const MOTION\b/g) || []).length === 1, 'app.js 只在 lite 时注入 mo，且不重名');
const wxss = fs.readFileSync(R('app.wxss'), 'utf8');
ok(/\.lite\.mo-mid\{--fx:scale\(\.97\);\}/.test(wxss) && /\.page\.mo-low \.card/.test(wxss) && /@keyframes cardinlo\{ from\{ opacity:0; \} to\{ opacity:1; \} \}/.test(wxss), 'app.wxss 三档样式在');
const roots = cp.execSync('grep -rl "{{mo}}" ' + R('.') + ' --include=*.wxml || true').toString().trim().split('\n').filter(Boolean);
ok(roots.length >= 100, '页面根已挂 {{mo}}：' + roots.length + ' 份');
const FRZ = /pages\/wxtask|pages\/stock\/|pages\/customer\/|pg-spot|pages\/unitstock\/|millstock|pages\/aiask\/|nodecard|docchain|custom-tab-bar|pages\/register\/|pages\/market\/|utils\/role\.js|brandload|emptydraw|oksign|components\/opening|components\/sheet\/|fade-blur|ai-confirm|ai-rig/;
ok(!roots.some(f => FRZ.test(f)), '冻结区页面／组件根零改动（含闻喜库）');
ok(!roots.some(f => /pages\/wxtask/.test(f)), '闻喜库零改动');
console.log(bad ? '\n❌ d7338 有 ' + bad + ' 处不对' : '\n✅ d7338 全部通过');
process.exit(bad ? 1 : 0);
