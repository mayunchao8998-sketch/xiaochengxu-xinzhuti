// d16 · 计划单「回款方式」→ 出库单「回款状态」→ 应收
//
// 2026-08-30 加这个字段之前，计划批准建单是硬写 payStatus:'paid'——
// 所有从计划走出来的单一律算"钱已到"，应收恒为零。现在按计划单上选的回款方式走：
// 2026-09-06 用户定：对外一律先款后货 = payStatus 恒 paid、不进应收（credit 不留后门）；
//   只有对内保供 channel:'internal' → unpaid，整笔 totalSale 进应收。
//   计划单上对外的回款方式一律归一成 prepay。
// 这一段是账，不是文案，所以不靠读代码，直接把真本云函数跑一遍看落库的值。
const fs = require('fs'), path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load: _load } = require('./load');          // 只认设备真本
const apiFn = _load('cloudfunctions/api/index.js');
require('./seedstock').inject();

['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock']
  .forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const chk = (name, got, want) => {
  const ok = String(got) === String(want);
  if (!ok) FAIL++;
  console.log((ok ? '  ✔ ' : '  ❌ ') + name + '  ' + JSON.stringify(got) + (ok ? '' : '  期望 ' + JSON.stringify(want)));
};
function login(role) {
  S.users.length = 0;
  S.users.push({ _id: 'u' + role, _openid: role === 'sales' ? 'lab' : 'lab-' + role, name: role === 'boss' ? '马超' : '张库管',
                 role: role, status: 'active' });
  sdk.__setOpenid(role === 'sales' ? 'lab' : 'lab-' + role);
}
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×12000', grade: 'HRB400E', weight: 10, quotePrice: 3100 }];

// 一张计划从提交走到建单，返回建出来的出库单
async function run(code, extra) {
  login('sales');
  const sub = await apiFn.main(Object.assign({
    action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self',
    schemeCode: code, customerName: '西安五创万鑫供应链管理有限公司'
  }, extra || {}));
  if (!sub.ok) { FAIL++; console.log('  ❌ 提交失败：' + sub.msg); return null; }
  login('boss');
  const rv = await apiFn.main({ action: 'reviewPlan', id: sub.data.id, pass: true });
  if (!rv.ok) { FAIL++; console.log('  ❌ 批准失败：' + rv.msg); return null; }
  const plan = S.plans.find(p => p._id === sub.data.id);
  return { plan: plan, order: S.orders.find(o => o._id === plan.orderId) };
}

(async () => {
  console.log('══════ ① 对外：选了先货后款也一律 paid、归一成 prepay ══════');
  const a = await run('P-CREDIT', { payMode: 'credit', salesManager: '张伟' });
  if (a) {
    chk('对外计划回款方式归一为 prepay', a.plan.payMode, 'prepay');
    chk('计划落库 业务经理（问1004-62：业务经理提计划只记本人，传别人名字不照收）', a.plan.salesManager, '张库管');
    chk('对外出库单回款状态恒 paid', a.order.payStatus, 'paid');
    chk('回款方式带到单据上（对外归一 prepay）', a.order.payMode, 'prepay');
    chk('业务经理带到单据上（同上，本人名）', a.order.salesManager, '张库管');
    chk('销售渠道仍是对外', a.order.channel, 'external');
  }

  console.log('\n══════ ② 先款后货 → 已回款 ══════');
  const b = await run('P-PREPAY', { payMode: 'prepay', salesManager: '姚旭升' });
  if (b) {
    chk('出库单回款状态', b.order.payStatus, 'paid');
    chk('回款方式带到单据上', b.order.payMode, 'prepay');
  }

  console.log('\n══════ ③ 老计划单没有这个字段 → 按先款后货，历史账不变 ══════');
  const c = await run('P-LEGACY', {});                     // 完全不传 payMode
  if (c) {
    chk('缺省落库为先款后货', c.plan.payMode, 'prepay');
    chk('出库单回款状态（必须与加字段之前一致）', c.order.payStatus, 'paid');
  }

  console.log('\n══════ ④ 乱传值 → 一律按先款后货，不许把脏值写进库 ══════');
  const d = await run('P-JUNK', { payMode: '随便写的' });
  if (d) {
    chk('脏值被归一', d.plan.payMode, 'prepay');
    chk('出库单回款状态', d.order.payStatus, 'paid');
  }

  console.log('\n══════ ④之二 对内保供 → 未回款、挂应收 ══════');
  // 2026-11-23 问1297-17（照问1297「山晋国贸只先款后货、无应收」、问1305-22 服务端硬拒）：演练用户属山晋国贸，对内保供选先货后款在提交处就被拒，
  //   原「对内未回款、进应收」改钉为「必须被拒、不落任何单」（比原断言更严）；集采、本部的对内保供挂应收由 d8109 及单位口径演练管。
  const nBefore = S.plans.length;
  login('sales');
  const gx = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', rows: ROWS, delivery: 'self',
    schemeCode: 'P-INT', customerName: '西安五创万鑫供应链管理有限公司', channel: 'internal', payMode: 'credit' });
  chk('山晋国贸对内保供选先货后款被硬拒', gx.ok, false);
  chk('拒绝话术', /山晋国贸只能先款后货/.test(String(gx.msg || '')), true);
  chk('被拒不落计划', S.plans.length, nBefore);

  console.log('\n══════ ⑤ 应收：照页面上那条公式算一遍 ══════');
  // 三处页面（看板 / 周报 / 库存台账）用的是同一条：mode==='out' 且 payStatus!=='paid' → 计 totalSale
  const recv = S.orders
    .filter(o => o.mode === 'out' && o.voided !== true && o.payStatus !== 'paid')
    .reduce((s, o) => s + Number(o.totalSale || 0), 0);
  chk('山晋国贸无应收（对内保供已被拒，一张都不进应收）', recv, 0);
  const paidCnt = S.orders.filter(o => o.mode === 'out' && o.payStatus === 'paid').length;
  chk('对外四张全 paid、不进应收', paidCnt, 4);

  console.log('\n══════ ⑥ 改成对外 → 已回款：落地和差异预览同一条规矩 ══════');
  // 2026-09-17 马超：现在都是先款后货，对外一律已回款（审查 B11：审批建单、改单落地、差异预览三处同口径）
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  const guarded = /upd\.channel === 'external'\) \{/.test(src) && !/upd\.channel === 'external' && order\.payMode !== 'credit'/.test(src);
  const shadow = /f\.channel === 'external' &&\s*\n\s*!Object/.test(src) && !/f\.channel === 'external' && order\.payMode !== 'credit'/.test(src);
  [['改单落地：对外 → 已回款，不留 credit 例外', guarded],
   ['差异预览：同一条规矩', shadow]
  ].forEach(([n, ok]) => { if (!ok) FAIL++; console.log((ok ? '  ✔ ' : '  ❌ ') + n); });

  console.log('\n══════ ⑦ 措辞：回款状态只说「已回款／未回款」 ══════');
  // 「先款后货／先货后款」是**回款方式**（约定），只该出现在计划单那条链路上；
  // 单据上显示的是**回款状态**（事实）。两个词混用，用户就分不清哪个是哪个。
  const MP = path.join(__dirname, '..', 'miniprogram');
  ['pages/detail/index.js', 'pages/list/index.js', 'pages/request/index.wxml']
    .forEach(rel => {
      const t = fs.readFileSync(path.join(MP, rel), 'utf8');
      const ok = t.indexOf('先款后货') < 0;
      if (!ok) FAIL++;
      console.log((ok ? '  ✔ ' : '  ❌ ') + rel + ' 里没有把回款状态叫成「先款后货」');
    });

  console.log('\n══════ ⑧ 预付额度不受影响 ══════');
  // 额度只认从厂里提货（mode in/direct），跟客户回不回款没关系（2026-08-28 用户定的硬口径）
  const used = S.orders.filter(o => (o.mode === 'in' || o.mode === 'direct') && o.voided !== true).length;
  chk('出库单不占额度（额度口径里只有那张种子入库）', used, 1);

  console.log('\n══════ ⑨ 手工建出库单（出入库页）也能选 ══════');
  // 2026-08-30 用户要求「都能选」：原来这条路只看 channel，对外一律 paid，赊出去的货也算钱已到。
  login('sales');   // 拆岗后出库单归业务经理建
  let seq = 0;
  const mk = async (extra) => {
    // 车牌每次换一个：建单有「同车同日同重 30 分钟内判误点」的防重闸，
    // 同一辆车连建五张会被它挡掉（这不是 bug，是那道闸在干活）
    seq++;
    const r = await apiFn.main(Object.assign({
      action: 'addOrder',
      order: Object.assign({
        mode: 'out', channel: 'external', date: '2026-08-30',
        party: '西安五创万鑫供应链管理有限公司', truck: '晋M0537' + seq + 'D',
        items: [{ spec: 'Φ16×12000', weight: 10, pieces: 8, salePrice: 3100 }]
      }, extra)
    }));
    if (!r.ok) { FAIL++; console.log('  ❌ 建单失败：' + r.msg); return null; }
    return S.orders[S.orders.length - 1];
  };
  const e1 = await mk({ payMode: 'credit' });
  if (e1) { chk('对外一律 paid（credit 也不留后门）', e1.payStatus, 'paid'); chk('请求的回款方式仍落库存档', e1.payMode, 'credit'); }
  const e2 = await mk({ payMode: 'prepay' });
  if (e2) chk('对外 + 先款后货 → 已回款', e2.payStatus, 'paid');
  const e3 = await mk({});                                  // 不传，老前端的样子
  if (e3) chk('不传回款方式 → 已回款（与加字段之前一致）', e3.payStatus, 'paid');
  const e4 = await mk({ channel: 'internal', payMode: 'prepay' });
  if (e4) chk('对内保供恒挂应收，不受回款方式影响', e4.payStatus, 'unpaid');
  // 拆岗后入库单只能库管建，这里切一下身份再建（业务经理建入库会被服务端拦，那是对的）
  login('keeper');
  const e5 = await mk({ mode: 'in', stockOwner: '', channel: '', payMode: 'credit' });
  if (e5) chk('入库单没有回款方式这回事', e5.payMode, '');
  login('sales');

  console.log('\n══════ ⑩ 三条建单路子的口径必须是同一套 ══════');
  // 计划批准、手工建单、清单导入——三处各写各的三元，最容易长出三套账。
  const st = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'settle', 'index.js'), 'utf8');
  const same = /mode !== 'in' && channel === 'external'\) \? 'paid' : 'unpaid'/.test(st);
  const apiSame = /mode !== 'in' && channel === 'external'\) \? 'paid' : 'unpaid'/.test(src);
  // 2026-09-27 第 74 条（审核 5dv ①）：清单导入 settle outImport 已下线（回「这个功能已停用」），这两条改核「确实下线了」；手工建单那条照旧
  const off = /if \(_act === 'create' \|\| _act === 'outImport'\) return \{ ok: false, msg: '这个功能已停用' \}/.test(st) && !/event\.action === 'outImport'/.test(st);
  [['清单导入已下线（不再是第三条建单路子）', off],
   ['手工建单用的是同一套三元', apiSame],
   ['清单导入下线：settle 不再有 outImport 分支', off]
  ].forEach(([n, ok]) => { if (!ok) FAIL++; console.log((ok ? '  ✔ ' : '  ❌ ') + n); });

  console.log(FAIL ? `\nd16 不通过：${FAIL} 项` : '\nd16 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
