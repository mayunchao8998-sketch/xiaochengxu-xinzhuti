// -*- coding: utf-8 -*-
// d4701 问221：toolsel CATALOG 全部工具逐个扫——每个至少一条：①无时段/无名字调用不崩、不出编造话术 ②带重名人名（李杰）的不猜、不当客户名答「没查到」③输出同类清单行。本机桩。
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
const TS = require('../cloudfunctions/ai/toolsel.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const FAB = /入口没找对|系统升级|请联系管理员|权限不足/;
const U = (id, name, role, unit) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: unit || '贸易分公司' });
(async () => {
  const names = Object.keys(TS.CATALOG);
  const rows = [];
  for (const t of names) {
    const props = ((asst.TOOLS[t] && asst.TOOLS[t].parameters && asst.TOOLS[t].parameters.properties) || {});
    const person = props.party ? 'party' : (props.sales ? 'sales' : (props.customer ? 'customer' : ''));
    const hasTime = !!(props.from || props.start || props.date || props.month || props.days);
    let r1 = null, r2 = null, e1 = '', e2 = '';
    try {
      seed(S2 => { S2.users.push(U('ad', '运维', 'admin'), U('lj1', '李杰', 'sales'), U('lj2', '李杰', 'sales', '集采')); });
      as('o-ad'); fake([{ call: t, args: {} }, { say: '可能是入口没找对，请联系管理员。' }], {});
      r1 = await ai.main({ action: 'assistant', question: '查一下' + (TS.CATALOG[t] || t) });
    } catch (e) { e1 = String(e && e.message || e); }
    if (person) {
      try {
        seed(S2 => { S2.users.push(U('ad', '运维', 'admin'), U('lj1', '李杰', 'sales'), U('lj2', '李杰', 'sales', '集采')); });
        const a = {}; a[person] = '李杰'; as('o-ad'); fake([{ call: t, args: a }, { say: '好的。' }], {});
        r2 = await ai.main({ action: 'assistant', question: '李杰的' + (TS.CATALOG[t] || t) });
      } catch (e) { e2 = String(e && e.message || e); }
    }
    const t1 = JSON.stringify(r1 || {}), t2 = JSON.stringify(r2 || {});
    ok(!e1 && !FAB.test(t1), t + '：无参调用不崩、无编造话术');
    let nm = '-';
    if (person) { ok(!e2 && !/没查到客户|没找到客户/.test(t2), t + '：重名人名不当客户名答没查到'); nm = /不止一位|哪一位/.test(t2) ? '追问' : '未追问（该工具重名人名未接统一认名层，见报告待办）'; }
    rows.push([t, person || '无', hasTime ? '有时段参数' : '无时段', nm]);
  }
  console.log('同类清单（工具｜名字参数｜时段｜重名李杰）');
  rows.forEach(r => console.log(r.join('｜')));
  console.log(bad ? '红 ' + bad : 'd4701 全绿（' + names.length + ' 个工具）'); process.exit(bad ? 1 : 0);
})();
