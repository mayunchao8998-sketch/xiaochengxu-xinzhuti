// d4058 · 问205-15/16 问162-02 报告核数（端到端，本地桩）：qReportCheck 的岗位闸、文件归属、手算数、业务经理无权核、
//   周报读不到降级、汇总句不再调混元（问1196 H18）、不写业务集合、集采挡住。
// 样本夹具 g56：10-05～10-11，库存 Φ20 125 吨＋Φ16 10 吨＋Φ25 10 吨＝145.000 吨；本期只出一单 O1：Φ25 10 吨售 8500、成本 9000、毛利 −500。
// 反证：Q162_UNDO=<k> 重跑，撤掉对应修复必须有断言变红（k：role／owner／unit／digit／write）。末行「结果：…」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path'), crypto = require('crypto'), zlib = require('zlib');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as, envHost } = require('./load');
const F = require('./g56_fixture');
const stub = require('./stubs/wx-server-sdk.js');
const UNDO = process.env.Q162_UNDO || '';
const MUTS = {
  role: [["qReportCheck: ['boss', 'admin', 'sales']", "qReportCheck: ['boss', 'admin', 'sales', 'keeper', 'purchase', 'guest']"]],
  digit: [["const sum = prog, source = 'program';", "const sum = prog, source = 'program'; await ask(ctx, { system: '你是报告核对助手。', user: prog });"]],   // 问1196 H18：原「撤数字核对」已无处可撤，改为把混元改写调用加回
  unit: [["if (me.role === 'boss' && data.unitScope(me)) return fail('没有权限，请联系运维开通');", ""]],
  // 撤「只读不写」：核数中途往业务集合 plans 偷偷写一条（2 条「没有写任何业务集合」必须变红）
  write: [["if (got.err) return fail(got.err);\n    let text = '';", "if (got.err) return fail(got.err);\n    try { await require('wx-server-sdk').database().collection('plans').add({ data: { _writeProbe: 1 } }); } catch (err) {}\n    let text = '';"]]
};
const rep = UNDO && MUTS[UNDO] ? MUTS[UNDO].map(a => ({ from: a[0], to: a[1] })) : null;
if (UNDO === 'owner') {
  const fs = require('fs');
  let t = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
  const a = "const got = await readBuf(me, String(e.fileID || ''));";
}
// 撤修：role／digit／unit 改 p162.js；owner／write 改 index.js 的 readBuf／合并块——这里用临时拷贝
const fs = require('fs');
const P162 = path.join(__dirname, '..', 'cloudfunctions/ai/p162.js');
const P162_BAK = fs.readFileSync(P162, 'utf8');
const IDX = path.join(__dirname, '..', 'cloudfunctions/ai/index.js');
const IDX_BAK = fs.readFileSync(IDX, 'utf8');
function patch(file, bak, list) { let s = bak; list.forEach(a => { if (s.indexOf(a[0]) < 0) { console.log('撤修锚点没找到：' + UNDO); process.exit(2); } s = s.replace(a[0], a[1]); }); fs.writeFileSync(file, s); }
let restore = () => { fs.writeFileSync(P162, P162_BAK); fs.writeFileSync(IDX, IDX_BAK); };
process.on('exit', () => restore());
const CON = path.join(__dirname, '..', 'cloudfunctions/ai/consign.js'), CON_BAK = fs.readFileSync(CON, 'utf8');
const restore0 = restore; restore = () => { restore0(); fs.writeFileSync(CON, CON_BAK); };
if (rep) patch(P162, P162_BAK, rep.map(r => [r.from, r.to]));
if (UNDO === 'unit') patch(CON, CON_BAK, [["'qReportCheck', ", ""]]);
if (UNDO === 'owner') patch(IDX, IDX_BAK, [["if (!fileID || !fileOk(fileID, UPLOAD_DIRS.aiFile, me))", "if (!fileID)"]]);
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// ---- 造 docx ----
function crc(b) { let c, t = [], r = 0xffffffff; for (let k = 0; k < 256; k++) { c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[k] = c >>> 0; } for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; }
function zip(files) {
  const loc = [], cen = []; let off = 0;
  files.forEach(([name, data]) => {
    const nb = Buffer.from(name), raw = Buffer.from(data), c = zlib.deflateRawSync(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc(raw), 14); h.writeUInt32LE(c.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nb.length, 26);
    const ce = Buffer.alloc(46); ce.writeUInt32LE(0x02014b50, 0); ce.writeUInt16LE(20, 4); ce.writeUInt16LE(20, 6); ce.writeUInt16LE(8, 10); ce.writeUInt32LE(crc(raw), 16); ce.writeUInt32LE(c.length, 20); ce.writeUInt32LE(raw.length, 24); ce.writeUInt16LE(nb.length, 28); ce.writeUInt32LE(off, 42);
    loc.push(h, nb, c); cen.push(ce, nb); off += 30 + nb.length + c.length;
  });
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat(loc.concat([cd, e]));
}
const Pp = t => '<w:p><w:r><w:t>' + t + '</w:t></w:r></w:p>';
const Row = cells => '<w:tr>' + cells.map(c => '<w:tc>' + Pp(c) + '</w:tc>').join('') + '</w:tr>';
const Tbl = rows => '<w:tbl>' + rows.map(Row).join('') + '</w:tbl>';
function docx(opts) {
  const o = opts || {};
  const body = [
    Pp('闻喜厂边库10月份运营情况报告'),
    o.noPeriod ? Pp('统计期间待定') : Pp('统计期间：2026年10月5日—10月11日，数据截至10月11日'),
    Pp('表1  经营概览'),
    Tbl([['项目', '数值', '项目', '数值'],
      ['销售量（吨）', o.qty || '10.000', '期末库存（吨）', '145.000'],
      ['销售额（万元）', '0.850', '期末规格数（个）', '3'],
      ['毛利润（万元）', '-0.050', '入库车数（车）', '11']]),
    Pp('表2  按品类'),
    Tbl([['品类', '销量（吨）', '占比', '吨钢毛利（元）'], ['螺纹钢', '10.000', '100%', '-50.00']]),
    Pp('注：数据来自系统。'),
    Pp('螺纹钢吨钢毛利-50.00元，低于盘螺的-80.00元。')
  ].join('');
  return zip([['[Content_Types].xml', '<x/>'], ['word/document.xml', '<w:document><w:body>' + body + '</w:body></w:document>']]);
}
const seg = o => crypto.createHash('sha256').update(o).digest('hex').slice(0, 12);
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '甲公司' },
    { _id: 'u-w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-jc', _openid: 'o-jc', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' }
  ];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { boss: { calls: 50, tokens: 100000 }, admin: { calls: 50, tokens: 100000 }, sales: { calls: 50, tokens: 100000 } } }];
  S.weekly_report_snap = [F.sealed()]; S.orders = F.orders(); S.plans = F.plans(); S.prices = F.prices();
  S.ailogs = []; S.aidaily = []; S.counters = []; S.oplogs = [];
};
(async () => {
  seed();
  const ai = load('cloudfunctions/ai/index.js', UNDO === 'write' ? undefined : undefined);
  const llm = require('../cloudfunctions/ai/llm.js');
  let BUF = docx(), DL = 0, MODEL = 0, REPLY = '';
  stub.downloadFile = async () => { DL++; return { fileContent: BUF }; };
  llm._setModel(async () => { MODEL++; return { text: REPLY, usage: { total_tokens: 5 } }; });
  const call = async (who, body) => { as(who); return ai.main(body); };
  const up = async who => { const t = await call(who, { action: 'upTicket', dir: 'aifile/', ext: 'docx' }); return t.ok ? envHost() + (t.data || t).cloudPath : ''; };
  const snapCols = () => JSON.stringify(Object.keys(S).filter(k => !/^__/.test(k) && ['ailogs', 'aidaily', 'counters', 'oplogs'].indexOf(k) < 0 && (S[k] || []).length > 0).sort().map(k => [k, (S[k] || []).length]));
  // 1 岗位闸
  const fb = await up('o-b');
  ok(/aifile\//.test(fb), '1 公司领导拿到 aifile 上传路径');
  for (const who of ['o-k', 'o-p', 'o-g', 'o-w']) {
    const r = await call(who, { action: 'qReportCheck', fileID: fb, name: 'x.docx' });
    ok(r.ok === false && !(r.data && r.data.rows), '1 ' + who + ' 被拒且无数（' + (r.msg || r.err || '') + '）');
  }
  const rj = await call('o-jc', { action: 'qReportCheck', fileID: fb, name: 'x.docx' });
  ok(rj.ok === false && !(rj.data && rj.data.rows), '1 集采分公司领导被拒（单位领导无此功能）');
  const rbE = await call('o-bE', { action: 'qReportCheck', fileID: fb, name: 'x.docx' });
  ok(rbE.ok === false && !(rbE.data && rbE.data.rows), '1 电商分公司领导被拒');
  // 2 手算：boss 全对
  REPLY = '抽出 99 个数，被改写。';
  MODEL = 0; DL = 0;
  const w0 = snapCols();
  const r1 = await call('o-b', { action: 'qReportCheck', fileID: fb, name: '十月报告.docx' });
  const d1 = r1.data || {};
  ok(r1.ok && d1.ready === true && d1.sysReady === true && DL === 1, '2 公司领导：读到报告、周报现算可用（ready=' + d1.ready + ' sysReady=' + d1.sysReady + '）');
  const row = lab => (d1.rows || []).find(r => r.label.indexOf(lab) === 0) || {};
  ok(row('销售量').state === 'ok' && row('销售量').sys === '10.000', '2 手算：销售量 10.000 吨（O1 一单）对上');
  ok(row('销售额').state === 'ok' && row('销售额').sys === '0.850', '2 手算：销售额 8500 元＝0.850 万元对上');
  ok(row('毛利润').state === 'ok' && row('毛利润').sys === '-0.050', '2 手算：毛利润 8500−9000＝−500 元（FIFO 层 E 900）＝−0.050 万元对上');
  ok(row('期末库存').state === 'ok' && row('期末库存').sys === '145.000', '2 手算：期末库存 40+25+60+10+10＝145.000 吨对上');
  ok(row('期末规格数').state === 'ok', '2 手算：期末规格数 3 对上');
  ok(row('入库车数').state === 'none' && row('入库车数').sys === '', '2 入库车数：未取到');
  ok((d1.tables || []).length === 0 && d1.counts.n === d1.rows.length, '2 抽出个数与行数一致（' + d1.counts.n + '）');
  ok(d1.prov && d1.prov.start === '2026-10-05' && d1.prov.end === '2026-10-11' && d1.prov.formula === 'FIFO' && d1.prov.page === '/pages/report/index', '2 出处：期间取报告自己写的 10-05～10-11、FIFO、去周报页');
  ok(MODEL === 0 && d1.source === 'program' && d1.sum === d1.prog && !/99/.test(d1.sum), '2 问1196 H18：不再调混元（模型 0 次），汇总句 = 程序句（' + d1.sum + '）');
  const j = (d1.judg || [])[0] || {};
  ok(j.state === 'reversed' && j.said === '低于' && j.sys === '高于' && j.by === 'report', '2 文字判断：系统里没有盘螺可比，按报告自己的两个数（−50.00 比 −80.00 高）查出「低于」写反，出处标报告？实得 ' + j.state + '/' + j.sys);
  ok(w0 === snapCols(), '2 没有写任何业务集合（集合条数前后一致）' + (w0 === snapCols() ? '' : ' 前 ' + w0 + ' 后 ' + snapCols()));
  // 3 混元回文数字合规：采用
  REPLY = '共 ' + d1.counts.n + ' 项，' + d1.counts.ok + ' 项对上。';
  const r3 = await call('o-b', { action: 'qReportCheck', fileID: fb, name: '十月报告.docx' });
  ok(r3.data.source === 'program' && r3.data.sum === r3.data.prog && r3.data.sum !== REPLY, '3 问1196 H18：即使模型有合规回文也不采用，汇总句 = 程序句（' + r3.data.sum + '）');
  // 4 有差
  BUF = docx({ qty: '10.500' });
  const r4 = await call('o-a', { action: 'qReportCheck', fileID: await up('o-a'), name: 'x.docx' });
  const q4 = (r4.data.rows || []).find(r => r.label.indexOf('销售量') === 0) || {};
  ok(r4.ok && q4.state === 'diff' && q4.diff === '+0.500' && q4.sys === '10.000', '4 运维：报告 10.500、系统 10.000，差 +0.500 标有差');
  // 5 业务经理
  BUF = docx();
  const r5 = await call('o-s', { action: 'qReportCheck', fileID: await up('o-s'), name: 'x.docx' });
  const rows5 = r5.data.rows || [];
  ok(r5.ok && rows5.find(r => r.label.indexOf('期末库存') === 0).state === 'ok' && rows5.find(r => r.label.indexOf('期末规格数') === 0).state === 'ok', '5 业务经理：库存吨数、规格数能核');
  ok(['销售量', '销售额', '毛利润', '吨钢毛利'].every(l => { const x = rows5.find(r => r.label.indexOf(l) >= 0 || r.label.indexOf(l) === 0); return !x || (x.state === 'noauth' && x.sys === '' && x.diff === ''); }), '5 业务经理：销售量、销售额、毛利润、吨钢毛利「无权核」且不带系统值');
  ok((r5.data.judg[0].cells || []).length === 0 && r5.data.judg[0].state === 'noauth', '5 业务经理：文字判断不给系统数');
  // 6 文件归属
  const other = await up('o-a');
  const steal = await call('o-b', { action: 'qReportCheck', fileID: other, name: 'x.docx' });
  ok(steal.ok === false && !(steal.data && steal.data.rows), '6 拿别人上传的 fileID：被拒');
  const forge = await call('o-b', { action: 'qReportCheck', fileID: envHost() + 'wxtask/' + seg('o-b') + '/1.docx', name: 'x.docx' });
  ok(forge.ok === false, '6 非 aifile 目录的 fileID：被拒');
  const none = await call('o-b', { action: 'qReportCheck', name: 'x.docx' });
  ok(none.ok === false, '6 不带 fileID：被拒');
  // 7 没有统计期间：不核
  BUF = docx({ noPeriod: true });
  const r7 = await call('o-b', { action: 'qReportCheck', fileID: await up('o-b'), name: 'x.docx' });
  ok(r7.ok && r7.data.sysReady === false && r7.data.reason === 'NO_PERIOD' && r7.data.rows.every(r => r.state === 'none' && r.sys === ''), '7 报告没写统计期间：全部「未取到」、不替他猜期间');
  // 8 周报读不到：降级
  BUF = docx();
  const LD = require('../cloudfunctions/ai/weeklive.js'), keep = LD.liveBoss;
  LD.liveBoss = async () => { throw new Error('读不到'); };
  const r8 = await call('o-b', { action: 'qReportCheck', fileID: await up('o-b'), name: 'x.docx' });
  LD.liveBoss = keep;
  ok(r8.ok && r8.data.sysReady === false && r8.data.reason === 'READ_FAIL' && r8.data.rows.every(x => x.state === 'none' && x.sys === ''), '8 周报读不到：全部「未取到」，不出系统值');
  // 9 没有数字
  BUF = zip([['word/document.xml', '<w:document><w:body>' + Pp('只有文字，没有数。') + '</w:body></w:document>']]);
  const r9 = await call('o-b', { action: 'qReportCheck', fileID: await up('o-b'), name: 'x.docx' });
  ok(r9.ok && r9.data.ready === false && r9.data.reason === 'NO_NUMS', '9 抽不到数：ready=false');
  // 10 登记
  ok(JSON.stringify(ai._t.ALLOW.qReportCheck) === '["boss","admin","sales"]', '10 岗位表：boss／admin／sales');
  const WG = require('../shared/writegate.js');
  ok(JSON.stringify(WG).indexOf('qReportCheck') >= 0, '10 写闸登记表里有 qReportCheck（读类）');
  const CS = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/consign.js'), 'utf8');
  ok(/'qReportCheck'/.test(CS), '10 集采／本部（两单位）挡住 qReportCheck');
  console.log('结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 抛错 ' + (e && e.stack || e)); process.exit(1); });
