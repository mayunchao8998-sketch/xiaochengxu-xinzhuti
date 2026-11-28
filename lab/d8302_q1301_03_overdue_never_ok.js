// -*- coding: utf-8 -*-
// d8302 · 问1301-03：定时任务跑过却从没成功（runs>0、lastOkAt=0）不是「待首次」，必须报超期（只严不松）
//   线上 invSelfCheck 失败 612 次、lastOkAt=0 却一直显示「待首次」没响警报
//   反证：MUT=1 把 overdueOf 改回「lastOkAt=0 一律待首次」，必须红（退出码 1）；锚点没命中退出 2
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MUT = String(process.env.MUT || '');
if (MUT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/api\/opsboard\.js$/.test(String(f))) return t;
    const a = "return Number(runs) > 0 ? { state: 'over', overMs: job.every + job.grace } : { state: 'new', overMs: 0 };";
    if (t.indexOf(a) < 0) { console.log('反证原文没命中：' + a); process.exit(2); }
    return t.replace(a, "return { state: 'new', overMs: 0 };");
  };
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const OB = require('../cloudfunctions/api/opsboard.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const H = 3600e3;
(async () => {
  if (!MUT) console.log('\n【d8302】问1301-03 跑过没成功过要报警');
  const job = OB.JOBS.find(j => j.key === 'invSelfCheck'), now = Date.now();
  const a = OB.overdueOf(job, 0, now, 612);
  ok(a.state === 'over' && a.overMs > 0, '跑 612 次、从没成功＝超期（实得 ' + a.state + '）');
  ok(OB.overdueOf(job, 0, now, 0).state === 'new' && OB.overdueOf(job, 0, now).state === 'new', '真没跑过（runs 0／缺省）＝待首次，不误报');
  ok(OB.overdueOf(job, now - 29 * H, now, 5).state === 'ok' && OB.overdueOf(job, now - 55 * H, now, 5).state === 'over', '有过成功的判定不变（周期＋宽限内正常、超过超期）');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'FAKE_USER_admin', _openid: 'FAKE_admin', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }];
  S.ops_job_runs = [{ _id: 'invSelfCheck', key: 'invSelfCheck', lastRunAt: now - H, lastOkAt: 0, lastErr: '不能更新_id的值', runs: 612 }, { _id: 'weeklySeal', key: 'weeklySeal', lastOkAt: 0 }];
  as('FAKE_admin');
  const h = await api.main({ action: 'qOpsHealth' });
  const jb = k => ((h.data || {}).jobs || []).find(j => j.key === k) || {};
  ok(h.ok && jb('invSelfCheck').state === 'over' && !!jb('invSelfCheck').over, '运维健康页：自检从没成功＝超期且有已超时长（' + jb('invSelfCheck').state + '）');
  ok(jb('weeklySeal').state === 'new', '运维健康页：没有运行次数的任务仍是待首次');
  const rows = await OB.overdueRows(require('wx-server-sdk').database(), null, now);
  ok(rows.some(r => r.key === 'invSelfCheck'), '任务中心超期清单含从没成功的自检');
  if (MUT) { console.log(bad ? '\n红（符合反证预期）' : '\n全绿'); process.exit(bad ? 1 : 0); }
  const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: '1' }), encoding: 'utf8', timeout: 240000 });
  ok(r.status === 1, '反证 MUT=1（lastOkAt=0 一律待首次）→ 转红（退出码 ' + r.status + '）');
  console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
