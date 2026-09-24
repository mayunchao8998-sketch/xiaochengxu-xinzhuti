// d111 · 给客户下发业务经理联系方式（2026-09-19 马超「客户很重要」）。
// 口径：只给业务经理姓名+电话；按 salesOpenid 精确查 users 只取 name/phone；
//       不下发 openid、不泄露 users 其他字段、不带别人的单。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

S.users = [
  { _id: 'u-cust', _openid: 'o-cust', name: '客户甲', role: 'guest', status: 'active' },
  { _id: 'u-cust2', _openid: 'o-cust2', name: '客户乙', role: 'guest', status: 'active' },
  // 业务经理：故意塞几个敏感字段，证明只有 name/phone 被带出、别的不漏
  { _id: 'u-s1', _openid: 'o-s1', name: '李杰', role: 'sales', status: 'active',
    phone: '13800000001', idNo: '140100199001010011', salary: 99999, commission: 0.02, remark: '内部考核A' },
  { _id: 'u-s2', _openid: 'o-s2', name: '王强', role: 'sales', status: 'active', phone: '13900000002', salary: 88888 }
];
S.plans = [
  // 客户甲自己的两张单，分别归两个业务经理
  { _id: 'p1', _openid: 'o-cust', status: 'approved', createTime: '2026-09-10T00:00:00Z',
    salesOpenid: 'o-s1', salesManager: '李杰', code: 'SJTH-202609-100', saleCode: 'XS-100',
    logs: [{ act: '内部审批' }], rows: [{ spec: 'Φ16', quotePrice: 3200 }] },
  { _id: 'p2', _openid: 'o-cust', status: 'customer_submitted', createTime: '2026-09-11T00:00:00Z',
    salesOpenid: 'o-s2', salesManager: '', rows: [{ spec: 'Φ20', quotePrice: 3100 }] },
  // 客户乙的单——绝不能出现在客户甲的结果里
  { _id: 'p3', _openid: 'o-cust2', status: 'approved', createTime: '2026-09-10T00:00:00Z',
    salesOpenid: 'o-s1', salesManager: '李杰' }
];

(async () => {
  console.log('【d111】客户下发业务经理联系方式');
  const r = await call('o-cust', { action: 'myPlans' });
  ok(r.ok, 'myPlans 通' + (r.ok ? '' : '：' + r.msg));
  const list = r.data || [];

  console.log('\n① 只看到自己的单（别人的不来）');
  ok(list.length === 2 && !list.some(p => p._id === 'p3'), '只返回客户甲自己的 2 张，客户乙的 p3 不在　得 ' + list.map(p => p._id).join(','));

  const p1 = list.find(p => p._id === 'p1');
  const p2 = list.find(p => p._id === 'p2');

  console.log('\n② 业务经理姓名+电话下发了、且对得上人');
  ok(p1 && p1.salesManager === '李杰' && p1.salesPhone === '13800000001', 'p1 → 李杰 / 13800000001　得 ' + (p1 && p1.salesManager) + ' / ' + (p1 && p1.salesPhone));
  // p2 计划上 salesManager 空，姓名回退用 users 查到的名字，电话按 o-s2
  ok(p2 && p2.salesManager === '王强' && p2.salesPhone === '13900000002', 'p2（计划名空）→ 回退王强 / 13900000002　得 ' + (p2 && p2.salesManager) + ' / ' + (p2 && p2.salesPhone));
  // 前后端字段名要对上：myplan 页读的是 salesName（2026-09-19 查出服务端只给了 salesManager，名字一直是空的）
  const fs = require('fs'), path = require('path');
  const mpJs = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages/myplan/index.js'), 'utf8');
  ok(/salesName:\s*p\.salesName/.test(mpJs), 'myplan 页读的字段名是 salesName（前端契约）');
  ok(p1 && p1.salesName === '李杰' && p2 && p2.salesName === '王强', '服务端下发的 salesName 对得上　得 ' + (p1 && p1.salesName) + ' / ' + (p2 && p2.salesName));

  console.log('\n③ 只带 name/phone，users 的其它字段一个不漏');
  const leak = ['idNo', 'salary', 'commission', 'remark', 'salesOpenid'];
  leak.forEach(function (k) {
    ok(p1 && p1[k] === undefined, 'p1 不含 ' + k + '　得 ' + JSON.stringify(p1 && p1[k]));
  });

  console.log('\n④ 内部字段仍不下发（回归）');
  ok(p1 && p1.logs === undefined && p1.saleCode === undefined, 'logs / saleCode 不下发');
  ok(p1 && (p1.rows || []).every(x => x.quotePrice === undefined), '内部报价 quotePrice 不下发');

  console.log(bad ? '\nd111 不通过：' + bad + ' 项' : '\nd111 通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('drv 崩了', e); process.exit(1); });
