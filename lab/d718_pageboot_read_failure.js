'use strict';
// V1-4 读失败态必须贯穿组合入口，不能直接 qTodo 报错、qPageBoot 却吞成零。
const assert = require('assert'), { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
function seed() {
  for (const k of Object.keys(S)) if (!/^__/.test(k)) delete S[k];
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  for (const k of ['orders','plans','requests','reqResults','reqVerify','oplogs','counters','millstock','customer_stock_jobs','customer_stock_ledger','diff_cases','pendingReassign','inbound_holds','recon_exceptions']) S[k] = [];
  S.users = [{ _id: 'FAKE_ADMIN_ID', _openid: 'FAKE_ADMIN', role: 'admin', status: 'active', phoneVerified: true }];
  as('FAKE_ADMIN');
}
async function main() {
  let failures = 0;
  for (const [page, col] of [['mine','orders'],['mine','requests'],['mine','plans'],['add','plans'],['add','orders']]) {
    seed(); S.__throwOn = { [col]: 'FAKE_READ_DOWN' };
    const r = await api.main({ action: 'qPageBoot', page });
    const good = !r.ok && r.msg === '暂时办不了，请稍后再试';
    console.log((good ? 'PASS ' : 'FAIL ') + page + ' source=' + col + ' ok=' + r.ok + ' msg=' + (r.msg || ''));
    if (!good) failures++;
  }
  seed(); const r = await api.main({ action: 'qPageBoot', page: 'mine' });
  assert(r.ok && r.data.badge === 0, '真空集合仍正常回零');
  seed();
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  S.orders = Array.from({ length: 1021 }, (_, i) => ({ _id: 'FAKE_ORDER_' + String(i).padStart(5, '0'), mode: 'out', date, totalWeight: 1, items: [], logs: [], createTime: new Date(date + 'T00:00:00+08:00') }));
  const full = await api.main({ action: 'qPageBoot', page: 'add' });
  const complete = full.ok && full.data.salesHero.cars === 1021 && full.data.salesHero.tons === '1021.000';
  console.log((complete ? 'PASS ' : 'FAIL ') + '1021 张本月单不能静默算前 1020 张：' + JSON.stringify(full.data && full.data.salesHero));
  if (!complete) failures++;
  // 2026-10-04：到分页上限不许静默 break，必须明确失败（源码核：qPageBoot 流水循环里没有「pg > N break」，上限走 fail）
  const src = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const loop = src.slice(src.indexOf('async function actQPageBoot'), src.indexOf('// 服务端直接算好 hero 数字'));
  const capOk = !/if \(pg\s*>=?\s*\w+\)\s*break/.test(loop) && /if \(pg >= PAGEBOOT_FLOW_MAX_PAGES\) return fail\(FLOW_TOO_MANY_MSG\)/.test(loop);
  console.log((capOk ? 'PASS ' : 'FAIL ') + '分页上限明示不全、不静默截断');
  if (!capOk) failures++;
  assert.strictEqual(failures, 0, '组合入口失败/截断 ' + failures + ' 处');
  console.log('d718 passed 8：组合页读失败关闭、真空正常、分页完整；不改看板');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
