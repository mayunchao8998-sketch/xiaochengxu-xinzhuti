// 演练九三 · 2026-09-18：注册链补的四处（规格③C）
// 用户原话背景：各岗位会陆续注册。**被驳回一次就卡死在门外**是这批人第一天就会撞上的事。
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const R = p => fs.readFileSync(path.join(MP, p), 'utf8');

(async () => {
  console.log('\n【d93】注册链：驳回说清原因、公司看得见、第几次申请');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'n', _openid: 'o-n', name: '新来的', role: 'keeper', status: 'pending', phone: '13700000001',
      phoneVerified: true, applyTime: new Date(Date.now() - 3 * 86400000) },
    { _id: 'g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'pending', company: '山西立昂钢铁有限公司',
      phone: '13700000002', phoneVerified: true, applyTime: new Date(Date.now() - 2 * 86400000) }
  ];
  S.requests = []; S.orders = []; S.plans = []; S.counters = [];

  console.log('\n══ ① 驳回必须说清原因 ══');
  let r = await call('o-b', { action: 'reviewUser', id: 'n', pass: false });
  ok(!r.ok && /原因/.test(r.msg || ''), '不写原因驳不掉：' + r.msg);
  r = await call('o-b', { action: 'reviewUser', id: 'n', pass: false, note: '岗位选错了，你应该选业务经理' });
  ok(r.ok, '写了原因才驳得掉');
  const u = S.users.find(x => x._id === 'n');
  ok(u.status === 'rejected' && u.rejectNote === '岗位选错了，你应该选业务经理', '原因存在账号上，申请人看得到');
  ok((u.reviewHistory || []).length === 1 && u.reviewHistory[0].by === '杨晓锋', '审核历史留了谁驳的、什么时候');

  console.log('\n══ ② 重申：带出上次原因，并记第几次 ══');
  // 重申走 register：这里直接模拟服务端那段（申请次数按被驳回过几次 +1）
  r = await call('o-n', { action: 'register', name: '新来的', role: 'sales', orgUnit: '物资贸易总部', phone: '13700000001', position: '业务经理' });
  const u2 = S.users.find(x => x._id === 'n');
  ok(u2.status === 'pending', '重申之后回到待审');
  ok(u2.applyTimes === 2, '记着这是第 2 次申请，得 ' + u2.applyTimes);
  ok(u2.lastRejectNote === '岗位选错了，你应该选业务经理', '上次驳回原因带着，重申表单顶上要常显');
  ok(u2.rejectNote === '岗位选错了，你应该选业务经理', '原 rejectNote 不清掉——清了申请人就看不见要改什么');

  console.log('\n══ ③ 第二次被驳：历史两条都在 ══');
  r = await call('o-b', { action: 'reviewUser', id: 'n', pass: false, note: '手机号和在职员工重了' });
  const u3 = S.users.find(x => x._id === 'n');
  ok((u3.reviewHistory || []).length === 2, '两次驳回都留着（重申第三次时要看得到每一次为什么被驳）');
  ok(u3.rejectNote === '手机号和在职员工重了', '最近一次原因是最新的那条');

  console.log('\n══ ④ 领导待办：注册和改单分两行，等超过一天要说等了几天 ══');
  const t = await call('o-b', { action: 'qTodo', scope: 'mine' });
  const rows = (t.data && t.data.mine) || [];
  const reg = rows.find(x => /注册/.test(x.label));
  ok(!!reg, '待办里有注册这一行');
  ok(!rows.some(x => /注册.*改单|改单.*注册/.test(x.label)), '注册和改单没并成一条');
  ok(reg && /已等 \d+ 天/.test(reg.hint || ''), '等超过一天要说清等了几天：' + (reg && reg.hint));

  console.log('\n══ ⑤ 界面四处接上了 ══');
  const apJ = R('pages/approve/index.js'), apW = R('pages/approve/index.wxml');
  const rgJ = R('pages/register/index.js'), rgW = R('pages/register/index.wxml');
  ok(/editable: !pass/.test(apJ) && /请写明驳回原因/.test(apJ), '审批页驳回弹框可输入，且空原因不让提交');
  ok(/公司：\{\{item\.company\}\}/.test(apW) && /bindlongpress="copyCompany"/.test(apW), '注册卡显示客户公司，可长按复制');
  ok(/第 \{\{item\.times\}\} 次申请/.test(apW) && /上次驳回：/.test(apW), '注册卡标第几次申请、上次为什么没过');
  ok(/rejbox/.test(rgW) && /没通过的原因/.test(rgW), '申请人那侧：被驳回状态上常显原因');
  ok(/lastReject/.test(rgJ) && /lastReject/.test(rgW), '重申表单顶上也常显上次原因');
  ok(/注册信息已提交，等领导审批。/.test(rgW) && !/一般当天处理/.test(rgW) && /通过后提醒我/.test(rgW), '待审态只说状态「等领导审批」（2026-09-24 灰字复扫：删「一般当天处理；着急…」），并能订阅结果');

  console.log(bad === 0 ? '\n✅ d93 全部通过' : ('\n❌ d93 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
