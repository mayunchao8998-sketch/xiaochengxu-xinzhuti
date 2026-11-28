// d2671 · C035：识别用的 fileID 必须是本人上传的（<目录><sha256(openid)前12位>/ 下）、环境号对、不含 % \ ? # ..；上传路径由 upTicket 发。
// 反证：D2671_MUT=<k> 重跑，撤掉对应修复必须有断言变红（k：no_owner／no_char／no_env／no_dir／no_ext）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), crypto = require('crypto');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as, envHost } = require('./load');
const { seed } = require('./aieval/seed');
const stub = require('./stubs/wx-server-sdk.js');
const MUT = process.env.D2671_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const IDX_MUT = {
  no_owner: [["p.indexOf(noOwner ? d : d + ownerSeg(me) + '/') === 0", "p.indexOf(d) === 0"]],
  no_char: [['([^?#%\\\\]+)$/.exec(fileID)', '(.+)$/.exec(fileID)'], ["m[2].indexOf('..') >= 0", 'false']],
  no_env: [['m[1] !== env ||', '']],
  no_dir: [["if (dirs.indexOf(dir) < 0) return fail('不支持的上传目录');", '']],
  no_ext: [["if (TICKET_EXT.indexOf(ext) < 0) return fail('不支持的文件类型');", '']]
};
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js')), ocr = require(path.join(AI, 'ocr.js'));
const seg = o => crypto.createHash('sha256').update(o).digest('hex').slice(0, 12);
let CALLS = 0, DL = 0;
llm._setModel(async p => { CALLS++; return { text: '```json\n' + JSON.stringify({ billNo: 'SECRET-K-9981', shipDate: '2026-10-01', truck: '晋A12345', rows: [{ spec: 'Φ16×9000', pieces: 1, weight: 2 }], total: 2 }) + '\n```', usage: { total_tokens: 5 } }; });
ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: [{ DetectedText: '发货单 SECRET-K-9981' }] }) });
stub.downloadFile = async () => { DL++; return { fileContent: Buffer.from('x') }; };
const call = async (who, body) => { as(who); return ai.main(body); };
const sh = (who, f) => call(who, { action: 'docShadow', kind: 'outBill', fileID: f, rule: null });
(async () => {
  seed(S);
  S.users.push({ _id: 'k2', _openid: 'o-k2', name: '库管乙', role: 'keeper', status: 'active', phoneVerified: true });
  // 1 发路径
  const t1 = await call('o-k', { action: 'upTicket', dir: 'outbill/', ext: 'jpg' });
  const t2 = await call('o-k2', { action: 'upTicket', dir: 'outbill/', ext: 'JPG' });
  const cp1 = t1.data && t1.data.cloudPath, cp2 = t2.data && t2.data.cloudPath;
  ok(t1.ok && new RegExp('^outbill/' + seg('o-k') + '/\\d+\\.jpg$').test(cp1), '1 upTicket 发 outbill/<本人段>/<毫秒>.jpg（' + cp1 + '）');
  ok(t2.ok && cp2 && cp2.indexOf('outbill/' + seg('o-k2') + '/') === 0 && cp2.indexOf(seg('o-k')) < 0, '1 另一人拿到的是另一人的段，两人不同');
  ok(!/o-k/.test(cp1) && /^outbill\/[0-9a-f]{12}\//.test(cp1), '1 路径里是 12 位 hex，不含 openid 原文');
  const bad = [['wxtask/', 'jpg'], ['../', 'jpg'], ['outbill/../x/', 'jpg'], ['', 'jpg'], [null, 'jpg'], ['outbill', 'jpg'], ['millocr/x/', 'jpg']];
  for (const [dir, ext] of bad) { const r = await call('o-k', { action: 'upTicket', dir, ext }); ok(r.ok === false, '1 upTicket 非法目录「' + dir + '」被拒'); }
  for (const ext of ['exe', 'js', 'jpg/../x', '', null, 'html']) { const r = await call('o-k', { action: 'upTicket', dir: 'outbill/', ext }); ok(r.ok === false, '1 upTicket 非法扩展名「' + ext + '」被拒'); }
  const tg = await call('o-g', { action: 'upTicket', dir: 'outbill/', ext: 'jpg' });
  ok(tg.ok === false, '1 客户不能要上传路径');
  const tb = await call('o-bT', { action: 'upTicket', dir: 'aifile/', ext: 'xlsx' });
  ok(tb.ok && new RegExp('^aifile/' + seg('o-bT') + '/\\d+\\.xlsx$').test((tb.data || tb).cloudPath || ''), '1 公司领导能要问 AI 传文件的上传路径（P83-2）');
  const tw = await call('o-g', { action: 'upTicket', dir: 'aifile/', ext: 'xlsx' });
  ok(tw.ok === false, '1 客户要问 AI 传文件路径照旧被拒');
  // 2 归属
  const fk = envHost() + cp1;
  CALLS = 0; DL = 0;
  const own = await sh('o-k', fk);
  const rd = await call('o-k', { action: 'qDoc', kind: 'outBill', fileID: fk });
  ok(own.ok !== false && rd.data && rd.data.status === 'done' && rd.data.ai && rd.data.ai.truck === '晋A12345', '2 库管用自己的 fileID：识别、读回都通过');
  CALLS = 0; DL = 0;
  const steal = await sh('o-k2', fk);
  const rd2 = await call('o-k2', { action: 'qDoc', kind: 'outBill', fileID: fk });
  ok(steal.ok === false && CALLS === 0 && DL === 0, '2 另一库管拿 k 的 fileID 调 docShadow：被拒、没下载、没问模型');
  ok(!(rd2.data && rd2.data.ai) && !/晋A12345/.test(JSON.stringify(rd2)), '2 另一库管 qDoc 读不到 k 那张单据的识别文字');
  // 3 路径花样
  const s = seg('o-k'), H = envHost();
  const evil = [
    ['%2e%2e 编码', H + 'outbill/' + s + '/%2e%2e/x/1.jpg'],
    ['百分号', H + 'outbill/' + s + '/a%20b.jpg'],
    ['反斜杠', H + 'outbill/' + s + '\\..\\x.jpg'],
    ['问号', H + 'outbill/' + s + '/1.jpg?x=1'],
    ['井号', H + 'outbill/' + s + '/1.jpg#x'],
    ['点点', H + 'outbill/' + s + '/../' + seg('o-k2') + '/1.jpg'],
    ['外环境号', 'cloud://other-env-1234.lab-1/outbill/' + s + '/1.jpg'],
    ['没有本人段', H + 'outbill/1.jpg'],
    ['别的目录', H + 'wxtask/' + s + '/1.jpg'],
    ['非 cloud 协议', 'https://x.com/outbill/' + s + '/1.jpg'],
    ['非字符串', 12345]
  ];
  for (const [n, f] of evil) { CALLS = 0; DL = 0; const r = await sh('o-k', f); ok(r.ok === false && CALLS === 0 && DL === 0, '3 docShadow 拒「' + n + '」（没下载、没问模型）'); }
  // 4 另外两个调用点
  const sk = await call('o-k2', { action: 'sheetKind', fileID: H + 'ship/' + seg('o-k') + '/1.xlsx' });
  ok(sk.ok === false && /只能识别本页刚上传的表格/.test(String(sk.error || sk.msg || sk.message || JSON.stringify(sk))), '4 sheetKind：别人的 fileID 被拒');
  const sn = await call('o-k2', { action: 'specNorm', fileID: H + 'lookup/' + seg('o-k') + '/1.jpg' });
  ok(sn.ok === false && /只能识别本页刚上传的清单/.test(JSON.stringify(sn)), '4 specNorm：别人的 fileID 被拒');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 抛错 ' + e.stack); console.log('共 ' + (N + 1) + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
