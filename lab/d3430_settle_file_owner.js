// -*- coding: utf-8 -*-
// d3430 · C035 遗留（u1023-misc）：settle 读文件的动作要核上传人。
// ① ocrOutBill：只认「outbill/ + 本人段 + /」下的文件（本人段＝sha256(openid) 前 12 位，同 ai.upTicket）；别人的段、没有本人段的老路径、空文件名一律拒，且一次都不下载
// ② 其余读文件动作：路径若是带本人段的形态（目录 + 12 位 hex + /），那一段必须是本人的；不带本人段的老路径照旧只核目录（不误伤没改上传页的）
// ③ 出库单照片三个上传页（detail／planexport／pickup-tool）全部走 AI.upPath('outbill/')，不再有 'outbill/' + Date.now() 的老写法
// 反证：D3430_MUT=<k> 重跑，撤掉对应修复必须有断言变红（k：no_strict／no_form／no_seg）。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), crypto = require('crypto'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const MUT = process.env.D3430_MUT || '';
const MUTS = {
  no_strict: [["const strict = SETTLE_OWNER_STRICT.indexOf(act) >= 0;", "const strict = false;"]],
  no_form: [["return m ? (!!seg && m[1] === seg) : true;", "return true;"]],
  no_seg: [["return !!seg && rest.indexOf(seg + '/') === 0 && rest.length > seg.length + 1;", "return rest.length > 0;"]]
};
const st = load('cloudfunctions/settle/index.js', MUTS[MUT] ? { replace: MUTS[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const U = (id, role) => ({ _id: 'u-' + id, _openid: 'FAKE_o-' + id, name: 'FAKE_人' + id, role, status: 'active', phoneVerified: true });
S.__env = 'FAKE-env1';
const H = 'cloud://FAKE-env1.FAKE-bkt/';
const seg = o => crypto.createHash('sha256').update(o).digest('hex').slice(0, 12);
const FILE_MSG = '只能处理本页刚上传的文件，请重新上传';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('k2', 'keeper'), U('sa', 'sales'), U('pu', 'purchase'), U('ad', 'admin')];
  ['orders', 'requests', 'counters', 'oplogs', 'reqResults', 'switches', 'settlements', 'invoices'].forEach(c => { S[c] = []; });
}
let dl = 0;
stub.downloadFile = async function () { dl++; return { fileContent: Buffer.alloc(0) }; };
const call = async (who, ev) => { as(who); dl = 0; return st.main(Object.assign({ _rawFiles: true }, ev)); };
const passes = r => !(r && r.msg === FILE_MSG);   // 过了文件闸（后面识别因空文件等失败不算）
(async () => {
  seed();
  const kS = seg('FAKE_o-k'), k2S = seg('FAKE_o-k2');
  ok(st.settleOwnerSeg('FAKE_o-k') === kS && Array.isArray(st.SETTLE_OWNER_STRICT) && st.SETTLE_OWNER_STRICT.indexOf('ocrOutBill') >= 0, '本人段算法与 ai.upTicket 同（sha256 前 12 位）；ocrOutBill 在严格名单里');
  // ① ocrOutBill
  let r = await call('FAKE_o-k', { action: 'ocrOutBill', fileID: H + 'outbill/' + kS + '/1700000000000.jpg' });
  ok(passes(r), '1 库管 k 自己传的（本人段）过文件闸：' + (r.msg || r.ok));
  r = await call('FAKE_o-k2', { action: 'ocrOutBill', fileID: H + 'outbill/' + kS + '/1700000000000.jpg' });
  ok(r.msg === FILE_MSG && !dl && !r.ok, '1 ★ 库管 k2 拿 k 的 fileID 识别：拒、不下载（' + r.msg + '）');
  r = await call('FAKE_o-ad', { action: 'ocrOutBill', fileID: H + 'outbill/' + kS + '/1700000000000.jpg' });
  ok(r.msg === FILE_MSG && !dl, '1 ★ 运维也不能拿别人的段（文件归属不看岗位）');
  r = await call('FAKE_o-k', { action: 'ocrOutBill', fileID: H + 'outbill/1700000000000.jpg' });
  ok(r.msg === FILE_MSG && !dl, '1 ★ 没有本人段的老路径（outbill/<毫秒>.jpg）：拒、不下载');
  r = await call('FAKE_o-k', { action: 'ocrOutBill', fileID: H + 'outbill/' + k2S + '/a.jpg' });
  ok(r.msg === FILE_MSG && !dl, '1 别人的另一个段：拒');
  r = await call('FAKE_o-k', { action: 'ocrOutBill', fileID: H + 'outbill/' + kS + '/' });
  ok(r.msg === FILE_MSG && !dl, '1 只有本人段没有文件名：拒');
  r = await call('FAKE_o-k', { action: 'ocrOutBill', fileID: H + 'outbill/' + kS + '/../' + k2S + '/a.jpg' });
  ok(r.msg === FILE_MSG && !dl, '1 本人段后接 .. 绕到别人的段：拒');
  r = await call('FAKE_o-k', { action: 'ocrOutBill', fileID: H + 'outbill/' + kS + '%2f..%2f' + k2S + '/a.jpg' });
  ok(r.msg === FILE_MSG && !dl, '1 编码绕过（%）：拒');
  r = await call('FAKE_o-k', { action: 'ocrOutBill', fileID: H + 'carphoto/' + kS + '/a.jpg' });
  ok(r.msg === FILE_MSG && !dl, '1 本人段挂在别的目录下：拒');
  // ② 其余动作
  r = await call('FAKE_o-pu', { action: 'shipParse', fileID: H + 'ship/' + seg('FAKE_o-pu') + '/a.xlsx' });
  ok(passes(r), '2 物采自己带本人段的发货表：过');
  r = await call('FAKE_o-pu', { action: 'shipParse', fileID: H + 'ship/' + seg('FAKE_o-ad') + '/a.xlsx' });
  ok(r.msg === FILE_MSG && !dl, '2 ★ 物采拿别人（带本人段）的发货表：拒、不下载');
  r = await call('FAKE_o-pu', { action: 'shipParse', fileID: H + 'ship/1700000000000.xlsx' });
  ok(passes(r), '2 不带本人段的老路径照旧只核目录（不误伤没改的上传页）');
  r = await call('FAKE_o-pu', { action: 'shipParse', fileID: H + 'settle/ab12cd34ef56/a.xlsx' });
  ok(r.msg === FILE_MSG && !dl, '2 另一目录下同形态的别人的段：拒');
  r = await call('FAKE_o-sa', { action: 'lookupStock', fileID: H + 'lookup/' + kS + '/a.png', isImage: true });
  ok(r.msg === FILE_MSG && !dl, '2 ★ 业务经理拿库管的 lookup/ 文件查库存：拒');
  r = await call('FAKE_o-sa', { action: 'lookupStock', fileID: H + 'lookup/' + seg('FAKE_o-sa') + '/a.png', isImage: true });
  ok(passes(r), '2 业务经理自己的 lookup/ 文件：过');
  r = await call('FAKE_o-sa', { action: 'ocrSaleInvoice', fileID: H + 'saleinvocr/' + kS + '/a.png' });
  ok(r.msg === FILE_MSG && !dl, '2 ★ 别人的 saleinvocr/ 段：拒');
  // 没传 openid 直接调函数：认不出人，严格动作和带段形态一律拒
  ok(st.settleFileOk('ocrOutBill', H + 'outbill/' + kS + '/a.jpg') === false && st.settleFileOk('shipParse', H + 'ship/' + kS + '/a.xlsx') === false && st.settleFileOk('shipParse', H + 'ship/a.xlsx') === true, '2 认不出人（没传 openid）：严格动作与带段形态拒，老路径照旧');
  // ③ 三个上传页
  const rd = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8').replace(/\/\/[^\n]*/g, '');
  for (const p of ['pages/detail/index.js', 'pages/planexport/index.js', 'pages/pickup-tool/logic.js']) {
    const t = rd(p);
    ok(/AI\.upPath\('outbill\/', 'jpg'\)/.test(t) && !/'outbill\/'\s*\+\s*Date\.now/.test(t) && /const AI = require\('\.\.\/\.\.\/utils\/ai\.js'\)/.test(fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8')), '3 ' + p + ' 出库单照片走 AI.upPath 带本人段');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常：' + (e && e.stack || e)); console.log('共 ' + (N + 1) + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
