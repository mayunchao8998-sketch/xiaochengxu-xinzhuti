// 演练五十三 · 账号重建：手机号验证 + 退役 + 归属迁移
// 覆盖：actBindPhone / actRegister 手机号唯一 / actRetireUsers / actReviewUser salesOpenid 迁移
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

// 劫持 openapi.phonenumber.getPhoneNumber，按 code 返回不同手机号
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return {
    getPhoneNumber: async (arg) => {
      const phone = PHONE_MAP[arg.code];
      if (!phone) throw new Error('invalid code');
      return { phoneInfo: { purePhoneNumber: phone, countryCode: '86' } };
    }
  };
  // 其余 openapi 走原始 Proxy 行为（订阅消息等）
  return new Proxy({}, { get(_t2, fn) {
    return async (arg) => {
      if (!Array.isArray(S.__sent)) S.__sent = [];
      S.__sent.push({ api: String(ns) + '.' + String(fn), arg: arg });
      return { errCode: 0 };
    };
  } });
} });

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-a', _openid: 'o-admin', name: '运维', role: 'admin', status: 'active', account: 'sjadmin', phone: '13900000001' },
    { _id: 'u-b', _openid: 'o-boss', name: '马超', role: 'boss', status: 'active', phone: '13900000002' },
    { _id: 'u-s1', _openid: 'o-sales1', name: '杨晓锋', role: 'sales', status: 'active', phone: '13900000003' },
    { _id: 'u-k', _openid: 'o-keeper', name: '姚旭升', role: 'keeper', status: 'active', phone: '13900000004' },
    { _id: 'u-w', _openid: 'o-wenxi', name: '承岳库房', role: 'wenxi', status: 'active', phone: '' }
  ];
  S.orders = [
    { _id: 'ord1', code: 'SJTH-202609-001', mode: 'out', salesOpenid: 'o-sales1', date: '2026-09-01',
      voided: false, items: [{ spec: 'Φ14×9000', pieces: 5, weight: 13.015 }], totalWeight: 13.015, logs: [] },
    { _id: 'ord2', code: 'SJTH-202609-002', mode: 'out', salesOpenid: 'o-sales1', date: '2026-09-02',
      voided: false, items: [{ spec: 'Φ12×9000', pieces: 3, weight: 7.992 }], totalWeight: 7.992, logs: [] }
  ];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
}

(async function () {

  // ===== 一、bindPhone =====
  console.log('\n======== bindPhone：手机号一键验证 ========');
  seed();
  // 1a. 已注册用户绑手机号
  PHONE_MAP['code-boss'] = '13800138000';
  let r = await call('o-boss', { action: 'bindPhone', code: 'code-boss' });
  ok(r.ok && r.data.phone === '13800138000', '已注册用户绑手机号成功');
  let boss = S.users.find(u => u._openid === 'o-boss');
  ok(boss.phone === '13800138000', 'phone 已写入 users 记录');

  // 1b. 手机号重复绑定被拒
  PHONE_MAP['code-dup'] = '13800138000';
  r = await call('o-keeper', { action: 'bindPhone', code: 'code-dup' });
  ok(!r.ok && /已被/.test(r.msg || ''), '重复手机号被拒：' + (r.msg || ''));

  // 1c. 未注册用户绑手机号（返回给前端暂存）
  PHONE_MAP['code-new'] = '13800139999';
  r = await call('o-newguy', { action: 'bindPhone', code: 'code-new' });
  ok(r.ok && r.data.phone === '13800139999', '未注册用户绑手机号：返回前端暂存');

  // 1d. 缺 code
  r = await call('o-boss', { action: 'bindPhone', code: '' });
  ok(!r.ok && /缺少/.test(r.msg || ''), '缺 code 被拒');

  // ===== 二、actRegister 手机号唯一 =====
  console.log('\n======== register：手机号唯一性 ========');
  seed();
  // 2a. 正常注册：先一键验证拿凭据，再带凭据注册（2026-09-17 起服务端只认凭据里的号）
  PHONE_MAP['c-new1'] = '18612345678';
  let bp = await call('o-new1', { action: 'bindPhone', code: 'c-new1' });
  ok(bp.ok && !!bp.data.phoneSig, '未注册验证手机号拿到凭据');
  r = await call('o-new1', { action: 'register', name: '张三丰', role: 'keeper', orgUnit: '贸易分公司', phone: '18612345678', phoneSig: bp.data.phoneSig });
  ok(r.ok, '注册带手机号成功' + (r.ok ? '' : '：' + r.msg));
  ok(S.users.find(u => u._openid === 'o-new1').phoneVerified === true, '注册后记为已核验');
  ok(S.users.find(u => u._openid === 'o-new1').company === '山西建投物资贸易有限公司', '内部岗位公司由服务端固定带出');
  ok(S.users.find(u => u._openid === 'o-new1').orgUnit === '贸易分公司', '内部岗位所属单位已保存');

  // 2b. 另一人再验证同一手机号：验证这一步就被拒
  PHONE_MAP['c-new2'] = '18612345678';
  r = await call('o-new2', { action: 'bindPhone', code: 'c-new2' });
  ok(!r.ok && /已被其他账号使用/.test(r.msg || ''), '同手机号再验证被拒：' + (r.msg || ''));

  // 2b'. 伪造：不验证直接报号 / 拿别人的凭据 / 改了号 —— 一律拒
  r = await call('o-new2', { action: 'register', name: '李四光', role: 'keeper', orgUnit: '贸易分公司', phone: '18699990000' });
  ok(!r.ok && /验证/.test(r.msg || ''), '没验证直接报号被拒：' + (r.msg || ''));
  PHONE_MAP['c-new5'] = '18655556666';
  bp = await call('o-new5', { action: 'bindPhone', code: 'c-new5' });
  r = await call('o-new2', { action: 'register', name: '李四光', role: 'keeper', orgUnit: '贸易分公司', phone: '18655556666', phoneSig: bp.data.phoneSig });
  ok(!r.ok, '拿别人的凭据注册被拒：' + (r.msg || ''));
  r = await call('o-new5', { action: 'register', name: '钱七', role: 'keeper', orgUnit: '贸易分公司', phone: '18655556667', phoneSig: bp.data.phoneSig });
  ok(!r.ok, '凭据对应的号被改了被拒：' + (r.msg || ''));

  // 2c. 格式错误
  r = await call('o-new3', { action: 'register', name: '王五帝', role: 'keeper', orgUnit: '贸易分公司', phone: '8612345' });
  ok(!r.ok && /格式/.test(r.msg || ''), '手机号格式不对被拒');

  // 2d. 取消账号密码后，普通注册必须带手机号（2026-09-16）；不填被拒
  r = await call('o-new4', { action: 'register', name: '赵六甲', role: 'keeper', orgUnit: '贸易分公司', phone: '' });
  ok(!r.ok && /手机号/.test(r.msg || ''), '不填手机号被拒：' + (r.msg || ''));

  // ===== 三、retireUsers =====
  console.log('\n======== retireUsers：批量退役 ========');
  seed();
  // 3a. 非运维不能退役
  r = await call('o-boss', { action: 'retireUsers' });
  ok(!r.ok && /运维/.test(r.msg || ''), '非运维被拒');

  // 3b. 试跑（dry-run）
  r = await call('o-admin', { action: 'retireUsers' });
  ok(r.ok && r.data.dryRun === true, '试跑返回 dryRun');
  ok(r.data.count === 3, '应退役 3 人（排除运维+闻喜库+自己）：实际 ' + r.data.count);
  const names = (r.data.list || []).map(x => x.name).sort();
  ok(names.join(',') === '姚旭升,杨晓锋,马超', '退役名单：' + names.join(','));

  // 3c. 真执行
  // 2026-09-24 审核插件（§3.0）：有人名下有在途单 → 整批拒、一个都不退；这里先核这一条，再把在途单清掉走原来的退役
  const busy53 = (r.data.blocked || []).length;
  if (busy53) {
    r = await call('o-admin', { action: 'retireUsers', key: 'RETIRE-GO' });
    ok(!r.ok && /名下还有进行中的单子，先交接再操作/.test(r.msg) && S.users.filter(u => u.status === 'active').length === 5, '★ 名下有在途单：整批拒（' + r.msg + '），一个都没退');
  }
  S.plans = []; S.orders = []; S.customer_stock_jobs = []; S.requests = [];
  r = await call('o-admin', { action: 'retireUsers', key: 'RETIRE-GO' });
  ok(r.ok && r.data.retired === 3, '真执行退役 3 人');
  ok(S.users.filter(u => u.status === 'active').length === 2, '剩余 active 只有运维+闻喜库');
  ok(S.users.find(u => u._openid === 'o-boss').status === 'retired', '马超已 retired');
  ok(S.users.find(u => u._openid === 'o-wenxi').status === 'active', '闻喜库仍 active');
  ok(S.users.find(u => u._openid === 'o-admin').status === 'active', '运维仍 active');
  ok(S.oplogs.length >= 1 && /退役/.test(S.oplogs[S.oplogs.length - 1].note || ''), 'oplog 有退役记录');

  // ===== 四、reviewUser + salesOpenid 迁移 =====
  console.log('\n======== reviewUser：审批 + salesOpenid 归属迁移 ========');
  seed();
  // 先退役杨晓锋
  S.users.find(u => u._openid === 'o-sales1').status = 'retired';
  S.users.find(u => u._openid === 'o-sales1').orgUnit = '电商分公司';   // 2026-09-27 V1（第十二轮；Codex E2）：3519 只迁单位、手机号都对上的同一人
  // 杨晓锋重新注册（新 openid）
  S.users.push({
    _id: 'u-s2', _openid: 'o-sales2', name: '杨晓锋', role: 'sales', status: 'pending',
    phone: '13900000003', orgUnit: '电商分公司', applyTime: new Date()
  });
  // 4a. 审批通过，应迁移 salesOpenid
  r = await call('o-boss', { action: 'reviewUser', id: 'u-s2', pass: true });
  ok(r.ok && r.data.pass === true, '审批通过');
  let newSales = S.users.find(u => u._id === 'u-s2');
  ok(newSales.status === 'active', '新杨晓锋已 active');
  // 检查订单归属迁移
  let ord1 = S.orders.find(o => o._id === 'ord1');
  let ord2 = S.orders.find(o => o._id === 'ord2');
  ok(ord1.salesOpenid === 'o-sales2', 'ord1 salesOpenid 迁至新账号');
  ok(ord2.salesOpenid === 'o-sales2', 'ord2 salesOpenid 迁至新账号');
  ok(ord1.salesMigratedFrom === 'o-sales1', 'ord1 留迁移来源');
  // 旧用户标记
  let oldSales = S.users.find(u => u._id === 'u-s1');
  ok(oldSales.migratedTo === 'o-sales2', '旧杨晓锋标记 migratedTo');
  // oplog
  ok(S.oplogs.some(l => /归属迁移/.test(l.act || '')), 'oplog 有归属迁移记录');

  // 4b. 非 sales 审批通过不触发迁移
  S.users.push({
    _id: 'u-k2', _openid: 'o-keeper2', name: '姚旭升', role: 'keeper', status: 'pending',
    phone: '13900000088'
  });
  const migBefore = S.oplogs.filter(l => /归属迁移/.test(l.note || '')).length;
  r = await call('o-boss', { action: 'reviewUser', id: 'u-k2', pass: true });
  ok(r.ok, '审批通过库管');
  const migAfter = S.oplogs.filter(l => /归属迁移/.test(l.note || '')).length;
  ok(migAfter === migBefore, '库管审批不触发 salesOpenid 迁移');

  // ===== 五、setUserRole 包含 wenxi =====
  console.log('\n======== setUserRole：闻喜库角色可改 ========');
  seed();
  // 2026-09-17 上线后：岗位只有运维能改
  r = await call('o-boss', { action: 'setUserRole', id: 'u-k', role: 'wenxi' });
  ok(!r.ok, '领导改岗位被拒：' + r.msg);
  r = await call('o-admin', { action: 'setUserRole', id: 'u-k', role: 'wenxi' });
  ok(r.ok, '运维可将库管改为闻喜库角色' + (r.ok ? '' : '：' + r.msg));

  // ===== 总结 =====
  console.log('\n' + (bad ? '❌ 有 ' + bad + ' 条未通过' : '✅ 全部通过'));
  process.exit(bad ? 1 : 0);
})();
