// d438 · 2026-09-27 U11（第十一轮落实单；Codex E1 后移的前提）：五把 writeOpen 关着时，客户存货出库全过程无放货旁路
// 一、定时入口：五把全关（字段 false / 文档不在）跑一遍每小时定时，客户存货的单（状态、实收、入账、照片）、台账、申请一处不动；入口暂停挡不住定时（定时在入口暂停之前）
// 二、旧前端（没带 _fv 2）：放货确认属现场事实类、入口放行，但 custOut 照挡、回人工出口；闻喜库上传照记事实不入账
// 三、历史件：已完成未入账、老的待库管确认（没 rev）、异常解除回到待库管确认——放货确认一律拒、台账不动
// 四、旧文件：按旧版 / 已停用通知单上传——照实留存、开差异，不改主状态、不入账
// 五、并发：两个库管同时点放货确认，关着两个都拒
// 六、在途：判闸前关开关的拒；已过闸（卡在占单之后）才关的也拒（2026-09-27 U11 审核 5ie ①：事务里复查开关）——单、台账、申请都不动，占单放回原 rev；下一笔照拒
// 七、其他云函数：ai / settle / dailyExportMail / migrate* 源码里不写客户存货三个集合；export 只在带版本的通知单那两处写
const H = require('./h83_common');
const fs = require('fs'), path = require('path');
const { S, A, RID, seed, setGate, call, say } = H;
const ok = H.mkOk();
const S22 = 'Φ22×12000';
const R = (p) => ({ spec: S22, pieces: p, weight: p * 2 });
const OFF = '客户存货出库暂停办理，请联系库管';
const ALLOFF = { multiCar: false, mergeNotice: false, repairLedger: false, custOut: false, retake: false };
const BILL = { ver: 1, bill: ['cloud://b1'], stamp: ['cloud://s1'], head: ['cloud://h1'], tail: ['cloud://t1'], pieces: [{ spec: S22, pieces: 1 }] };
const outJob = (id, st, x) => Object.assign({ _id: id, code: 'KH-CK-20260927-0' + id.slice(-2), customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: st,
  truck: '晋测B00' + id.slice(-2), driver: '司机', driverPhone: '13800000001', rev: 3, rows: [R(1)], alloc: [], wenxiBills: [], logs: [] }, x || {});
const old = new Date(Date.now() - 20 * 86400000);
function base(gate) {
  seed('open');
  setGate(gate === undefined ? ALLOFF : gate);
  S.customer_stock_jobs = [
    outJob('cs01', 'keeper_confirm', { exported: true, wenxiBills: [BILL], actualRows: [R(1)] }),
    outJob('cs02', 'completed', { ledgered: false, wenxiBills: [BILL], actualRows: [R(1)] }),                    // 历史半成品：已完成未入账
    (() => { const j = outJob('cs03', 'keeper_confirm', { exported: true, wenxiBills: [BILL], actualRows: [R(1)] }); delete j.rev; return j; })(),   // 老单没 rev
    outJob('cs04', 'exception', { prevState: 'keeper_confirm', exported: true, wenxiBills: [BILL], actualRows: [R(1)] }),
    outJob('cs05', 'wenxi_pending', { exported: true, noticeFileID: 'cloud://lab/n05b.xlsx', notices: [{ ver: 1, status: 'void', fileID: 'cloud://lab/n05a.xlsx' }, { ver: 2, status: 'active', fileID: 'cloud://lab/n05b.xlsx' }] }),
    outJob('cs06', 'keeper_confirm', { exported: true, wenxiBills: [BILL], actualRows: [R(1)], pauseAgreed: { by: '人k', at: old }, paused: { how: '电话', who: '司机', at: old } }),
    outJob('cs07', 'wenxi_pending', { exported: true, createdAt: old, submitTime: old })];
  S.customer_stock_ledger = [{ _id: 'l22', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: S22, pieces: 60, weight: 120, jobId: 'jin', batch: 'KC-RK0927-01-1' }];
  S.diff_cases = [{ _id: 'dcr', bizType: 'custstock', bizId: 'cs02', code: 'KH-CK-20260927-002', truck: '晋测B0002', spec: S22, kind: '状态与台账不一致', status: 'open', companyKey: A, customerOpenid: 'o-g', sources: {}, logs: [], rev: 1, createdAt: old, at: old }];
}
const job = id => S.customer_stock_jobs.find(j => j._id === id) || {};
// 放货痕迹：主状态、入账、实收、照片、台账行、客户存货申请
const KEY = j => JSON.stringify([j._id, j.status, j.ledgered === true, j.actualRows || null, (j.wenxiBills || []).length, j.batchAlloc || null, j.prevState || '']);
const flow = () => JSON.stringify([S.customer_stock_jobs.map(KEY), S.customer_stock_ledger, S.cust_stock_applies || []]);
const confirm = (id, k, x) => call('o-k', Object.assign({ action: 'confirmCustStock', reqId: RID('d438-' + k), id: id }, x || {}));

(async () => {
  console.log('\n【d438】U11 五把开关关着：出库全过程无放货旁路');

  // ── 一、定时入口
  console.log('\n一、定时入口');
  for (const [name, g] of [['五把字段全 false', ALLOFF], ['开关文档不在', 'absent']]) {
    base(g); const f0 = flow();
    H.as(''); const r = await H.api.main({ Type: 'Timer', now: Date.now(), nowMs: Date.now(), ledgerHold: true, auditSweep: true });
    ok(r && r.ok && flow() === f0, '★ 438-1 ' + name + '：每小时定时全跑（含台账核对、审计对账当场触发），客户存货单、台账、申请一处不动（' + say(r) + '）');
  }
  base(); S.switches.push({ _id: 'entry', paused: true, pause: { custStockOut: true } });
  H.as(''); let r = await H.api.main({ Type: 'Timer', now: Date.now(), nowMs: Date.now() });
  ok(r && r.ok && r.data && 'overdue' in r.data, '438-1b 入口全停（entry.paused）挡不住定时——定时在入口暂停之前（要停只能停触发器，见清单）（' + say(r) + '）');

  // ── 二、旧前端
  console.log('\n二、旧前端');
  base(); let f0 = flow();
  r = await confirm('cs01', 'old1', { _fv: undefined });
  ok(!r.ok && r.msg === OFF && r.manual === true && flow() === f0, '★ 438-2 旧前端放货确认（现场事实类，入口放行）：custOut 照挡、回人工出口、台账不动（' + say(r) + '）');
  base();
  r = await call('o-w', { _fv: undefined, action: 'uploadWenxiBill', reqId: RID('d438-oldup'), id: 'cs_cs07', bill: ['cloud://bill'], stamp: ['cloud://notice'], head: ['cloud://head'], tail: ['cloud://tail'], pieces: [{ spec: S22, pieces: 1 }] });
  ok(r.ok && job('cs07').status === 'keeper_confirm' && !job('cs07').ledgered && S.customer_stock_ledger.length === 1, '438-2b 旧前端闻喜库上传：照记事实、停在待库管确认、不入账（' + say(r) + '）');
  r = await confirm('cs07', 'old2', { _fv: undefined });
  ok(!r.ok && r.msg === OFF && job('cs07').status === 'keeper_confirm' && S.customer_stock_ledger.length === 1, '★ 438-2c 传完再点放货确认：拒（' + say(r) + '）');

  // ── 三、历史件
  console.log('\n三、历史件');
  base(); f0 = flow();
  r = await confirm('cs02', 'h1');
  ok(!r.ok && r.msg === OFF && r.manual === true && flow() === f0, '★ 438-3 已完成未入账的老单：放货确认拒、不补入账（' + say(r) + '）');
  base(); f0 = flow();
  r = await confirm('cs03', 'h2');
  ok(!r.ok && r.msg === OFF && flow() === f0, '★ 438-3b 老的待库管确认（没 rev）：拒（' + say(r) + '）');
  base();
  r = await call('o-k', { action: 'clearCustException', reqId: RID('d438-clr'), id: 'cs04', seenRev: 3, note: '核清了' });
  const back = r.ok && job('cs04').status === 'keeper_confirm';
  r = await confirm('cs04', 'h3');
  ok(back && !r.ok && r.msg === OFF && !job('cs04').ledgered && S.customer_stock_ledger.length === 1, '★ 438-3c 异常解除回到待库管确认（照办）→ 再点放货确认拒（解除 ' + back + '，' + say(r) + '）');
  base(); f0 = flow();
  r = await call('o-a', { action: 'repairCustLedger', reqId: RID('d438-rp'), diffId: 'dcr', reason: '补一笔' });
  ok(!r.ok && flow() === f0, '438-3d 已完成未入账走补账：拒、台账不动（' + say(r) + '）');

  // ── 四、旧文件
  console.log('\n四、旧文件');
  base(); f0 = flow();
  r = await call('o-w', { action: 'uploadWenxiBill', reqId: RID('d438-ov'), id: 'cs_cs05', noticeVer: 1, bill: ['cloud://bill'], stamp: ['cloud://notice'], head: ['cloud://head'], tail: ['cloud://tail'], pieces: [{ spec: S22, pieces: 1 }] });
  ok(r.ok && r.data && r.data.oldVersion === true && flow() === f0 && (job('cs05').oldSubmits || []).length === 1 && S.diff_cases.some(d => d.kind === '旧版通知单提交'),
    '★ 438-4 按作废的第 1 版通知单上传：照实留存、开差异，主状态和台账不动（' + say(r) + '）');
  base(); job('cs05').notices[1].status = 'voiding'; f0 = flow();
  r = await call('o-w', { action: 'uploadWenxiBill', reqId: RID('d438-st'), id: 'cs_cs05', bill: ['cloud://bill'], stamp: ['cloud://notice'], head: ['cloud://head'], tail: ['cloud://tail'], pieces: [{ spec: S22, pieces: 1 }] });
  ok(r.ok && r.data && r.data.oldVersion === true && flow() === f0 && !job('cs05').ledgered, '438-4b 当前版作废中（已停用、新版没来）时上传：记旧版提交、不改主状态、不入账（' + say(r) + '）');

  // ── 五、并发
  console.log('\n五、并发');
  base(); f0 = flow();
  const [c1, c2] = await Promise.all([confirm('cs01', 'cc1'), confirm('cs01', 'cc2')]);
  ok(!c1.ok && !c2.ok && c1.msg === OFF && c2.msg === OFF && flow() === f0, '★ 438-5 两人同时点放货确认：关着两个都拒（' + say(c1) + ' / ' + say(c2) + '）');

  // ── 六、在途
  console.log('\n六、在途');
  base({ multiCar: true, mergeNotice: true, repairLedger: true, custOut: true, retake: true }); f0 = flow();
  let rel; S.__hold = { col: 'switches', p: new Promise(res => { rel = res; }), skip: 0 };
  const pr = confirm('cs01', 'fly1');
  await new Promise(res => setTimeout(res, 5));
  setGate(ALLOFF); rel();
  r = await pr;
  ok(!r.ok && r.msg === OFF && flow() === f0, '★ 438-6 请求已进来、读开关之前关了：拒、零放货（' + say(r) + '）');
  base({ multiCar: true, mergeNotice: true, repairLedger: true, custOut: true, retake: true }); f0 = flow();
  let rel2; S.__hold = { col: 'customer_stock_ledger', p: new Promise(res => { rel2 = res; }), skip: 0 };
  const pr2 = confirm('cs01', 'fly2');
  await new Promise(res => setTimeout(res, 5));
  const held = S.__hold === null;
  setGate(ALLOFF); rel2();
  r = await pr2;
  ok(held && !r.ok && r.msg === OFF && r.manual === true && flow() === f0 && job('cs01').rev === 3 && job('cs01').confirming === undefined,
    '★ 438-6b 已过闸、卡在写台账之前才关：拒、回人工出口、零副作用（单、台账、申请不动，rev ' + job('cs01').rev + '、占单放回）（卡住 ' + held + '，' + say(r) + '）');
  r = await confirm('cs06', 'fly3');
  ok(!r.ok && r.msg === OFF && job('cs06').status === 'keeper_confirm', '★ 438-6c 关之后的下一笔：拒（' + say(r) + '）');

  // ── 七、其他云函数
  console.log('\n七、其他云函数');
  const CF = path.join(__dirname, '..', 'cloudfunctions');
  const CS = /customer_stock_jobs|customer_stock_ledger|cust_stock_applies|CUST_STOCK_JOBS|CUST_STOCK_LEDGER|CUST_APPLIES/;
  const WR = /\.(add|update|set|remove)\(/;
  const hits = {};
  fs.readdirSync(CF).filter(d => d !== 'api' && d !== '_to_delete' && fs.statSync(path.join(CF, d)).isDirectory()).forEach(d => {
    fs.readdirSync(path.join(CF, d)).filter(f => /\.js$/.test(f)).forEach(f => {
      const L = fs.readFileSync(path.join(CF, d, f), 'utf8').split('\n');
      L.forEach((l, i) => {
        if (/^\s*\/\//.test(l) || !WR.test(l)) return;
        // 同一句链式写：本行或往上 3 行里点了客户存货集合
        const ctx = L.slice(Math.max(0, i - 3), i + 1).join('\n');
        if (CS.test(ctx)) (hits[d] = hits[d] || []).push(f + ':' + (i + 1));
      });
    });
  });
  const others = Object.keys(hits).filter(d => d !== 'export');
  ok(!others.length, '★ 438-7 ai / settle / dailyExportMail / migrate* 不写客户存货三个集合（写的：' + others.map(d => d + ' ' + hits[d].join('、')).join('；') + '）');
  const ex = hits.export || [];
  const exSrc = fs.readFileSync(path.join(CF, 'export', 'index.js'), 'utf8').split('\n');
  const exOk = ex.every(h => { const n = Number(h.split(':')[1]); return /seenRev|rev:/.test(exSrc.slice(n - 12, n + 1).join('\n')); });
  ok(ex.length > 0 && ex.length <= 2 && exOk, '438-7b export 只在通知单版本那 ' + ex.length + ' 处写、都带版本条件（' + ex.join('、') + '）');
  const sources = fs.readdirSync(CF).filter(d => /^(ai|settle|dailyExportMail|migrate)/.test(d));
  const tm = sources.filter(d => { try { return (JSON.parse(fs.readFileSync(path.join(CF, d, 'config.json'), 'utf8')).triggers || []).length > 0; } catch (e) { return false; } });
  // 2026-10-03 加 aitrade：甲⑤ a63a291 起 aitrade 的定时触发器（aiTradeTick）登记进 shared/timer_source.js，来源鉴别由 d520 管；清单仍是封闭的
  ok(tm.sort().join(',') === 'ai,aitrade,dailyExportMail', '438-7c 其他云函数里带定时触发器的只有 ai、aitrade、dailyExportMail（' + tm.join('、') + '）');

  ok.end('d438');
})().catch(e => { console.error(e); process.exit(1); });
