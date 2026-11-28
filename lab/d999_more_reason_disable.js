const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
let calls = 0;
const pg = mkPage('pages/detail/index.js', { call: async () => { calls++; return {}; } });
for (const why of ['', ' ', '字']) {
  pg.setData({ moreKey: 'waive', moreWhy: why, moreBusy: false });
  pg.submitMore();
  if (calls || pg.data.moreBusy) throw new Error('不足两字原因不能提交');
}
const root = path.resolve(__dirname, '..', 'miniprogram/pages/detail');
const w = fs.readFileSync(path.join(root, 'index.wxml'), 'utf8');
const css = fs.readFileSync(path.join(root, 'index.wxss'), 'utf8');
if (!/class="fixsub \{\{moreBusy \|\| !moreWhy \|\| moreWhy.length < 2/.test(w)) throw new Error('单字原因必须显示禁用');
if (!/\.fixsub\.off\s*\{[^}]*pointer-events:none/.test(css)) throw new Error('禁用按钮不能继续接收点击');
console.log('d999 原因不足不提交，禁用态不接点击：通过');
