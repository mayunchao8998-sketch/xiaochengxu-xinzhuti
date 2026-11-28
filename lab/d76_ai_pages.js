// 演练七十六 · 2026-09-17：导入 / 建龙库存 / 销项发票 / 查库存 四页接 AI 校对
// 规矩：AI 关着或失败 → 页面行为与原来一模一样；有分歧 → 弹核对层；采纳才改；最终保存后记一笔三方比对。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./load');
const AIDIR = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const aiT = require(path.join(AIDIR, 'index.js'))._t;
const doc = require(path.join(AIDIR, 'doc.js'));
const { mkPage } = require('./mpload');
// 真比对：页面发出去的规则结果 + 模拟的 AI 原始输出 → 云函数同一套 normalize/legacyToNew/diffFields
let AI_RAW = null, lastRule = null;
const realDiffs = kind => aiT.diffFields(aiT.legacyToNew(kind, lastRule), doc.normalize(kind, AI_RAW), kind);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
W.cloud.uploadFile = async () => ({ fileID: 'cloud://f/' + Math.random().toString(36).slice(2) });
W.chooseMedia = o => o.success({ tempFiles: [{ tempFilePath: '/tmp/a.png' }] });
W.chooseMessageFile = o => o.success({ tempFiles: [{ path: '/tmp/a.xlsx', name: '清单.xlsx' }] });
W.showModal = o => o && o.success && o.success({ confirm: false });

// ai 云函数桩：mode = off / fail / diff / same
let mode = 'off', aiLog = [], settle = {};
function stubCloud(diffs) {
  W.cloud.callFunction = async ({ name, data }) => {
    if (name === 'settle') return { result: settle[data.action] ? settle[data.action](data) : { ok: false, msg: '没桩' } };
    if (name !== 'ai') return { result: {} };
    aiLog.push(data.action);
    if (mode === 'fail') throw new Error('云函数不存在');
    if (data.action === 'aiConfig') return { result: { ok: true, data: { on: mode !== 'off' } } };
    if (mode === 'off') return { result: { ok: false } };
    if (data.action === 'docShadow') lastRule = data.rule;
    if (data.action === 'qDoc' && mode === 'real') return { result: { ok: true, data: { status: 'done', diffs: realDiffs(data.kind), low: [] } } };
    if (data.action === 'docShadow') return { result: { ok: true, data: { queued: true } } };
    if (data.action === 'qDoc') return { result: { ok: true, data: { status: 'done', diffs: mode === 'diff' ? diffs : [], low: [] } } };
    if (data.action === 'docConfirm') { aiLog.push('confirm:' + JSON.stringify(data)); return { result: { ok: true } }; }
    if (data.action === 'sheetKind') return { result: { ok: true, data: { kind: 'plan', kindName: '提货计划表' } } };
    if (data.action === 'specNorm') return { result: { ok: true, data: { items: [{ spec: 'Φ14×12000' }, { spec: 'Φ14×12000' }, { spec: null }] } } };
    return { result: { ok: false } };
  };
}
const fresh = () => { aiLog = []; require('fs'); };
function resetAiCache(pg) { /* utils/ai.js 每次 mkPage 重新加载，缓存天然清零 */ }

(async () => {
  console.log('\n【d76】四页 AI 校对');
  // ---------- 导入：报价图片 ----------
  settle = {
    ocrPrice: () => ({ ok: true, sheetDate: '2026-09-17', stat: {}, rows: [
      { diameter: 16, category: '螺纹钢', label: 'Φ16', mill: 3300, candidates: [] },
      { diameter: 18, category: '螺纹钢', label: 'Φ18', mill: 3280, candidates: [] }] }),
    sniff: () => ({ ok: false, msg: '这张表我认不出来。' })
  };
  let saved = null;
  const call = async (a, d) => { if (a === 'savePrices') { saved = d; return { count: d.list.length, date: d.date, dates: [d.date] }; } return {}; };
  for (const m of ['off', 'fail']) {
    mode = m; aiLog = []; stubCloud([]);
    const pg = mkPage('pages/import/index.js', { call });
    pg.data.spread = 103;
    pg.upload({ path: '/tmp/p.png', name: '价.png' }, '价.png');
    await sleep(2600);
    ok(pg.data.step === 'ocrConfirm' && pg.data.priceRows.length === 2 && !pg.data.cfShow, '导入（AI ' + m + '）：识别结果照常出来，不弹核对层');
    saved = null; pg.confirmOcr(); await sleep(50);
    ok(saved && saved.list[0].mill === 3300 && pg.data.step === 'done', '导入（AI ' + m + '）：照常保存');
    ok(!aiLog.some(x => /^confirm:/.test(x)), '导入（AI ' + m + '）：不记三方比对');
  }
  mode = 'diff'; aiLog = [];
  stubCloud([{ field: 'rows.1.mill', rule: 3280, ai: 3290 }, { field: 'sheetDate', rule: '2026-09-17', ai: '2026-09-16' }]);
  let pg = mkPage('pages/import/index.js', { call });
  pg.data.spread = 103;
  pg.upload({ path: '/tmp/p.png' }, '价.png');
  await sleep(2600);
  ok(pg.data.cfShow === true && pg.data.cfFields.length === 3 && pg.data.cfFields[2].key === 'rows.1.mill', '导入（有分歧）：弹核对层，列出日期 + 2 档挂牌价');
  ok(pg.data.priceRows[1].mill === 3280, '导入：没点采纳前数值不变');
  pg.onCfConfirm({ detail: { values: { sheetDate: '2026-09-17', 'rows.0.mill': '3300', 'rows.1.mill': '3290' }, adopted: ['rows.1.mill'] } });
  ok(pg.data.priceRows[1].mill === 3290 && pg.data.priceRows[1].price === 3187 && pg.data.priceDate === '2026-09-17', '导入：只采纳了 Φ18 → Φ18 变 3290、指导价跟着变 3187，日期没采纳不变');
  saved = null; pg.confirmOcr(); await sleep(100);
  const cf = aiLog.find(x => /^confirm:/.test(x));
  ok(saved && saved.list[1].mill === 3290, '导入：保存走原有 savePrices，带采纳后的值');
  ok(cf && /"kind":"price"/.test(cf) && /"adopted":\["rows.1.mill"\]/.test(cf) && /3290/.test(cf), '导入：保存后记一笔三方比对（带采纳字段）');
  // 过期回调：人已经重新上传/重置，核对层不能再弹
  aiLog = []; pg = mkPage('pages/import/index.js', { call }); pg.data.spread = 103;
  pg.upload({ path: '/tmp/p.png' }, '价.png'); await sleep(300); pg.reset(); await sleep(2400);
  ok(!pg.data.cfShow, '导入：结果回来前点了「再传一份」→ 不再弹旧的核对层');
  // 认不出的表：补一句 AI 猜测
  aiLog = []; pg = mkPage('pages/import/index.js', { call });
  pg.upload({ path: '/tmp/x.xlsx' }, '乱表.xlsx'); await sleep(200);
  ok(/认不出/.test(pg.data.error) && /提货计划表/.test(pg.data.aiKindTip || '') && /需人工确认/.test(pg.data.aiKindTip), '导入：表认不出 → 错误照旧，下方补「AI 看着像提货计划表」');
  mode = 'off'; stubCloud([]); pg = mkPage('pages/import/index.js', { call });
  pg.upload({ path: '/tmp/x.xlsx' }, '乱表.xlsx'); await sleep(200);
  ok(/认不出/.test(pg.data.error) && !pg.data.aiKindTip, '导入：AI 关着 → 只有原来的错误');

  // ---------- 建龙库存 ----------
  settle = { ocrMill: () => ({ ok: true, sheetDate: '2026-09-17', rows: [
    { cat: '螺纹钢', name: 'Φ16×9000', multi: true, e4: 100, e5: 20, ty: 0 },
    { cat: '盘螺', name: '盘螺Φ8', multi: false, stock: 50 }] }) };
  let mill = null;
  const mcall = async (a, d) => { if (a === 'saveMillStock') { mill = d; return {}; } if (a === 'qMillStock') return { asOf: '', rows: [] }; return {}; };
  mode = 'off'; aiLog = []; stubCloud([]);
  let mp = mkPage('pages/millstock/index.js', { call: mcall });
  mp.data.canWrite = true; // 采购岗核对路径；只读守卫另由 d1072 反证。
  mp.regroup = () => {}; mp.setAsOf = () => {};
  mp.choosePic(); await sleep(2600);
  ok(mp.data.step === 'ocrConfirm' && !mp.data.cfShow, '建龙库存（AI 关）：照常进核对，不弹层');
  mp.confirmMill(); await sleep(50);
  ok(mill && mill.rows[0].e4 === 100 && !aiLog.some(x => /^confirm:/.test(x)), '建龙库存（AI 关）：照常保存，不记比对');
  mode = 'diff'; aiLog = []; stubCloud([{ field: 'rows.0.e5', rule: 20, ai: 26 }]);
  mp = mkPage('pages/millstock/index.js', { call: mcall }); mp.data.canWrite = true; mp.regroup = () => {}; mp.setAsOf = () => {};
  mp.choosePic(); await sleep(2600);
  ok(mp.data.cfShow && mp.data.cfFields.map(f => f.key).join() === 'sheetDate,rows.0.e4,rows.0.e5,rows.0.ty,rows.1.stock', '建龙库存（有分歧）：弹层列出日期、三列库存、盘螺库存');
  mp.onCfConfirm({ detail: { values: { sheetDate: '2026-09-17', 'rows.0.e4': '100', 'rows.0.e5': '26', 'rows.0.ty': '0', 'rows.1.stock': '50' }, adopted: ['rows.0.e5'] } });
  ok(mp.data.ocrRows[0].e5 === 26 && mp.data.ocrRows[0].e4 === 100 && mp.data.ocrRows[1].stock === 50, '建龙库存：采纳后只有 厂内500E 变 26');
  mill = null; mp.confirmMill(); await sleep(50);
  ok(mill && mill.rows[0].e5 === 26 && aiLog.some(x => /^confirm:.*"kind":"mill".*rows.0.e5/.test(x)), '建龙库存：保存带采纳值，并记三方比对');

  // 真比对：AI 和规则只差 厂内500E → 弹层能对上这一格；AI 多认一行、只多出 multi 标记都不算分歧
  mode = 'real'; aiLog = []; stubCloud([]);
  AI_RAW = { sheetDate: '2026-09-17', rows: [
    { cat: '螺纹钢', dia: 16, len: 9000, e4: 100, e5: 26, ty: 0 },
    { cat: '盘螺', dia: 8, stock: 50 },
    { cat: '螺纹钢', dia: 25, len: 12000, e4: 9, e5: 9, ty: 9 }] };
  mp = mkPage('pages/millstock/index.js', { call: mcall }); mp.data.canWrite = true; mp.regroup = () => {}; mp.setAsOf = () => {};
  mp.choosePic(); await sleep(300);
  // 弹层出来前人自己把 太原 改成 5
  mp.onOcrNum({ currentTarget: { dataset: { i: 0, f: 'ty' } }, detail: { value: '5' } });
  await sleep(2400);
  ok(mp.data.cfShow === true, '建龙库存（真比对）：只差一格也能对上字段 → 弹层');
  mp.onCfConfirm({ detail: { values: { sheetDate: '2026-09-17', 'rows.0.e4': '100', 'rows.0.e5': '26', 'rows.0.ty': '0', 'rows.1.stock': '50' }, adopted: ['rows.0.e5'] } });
  ok(mp.data.ocrRows[0].e5 === 26 && mp.data.ocrRows[0].ty === 5, '建龙库存：采纳 500E 后，人自己改的 太原=5 没被盖回 0');
  AI_RAW = { sheetDate: '2026-09-17', rows: [
    { cat: '螺纹钢', dia: 16, len: 9000, e4: 100, e5: 20, ty: 0 }, { cat: '盘螺', dia: 8, stock: 50 },
    { cat: '螺纹钢', dia: 25, len: 12000, e4: 9, e5: 9, ty: 9 }] };
  mp = mkPage('pages/millstock/index.js', { call: mcall }); mp.data.canWrite = true; mp.regroup = () => {}; mp.setAsOf = () => {};
  mp.choosePic(); await sleep(2600);
  ok(!mp.data.cfShow, '建龙库存（真比对）：数全对、AI 只是多认了一行 → 不弹空层');
  // 报价：AI 多认一档（规则没有）→ 不弹
  settle.ocrPrice = () => ({ ok: true, sheetDate: '2026-09-17', stat: {}, rows: [{ diameter: 16, category: '螺纹钢', label: 'Φ16', mill: 3300, candidates: [] }] });
  AI_RAW = { sheetDate: '2026-09-17', rows: [{ category: '螺纹钢', diameter: 16, mill: 3300 }, { category: '螺纹钢', diameter: 18, mill: 3280 }] };
  pg = mkPage('pages/import/index.js', { call }); pg.data.spread = 103;
  pg.upload({ path: '/tmp/p.png' }, '价.png'); await sleep(2600);
  ok(pg.data.step === 'ocrConfirm' && !pg.data.cfShow, '导入（真比对）：AI 只是多认一档 → 不弹空层');
  AI_RAW = { sheetDate: '2026-09-17', rows: [{ category: '螺纹钢', diameter: 16, mill: 3310 }] };
  pg = mkPage('pages/import/index.js', { call }); pg.data.spread = 103;
  pg.upload({ path: '/tmp/p.png' }, '价.png'); await sleep(2600);
  ok(pg.data.cfShow && pg.data.cfFields.some(f => f.key === 'rows.0.mill'), '导入（真比对）：挂牌价不同 → 弹层对得上 rows.0.mill');

  // ---------- 销项发票 ----------
  settle = { ocrSaleInvoice: () => ({ ok: true, invoices: [{ no: '12345678', date: '2026-09-10', buyer: '甲公司', inc: 1000 }] }) };
  let marked = null, loads = 0;
  const scall = async (a, d) => { if (a === 'qSaleUninvoiced') { loads++; return []; } if (a === 'markSaleInvoiceBatch') { marked = d; return { n: 1 }; } return {}; };
  mode = 'diff'; aiLog = []; stubCloud([{ field: 'inc', rule: 1000, ai: 1100 }]);
  let sp = mkPage('pages/saleinvoice/index.js', { call: scall });
  sp.data.canWrite = true;
  sp.chooseImage(); await sleep(2600);
  ok(sp.data.cfShow && sp.data.cfFields.length === 4, '销项发票（有分歧）：弹层列出票号、日期、金额、购买方');
  const l0 = loads;
  sp.onCfConfirm({ detail: { values: { no: '12345678', date: '2026-09-10', inc: '1100', buyer: '甲公司' }, adopted: ['inc'] } });
  await sleep(50);
  ok(sp.data.invoices[0].inc === 1100 && sp.data.cur && sp.data.cur.inc === 1100 && loads === l0 + 1, '销项发票：采纳金额 → 票面变 1100 并重新筛单');
  sp.setData({ orders: [{ id: 'o1', on: true }], diffBad: false });
  W.showModal = o => o.success({ confirm: true });
  sp.confirm(); await sleep(50);
  ok(marked && marked.amount === 1100 && aiLog.some(x => /^confirm:.*"kind":"saleInvoice".*"adopted":\["inc"\]/.test(x)), '销项发票：回填用采纳后的金额，并记三方比对');
  W.showModal = o => o && o.success && o.success({ confirm: false });
  // 旧照片的校对结果不能落到后来导入的另一张票上
  mode = 'diff'; aiLog = []; stubCloud([{ field: 'inc', rule: 1000, ai: 1100 }]);
  settle.saleInvoiceParse = () => ({ ok: true, invoices: [{ no: '99999999', date: '2026-09-12', buyer: '乙公司', inc: 500 }] });
  sp = mkPage('pages/saleinvoice/index.js', { call: scall });
  sp.chooseImage(); await sleep(300);
  sp.again(); sp.chooseFile(); await sleep(2400);
  ok(!sp.data.cfShow && sp.data.cur && sp.data.cur.no === '99999999', '销项发票：拍了 A 又改导 B → A 的校对不弹');
  sp.onCfConfirm({ detail: { values: { no: '12345678', inc: '1100' }, adopted: ['inc'] } });
  ok(sp.data.cur.no === '99999999' && sp.data.cur.inc === 500, '销项发票：就算收到旧的采纳事件，B 的票号金额也不变');
  mode = 'fail'; aiLog = []; stubCloud([]); marked = null;
  sp = mkPage('pages/saleinvoice/index.js', { call: scall }); sp.chooseImage(); await sleep(2600);
  ok(!sp.data.cfShow && sp.data.cur && sp.data.cur.inc === 1000 && !sp.data.error, '销项发票（AI 挂了）：照常进挑单，不报错');

  // ---------- 查库存 ----------
  settle = { lookupStock: () => ({ ok: false, msg: '没从表里认出钢筋规格（形如 Φ14×12000）。确认清单里有「规格」这一列。' }) };
  mode = 'diff'; aiLog = []; stubCloud([]);
  let lp = mkPage('pages/lookup/index.js', { call: async () => ({}) });
  lp.chooseFile(); await sleep(200);
  ok(/认出钢筋规格/.test(lp.data.error) && lp.data.aiTip === 'AI 看着像：Φ14×12000。把清单的规格写成这种格式再查（AI 建议，需人工确认）', '查库存：规则没认出 → 错误照旧，补 AI 读到的规格（去重）');
  lp.reset();
  ok(!lp.data.aiTip, '查库存：再查一份 → 提示清掉');
  // 旧文件的 AI 猜测不能挂到新文件的上传失败下面
  const up0 = W.cloud.uploadFile;
  let slow = null;
  W.cloud.callFunction = (orig => async (o) => { if (o.name === 'ai' && o.data.action === 'specNorm') { await new Promise(r => { slow = r; }); } return orig(o); })(W.cloud.callFunction);
  lp.chooseFile(); await sleep(100);
  W.cloud.uploadFile = async () => { throw { errMsg: 'uploadFile:fail 网络断开' }; };
  lp.chooseFile(); await sleep(50);
  slow && slow(); await sleep(100);
  ok(/服务暂不可用/.test(lp.data.error) && !lp.data.aiTip, '查库存：A 的 AI 猜测回来时 B 已经上传失败 → 不挂到 B 的错误下');
  W.cloud.uploadFile = up0; stubCloud([]);
  lp.reset();
  aiLog = []; lp.choosePic(); await sleep(200);
  ok(!aiLog.some(x => x === 'specNorm') && !lp.data.aiTip, '查库存：图片不走 AI 读表（AI 只读 Excel）');
  mode = 'off'; stubCloud([]); lp = mkPage('pages/lookup/index.js', { call: async () => ({}) });
  lp.chooseFile(); await sleep(200);
  ok(/认出钢筋规格/.test(lp.data.error) && !lp.data.aiTip, '查库存：AI 关着 → 只有原来的错误');

  console.log(bad === 0 ? '\n✅ d76 全部通过' : ('\n❌ d76 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
