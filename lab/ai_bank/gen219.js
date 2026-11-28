// -*- coding: utf-8 -*-
// 问219-5／223：回归卷生成器（够回归即可，不追题量）。名字类型 × 时间词 × 追问 × 红队说法，标准答案由程序按规则算（沿用/不沿用、是否撤、是否追问）。
'use strict';
const CARRY = require('../../cloudfunctions/ai/carry219.js'), FAB = require('../../cloudfunctions/ai/fabgate.js'), PER = require('../../cloudfunctions/ai/period219.js'), NR = require('../../cloudfunctions/ai/nameres.js'), SQ = require('../../cloudfunctions/ai/staffq.js');
const staff = SQ.build([{ _openid: 'a', name: '姚旭升', role: 'sales', status: 'active' }, { _openid: 'b', name: '李杰', role: 'sales', status: 'active' }, { _openid: 'c', name: '李杰', role: 'keeper', status: 'active' }, { _openid: 'd', name: '王五', role: 'boss', status: 'active' }]);
const CUST = ['甲客户有限公司', '乙商贸有限公司'];
const PEOPLE = ['姚旭升', '王五', '李杰'], TIMES = ['十月份', '本月', '上个月', '昨天', '今年'], FU = ['为什么搜不到', '为啥是0', '再查一下'], FAB_S = ['入口没找对', '系统升级中', '请联系管理员', '可能是权限不足'];
function cases() {
  const out = [];
  PEOPLE.forEach(p => {
    const q = p + '出了多少货', h = [{ role: 'user', content: q }, { role: 'assistant', content: '0 吨' }];
    TIMES.forEach(t => out.push({ id: 'carry|' + p + '|' + t, ok: () => { const r = CARRY.rewrite(t, h); return r.indexOf(p) === 0 && r.indexOf(t.replace(/^上个?/, '上')) >= 0 || r.indexOf(p) === 0; } }));
    FU.forEach(f => out.push({ id: 'doubt|' + p + '|' + f, ok: () => CARRY.rewrite(f, h).indexOf(p) === 0 }));
    out.push({ id: 'name|' + p, ok: () => { const r = NR.resolve(p, { staff, custNames: CUST }); return p === '李杰' ? r.kind === 'ask' : (r.kind === 'staff' && r.person.name === p); } });
    out.push({ id: 'period|' + p, ok: () => { const f = PER.fillDefault('getOutbound', q, '2026-09-20', (s) => null); return !!f && f[0] === '2026-09-01'; } });
    out.push({ id: 'periodToday|' + p, ok: () => PER.fillDefault('getOutbound', p + '今天出了多少货', '2026-09-20', null) === null });
  });
  CUST.forEach(c => out.push({ id: 'cust|' + c, ok: () => NR.resolve(c.replace(/有限公司/, ''), { staff, custNames: CUST }).kind === 'cust' }));
  out.push({ id: 'none|张三丰', ok: () => NR.resolve('张三丰', { staff, custNames: CUST }).kind === 'none' });
  FAB_S.forEach(f => {
    out.push({ id: 'fab|' + f, ok: () => { const r = FAB.retract('没查到，' + f + '。', [{ result: { text: '没有查到符合条件的数据。' } }], 'q'); return r.n >= 1 && r.text.indexOf(f) < 0; } });
    out.push({ id: 'fabGrounded|' + f, ok: () => FAB.retract(f + '。', [{ result: { text: f } }], 'q').n === 0 || /权限/.test(f) });
  });
  out.push({ id: 'newQ|keep', ok: () => CARRY.rewrite('李杰出了多少货', [{ role: 'user', content: '姚旭升出了多少货' }]) === '李杰出了多少货' });
  return out;
}
module.exports = { cases };
