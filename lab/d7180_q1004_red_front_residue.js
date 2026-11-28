// -*- coding: utf-8 -*-
// d7180 · 问1004-49 已修（原红）：「同机换账号、调岗后前端本地残留没清」（问1004 乙17，名单一之 12 点名的键；静态核）
//   判据：点名的每个本地存储键，要么在 utils/user.js 的 SESS_WIPE 清单里（身份键一变就清），要么存取时带身份键校验。
//   现状：11 个键都是裸键名、不在 SESS_WIPE，换身份后留在本机——长留的有 recentParties（最近往来单位名）、mruSalesManager（最近业务经理名）、
//         x088_parties（AI 今天先办里见过的客户名）、x088_remindPaused；其余是跨页一次性传参（下一页读完即删，没读到就一直留着）。
//         aiask 对话留存（x793_keep.js 的 aiaskSessKeep）存了身份键 idk、不符不恢复，算过。
//   修法：user.js SESS_WIPE 补进这 11 个键。
//   撤修反证：D7180_MUT=1 把清单里这些键换成别的名字 → 必须转红
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7180_MUT || 0);
const FU = path.join(ROOT, 'miniprogram/utils/user.js'); const BAK = fs.readFileSync(FU, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FU, BAK); });
const KEYS = ['recentParties', 'mruSalesManager', 'x088_parties', 'x088_remindPaused', 'aisnap_carry', 'openDocFilter', 'openDocRange', 'planexportFocus', 'ar_terms_out', 'ar_terms_back', 'docedit:seed'];
if (MUT === 1) { const a = "const SESS_WIPE = ["; if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  let t = BAK; KEYS.forEach(k => { t = t.split("'" + k + "'").join("'x_" + k + "_gone'"); });   // 撤修＝把这些键从清单里换成不相干的名字
  fs.writeFileSync(FU, t); }
let pass = 0, failN = 0;
const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
console.log('\n【d7180】前端本地残留键随身份清' + (MUT ? '（反证 M' + MUT + '）' : ''));
const src = fs.readFileSync(FU, 'utf8');
const m = /const SESS_WIPE = \[([^\]]*)\]/.exec(src);
const m2 = /const SWITCH_WIPE = \[([^\]]*)\]/.exec(src);
const wipe0 = m ? m[1].split(',').map(x => x.trim().replace(/^'|'$/g, '')) : [];
const wipe = wipe0.concat(m2 ? m2[1].split(',').map(x => x.trim().replace(/^'|'$/g, '')) : []);
ok(wipe.length >= 7, 'SESS_WIPE 读到 ' + wipe.length + ' 个键');
// 全仓用到这个键的地方
function uses(k) {
  const out = [];
  (function walk(d) { fs.readdirSync(d).forEach(f => { const p = path.join(d, f); const st = fs.statSync(p);
    if (st.isDirectory()) { if (f !== 'node_modules') walk(p); } else if (/\.js$/.test(f) && fs.readFileSync(p, 'utf8').indexOf("'" + k + "'") >= 0) out.push(path.relative(ROOT, p)); }); })(path.join(ROOT, 'miniprogram'));
  return out;
}
KEYS.forEach(k => { const u = uses(k).filter(p => p !== 'miniprogram/utils/user.js'); ok(u.length === 0 || wipe.indexOf(k) >= 0, k + ' 在 SESS_WIPE 里（用到它的文件 ' + u.length + ' 个' + (u.length ? '：' + u.slice(0, 2).join('、') : '') + '）'); });
// 正对照：aiask 对话留存带身份键
{ const s = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/aiask/x793_keep.js'), 'utf8'); ok(/s\.idk !== String\(idk \|\| ''\)/.test(s), '正对照：aiask 对话留存 load 时核身份键 idk，不符不恢复'); }
const line = 'd7180' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项');
console.log(line); process.exitCode = failN ? 1 : 0;
