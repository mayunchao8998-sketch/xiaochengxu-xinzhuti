// d2658 · 清单 25：长单据（整张发货表、多页结算单）由程序按行分段读、再合并，模型每次只看一段（只在后端）。
// 反证：D2658_MUT=<k> 重跑，撤掉对应修复必须有断言变红（k：no_split／no_merge／half_ok／no_hook／no_cell）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as, envHost } = require('./load');
const { seed } = require('./aieval/seed');
const stub = require('./stubs/wx-server-sdk.js');
const MUT = process.env.D2658_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const LDP = path.join(AI, 'longdoc.js');
const LD_MUT = {
  no_split: [['if (cur && cur.length + 1 + x.length > SEG) {', 'if (false) {']],
  no_merge: [['rs.forEach(r => { if (Array.isArray(r.rows)) r.rows.forEach(x => rows.push(x)); });', 'if (rs[0] && Array.isArray(rs[0].rows)) rs[0].rows.forEach(x => rows.push(x));']],
  no_cell: [["if (cur2 && cur2.length + 2 + t.length > SEG) { L.push(cur2); cur2 = ''; }", '']]
};
if (LD_MUT[MUT]) { const mm = load('cloudfunctions/ai/longdoc.js', { replace: LD_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) }); require.cache[LDP] = { id: LDP, filename: LDP, loaded: true, exports: mm.exports || mm }; }
const IDX_MUT = {
  half_ok: [["if (!raw) { raws.length = 0; status = 'failed';", "if (!raw) { continue; if (false) status = 'failed';"]],
  no_hook: [["sp = LD.split(lines, multi);", "sp = LD.split(lines.slice(0, 160), false);"]]
};
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js')), ocr = require(path.join(AI, 'ocr.js')), LD = require(LDP);
(async () => {
  // 单元：切段
  const mk = (n, w) => Array.from({ length: n }, (_, i) => ('第' + i + '行').padEnd(w, '甲'));
  const L1 = mk(100, 30);
  const s1 = LD.split(L1, true);
  ok(s1.segs.length === 1 && s1.cut === 0, '1 短单据：一段、没有被丢的字');
  const L2 = mk(600, 34);   // 约 21000 字
  const s2 = LD.split(L2, true);
  ok(s2.segs.length === 4 && s2.segs.every(x => x.length <= LD.SEG) && s2.cut === 0, '1 约 2.1 万字：分 ' + s2.segs.length + ' 段，每段不超 ' + LD.SEG + ' 字，没丢');
  ok(s2.segs.join('\n').split('\n').length === 600 && s2.segs.join('\n') === L2.join('\n'), '1 各段首尾相接正好是原文：不切断一行、不重复、不漏');
  const s3 = LD.split(mk(1500, 34), true);
  ok(s3.segs.length === LD.MAXSEG && s3.cut > 0 && s3.used + s3.cut === s3.total, '1 超过 ' + LD.MAXSEG + ' 段：只读 ' + LD.MAXSEG + ' 段，没读的字数 ' + s3.cut + ' 照实算出');
  const s4 = LD.split(mk(600, 34), false);
  ok(s4.segs.length === 1 && s4.cut > 0, '1 不带 rows 的单据只送第一段');
  const hard = LD.split(['x'.repeat(20000)], true);
  ok(LD.split([], true).segs.length === 1 && hard.segs.every(x => x.length <= LD.SEG) && hard.segs.join('').length === 20000, '1 空文字送一个空段；没有格间隔的超长行硬切成段，一个字不丢');
  const one = LD.split([L2.join('  ')], true);
  ok(one.segs.length === 4 && one.segs.every(x => x.length <= LD.SEG && x.split('  ').every(c => /^第\d+行/.test(c))) && one.segs.join('  ').split('  ').length === 600, '1 OCR 把整页并成一行：在格与格之间拆，每格完整、共 600 格不丢');
  // 单元：合并
  const m = LD.merge([{ billNo: null, shipDate: '2026-10-01', rows: [{ w: 1 }, { w: 2 }], total: null }, { billNo: 'SJTH-202610-001', shipDate: '2026-10-02', rows: [{ w: 3 }], total: 6 }, { rows: [], total: null }]);
  ok(m.rows.length === 3 && m.rows.map(x => x.w).join() === '1,2,3', '2 合并：各段的行按顺序拼接，一行不丢');
  ok(m.billNo === 'SJTH-202610-001' && m.shipDate === '2026-10-01' && m.total === 6, '2 合并：表头取第一个非空，合计取最后一个非空');
  ok(!('rows' in LD.merge([{ a: 1 }, { a: 2 }])) && LD.merge([]) && Object.keys(LD.merge([])).length === 0, '2 没有 rows 的不凭空造出 rows；空输入得空');
  // 整链
  seed(S);
  const lines = 480;
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: Array.from({ length: lines }, (_, i) => ({ DetectedText: '第' + i + '行 规格 Φ16×9000 数量 1 重量 ' + (i % 5 + 1) + '.000吨 车牌 晋A12345', Polygon: [{ X: 1, Y: i * 20 }, { X: 90, Y: i * 20 }, { X: 90, Y: i * 20 + 10 }, { X: 1, Y: i * 20 + 10 }] })) }) });
  stub.downloadFile = async () => ({ fileContent: Buffer.from('x') });
  const prompts = []; let failSeg = -1, nth = 0;
  llm._setModel(async p => {
    const u = String(p.messages[p.messages.length - 1].content);
    prompts.push(u);
    if (nth++ === failSeg) return { text: '没法识别', usage: { total_tokens: 1 } };
    const rows = (u.match(/第(\d+)行/g) || []).map(x => ({ spec: 'Φ16×9000', pieces: 1, weight: Number(x.replace(/\D/g, '')) % 5 + 1 }));
    return { text: '```json\n' + JSON.stringify({ billNo: null, shipDate: '2026-10-01', truck: '晋A12345', rows: rows, total: null }) + '\n```', usage: { total_tokens: 10 } };
  });
  // 2026-10-18 C035：fileID 须在 <目录><sha256(openid)前12位>/ 下且环境号对（库管 o-k 的上传路径）；断言不动
  const fid = n => envHost() + 'outbill/' + require('crypto').createHash('sha256').update('o-k').digest('hex').slice(0, 12) + '/2658' + n + '.jpg';
  const sh = async (who, f) => { as(who); return ai.main({ action: 'docShadow', kind: 'outBill', fileID: f, rule: null }); };
  const qd = async (who, f) => { as(who); return ai.main({ action: 'qDoc', kind: 'outBill', fileID: f }); };
  await sh('o-k', fid('a'));
  const r1 = await qd('o-k', fid('a'));
  const aiRes = r1.data && r1.data.ai;
  ok(prompts.length === 4 && prompts.every((u, i) => u.indexOf('第 ' + (i + 1) + '/4 段') >= 0), '3 整链：480 行发货表分 4 次问模型，每次标明第几段（共问了 ' + prompts.length + ' 次）');
  const seen = prompts.map(u => (u.match(/第(\d+)行/g) || []).map(x => Number(x.replace(/\D/g, ''))));
  const flat = [].concat.apply([], seen);
  ok(flat.length === lines && flat.every((x, i) => x === i), '3 整链：每行恰好进模型一次、按顺序，各段之间不重复不遗漏');
  ok(r1.data && r1.data.status === 'done' && aiRes && Array.isArray(aiRes.rows) && aiRes.rows.length === lines, '3 整链：程序合并后 ' + (aiRes && aiRes.rows ? aiRes.rows.length : '—') + ' 行，和原表行数一致');
  ok(aiRes && !(r1.data.note), '3 整链：全读完＝没有「只识别了前…」提示');
  // 一段失败＝整份失败
  prompts.length = 0; nth = 0; failSeg = 2;
  await sh('o-k', fid('b'));
  const r2 = await qd('o-k', fid('b'));
  ok(r2.data && r2.data.status === 'failed' && !r2.data.ai && /第 3 段/.test(((S.aidocs || []).filter(d => d.fileID === fid('b'))[0] || {}).note || ''), '4 第 3 段模型没按格式返回：整份判失败、不交半份结果，落盘提示写明第 3 段');
  failSeg = -1;
  // 岗位与隔离
  prompts.length = 0; nth = 0;
  const dn = await sh('o-sA', fid('c'));
  ok(dn && dn.ok === false && prompts.length === 0, '5 业务经理不能识别库房出库单：不读文件、不问模型');
  const dg = await sh('o-g', fid('d'));
  ok(dg && dg.ok === false && prompts.length === 0, '5 客户不能识别：不读文件、不问模型');
  await sh('o-k', fid('e'));
  const other = await qd('o-bE', fid('e'));
  ok(!(other.data && other.data.ai) && (other.ok === false || (other.data && other.data.status === 'none')), '5 别人读不到这份识别结果（按人隔离）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 抛错 ' + e.stack); console.log('共 ' + (N + 1) + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
