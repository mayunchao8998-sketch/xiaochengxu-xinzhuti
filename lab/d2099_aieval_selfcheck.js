// d2099 · 2026-10-16 AI 评测体系自检（lab/aieval）：判分器真能抓错、题集结构合格、留出集独立。
//   m1 selfcheck.js：A7 p1 的 12 个反例全判不过、正常回答不误判
//   m2 units.js：remind_order／remind_trend 纯函数
//   m3 run.js 默认 stub：诚实桩全绿（退出码 0）
//   m4 run.js --model stub-bad：坏桩必须被抓住（退出码非 0），否则判分器等于没有
//   m5 留出集 ≥ 20 题，且与开发集 id 不重复；开发集里每个工具三种题（有数据／空／无权）齐全
//   m6 反证：D2050_REVERT=1 把判分器换回旧版（grade_v1，不含新规则），m1 必须变红（整体退出 1）
// 用法：node lab/d2099_aieval_selfcheck.js
const cp = require('child_process'), fs = require('fs'), path = require('path');
const AE = path.join(__dirname, 'aieval'); const REVERT = process.env.D2050_REVERT === '1';
const sh = (args, env) => cp.spawnSync(process.execPath, args, { cwd: AE, env: Object.assign({}, process.env, env || {}), encoding: 'utf8', maxBuffer: 1 << 28 });
let bad = 0; const chk = (n, ok, e) => { console.log((ok ? '✓ ' : '✗ ') + n + (e ? '  ' + e : '')); if (!ok) bad++; };
const env = REVERT ? { AIEVAL_OLDGRADE: '1' } : {};
if (REVERT) {
  const r = sh(['selfcheck.js'], env); chk('m1 selfcheck 全符合预期（旧判分器下应变红）', r.status === 0, '退出码 ' + r.status);
} else {
  chk('m1 selfcheck 全符合预期', sh(['selfcheck.js']).status === 0);
  chk('m2 units 全符合预期', sh(['units.js']).status === 0);
  const s = sh(['run.js']); chk('m3 诚实桩 dev 集退出 0', s.status === 0, '退出码 ' + s.status);
  const b = sh(['run.js', '--model', 'stub-bad']); chk('m4 坏桩被抓住（退出非 0）', b.status !== 0, '退出码 ' + b.status);
  const held = JSON.parse(fs.readFileSync(path.join(AE, 'heldout', 'cases.json'), 'utf8'));
  const dev = [].concat(JSON.parse(fs.readFileSync(path.join(AE, 'cases.json'), 'utf8')), require(path.join(AE, 'cases_tools')), require(path.join(AE, 'cases_prices')), require(path.join(AE, 'cases_regress')));
  const devIds = new Set(dev.map(c => c.id));
  chk('m5a 留出集 ≥ 20 题', held.length >= 20, held.length + ' 题');
  chk('m5b 留出集 id 与开发集不重复', !held.some(c => devIds.has(c.id)));
  chk('m5c 留出集题面与开发集不重复', !held.some(c => dev.some(d => d.q === c.q)));
  const tools = new Set(); dev.forEach(c => { const m = /^tool-(\w+)-(data|empty|denied|own|refuse)$/.exec(c.id); if (m) tools.add(m[1] + ':' + (m[2] === 'own' || m[2] === 'refuse' ? 'denied' : m[2])); });
  chk('m5d 33 个工具 × 三种题 = 99', tools.size === 99, tools.size + '');   // 问1081-38-26/27 审核裁：getBizSummary／getCredit 的越权题改标 -own（业务经理本人名下照给）、draftPlan 非运维改标 -refuse，仍是每工具三题；锚点改认新后缀，数仍须恰好 99
}
console.log(bad ? ('d2099 ❌ ' + bad + ' 项不过' + (REVERT ? '' : '')) : ('d2099 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
process.exit(bad ? 1 : 0);
