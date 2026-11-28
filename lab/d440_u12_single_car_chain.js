// d440 · 2026-09-27 U12（第十一轮落实单；Codex E2）：单车新业务全链——客户 → 领导 → 库管 → 闻喜库 → 库管 → 客户
// 入库：五把开关全关（多车、合并通知、补账、客户出库、重拍）照样走通；出库：只开客户出库，其余四把关
// 两车交错推进（A 提、B 提、B 先审……），每一步核：通知只发给该发的人；单号、locate 只是本车；通知里不出现另一车的单号
// 收尾核：通知单文件、闻喜库照片记录、件数、台账行都只属本车，两车互不串
const H = require('./h83_common');
const { S, A, RID, seed, call, exp, say, stub, SPEC, PT } = H;
const ok = H.mkOk();
const GATE = { multiCar: false, mergeNotice: false, repairLedger: false, custOut: false, retake: false };
const job = code => S.customer_stock_jobs.find(j => j.code === code);

async function chain(dir, cars) {
  const tag = dir === 'in' ? '入库' : '出库';
  const sub = c => call('o-g', { action: 'submitCustStock', reqId: RID('s' + c.truck), direction: dir, truck: c.truck, driver: '司机' + c.n, driverPhone: '1380000000' + c.n,
    rows: [{ spec: SPEC, pieces: c.p, weight: Number((c.p * PT).toFixed(3)) }] });
  // 一步：跑、核回包、核通知（收件人集合、单号、locate、不带另一车单号）、核状态
  const step = async (label, c, fn, to, st) => {
    stub.__clearSent();
    const r = await fn();
    if (!c.code && r && r.ok && r.data && r.data.code) c.code = r.data.code;
    const other = cars.find(x => x !== c);
    const sent = stub.__sent().filter(x => x.api === 'subscribeMessage.send').map(x => x.arg);
    const who = sent.map(a => a.touser).sort().join(',');
    const own = sent.every(a => {
      const u = new URL(a.page, 'https://test.invalid/');
      const jid = (job(c.code) || {})._id;
      return a.data.character_string4.value === c.code &&
        (u.pathname === '/pages/wxtask/index' || (u.pathname === '/pages/mine/index' && u.searchParams.get('bizId') === String(jid) && u.searchParams.get('bizType') === 'cs') || (label === '闻喜库传照片' && u.pathname === '/pages/unitstock/index')) &&   // 问1184-02：寄存货页已删，通知落「我的」且必带本车 bizType/bizId；闻喜库传照片走冻结函数 actUploadCustStockWenxi，旧路径照旧（跳转壳转「我的」）
        (!u.searchParams.has('locate') || u.searchParams.get('locate') === c.code) &&
        (!u.searchParams.has('bizId') || (u.searchParams.get('bizId') === String(jid) && u.searchParams.get('bizType') === 'cs'));
    });
    const leak = other && other.code && JSON.stringify(sent).indexOf(other.code) >= 0;
    const j = job(c.code) || {};
    ok(r && r.ok && who === to.slice().sort().join(',') && own && !leak && j.status === st,
      tag + ' ' + c.n + ' ' + label + '：' + say(r) + ' → ' + j.status + '，通知 [' + who + ']' + (own ? '' : ' 单号/locate 不是本车') + (leak ? ' 混进另一车单号' : ''));
  };
  const [a, b] = cars;
  const L0 = S.customer_stock_ledger.length;
  await step('客户提交', a, () => sub(a), dir === 'in' ? ['o-bt'] : ['o-a', 'o-k'], dir === 'in' ? 'pending_approval' : 'keeper_export');
  await step('客户提交', b, () => sub(b), dir === 'in' ? ['o-bt'] : ['o-a', 'o-k'], dir === 'in' ? 'pending_approval' : 'keeper_export');
  if (dir === 'in') {
    await step('领导审过', b, () => call('o-bt', { action: 'reviewCustStock', id: job(b.code)._id, pass: true }), ['o-a', 'o-k'], 'keeper_export');
    await step('领导审过', a, () => call('o-bt', { action: 'reviewCustStock', id: job(a.code)._id, pass: true }), ['o-a', 'o-k'], 'keeper_export');
  }
  await step('出通知单', a, () => exp('o-k', { type: 'custstocknotice', jobId: job(a.code)._id }), [], 'keeper_export');
  await step('出通知单', b, () => exp('o-k', { type: 'custstocknotice', jobId: job(b.code)._id }), [], 'keeper_export');
  await step('库管导出', b, () => call('o-k', { action: 'exportCustStock', id: job(b.code)._id }), ['o-w'], 'wenxi_pending');
  await step('库管导出', a, () => call('o-k', { action: 'exportCustStock', id: job(a.code)._id }), ['o-w'], 'wenxi_pending');
  const up = c => call('o-w', { action: 'uploadWenxiBill', id: 'cs_' + job(c.code)._id, reqId: RID('u' + c.truck), pieces: [{ spec: SPEC, pieces: c.p }],
    bill: ['cloud://bill-' + c.n], stamp: ['cloud://stamp-' + c.n], head: ['cloud://head-' + c.n], tail: ['cloud://tail-' + c.n] });
  await step('闻喜库传照片', a, () => up(a), ['o-a', 'o-k'], 'keeper_confirm');
  await step('闻喜库传照片', b, () => up(b), ['o-a', 'o-k'], 'keeper_confirm');
  await step('库管确认', b, () => call('o-k', { action: 'confirmCustStock', id: job(b.code)._id }), ['o-g'], 'completed');
  await step('库管确认', a, () => call('o-k', { action: 'confirmCustStock', id: job(a.code)._id }), ['o-g'], 'completed');

  // 收尾：各车的东西只属本车
  for (const c of cars) {
    const j = job(c.code), o = cars.find(x => x !== c), jo = job(o.code);
    const n = (j.notices || []).filter(x => x.status === 'active');
    ok(j.noticeFileID && j.noticeFileID.indexOf(c.code) >= 0 && j.noticeFileID !== jo.noticeFileID && n.length === 1 && n[0].fileID === j.noticeFileID && j.noticeFileName.indexOf(c.code) >= 0
      && j.noticeCode && j.noticeCode !== jo.noticeCode && j.qrScene && j.qrScene !== jo.qrScene,
      tag + ' ' + c.n + ' 通知单、核验码、扫码码只属本车：' + String(j.noticeFileID).replace(/^.*\//, ''));
    const wb = (j.wenxiBills || []).filter(x => x.current !== false);
    const pics = JSON.stringify(wb.map(x => [x.bill, x.stamp, x.head, x.tail]));
    ok(wb.length === 1 && wb[0].truck === c.truck && pics.indexOf('-' + c.n + '"') >= 0 && pics.indexOf('-' + o.n + '"') < 0
      && wb[0].rows.length === 1 && wb[0].rows[0].pieces === c.p,
      tag + ' ' + c.n + ' 照片记录只属本车：车号 ' + (wb[0] && wb[0].truck) + '、件数 ' + (wb[0] && wb[0].rows.map(r => r.pieces).join('+')));
    const lr = S.customer_stock_ledger.slice(L0).filter(x => x.jobId === j._id);
    ok(j.ledgered === true && lr.length === 1 && lr[0].code === c.code && lr[0].truck === c.truck && lr[0].direction === dir && lr[0].pieces === c.p && lr[0].companyKey === A,
      tag + ' ' + c.n + ' 台账行只属本车：' + lr.map(x => x.code + ' ' + x.truck + ' ' + x.direction + ' ' + x.pieces + ' 件').join('；'));
  }
  const add = S.customer_stock_ledger.slice(L0);
  ok(add.length === 2 && add.every(x => cars.some(c => job(c.code)._id === x.jobId)), tag + ' 台账只多两行，各挂各车（新增 ' + add.length + '）');
}

(async () => {
  console.log('\n【d440】U12 单车全链：两车交错，每步只含本车');
  console.log('\n一、入库（五把全关）');
  seed(GATE);
  await chain('in', [{ n: 1, truck: '晋测U0001', p: 5 }, { n: 2, truck: '晋测U0002', p: 7 }]);
  console.log('\n二、出库（只开客户出库）');
  seed(Object.assign({}, GATE, { custOut: true }));
  await chain('out', [{ n: 3, truck: '晋测U0003', p: 2 }, { n: 4, truck: '晋测U0004', p: 3 }]);
  ok.end('d440');
})().catch(e => { console.error(e); process.exit(1); });
