// -*- coding: utf-8 -*-
// 问1305-15／16／18（审核令 11-22，只许更严）：闻喜库云端判据钉死。
//   ① 闻喜库云函数函数体：对基线 a35538735 逐字相同的一律逐字比（16：收任务、定位、取数量、拍单据校验、寄存货上传、补拍、各状态判断）；
//      已合法改过的（wxTaskOf／returnOrderToWenxi／keeperAudience）按当前函数体 sha1 前 16 位钉死，再动一字即红（18：云端字节级冻结）。
//   ② 库管／闻喜库判定与路由权限（15）：isKeeper 行、WENXI_ALLOW 名单块、闻喜库动作的 switch 分发行、route_meta 对应行、
//      api/index.js 里所有带 'wenxi' 角色字面量的行（排序后整体 sha1）——增、删、改任一行即红，要换钉须审核核过。
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const GITDIR = process.env.D869_GITDIR || path.join(ROOT, '.git');
const BASE_FN = 'a35538735';
const sha = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const gitShow = (rev, f) => cp.execFileSync('git', ['--git-dir=' + GITDIR, 'show', rev + ':' + f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
// 取函数体：单行函数取该行，多行取到行首的 \n}\n
function fnBody(src, name) {
  const re = new RegExp('^(?:async )?function ' + name + '\\(', 'm'), m = re.exec(src);
  if (!m) return null;
  const eol = src.indexOf('\n', m.index), first = src.slice(m.index, eol < 0 ? src.length : eol);
  if (/\}\s*(\/\/.*)?$/.test(first) && (first.match(/\{/g) || []).length === (first.match(/\}/g) || []).length) return first;
  const j = src.indexOf('\n}\n', m.index);
  return j < 0 ? null : src.slice(m.index, j + 3);
}
// null＝对基线逐字；字符串＝当前函数体 sha1 前 16 位
const FNS = { actQWenxiStock: null, actQWenxiLocate: null, actQWenxiTasks: null, actUploadWenxiBill: null, actUploadCustStockWenxi: null, actApplyRetake: null,
  wenxiMay: null, custWxTaskOf: null, csAtWenxi: null, csStopped: null, csSentWenxi: null, curWxBill: null, notifyWenxiExported: null,
  wxTaskOf: '@wxTaskOf', returnOrderToWenxi: '@returnOrderToWenxi', keeperAudience: '@keeperAudience', keeperAudienceFor: '@keeperAudienceFor', isKeeper: '@isKeeper' };
const PINS = require('./_frozen_1305_pins.json');
const apiSrc = () => fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
const WX_ACTS = ['qWenxiTasks', 'uploadWenxiBill', 'qWenxiStock', 'applyRetake', 'cancelRetake', 'qWenxiLocate'];
// 返回 { 名: 是否通过 } 与说明
function fnResults() {
  const cur = apiSrc(), base = gitShow(BASE_FN, 'cloudfunctions/api/index.js'), out = {};
  Object.keys(FNS).forEach(n => {
    const b = fnBody(cur, n);
    if (FNS[n] === null) { const a = fnBody(base, n); out[n] = !!a && !!b && a === b; }
    else out[n] = !!b && PINS.fn[n] === sha(b);
  });
  return out;
}
function lineFp() {
  const cur = apiSrc(), L = cur.split('\n'), out = {};
  out.isKeeperLine = L.filter(l => /^function isKeeper\(/.test(l)).map(sha).join(',');
  const wi = cur.indexOf('const WENXI_ALLOW = ['), wj = cur.indexOf('];', wi);
  out.allow = wi < 0 || wj < 0 ? '' : sha(cur.slice(wi, wj + 2));
  out.cases = sha(L.filter(l => WX_ACTS.some(a => l.indexOf("case '" + a + "'") >= 0)).join('\n'));
  out.roleLits = sha(L.filter(l => /['"]wenxi['"]/.test(l)).sort().join('\n'));
  let meta = ''; try { meta = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/route_meta.js'), 'utf8'); } catch (e) {}
  { let grp = ''; const keep = []; meta.split('\n').forEach(l => { const g = /^  ([A-Z_]+): \{/.exec(l); if (g) grp = g[1]; if (WX_ACTS.concat(['qWenxiStock']).some(a => new RegExp('^\\s*' + a + ':').test(l))) keep.push(grp + '|' + l.trim()); }); out.routeMeta = sha(keep.join('\n')); }
  return out;
}
function lineResults() { const f = lineFp(); const r = {}; Object.keys(PINS.line).forEach(k => { r[k] = f[k] === PINS.line[k]; }); return r; }
module.exports = { FNS, fnBody, fnResults, lineFp, lineResults, sha, gitShow };
