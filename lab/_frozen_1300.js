// -*- coding: utf-8 -*-
// 问1300-12 审核裁（11-22）：冻结哈希重钉只许更严。钉点 5803d3b76；与它的差异必须恰好且只有
// pages/stock/index.js 一行 bookepoch.stamp ＋ app.js 一行 bookepoch.onShow 全局钩子（问1300-06，两处各恰一行，一字不多）。多一个字节、动 wxtask／role.js／闻喜库分支任一字节即红。
const cp = require('child_process'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PIN = '5803d3b76';
const STAMP = "    try { require('../../utils/bookepoch.js').stamp(this); } catch (e) {}   // 问1300-06：看板自己已按新账重取，外壳别再取一遍";
const APPLINE = "      try { require('./utils/bookepoch.js').onShow(this, route); } catch (e) { /* 问1300-06：换账后各页重取；失败不影响页面本体 */ }";
const GITDIR = process.env.D869_GITDIR || path.join(ROOT, '.git');   // d869 反证子进程在临时副本里跑，仓库仍取原仓
const git = a => cp.spawnSync('git', ['--git-dir=' + GITDIR, '--work-tree=' + ROOT].concat(a), { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).stdout;
// 工作区＝HEAD＋未提交；比对用工作区对 PIN（git diff PIN 含未提交）
function stockOnlyStamp() {
  const names = git(['diff', '--name-only', PIN, '--', 'miniprogram/pages/stock', 'miniprogram/pages/wxtask', 'miniprogram/utils/role.js', 'miniprogram/custom-tab-bar', 'miniprogram/pages/register', 'miniprogram/pages/millstock', 'miniprogram/pages/uploadWarehouseBill', 'miniprogram/pages/uploadWenxiBill', 'miniprogram/pages/customer', 'miniprogram/app.js']).trim().split('\n').filter(Boolean);
  const body = git(['diff', '-U0', PIN, '--', 'miniprogram/pages/stock']).split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
  const untracked = git(['status', '--short', '--', 'miniprogram/pages/stock', 'miniprogram/pages/wxtask', 'miniprogram/utils/role.js']).split('\n').filter(l => /^\?\?/.test(l));
  const app = git(['diff', '-U0', PIN, '--', 'miniprogram/app.js']).split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
  return names.slice().sort().join(',') === 'miniprogram/app.js,miniprogram/pages/stock/index.js' && body.length === 1 && body[0] === '+' + STAMP && app.length === 1 && app[0] === '+' + APPLINE && untracked.length === 0;
}
// 闻喜库：pages/wxtask 及其分支文件对 PIN 字节零差（含未提交、未跟踪）
function wxtaskZero() {
  const d = git(['diff', PIN, '--', 'miniprogram/pages/wxtask', 'miniprogram/pages/uploadWarehouseBill', 'miniprogram/pages/uploadWenxiBill', 'miniprogram/pages/millstock']);
  const u = git(['status', '--short', '--', 'miniprogram/pages/wxtask', 'miniprogram/pages/uploadWarehouseBill', 'miniprogram/pages/uploadWenxiBill', 'miniprogram/pages/millstock']).trim();
  return d === '' && u === '';
}
function roleZero() { return git(['diff', PIN, '--', 'miniprogram/utils/role.js']) === '' && git(['status', '--short', '--', 'miniprogram/utils/role.js']).trim() === ''; }
module.exports = { PIN, STAMP, stockOnlyStamp, wxtaskZero, roleZero, git };
