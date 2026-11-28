// AI 贸易 T00／F01：冻结清单——看板 stock/**、wxtask/**、role.js、app.json tabBar、原有云函数（含闻喜库后台、通知）逐文件 SHA256
// 用法：node lab/aitrade/freeze_list.js > 清单.json；freeze.test.js 用同一个 list() 与 T00 存的清单比对
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');
const DIRS = ['miniprogram/pages/stock', 'miniprogram/pages/wxtask', 'cloudfunctions/ai', 'cloudfunctions/api', 'cloudfunctions/settle',
  'cloudfunctions/export', 'cloudfunctions/dailyExportMail', 'cloudfunctions/checkShort', 'cloudfunctions/fixLA105', 'cloudfunctions/fixliang0904', 'shared'];
const FILES = ['miniprogram/utils/role.js', 'miniprogram/utils/permtable.js', 'miniprogram/utils/go.js', 'miniprogram/utils/slot.js', 'miniprogram/utils/state12.js', 'miniprogram/utils/stview.js'];
function sha(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function walk(rel, out) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) { out[rel] = 'MISSING'; return; }
  const st = fs.lstatSync(abs);
  if (st.isSymbolicLink()) { out[rel] = 'SYMLINK'; return; }
  if (st.isDirectory()) {
    fs.readdirSync(abs).sort().forEach(function (n) { if (n === 'node_modules' || n === '.DS_Store') return; walk(rel + '/' + n, out); });
    return;
  }
  out[rel] = sha(fs.readFileSync(abs));
}
function list() {
  const out = {};
  DIRS.concat(FILES).forEach(function (r) { walk(r, out); });
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'miniprogram/app.json'), 'utf8'));
  out['app.json#tabBar'] = sha(JSON.stringify(app.tabBar || null));
  const roleSrc = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/role.js'), 'utf8');
  const m = /ROLE_TABS\s*=\s*(\{[\s\S]*?\n\});?/.exec(roleSrc);
  out['role.js#ROLE_TABS'] = m ? sha(m[1]) : 'NOT_FOUND';
  return out;
}
module.exports = { list: list, ROOT: ROOT };
if (require.main === module) process.stdout.write(JSON.stringify(list(), null, 1) + '\n');
