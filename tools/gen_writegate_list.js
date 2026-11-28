#!/usr/bin/env node
// 2026-10-10 T 路：docs/上线-20261010/停写动作清单.md 由 shared/writegate.js 的动作表机械生成，手改会被 d1741 判红。
//   node tools/gen_writegate_list.js          写文件
//   node tools/gen_writegate_list.js --check  只核：文件和动作表不一致 → 退出 1
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const WG = require(path.join(ROOT, 'shared/writegate.js'));
const OUT = path.join(ROOT, 'docs/上线-20261010/停写动作清单.md');
const CLS = {
  money: ['钱', '停'], stock: ['库存', '停'], identity: ['身份', '停'], ai: ['AI 业务写', '停'],
  fact: ['现场事实', '照常'], keep: ['闻喜库作业', '照常'], safe: ['非敏感', '照常'], read: ['读', '照常']
};
const FN = { api: 'api', settle: 'settle', aitrade: 'aitrade', export: 'export（按导出类型）', ai: 'ai' };
function build() {
  const L = [];
  L.push('# 停写动作清单（T 路，Codex 终审 P1-2）', '');
  L.push('本表由 `node tools/gen_writegate_list.js` 从 `shared/writegate.js` 动作表生成，d1741 核它和动作表、和各函数真实分派一致。');
  L.push('开关文档：`switches` 集合 `_id:\'entry\'`。`{ paused: true }` 全停表内「停」的类别；`{ pause: { 单停键: true } }` 单停一个；读开关失败按停；集合或文档不存在不停；不缓存。');
  L.push('被停时在读库、取号、写日志之前回「系统维护中，稍后再试」，不扣额度、不占号、不写日志单据，reqId 结果不落成功。');
  L.push('没登记的新动作按敏感处理，全停时也被停（d1740、d1741）。关 `newGate` 不等于全停（d1742）。', '');
  const cnt = {};
  L.push('## 一、动作表', '', '| 函数 | action | 类别 | 全停时 | 单停键 |', '|---|---|---|---|---|');
  for (const fn of ['api', 'settle', 'aitrade', 'export', 'ai']) {
    const t = WG.TABLE[fn];
    const names = Object.keys(t).sort();
    for (const a of names) {
      const c = t[a]; const m = CLS[c];
      cnt[c] = (cnt[c] || 0) + 1;
      L.push('| ' + FN[fn] + ' | ' + (fn === 'export' ? 'type=' + a : a) + ' | ' + m[0] + ' | ' + m[1] + ' | ' + (m[1] === '停' ? '`' + WG.keyOf(fn, a) + '`' : '—') + ' |');
    }
    if (fn === 'api') L.push('| api | 前缀 q／my／list 开头的全部读，以及 custStockList、custStockLedger、resolveBiz | 读 | 照常 | — |');
  }
  L.push('', '各类动作数：' + Object.keys(CLS).filter(k => cnt[k]).map(k => CLS[k][0] + ' ' + cnt[k]).join('；') + '（不含 api 的前缀读）。', '');
  L.push('## 二、不加用户入口闸的（只由控制台或定时触发）', '',
    '| 入口 | 触发方式 | 处理 |', '|---|---|---|',
    '| migrateCompanyKey0923、migrateOrgUnit0923、migrateSalesOwner0923、migrateLineIds0924 | 控制台手动 | 不加闸，由操作者自己决定何时跑 |',
    '| dailyExportMail | 定时触发，有 OPENID 直接拒 | 只导出、发信、写 exports 里的批次与发信标记，不写业务单据，不加闸 |',
    '| api 的定时扫描（lockSweep 名下的 runTimerSweeps）、weeklySeal | 平台定时触发（来源鉴别） | 不加闸（审核裁定） |',
    '| ai 的每日批量（daily） | 平台定时触发 | 只写 AI 自己的集合（ailogs、aichecks、aipredicts、aidocs、aidaily、aiconfig），无业务副作用，不加闸 |',
    '| aitrade 的 aiTradeTick 定时扫描与发送 | 平台定时触发 | 会写 AI 事项与通知，全停或 `pause.aiTradeTick` 时整轮跳过，回 `skipped:\'PAUSED\'` |', '');
  L.push('## 三、豁免说明', '',
    '- 现场事实：uploadWarehouseBill、keeperConfirmBill、confirmCustStock、reportDiff、verifyOrder、noteCustMismatch（api 的 REQ_FACT 类）与 carMedia 照常。',
    '- 例外：keeperConfirmBill 带 rows（库管改定实发吨数）属库存写，全停时拦；不带 rows 的纯确认照常（lab/d1744）。',
    '- 闻喜库作业：收任务、拍四单据、填数量（uploadWenxiBill）、申请重传与撤回（applyRetake、cancelRetake）、结果未明转核实（reqVerifyOpen）照常；闻喜库代码零差异。',
    '- 运维开关与配置：setWriteOpen、tradeSaveConfig 照常，事故时运维要能操作。',
    '- 重拍的审核与结案（reviewRetake、endRetake）、warehouseRecon 归库存，请求核实的判定与撤回（reqVerifyDecide、reqVerifyWithdraw）归钱，全停时停。',
    '- ai 函数的全部动作只写 AI 自己的集合，不写业务集合（代码里 aiColl 白名单，d1741 核），表内列出供对账。', '');
  return L.join('\n') + '\n';
}
if (require.main === module) {
  const want = build();
  if (process.argv.indexOf('--check') >= 0) {
    const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (have !== want) { console.error('停写动作清单.md 和动作表不一致，重新生成：node tools/gen_writegate_list.js'); process.exit(1); }
    console.log('停写动作清单.md 和动作表一致'); process.exit(0);
  }
  fs.writeFileSync(OUT, want); console.log('写入', path.relative(ROOT, OUT));
}
module.exports = { build, OUT };
