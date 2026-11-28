// Regression: global lever label styles must not leak into report/AI value rows.
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'miniprogram/app.wxss'), 'utf8');
const plan = fs.readFileSync(path.join(root, 'miniprogram/pages/add-tool/pg-plan/index.wxml'), 'utf8');
const report = fs.readFileSync(path.join(root, 'miniprogram/pages/report/index.wxss'), 'utf8');
const aiask = fs.readFileSync(path.join(root, 'miniprogram/pages/aiask/index.wxss'), 'utf8');
let bad = 0;
function ck(ok, msg) { console.log((ok ? '  ok ' : '  FAIL ') + msg); if (!ok) bad++; }
ck(/<view class="lever[^"]*"/.test(plan) && /class="lv /.test(plan), '拨杆依赖 .lever 外壳和 .lv 子项');
ck(/\.lever\s+\.lv\s*\{/.test(app), 'app.wxss 仅对拨杆 .lv 提供布局样式');
ck(/\.lever\.r\s+\.lv\.on\s*\{/.test(app), '内部拨杆选中态仍走琥珀色');
ck(!/(^|\n)\.lv\s*\{/.test(app), 'app.wxss 不再声明无范围限制的 .lv');
ck(/\.lv\s*\{/.test(report) && /\.lv\s*\{/.test(aiask), '经营报告和 AI 问答继续由各自页面定义 .lv');
if (bad) process.exit(1);
