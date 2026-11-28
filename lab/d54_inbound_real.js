// 演练五十四 · 2026-09-11 马超：「入库流程你跑一次，包括建龙发来的表格识别，库管导出的入库通知单，
// 之后建龙发来的采购表识别，发票识别，通通过一次。」
// 全用厂边库里的**真文件**，逐单对大表（_ref_ledger_in.json 由大表入库表按建龙发货单号导出）：
//   ① 建龙发货表 → sniff / shipParse / shipImport（物采）→ 入库单逐单对大表 规格/件数/吨数
//   ② 到货通知单 → export arrival（库管）→ 读回生成的表，数行数、合计；入库单打上 arrivalExported
//   ③ 建龙结算单 → sniff / parse 预览 / apply 回填（物采）→ 采购单价逐单对大表
//   ④ 发票 zip → invoiceParse / invoiceApply（物采）→ 入库单发票状态
// 发票那步靠 lab/node_modules/adm-zip 替身解压（只实现 getEntries/getData），见替身头注释。
const fs = require('fs'), path = require('path');
const { load, S, as, stub } = require('./load');
const XLSX = require('xlsx-js-style');
const { KU, need } = require('./extdata');   // 厂边库位置可用 KU 改
// 2026-10-04 R11-R5-d54：参照文件缺失、读失败、不是对象、一条没有，一律明说「参照缺失」并以非零退出，不静默跳过、不当通过
//   （参照可用 D54_REF 指到别处，供变异验证：指向不存在的路径，本演练必须红）
function loadRef() {
  const f = process.env.D54_REF || (__dirname + '/_ref_ledger_in.json');
  let v;
  try { v = JSON.parse(fs.readFileSync(f, 'utf8')); }
  catch (e) { console.log('  ❌ 参照缺失：' + f + '（' + e.message + '）'); process.exit(2); }
  if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.keys(v).length) { console.log('  ❌ 参照缺失：' + f + ' 不是非空对象，逐单对大表无从对起'); process.exit(2); }
  return v;
}
const REF = loadRef();

let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const info = (m) => console.log('     ' + m);

// 云存储：fileID → 本地文件内容；导出上传的内容留下来读回
const FILES = {};
const put = (p) => { const id = 'cloud://lab/' + path.basename(p); FILES[id] = fs.readFileSync(p); return id; };
stub.downloadFile = async ({ fileID }) => {
  if (!FILES[fileID]) throw new Error('lab 云存储里没有 ' + fileID);
  return { fileContent: FILES[fileID] };
};
const UP = [];
stub.uploadFile = async (o) => { UP.push(o); return { fileID: 'cloud://lab/out/' + o.cloudPath, statusCode: 200 }; };

Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.users = [
  { _id: 'u-p', _openid: 'o-p', name: '物采员', role: 'purchase', status: 'active', orgUnit: '贸易分公司' },
  { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', orgUnit: '贸易分公司' }
];
S.orders = []; S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = [];

const settle = load('cloudfunctions/settle/index.js');
const exp = load('cloudfunctions/export/index.js');
const st = async (openid, ev) => { as(openid); return await settle.main(ev); };
const ex = async (openid, ev) => { as(openid); return await exp.main(ev); };
const ins = () => S.orders.filter(o => o.mode === 'in' && o.voided !== true);
const round3 = (x) => Math.round(Number(x || 0) * 1000) / 1000;

(async function () {
  // ─────────────── ① 建龙发货表 ───────────────
  console.log('\n══ ① 建龙发货表识别 + 导入（物采）══');
  const ships = fs.readdirSync(need(KU + '/07-建龙发货表/2026-08')).filter(f => /\.xlsx$/.test(f)).sort();
  const notices = [];
  for (const f of ships) {
    const id = put(KU + '/07-建龙发货表/2026-08/' + f);
    const sn = await st('o-p', { action: 'sniff', fileID: id });
    const p = await st('o-p', { action: 'shipParse', fileID: id });
    const rows = (p && (p.rows || p.fresh || (p.data && p.data.rows))) || [];
    const w = round3(rows.reduce((a, r) => a + Number(r.weight || 0), 0));
    ok(sn && sn.ok && p && p.ok, f + '：认成「' + (sn && sn.kind) + '」，解析 ' + rows.length + ' 行 ' + w + ' 吨' + (p && !p.ok ? '，错误：' + p.msg : ''));
    if (!(p && p.ok)) continue;
    const im = await st('o-p', { action: 'shipImport', rows: rows });
    ok(im && im.ok, '  导入：' + (im && im.ok ? ('建 ' + (im.created || im.count || '') + ' 张，到货通知单号 ' + (im.noticeNo || '—')) : (im && im.msg)));
    if (im && im.noticeNo) notices.push(im.noticeNo);
  }
  // 逐单对大表
  const got = ins();
  ok(got.length > 0, '建龙发货表导入后入库单数 > 0（空导入不算通过）');
  let hit = 0, miss = [], diff = [];
  got.forEach(o => {
    const t = String(o.ticketNo || '').trim();
    const ref = REF[t];
    const it = (o.items || [])[0] || {};
    if (!ref) { miss.push(t || o._id); return; }
    hit++;
    const d = [];
    // 盘螺两边写法不同：小程序「盘螺Φ6」、大表「Φ6（盘螺）」，是同一个东西，比之前先归一
    const ns = (x) => { x = String(x || '').replace(/\s/g, ''); const m = x.match(/^(.*?)(Φ\d+(?:×\d+)?)(?:（(.+)）)?$/); return m ? ((m[3] || m[1] || '') + m[2]) : x; };
    if (ns(it.spec) !== ns(ref.spec)) d.push('规格 ' + it.spec + '≠' + ref.spec);
    if (Number(it.pieces) !== Number(ref.pieces)) d.push('件数 ' + it.pieces + '≠' + ref.pieces);
    if (Math.abs(round3(it.weight) - ref.weight) > 0.0005) d.push('吨数 ' + it.weight + '≠' + ref.weight);
    if (String(o.date) !== String(ref.date)) d.push('日期 ' + o.date + '≠' + ref.date);
    if (d.length) diff.push(t + '：' + d.join('，'));
  });
  const totW = round3(got.reduce((a, o) => a + (o.items || []).reduce((b, it) => b + Number(it.weight || 0), 0), 0));
  info('共建入库单 ' + got.length + ' 张，合计 ' + totW + ' 吨');
  ok(miss.length === 0, '每张入库单的建龙发货单号在大表都找得到' + (miss.length ? '；找不到：' + miss.join('、') : ''));
  ok(diff.length === 0, '逐单对大表（规格/件数/吨数/日期）' + hit + ' 张全一致' + (diff.length ? '；不一致：\n       ' + diff.join('\n       ') : ''));
  // 重复导入要被拦
  const again = await st('o-p', { action: 'shipParse', fileID: 'cloud://lab/' + ships[0] });
  const againFresh = again && (again.fresh || []).length;
  ok(again && again.ok && !againFresh, '同一份发货表再传一次：全部标为已入过账，不会重复建单');

  // ─────────────── ② 到货通知单 ───────────────
  console.log('\n══ ② 库管导出到货通知单 ══');
  for (const no of notices) {
    UP.length = 0;
    const r = await ex('o-k', { type: 'arrival', noticeNo: no });
    const batch = ins().filter(o => o.noticeNo === no);
    let rowsN = 0, sheetW = 0;
    if (UP[0]) {
      const wb = XLSX.read(UP[0].fileContent, { type: 'buffer' });
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
      aoa.forEach(row => { if (/^\d+$/.test(String(row[0]).trim())) { rowsN++; const w = Number(row[6]); if (w > 0) sheetW += w; } });
    }
    const batchW = round3(batch.reduce((a, o) => a + (o.items || []).reduce((b, it) => b + Number(it.weight || 0), 0), 0));
    ok(r && r.ok, no + '：导出 ' + (r && (r.fileName || r.msg)));
    ok(rowsN === batch.reduce((a, o) => a + (o.items || []).length, 0), '  表里 ' + rowsN + ' 行 = 这批入库明细行数');
    ok(Math.abs(round3(sheetW) - batchW) < 0.001, '  表里合计 ' + round3(sheetW) + ' 吨 = 这批入库 ' + batchW + ' 吨');
    ok(batch.every(o => o.arrivalExported === true), '  这批入库单都打上「已导出到货通知单」（库管待办随之消失）');
  }
  const kPrice = UP.length && XLSX.utils.sheet_to_csv(XLSX.read(UP[0].fileContent, { type: 'buffer' }).Sheets[XLSX.read(UP[0].fileContent, { type: 'buffer' }).SheetNames[0]]);
  ok(kPrice && !/单价|金额|元\/吨/.test(kPrice), '到货通知单是发库房的对外单据，不带价');
  // 物采也能导（服务端归岗 purchase/keeper/boss/admin）
  const rp = await ex('o-p', { type: 'arrival', noticeNo: notices[0] });
  ok(rp && rp.ok, '物采导到货通知单也放行（归岗表含物采）');

  // ─────────────── ③ 建龙结算单 ───────────────
  console.log('\n══ ③ 建龙结算单识别 + 回填（物采）══');
  const setts = fs.readdirSync(need(KU + '/02-钢厂结算单/2026-08')).filter(f => /\.xlsx$/.test(f)).sort();
  for (const f of setts) {
    const id = put(KU + '/02-钢厂结算单/2026-08/' + f);
    const sn = await st('o-p', { action: 'sniff', fileID: id });
    const pv = await st('o-p', { fileID: id });
    const s = (pv && pv.stat) || {};
    ok(sn && sn.ok && pv && pv.ok, f + '：认成「' + (sn && sn.kind) + '」，预览 ' + (pv && pv.total) + ' 行：对上 ' + s.matched + '、有差 ' + s.diff + '、缺单 ' + s.missing + '、红冲 ' + s.redflush + (pv && !pv.ok ? '；错误：' + pv.msg : ''));
    if (pv && pv.ok && s.missing) info('  缺单行（结算单有、小程序没有）：' + (pv.result || []).filter(x => x.status === 'missing').slice(0, 5).map(x => (x.row && (x.row.ticketNo || x.row.truck)) || '').join('、'));
    const ap = await st('o-p', { action: 'apply', fileID: id });
    ok(ap && ap.ok, '  回填：' + (ap && ap.ok ? ('匹配 ' + ap.matched + ' 行') : (ap && ap.msg)));
  }
  let pOk = 0, pDiff = [], pNone = [];
  const refNoPrice = [];
  ins().forEach(o => {
    const ref = REF[String(o.ticketNo || '').trim()];
    const it = (o.items || [])[0] || {};
    // 结算回填把采购单价写在明细行的 costPrice（settle applyRows / 补录同口径）
    const p = Number(it.costPrice || 0);
    if (!ref) return;
    if (!(Number(ref.price) > 0)) { refNoPrice.push(o.ticketNo); return; }   // 参照条目缺 price：判红，不静默打勾
    if (!(p > 0)) { pNone.push(o.ticketNo + '（' + o.date + '）'); return; }
    if (Math.abs(p - ref.price) > 0.005) pDiff.push(o.ticketNo + ' ' + p + '≠' + ref.price); else pOk++;
  });
  ok(refNoPrice.length === 0, '大表参照每条都带采购单价（price）' + (refNoPrice.length ? '；缺 price：' + refNoPrice.join('、') : ''));
  info('回填后结算状态：已结算 ' + ins().filter(o => o.settleStatus === 'settled').length + ' / ' + ins().length + ' 张');
  ok(pDiff.length === 0, '采购单价逐单对大表：' + pOk + ' 张一致' + (pDiff.length ? '；不一致：' + pDiff.join('、') : ''));
  if (pNone.length) info('没回填上单价的（多为结算单未覆盖的日期）：' + pNone.join('、'));

  // ─────────────── ④ 发票 ───────────────
  console.log('\n══ ④ 发票识别 + 核销（物采）══');
  // 发票包：优先用 INV_ZIP 指的真件（马的厂边库里就有）；没给就退回 lab/_ref 里的**合成样本**
  // （2026-09-18 造的，号码抬头金额全是编的）。合成样本只能证明这条链跑得通、格式认得出，
  // **不等于真实发票的识别准确率验过了**，所以下面会把用的是哪种明确打出来。
  let zips = String(process.env.INV_ZIP || '').split(',').filter(Boolean);
  let synth = false;
  if (!zips.length) {
    const syn = path.join(__dirname, '_ref', '发票-合成样本-20260918.zip');
    if (fs.existsSync(syn)) { zips = [syn]; synth = true; info('没给 INV_ZIP，改用合成样本（真实样本未验证）'); }
    else ok(false, '没给发票压缩包（INV_ZIP，多个用逗号隔开），_ref 里也没有合成样本');
  }
  info(synth ? '本次发票用的是：合成样本' : '本次发票用的是：真实发票包');
  for (const zipP of zips) {
    if (!fs.existsSync(zipP)) { ok(false, '找不到 ' + zipP); continue; }
    console.log('  -- ' + path.basename(zipP));
    const id = put(zipP);
    const ip = await st('o-p', { action: 'invoiceParse', fileID: id });
    ok(ip && ip.ok, '发票包识别：' + (ip && ip.ok ? JSON.stringify(ip).slice(0, 260) : (ip && ip.msg)));
    // 问894 条14：核销按开票方过滤采购记录（aggSkipOrder：开票方与入库单 party 对不上的整批跳过）。合成样本开票方是「测试有限公司（合成）」，
    // 与真文件里入库单的 party 不是同一家：先证明「开票方不符必须报没有可核销记录」（只加严的反例），再把入库单 party 改成样本开票方走全链路。
    if (synth) {
      const SYN_SELLER = '测试有限公司（合成）', keepParty = ins().map(o => o.party);
      ok(keepParty.every(pt => pt && pt !== SYN_SELLER), '合成样本前提：入库单 party 与样本开票方「' + SYN_SELLER + '」不同名');
      const ia0 = await st('o-p', { action: 'invoiceApply', fileID: id });
      ok(ia0 && ia0.ok === false && !ia0.needConfirm && /没有已结算的采购记录/.test(String(ia0.msg || '')) && ins().every(o => !o.invoiceStatus || o.invoiceStatus === 'none'), '反例：开票方与入库单 party 不符，必须拒并报「没有已结算的采购记录」、一单不盖（' + (ia0 && ia0.msg) + '）');
      S.orders.forEach(o => { if (o.mode === 'in' && o.voided !== true) o.party = SYN_SELLER; });
    }
    const ia = await st('o-p', { action: 'invoiceApply', fileID: id });
    if (ia && ia.needConfirm) info('核销要人确认（三方对不平）：' + ia.msg);
    ok(ia && (ia.ok || ia.needConfirm), '发票核销：' + (ia && ia.ok ? JSON.stringify(ia.applied).slice(0, 200) : (ia && ia.msg)));
    const inv = ins().reduce((m, o) => { m[o.invoiceStatus || '未核销'] = (m[o.invoiceStatus || '未核销'] || 0) + 1; return m; }, {});
    info('入库单发票状态：' + JSON.stringify(inv));
  }

  console.log('\n' + (bad ? '❌ d54 有 ' + bad + ' 处不对' : '✅ d54 入库全流程（真文件）全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(1); });
