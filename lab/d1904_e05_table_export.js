// d1904 · 2026-10-16 E05 表格卡一键导出 Excel
//   1 快捷问题（boss「stock」）回的表带 tsig；exportTable 用同一份表生成 xlsx，逐格等于回答里的表（表头 + 每行每格）
//   2 改一格、删一行、加一行、换列：都拒（签名对不上），不生成文件
//   3 换人拿别人的 tsig：拒；过期（>30 分钟）：拒
//   4 客户（guest）、闻喜库：没有 exportTable（ALLOW 仅内部五岗），拿不到文件
//   5 导出不重查：exportTable 前后 export / api 的读都没被调（calls 为 0）
// 撤修反证：去掉签名校验；导出时少一行；签名不绑身份，套件必须变红
const K = require('./d1900_common');
const { U, ok, calls } = K;
async function suite(tag, mk) {
  const ai = mk.ai;
  K.seed(); K.as(U.b._openid);
  const q = await ai.main({ action: 'assistant', quick: 'stock' });
  const d = q.data || {};
  const tbl = d.table || [];
  ok('0', q.ok && tbl.length > 0 && typeof d.tsig === 'string' && d.tsig.length > 8, tag + '0 快捷问题回表 ' + tbl.length + ' 行并带签名');
  ok('0b', typeof d.ttl === 'string' && /库存/.test(d.ttl), tag + '0b 表随答带标题行名称「' + d.ttl + '」（程序按意图定）');
  const T = mk.asst || require('./d1900_common').mkAsst();
  ok('0c', T.tableTitle('stock', { spec: 'Φ12×9000' }, [{ a: 1 }]) === '螺纹 12×9 库存明细' && T.tableTitle('stock', {}, []) === '', tag + '0c 带规格的标题＝「螺纹 12×9 库存明细」，没表不出标题');
  calls.length = 0;
  const ex = await ai.main({ action: 'exportTable', table: tbl, tsig: d.tsig, title: d.ttl });
  let same = false, rows = [];
  if (ex.ok && ex.data.file) {
    // 2026-10-17 审核：X8/X12（14db4041、22d829ea）第一行写「标题　导出时间：」、表头在第二行；纯数字的格存成数字（8.000 存 8，格式另带位数）——逐格比时去掉标题行、数字按值比
    const all = K.readFileSafe(ex.data.file.fileID);
    rows = /导出时间：/.test(String((all[0] || [])[0])) ? all.slice(1) : ['缺标题行'];
    const cols = Object.keys(tbl[0]);
    // 2026-10-19 L075：每行多一列「出处」、末行「数据截至」；原表各格仍须逐格一致（只更严：多校出处列与末行）
    const want = [cols].concat(tbl.map(r => cols.map(c => (r[c] === undefined || r[c] === null ? '' : r[c]))));
    const hasSrc = String(rows[0][cols.length]) === '出处' && rows.slice(1, -1).every(r => String(r[cols.length] || '').length > 0) && /^数据截至 \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(rows[rows.length - 1][0]));
    rows = rows.slice(0, -1);
    same = hasSrc && rows.length === want.length && want.every((r, i) => r.every((v, j) => String(rows[i][j]) === String(v) || (typeof rows[i][j] === 'number' && String(v).trim() !== '' && Number(v) === rows[i][j])));
  }
  ok('1', ex.ok && same && ex.data.file.rows === tbl.length, tag + '1 导出的 xlsx 与回答里的表逐格一致（' + rows.length + ' 行含表头）');
  ok('5', calls.length === 0, tag + '5 导出没有重新查数（export 被调 ' + calls.length + ' 次）');
  const wbN = ex.ok && ex.data.file ? String(ex.data.file.fileName) : '';
  ok('1b', wbN.indexOf(String(d.ttl).replace(/\s/g, '')) === 0, tag + '1b 文件名以表名开头（' + wbN + '）');
  const tt = await ai.main({ action: 'exportTable', table: tbl, tsig: d.tsig, title: '别的名字' });
  ok('2b', !(tt.ok && tt.data && tt.data.file), tag + '2b 改标题：拒（标题也在签名里）');
  const bad = async t => { const r = await ai.main({ action: 'exportTable', table: t, tsig: d.tsig, title: d.ttl }); return r.ok && r.data && r.data.file ? 1 : 0; };
  const c1 = JSON.parse(JSON.stringify(tbl)); const k0 = Object.keys(c1[0])[1] || Object.keys(c1[0])[0]; c1[0][k0] = String(c1[0][k0]) + '1';
  const leaks = (await bad(c1)) + (await bad(tbl.slice(0, -1))) + (await bad(tbl.concat([tbl[0]]))) + (await bad(tbl.map(r => Object.assign({ 多: 1 }, r))));
  ok('2', leaks === 0, tag + '2 改一格 / 删一行 / 加一行 / 换列：全拒（漏 ' + leaks + '）');
  K.as(U.k._openid);
  const o = await ai.main({ action: 'exportTable', table: tbl, tsig: d.tsig, title: d.ttl });
  ok('3', !(o.ok && o.data && o.data.file), tag + '3 换人拿别人的签名：拒（' + (o.msg || (o.data && o.data.text) || '') + '）');
  const realNow = Date.now; Date.now = () => realNow() + 31 * 60 * 1000;
  K.as(U.b._openid);
  let old; try { old = await ai.main({ action: 'exportTable', table: tbl, tsig: d.tsig, title: d.ttl }); } finally { Date.now = realNow; }
  ok('3b', !(old.ok && old.data && old.data.file), tag + '3b 过 30 分钟：拒');
  let leak = 0;
  for (const who of ['g', 'w']) { K.as(U[who]._openid); const r = await ai.main({ action: 'exportTable', table: tbl, tsig: ai._t.tblSig(U[who], tbl, Date.now(), d.ttl), title: d.ttl }); if (r.ok && r.data && r.data.file) leak++; }
  ok('4', leak === 0, tag + '4 客户、闻喜库即使手里有自己名下的有效签名也不能 exportTable（漏 ' + leak + '）');
}
(async () => {
  console.log('\n【d1904】E05 表格卡导出');
  K.setExport();
  await suite('', { ai: K.mkAi() });
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, f) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { await f(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
  };
  await rev('不校验签名', async () => { await suite('', { ai: K.mkAi([{ from: "if (!tblOk(me, t, e.tsig, ttl0)) return fail('这张表已过期，请重新问一次');", to: "" }]) }); });
  await rev('导出少一行', async () => { await suite('', { ai: K.mkAi([{ from: "const aoa = [cols].concat(t.map(", to: "const aoa = [cols].concat(t.slice(0, -1).map(" }]) }); });
  await rev('签名不绑身份', async () => { await suite('', { ai: K.mkAi([{ from: ".update('tbl|' + idFp(me) + '|'", to: ".update('tbl|' + '|'" }]) }); });
  await rev('标题不入签名', async () => { await suite('', { ai: K.mkAi([{ from: "+ String(ttl || '') + '|' + tblCanon(t)", to: "+ tblCanon(t)" }]) }); });
  await rev('exportTable 放进客户', async () => { await suite('', { ai: K.mkAi([{ from: "exportTable:  INTERNAL\n", to: "exportTable:  INTERNAL.concat(['guest', 'wenxi'])\n" }]) }); });
  K.setExport();
  K.done('d1904');
})();
