// 2026-09-27 U2（第十一轮落实单；Codex E7）：三份只读扫描脚本（t5_outscan / halfdone_check / cust_ledger_check）同一口径——
//  必要集合开扫前、扫完后各数一次条数：没建的判「不具备完整扫描条件」，前后条数不一致判「扫描期间有变动，需停写后重跑」；
//  每个集合记首次、末次读取时刻和读出条数（水位）；报告四栏：读取完成／无差异／差异已处置／已通知现场；
//  退出码：0 读取完成且无差异；1 缺凭据、参数错（CLI 自己出）；2 读失败、集合缺失、中途失败、扫描期间有变动；3 读取完成、有差异待处置。
//  「不适用」脚本不判：集合没建只留人工签认栏。只读：本文件不许出现写库调用。
const errText = err => String((err && (err.errMsg || err.message)) || err);
const missingCol = err => Number(err && (err.errCode !== undefined ? err.errCode : err.code)) === -502005 || /-502005|collection not exist|DATABASE_COLLECTION_NOT_EXIST/i.test(errText(err));
const bj = t => new Date(t + 8 * 3600000).toISOString().replace('T', ' ').slice(0, 19);
const csv = v => { const s = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const row = a => a.map(csv).join(',') + '\n';

const WRITES = ['add', 'update', 'set', 'remove', 'batch', 'runTransaction', 'startTransaction'];
// 包一层只读记账：每次 get 记集合、时刻、条数
function track(db) {
  const water = {};
  const note = (name, n) => { const w = water[name] || (water[name] = { first: Date.now(), last: 0, rows: 0, reads: 0 }); w.last = Date.now(); w.rows += n; w.reads++; };
  const wrap = (name, q) => new Proxy(q, { get(t, k) {
    if (WRITES.indexOf(k) >= 0) return () => { throw new Error('只读扫描：不许写库（' + name + '.' + String(k) + '）'); };   // 2026-09-27 U2 隔离审查加固：写方法运行时就抛，不只靠源码里没写
    const v = t[k];
    if (typeof v !== 'function') return v;
    if (k === 'get') return async function () { const r = await v.apply(t, arguments); const d = r && r.data; note(name, Array.isArray(d) ? d.length : d ? 1 : 0); return r; };
    return function () { const r = v.apply(t, arguments); return r && typeof r === 'object' && typeof r.get === 'function' ? wrap(name, r) : r; };
  } });
  return { db: { collection: n => wrap(n, db.collection(n)), command: db.command }, water };
}
// 数必要集合条数：没建记 'missing'，读错记 { err }
async function counts(db, names) {
  const o = {};
  Object.defineProperty(o, 'at', { value: Date.now() });   // 数条数也是一次读：没翻页读过的集合，首次 / 末次读取按开扫前 / 扫完后数条数的时刻
  for (const n of names) {
    try { const c = await db.collection(n).count(); o[n] = Number(c && c.total); if (isNaN(o[n])) o[n] = { err: '条数读不出' }; }
    catch (err) { o[n] = missingCol(err) ? 'missing' : { err: errText(err) }; }
  }
  return o;
}
// 出结论：need 必要集合；pre / post 开扫前、扫完后条数；missing 扫描中遇到没建的集合；errTotal 没读出来条数；hits 差异件数
function verdict(o) {
  const need = o.need, pre = o.pre, post = o.post;
  const missing = [...new Set((o.missing || []).concat(need.filter(n => pre[n] === 'missing' || post[n] === 'missing')))];
  const cntErr = need.filter(n => (pre[n] && pre[n].err) || (post[n] && post[n].err));
  const changed = need.filter(n => typeof pre[n] === 'number' && typeof post[n] === 'number' && pre[n] !== post[n]);
  const readDone = !missing.length && !o.errTotal && !cntErr.length && !changed.length && !o.unstable;   // 2026-09-27 U14（第十一轮落实单；Codex X20）：unstable 两遍读数不一致、总表中途变了，同样作废
  const exit = readDone ? (o.hits ? 3 : 0) : 2;
  const why = [];
  if (missing.length) why.push('不具备完整扫描条件（集合不存在：' + missing.join('、') + '）');
  if (o.errTotal) why.push('没读出来 ' + o.errTotal + ' 条');
  if (cntErr.length) why.push('条数读不出：' + cntErr.join('、'));
  if (changed.length) why.push('扫描期间有变动，需停写后重跑（' + changed.map(n => n + ' ' + pre[n] + '→' + post[n]).join('、') + '）');
  if (o.unstable) why.push(String(o.unstable));
  const cn = v => typeof v === 'number' ? v : v === 'missing' ? '集合不存在' : v ? '读不出' : '';
  // 2026-09-27 U2 隔离审查加固：演练替身生效时报告最前面、结论前都标出来，残留环境变量跑出的报告不会被当成线上结论
  const drill = process.env.SCAN_TEST_SDK ? '【演练模式：SCAN_TEST_SDK 替身库，非线上数据，不能交审核】' : '';
  let t = (drill ? '\n' + drill + '\n' : '') + '\n扫描时刻（北京）\n' + row(['扫描开始', bj(o.start)]) + row(['扫描结束', bj(o.end)]);
  t += '\n各集合水位\n' + row(['集合', '首次读取', '末次读取', '读出条数', '开扫前总数', '扫完后总数']);
  const names = [...new Set(need.concat(Object.keys(o.water || {})))];
  names.forEach(n => { const w = (o.water || {})[n], f = w ? w.first : pre.at, l = post.at || (w && w.last); t += row([n, f ? bj(f) : '', l ? bj(l) : '', w ? w.rows : 0, cn(pre[n]), cn(post[n])]); });
  t += '\n四栏\n' + row(['读取完成', readDone ? '是' : '否：' + why.join('；')]) + row(['无差异', !readDone ? '未知' : o.hits ? '否（' + o.hits + ' 件）' : '是'])
    + row(['差异已处置', readDone && !o.hits ? '—' : '待填']) + row(['已通知现场', readDone && !o.hits ? '—' : '待填']);
  missing.forEach(n => { t += row(['不适用签认（环境已核对、业务从未启用）', n, '签认人：', '日期：']); });
  const label = (exit === 0 ? '过' : exit === 3 ? '有差异待处置' : '作废重跑') + (drill ? ' ' + drill : '');
  return { exit, readDone, missing, changed, cntErr, why, text: t, label };
}
module.exports = { errText, missingCol, bj, track, counts, verdict };
