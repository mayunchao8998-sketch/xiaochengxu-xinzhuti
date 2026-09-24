// 演练九四 · 2026-09-18：凭证重传（retake）与账号资料自助改（profile）
// 用户口径：「一切需要人输入东西的地方都要留好修改入口」。
// 这两处原来都是死路：库管一确认照片就锁死、注册时名字打错了只能找人去后台改。
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const o1 = () => S.orders.find(o => o._id === 'O1');
const rt = () => (o1().retakes || []).slice(-1)[0] || {};

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 'k', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active' },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active' }
  ];
  S.requests = []; S.plans = []; S.counters = []; S.oplogs = [];
  S.orders = [{
    _id: 'O1', mode: 'out', voided: false, exported: true, wbRequired: true, wbDone: true,
    wbConfirmed: true, wbConfirmBy: '张库管', wxStatus: 'done',
    date: '2026-09-12', code: 'SJTH-202609-050', party: '西安五创', truck: '晋M12345',
    totalWeight: 20, totalPieces: 10,
    items: [{ spec: 'Φ12×9000', weight: 20, pieces: 10, truck: '晋M12345', salePrice: 3300 }],
    wenxiBills: [{ truck: '晋M12345', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], by: '郭凯利', at: new Date() }],
    logs: []
  }];
}

(async () => {
  console.log('\n【d94】凭证重传 · 账号资料自助改');

  console.log('\n══ ① 闻喜库申请重传：锁了也有路可走 ══');
  seed();
  let r = await call('o-w', { action: 'applyRetake', id: 'O1', truck: '晋M12345' });
  ok(!r.ok && /为什么/.test(r.msg || ''), '不写原因不让提：' + r.msg);
  r = await call('o-w', { action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '车尾照片糊了' });
  ok(r.ok, '写了原因可以提：' + (r.msg || '已提交'));
  ok(rt().status === 'pending' && rt().reason === '车尾照片糊了', '申请按车挂在单上');
  r = await call('o-w', { action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '再提一次' });
  ok(!r.ok && /等库管处理/.test(r.msg || ''), '同一车不许重复提：' + r.msg);
  // 任务列表里带得出这辆车的重传状态
  let t = await call('o-w', { action: 'qWenxiTasks' });
  const car = ((t.data || [])[0] || {}).trucks[0];
  ok(car && car.retake && car.retake.status === 'pending', '任务列表按车带出重传状态');

  console.log('\n══ ② 库管不同意：要说清为什么，原话回给闻喜库 ══');
  r = await call('o-k', { action: 'reviewRetake', id: 'O1', truck: '晋M12345', agree: false });
  ok(!r.ok && /为什么/.test(r.msg || ''), '不同意也要写原因：' + r.msg);
  r = await call('o-k', { action: 'reviewRetake', id: 'O1', truck: '晋M12345', agree: false, note: '照片我看清楚了，不用重拍' });
  ok(r.ok && rt().status === 'refused' && rt().note === '照片我看清楚了，不用重拍', '不同意落库，原话留着');
  ok(o1().wbConfirmed === true, '不同意时车不解锁');

  console.log('\n══ ③ 库管撤销确认 = 同意重传：车解锁 ══');
  seed();
  await call('o-w', { action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '拍错车了' });
  r = await call('o-k', { action: 'reviewRetake', id: 'O1', truck: '晋M12345', agree: true, note: '车尾重拍' });
  ok(r.ok && rt().status === 'agreed', '同意落库');
  ok(o1().wbConfirmed === false && o1().wxStatus === 'kconfirm', '车解锁，回到待库管确认');
  ok(Math.abs(o1().items[0].weight - 20) < 0.001, '解锁只解照片，实发吨数一个字没动（要改数仍走改单申请）');
  ok((o1().logs || []).some(l => /撤销确认（同意重传）/.test(l.act)), '留痕');
  // 解锁之后闻喜库照常补传（弹层那条路一个字没改）
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'O1', truck: '晋M12345',
    bill: ['a2'], stamp: ['b2'], head: ['c2'], tail: ['d2'], pieces: [{ spec: 'Φ12×9000', pieces: 10 }] });
  ok(r.ok, '解锁后能重新上传：' + (r.msg || 'ok'));

  console.log('\n══ ④ 越权与顺序 ══');
  seed();
  for (const [who, label] of [['o-s', '业务经理'], ['o-b', '领导']]) {
    const rr = await call(who, { action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '我来提' });
    ok(!rr.ok, label + ' 提不了重传：' + rr.msg);
  }
  r = await call('o-w', { action: 'reviewRetake', id: 'O1', truck: '晋M12345', agree: true });
  ok(!r.ok, '闻喜库自己撤销不了确认：' + r.msg);
  await call('o-w', { action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '糊了' });
  o1().saleSettleStatus = 'settled';
  r = await call('o-k', { action: 'reviewRetake', id: 'O1', truck: '晋M12345', agree: true });
  ok(!r.ok && /撤销结算/.test(r.msg || ''), '已开结算的要先撤结算，顺序倒不过来：' + r.msg);

  console.log('\n══ ⑤ 闻喜库能撤回自己提的申请 ══');
  seed();
  await call('o-w', { action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '手滑提错了' });
  r = await call('o-w', { action: 'cancelRetake', id: 'O1', truck: '晋M12345' });
  ok(r.ok && rt().status === 'canceled', '撤回后这条不再挡着下一次申请');
  r = await call('o-w', { action: 'applyRetake', id: 'O1', truck: '晋M12345', reason: '这次是真的糊了' });
  ok(r.ok, '撤回之后能重新提');

  console.log('\n══ ⑥ 账号资料：姓名要领导批，岗位和公司不许自己改 ══');
  seed();
  r = await call('o-k', { action: 'applyProfile', role: 'boss', name: '张库管' });
  ok(!r.ok && /岗位/.test(r.msg || ''), '自己改岗位直接拒：' + r.msg);
  r = await call('o-k', { action: 'applyProfile', company: '别家公司', name: '张库管' });
  ok(!r.ok && /公司/.test(r.msg || ''), '自己改公司直接拒：' + r.msg);
  r = await call('o-k', { action: 'applyProfile', name: '张库管' });
  ok(!r.ok && /没有变化/.test(r.msg || ''), '没改也拦一道：' + r.msg);
  r = await call('o-k', { action: 'applyProfile', name: '李杰' });
  ok(!r.ok && /同名/.test(r.msg || ''), '重名拒（别人已经在职）：' + r.msg);
  r = await call('o-k', { action: 'applyProfile', name: '张库房', reason: '注册时打错了' });
  ok(r.ok, '改姓名能提申请：' + (r.msg || '已提交'));
  ok(S.users.find(u => u._id === 'k').name === '张库管', '批之前不生效');
  r = await call('o-k', { action: 'myProfileReq' });
  ok(r.ok && r.data.req && r.data.req.diffs[0].to === '张库房', '本人能看到自己那条待审申请');
  r = await call('o-k', { action: 'applyProfile', name: '张三' });
  // 2026-09-20 改：原断言钉的是「等结果出来再提」——**只说不行、不说出路**。
  // 他明明还能去「我的」撤回那条再提。拒绝的同时要给出路（今晚这一类的最后一个）。
  ok(!r.ok && /撤回/.test(r.msg || ''), '一次只许挂一条，**而且拒绝时说清在哪儿撤**：' + r.msg);
  ok(!/等结果出来再提/.test(r.msg || ''), '不再只说「等」');
  // 前端那一半：有待审申请时按钮就不该亮（不给他点了被拒的机会）
  // 前端那一半在第 ⑧ 节一起验（那里已经读了这三个文件，别重复声明）

  console.log('\n══ ⑦ 领导批准 → 姓名生效并留痕；驳回不报错 ══');
  const rid = S.requests.find(x => x.kind === 'profile')._id;
  let r7 = await call('o-b', { action: 'reviewRequest', id: rid, pass: true, note: '' });
  ok(r7.ok, '领导批准：' + (r7.msg || 'ok'));
  const ku = S.users.find(u => u._id === 'k');
  ok(ku.name === '张库房', '姓名生效，得 ' + ku.name);
  ok((ku.nameHistory || []).length === 1 && ku.nameHistory[0].from === '张库管', '改名留痕：改前是谁、谁批的');
  // 驳回那条路：资料修改没有 orderId，不能顺着单据那条路走（会报「系统繁忙」）
  await call('o-k', { action: 'applyProfile', name: '张四', reason: '再改一次' });
  const rid2 = S.requests.find(x => x.kind === 'profile' && x.status === 'pending')._id;
  r7 = await call('o-b', { action: 'reviewRequest', id: rid2, pass: false, note: '先不改' });
  ok(r7.ok, '驳回不报错：' + (r7.msg || 'ok'));
  ok(S.users.find(u => u._id === 'k').name === '张库房', '驳回后姓名不动');

  console.log('\n══ ⑧ 界面接上了 ══');
  const fs = require('fs'), path = require('path');
  const MP = path.join(__dirname, '..', 'miniprogram');
  const R = f => fs.readFileSync(path.join(MP, f), 'utf8');
  const wtW = R('pages/wxtask/index.wxml'), wtJ = R('pages/wxtask/index.js');
  const pxW = R('pages/planexport/index.wxml'), pxJ = R('pages/planexport/index.js');
  const mnW = R('pages/mine/index.wxml'), rgW = R('pages/register/index.wxml'), rgJ = R('pages/register/index.js');
  // 资料修改第二次提交（2026-09-20）：不给他点了才被拒的机会，而且原地说清在哪儿撤。
  ok(/call\('myProfileReq'\)/.test(rgJ), '资料页自己读一次待审申请（不读就只能点了才被拒）');
  // 2026-09-23 待办 0.3：Codex 09-22 加了补单位模式，条件成了 (orgMode || nameChanged) && !profReq，口径不变
  ok(/\(orgMode \|\| nameChanged\) && !profReq/.test(rgW), '有待审申请时「提交申请」不亮');
  ok(/先去「我的」撤回那条申请/.test(rgW) && /先去「我的」撤回那条申请/.test(rgJ), '页面和兜底话术同口径：说在哪儿撤，不只说等');
  // 2026-09-23 待办 0.7 R4：「我的」那条提示条的文案和按钮字挪进 utils/orgask.js（客户现货页顶共用一份），wxml 只渲染
  const oaJ = R('utils/orgask.js');
  ok(/profReq\.actText/.test(mnW) && /actText: '撤回'/.test(oaJ), '「撤回」两个字与「我的」那颗按钮一个字不差（三处同名）');
  ok(/wt-relink/.test(wtW) && /申请重传/.test(wtW), '闻喜库：锁定车卡上有「申请重传」');
  ok(/撤回申请/.test(wtW) && /库管未同意重传/.test(wtW), '闻喜库：待处理能撤回、不同意能看到原话');
  ok(/wt-sheet|openTruck/.test(wtW) && /applyRetake/.test(wtJ), '入口在卡上，弹层那条路没动');
  ok(/undoConfirm/.test(pxW) && /reviewRetake/.test(pxJ), '库管：已确认旁边有「撤销确认」');
  ok(/agreeRetake/.test(pxW) && /refuseRetake/.test(pxW), '库管：闻喜库申请重传时能同意或不同意');
  ok(/过磅吨数/.test(pxW) && /cmpWeigh/.test(pxJ), '过磅吨数按车填，并和实发合计比一比');
  ok(/wbOver/.test(pxJ) && /超过单车上限/.test(pxJ), '超单车上限单出一条，且不拦确认');
  // 2026-09-23 待办 1.11：旧用户卡 + 卡外 .pending-req 换成工牌卡（usercard）——点卡进资料页（bind:tapcard="goProfile"），资料状态收进卡下面板（u2-foot，wx:if=profReq），行为不变
  ok(/<usercard[^>]*bind:tapcard="goProfile"/.test(mnW) && /class="u2-foot[^"]*" wx:if="\{\{profReq\}\}"/.test(mnW) && /资料修改待审批/.test(oaJ), '「我的」工牌卡可点进资料页，待审时面板底挂一条');
  // 2026-09-19 改口径：锁定字段平时只挂「不可改」一个词，点它才弹"谁能改"（常驻小字已撤）。
  // 断言随之改成：wxml 两个锁定字段都挂 whyLocked + 「不可改」标；解释文案在 js 里、分别指向业务经理/运维。
  const lockTap = (rgW.match(/bindtap="whyLocked"/g) || []).length;
  ok(/不可改/.test(rgW) && lockTap >= 2 && /data-what="company"/.test(rgW) && /data-what="role"/.test(rgW),
     '资料页：公司和岗位只读，且点得开「为什么不可改」');
  ok(/whyLocked\(/.test(rgJ) && /业务经理/.test(rgJ) && /运维/.test(rgJ),
     '资料页：点锁定字段说清找谁改（公司→业务经理、岗位→运维）');
  ok(/重新验证手机号/.test(rgW) && /不能手填/.test(rgW), '资料页：手机号走微信重验');
  ok(/applyProfile/.test(rgJ) && /已提交，等领导批准/.test(rgJ) && !/等领导批准后姓名才会改/.test(rgJ), '资料页：改姓名走申请，成功只说状态「已提交，等领导批准」（2026-09-24 F11 话术⑤：解释句删）');

  console.log(bad === 0 ? '\n✅ d94 全部通过' : ('\n❌ d94 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
