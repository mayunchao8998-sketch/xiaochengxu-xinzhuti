'use strict';
// 新 action 的新字段不能享受旧基线豁免；撤掉登记或改成宽松透传应变红。
const assert = require('assert');
const task = require('../cloudfunctions/api/taskindex');
const fr = require('../cloudfunctions/api/fieldreg');
async function main() {
  const roles = ['admin','boss','keeper','sales','purchase','guest'];
  for (const field of ['taskType','objectId','status','statusLabel','ownerRole','nextAction','parent','rev','tag','title','party','spec','tons','trucks','day','nextLabel','reason','gap']) {
    assert(fr.REG.task && fr.REG.task[field], '未登记新任务字段 ' + field);
    assert.strictEqual(fr.REG.task[field].c, 'D');
    assert.deepStrictEqual(fr.REG.task[field].only, roles);
  }
  assert.strictEqual(fr.ENFORCE.task, true, '新接口严格白名单');
  const BLANK = { tag: '', title: '', party: '', spec: '', tons: '', trucks: '', day: '', nextLabel: '', reason: '', gap: '' };
  const dto = { taskType: 'plan', objectId: 'FAKE_PLAN', status: 'pending', statusLabel: '待审批', ownerRole: 'boss', nextAction: 'reviewPlan', parent: '/pages/salesplan/index', rev: 0 };
  for (const role of roles) {
    const guarded = fr.guard('task', role, { ...dto, costPrice: 999999, reqId: 'FAKE_REQ' }, { action: 'qTaskIndex', actor: { role, orgUnit: '电商分公司' } });
    assert.deepStrictEqual(guarded, dto);
    const built = await task.build({ _openid: 'FAKE_USER', role }, {}, [{ name: 'plans', read: async () => [dto], project: x => ({ ...x, done: true, costPrice: 999999, reqId: 'FAKE_REQ' }) }]);
    assert.deepStrictEqual(built.groups.completed.rows, [{ ...dto, ...BLANK }]);   // 2026-10-12 任务中心 A 版：卡面十字段（含异常原因、差额），来源没给时统一空串，不编数
  }
  assert.deepStrictEqual(fr.guard('task', 'wenxi', dto), {}, '闻喜库不增加新接口字段');
  console.log('d716 passed：六角色×十八字段登记、严格白名单、成本和编号不下发、闻喜无新出口');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
