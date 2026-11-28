// 问054 删说明性灰字（detail 页）：断言已删文字不在 wxml、关键结构仍在；D2530_REVERT=1 时读 829173ee 旧内容，必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const REV = process.env.D2530_REVERT === '1';
let bad = 0;
function ok(c, m) { if (!c) { bad++; console.log('FAIL ' + m); } else console.log('ok   ' + m); }
function src(rel) {
  if (REV) return cp.execFileSync('git', ['show', '829173ee:' + rel], { cwd: root, encoding: 'utf8' });
  return fs.readFileSync(path.join(root, rel), 'utf8');
}
const wx = src('miniprogram/pages/detail/index.wxml');
const ss = src('miniprogram/pages/detail/index.wxss');
const gone = [
  ['问054-1-1', '含车牌'],
  ['问054-1-3', '卸货后拍'],
  ['问054-1-6', '批之前这张计划照常走'],
  ['问054-1-6', '点下方「撤回申请」'],
];
gone.forEach(g => ok(wx.indexOf(g[1]) < 0, g[0] + ' 「' + g[1] + '」已不在 detail wxml'));
ok(!/cmsub/.test(wx), '问054-1-1～3 cmsub 节点已无（含车尾照占位空格）');
ok(!/\.cmsub\b/.test(ss), '问054-1 无用选择器 .cmsub 已清');
['车头照', '车尾照', '卸货照', 'tapCarSlot', '撤回申请待审批', 'wdReason'].forEach(k => ok(wx.indexOf(k) >= 0, '结构仍在：' + k));
// 问054-10-1（审核 10-18 裁）：planapprove 锁货锁价只留类型字，删规则解释
const pa = src('miniprogram/components/pg-approve/index.wxml');
ok(pa.indexOf('批准后锁定货物与价格') < 0, '问054-10-1 「批准后锁定货物与价格…」已不在 planapprove wxml');
ok(/wx:if="\{\{p\.lockMode\}\}">锁货锁价<\/view>/.test(pa), '问054-10-1 锁货锁价类型字仍在');
ok(src('miniprogram/components/pg-approve/index.wxml').indexOf('批准后锁定货物与价格') < 0, '问054-10-2 pg-approve 组件同句已删');
if (bad) { console.log('d2530 红 ' + bad); process.exit(1); }
console.log('d2530_hint054 全绿');
