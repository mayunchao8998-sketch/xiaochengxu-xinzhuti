// 57b 设计原型（参考，不是落地代码）：只在设计临时目录包 api.main 跑 d328，证明断言写得对、规格能落地（原型上 52 条全过）。
// 用法：临时 lab 里 sed 在 d328 的 load 那行后加 require('./_proto57b')(api, S, stub, require('../cloudfunctions/api/custstock.js'))；代码落地后删掉这份，不许进 cloudfunctions/。
// 57b 原型（只在设计临时目录用，验证 d328 断言写得对、规格能落地；不进仓库）
// 包 api.main：fixCustLedger / checkCustLedger 新动作；qDiffCase 加 lineCheck / fixPlan / canFix / canRepair / fixRows / lineErr；
// reviewDiff 退回时冲回订正；custStockLedger 客户流水把 ledgerFix 标「订正」
const crypto = require('crypto');
module.exports = function (api, S, stub, CUST) {
  const db = stub.database();
  const _ = db.command;
  const NOPE = '无权限或不存在', BUSY = '暂时办不了，请稍后再试';
  const ADJ = ['zoneFix', 'diffCase', 'diffCaseRev', 'batchFix'];
  const CHANGED = ['现场与申请不一致', '证据未补齐件数不同', '旧版提交'];
  const r3 = x => Number(Number(x || 0).toFixed(3));
  const fail = m => ({ ok: false, msg: m }), done = d => ({ ok: true, data: d });
  const isAbsent = e => e && (Number(e.errCode) === -1 || /does not exist/.test(String(e.message)));
  async function getDoc(col, id) { try { return (await db.collection(col).doc(String(id)).get()).data; } catch (e) { if (isAbsent(e)) return null; throw e; } }
  const lineKey = (dir, spec, batch, slot) => 'L' + crypto.createHash('sha1').update([dir, spec, batch || '', slot || ''].join('|')).digest('hex').slice(0, 16);
  const meOf = () => (S.users || []).find(u => u._openid === S.__openid) || null;

  // 纯函数：逐行核 + 订正方案（57 §2 状态表 + 57b §2–§4）
  function plan(j, rows, ownerRows, otherDiffs) {
    const dir = j.direction, sg = x => x.direction === dir ? 1 : -1;
    const want = {}; CUST.cleanRows(j.actualRows).forEach(x => { want[x.spec] = { p: x.pieces, w: x.weight }; });
    const mine = rows.filter(x => x.jobId === j._id && ADJ.indexOf(x.kind) < 0 && (x.direction === 'in' || x.direction === 'out'));
    const revved = {}; mine.filter(x => x.kind === 'ledgerFixRev').forEach(x => { revved[String(x._id).replace(/_rev$/, '')] = 1; });
    const liveFix = mine.filter(x => x.kind === 'ledgerFix' && !revved[x._id]);
    const neutral = {}; liveFix.forEach(x => { if (x.fixOf) neutral[x.fixOf] = 1; });
    const net = {}; mine.forEach(x => { const c = net[x.spec] || (net[x.spec] = { p: 0, w: 0, confirm: 0 }); c.p += sg(x) * (Number(x.pieces) || 0); c.w = r3(c.w + sg(x) * Number(x.weight || 0)); if (!x.kind) c.confirm++; });
    const ops = [], manual = [], anomSpec = {};
    // 冲销配对
    const repairs = {}; mine.filter(x => x.kind === 'repair').forEach(x => { repairs[x._id] = x; });
    const byT = {}; mine.filter(x => x.kind === 'repairRev').forEach(x => { const t = x.revOf || String(x._id).replace(/_rev$/, ''); (byT[t] = byT[t] || []).push(x); });
    Object.keys(byT).forEach(t => {
      const list = byT[t], rp = repairs[t];
      const std = rp ? (list.find(x => x._id === t + '_rev') || list[0]) : null;
      list.forEach(rv => {
        if (neutral[rv._id]) return;
        if (!rp || rv !== std) { anomSpec[rv.spec] = 1; ops.push({ spec: rv.spec, op: '反冲', fixOf: rv._id, fixKey: 'fix_' + rv._id, direction: rv.direction === 'in' ? 'out' : 'in', pieces: Number(rv.pieces) || 0, weight: r3(rv.weight) }); return; }
        const dp = (Number(rp.pieces) || 0) - (Number(rv.pieces) || 0), dw = r3(Number(rp.weight) - Number(rv.weight));
        if (!dp && Math.abs(dw) < 0.0005) return;
        anomSpec[rv.spec] = 1;
        if ((dp >= 0 && dw >= 0) || (dp <= 0 && dw <= 0)) { const more = dp >= 0 && dw >= 0; ops.push({ spec: rv.spec, op: '补差', fixOf: rv._id, fixKey: 'fix_' + rv._id, direction: more ? rv.direction : (rv.direction === 'in' ? 'out' : 'in'), pieces: Math.abs(dp), weight: Math.abs(dw) }); }
        else manual.push({ spec: rv.spec, why: '冲回与补账件吨一多一少' });
      });
    });
    const specs = Object.keys(Object.assign({}, want, net));
    const lines = [], sim = {};
    specs.forEach(sp => {
      const w = want[sp] || { p: 0, w: 0 }, n = net[sp] || { p: 0, w: 0, confirm: 0 };
      const st = anomSpec[sp] ? '冲销不配对' : (n.p === w.p && Math.abs(n.w - w.w) < 0.0005 ? '齐' : ((n.p > w.p || n.w > w.w + 0.0005) ? '多' : '少'));
      lines.push({ spec: sp, batch: '', slot: '', want: { pieces: w.p, weight: w.w }, have: { pieces: n.p, weight: n.w }, state: st });
      // 模拟应用反冲 / 补差
      let sp2 = { p: n.p, w: n.w };
      ops.filter(o => o.spec === sp).forEach(o => { const s = o.direction === dir ? 1 : -1; sp2.p += s * o.pieces; sp2.w = r3(sp2.w + s * o.weight); });
      const ep = sp2.p - w.p, ew = r3(sp2.w - w.w);
      if (ep === 0 && Math.abs(ew) < 0.0005) sim[sp] = '齐';
      else if (ep >= 0 && ew >= 0) { ops.push({ spec: sp, op: '冲减', fixKey: 'fix_' + j._id + '_' + lineKey(dir, sp) + '_cut', direction: dir === 'in' ? 'out' : 'in', pieces: ep, weight: ew, batch: j.code, zone: j.zone || '' }); sim[sp] = '齐'; }
      else if (ep <= 0 && ew <= 0) { if (sp2.p === 0 && Math.abs(sp2.w) < 0.0005 && !n.confirm) sim[sp] = '缺'; else manual.push({ spec: sp, why: '少且已有原确认流水' }); }
      else manual.push({ spec: sp, why: '件吨一多一少' });
    });
    const touched = lines.filter(l => l.state !== '齐').map(l => l.spec);
    if (touched.length && (otherDiffs || []).some(d => CHANGED.indexOf(d.kind) >= 0)) touched.forEach(sp => { if (!manual.some(m => m.spec === sp)) manual.push({ spec: sp, why: '原单确认后改过' }); });
    // 冲减后客户账面成负
    const book = {}; (ownerRows || []).forEach(x => { if (!x.spec || (x.direction !== 'in' && x.direction !== 'out')) return; book[x.spec] = r3((book[x.spec] || 0) + (x.direction === 'out' ? -1 : 1) * Number(x.weight || 0)); });
    ops.forEach(o => { book[o.spec] = r3((book[o.spec] || 0) + (o.direction === 'out' ? -1 : 1) * o.weight); });
    Object.keys(book).forEach(sp => { if (book[sp] < -0.0005 && ops.some(o => o.spec === sp) && !manual.some(m => m.spec === sp)) manual.push({ spec: sp, why: '冲减后客户账面成负' }); });
    const needRepair = Object.keys(sim).filter(k => sim[k] === '缺').length;
    return { lines, ops: manual.length ? [] : ops, allOps: ops, manual, needRepair, allOk: lines.every(l => l.state === '齐') };
  }
  async function readAll(j) {
    const rows = (await db.collection('customer_stock_ledger').where({ jobId: j._id }).get()).data || [];
    const owner = (await db.collection('customer_stock_ledger').where({ customerOpenid: j.customerOpenid }).get()).data || [];
    const diffs = (await db.collection('diff_cases').where({ bizId: j._id }).get()).data || [];
    return plan(j, rows, owner, diffs);
  }
  const fixIdOf = (key, rows) => key + '#' + rows.filter(x => x.kind === 'ledgerFixRev' && x.fixKey === key).length;
  async function fixRevert(d, me) {
    const rows = (await db.collection('customer_stock_ledger').where({ jobId: d.bizId }).get()).data || [];
    for (const x of rows.filter(x => x.kind === 'ledgerFix' && x.diffId === d._id)) {
      try { await db.collection('customer_stock_ledger').add({ data: Object.assign({}, x, { _id: x._id + '_rev', kind: 'ledgerFixRev', direction: x.direction === 'in' ? 'out' : 'in', reason: '订正被退回，冲回' }) }); }
      catch (e) { if (Number(e.errCode) !== -502001) throw e; }
    }
    await db.collection('customer_stock_jobs').where({ _id: d.bizId }).update({ data: { ledgered: d.fixLedgeredBefore === true } });
    await db.collection('diff_cases').where({ _id: d._id }).update({ data: { fixRevertPending: false, fixRows: [] } });
  }
  async function actFix(me, e) {
    if (!me || me.status !== 'active' || me.role !== 'admin') return fail(NOPE);
    const reason = String(e.reason || '').trim();
    if (reason.length < 2) return fail('写一句依据');
    let d, j, p;
    try { d = await getDoc('diff_cases', e.diffId); } catch (x) { return fail(BUSY); }
    if (!d || d.kind !== '状态与台账不一致') return fail(NOPE);
    try { j = await getDoc('customer_stock_jobs', d.bizId); } catch (x) { return fail(BUSY); }
    if (!j) return fail(NOPE);
    try { p = await readAll(j); } catch (x) { return fail(BUSY); }
    if (p.allOk) { if (d.status !== 'open') return done({ again: true }); }
    else {
      if (d.status !== 'open') return fail(d.status === 'closed' ? '这件已关闭' : '已处置，等复核');
      if (p.manual.length) return fail('这件要人工核实，不能订正');
      if (!p.ops.length) return fail('这件走补账');
    }
    const rows0 = S.customer_stock_ledger;   // 只用来数 _id 后缀（原型；落地时用上面读到的 rows）
    let n = 0; const wrote = [];
    for (const o of p.ops) {
      const id = fixIdOf(o.fixKey, (await db.collection('customer_stock_ledger').where({ jobId: j._id }).get()).data || []);
      try {
        await db.collection('customer_stock_ledger').add({ data: { _id: id, kind: 'ledgerFix', fixKey: o.fixKey, fixType: o.op, fixOf: o.fixOf || '', diffId: d._id, diffCode: d.code,
          customerOpenid: j.customerOpenid, companyKey: j.companyKey, company: j.company, jobId: j._id, code: j.code, ownerType: 'customer', ownerKey: j.customerOpenid, warehouse: '闻喜库',
          direction: o.direction, spec: o.spec, pieces: o.pieces, weight: o.weight, batch: o.batch || j.code, zone: o.zone || j.zone || '', reason, fixBy: me.name } });
        n++; wrote.push(id);
      } catch (x) { if (Number(x.errCode) !== -502001) { /* 记下，照常重读 */ } }
    }
    let q; try { q = await readAll(j); } catch (x) { return fail('订正没写全，请再点一次'); }
    if (q.allOps.length || q.manual.length) return fail('订正没写全，请再点一次');
    const fixRows = S.customer_stock_ledger.filter(x => x.kind === 'ledgerFix' && x.diffId === d._id).map(x => ({ spec: x.spec, op: x.fixType, pieces: x.pieces, weight: x.weight, direction: x.direction }));
    if (q.needRepair) {
      await db.collection('diff_cases').where({ _id: d._id }).update({ data: { fixRows, fixLedgeredBefore: j.ledgered === true } });
      if (n) S.oplogs.push({ act: '台账订正', note: d.code });
      return done({ rows: n, needRepair: q.needRepair });
    }
    await db.collection('customer_stock_jobs').where({ _id: j._id, ledgered: _.neq(true) }).update({ data: { ledgered: true } });
    const u = await db.collection('diff_cases').where({ _id: d._id, status: 'open' }).update({ data: { status: 'review', result: '订正', resultNote: reason, resolvedBy: me.name, resolvedByOpenid: me._openid, fixRows, fixLedgeredBefore: j.ledgered === true } });
    if (!u.stats.updated) return done({ again: true });
    S.oplogs.push({ act: '台账订正', note: d.code });
    return done({ rows: n });
  }
  async function actCheck(me, e) {
    if (!me || me.role !== 'admin') return fail(NOPE);
    let j; try { j = await getDoc('customer_stock_jobs', e.id); } catch (x) { return fail(BUSY); }
    if (!j || j.status !== 'completed') return fail(NOPE);
    let p; try { p = await readAll(j); } catch (x) { return fail(BUSY); }
    if (p.allOk) return done({ same: true });
    const id = 'cy_' + crypto.createHash('sha256').update([j._id, '', '', '状态与台账不一致'].join('|')).digest('hex').slice(0, 24);
    try { await db.collection('diff_cases').add({ data: { _id: id, bizType: 'custstock', bizId: j._id, bizCode: j.code, kind: '状态与台账不一致', spec: '', code: 'CY-' + id.slice(3, 11).toUpperCase(), status: 'open', events: [], rev: 1, handler: '', handlerOpenid: '', companyKey: j.companyKey, customerOpenid: j.customerOpenid } }); }
    catch (x) { if (Number(x.errCode) !== -502001) throw x; return done({ id, again: true }); }
    return done({ id });
  }
  const orig = api.main;
  api.main = async function (ev) {
    const me = meOf();
    if (ev.action === 'fixCustLedger') return actFix(me, ev);
    if (ev.action === 'checkCustLedger') return actCheck(me, ev);
    const pre = ev.action === 'reviewDiff' ? S.diff_cases.find(d => d._id === ev.id) : null;
    const preSnap = pre ? JSON.parse(JSON.stringify(pre)) : null;
    const r = await orig.apply(this, arguments);
    if (ev.action === 'reviewDiff' && r.ok && ev.pass !== true && preSnap && (preSnap.fixRows || []).length) await fixRevert(preSnap, me);
    if (ev.action === 'qDiffCase' && r.ok && r.data && r.data.kind === '状态与台账不一致' && me && me.role !== 'guest') {
      const j = S.customer_stock_jobs.find(x => x._id === r.data.bizId);
      try {
        const p = await readAll(j);
        r.data.lineCheck = p.lines;
        if (me.role === 'admin') {
          r.data.fixPlan = { lines: p.manual.length ? [] : p.allOps.map(o => ({ spec: o.spec, op: o.op, pieces: o.pieces, weight: o.weight, fixOf: o.fixOf })), manual: p.manual };
          r.data.canFix = r.data.status === 'open' && !p.manual.length && p.ops.length > 0;
          r.data.canRepair = r.data.status === 'open' && !p.manual.length && !p.ops.length && p.needRepair > 0;
        }
      } catch (x) { delete r.data.lineCheck; r.data.lineErr = true; }
    }
    if (ev.action === 'custStockLedger' && r.ok && me && me.role === 'guest') {
      const fx = S.customer_stock_ledger.filter(x => x.kind === 'ledgerFix' || x.kind === 'ledgerFixRev');
      r.data.forEach(o => { if (fx.some(x => x.code === o.code && x.spec === o.spec && Math.abs(Number(x.weight) - Math.abs(o.weight)) < 0.0005 && (x.direction === 'out') === (o.dir === '出'))) o.dir = '订正'; });
    }
    return r;
  };
};
