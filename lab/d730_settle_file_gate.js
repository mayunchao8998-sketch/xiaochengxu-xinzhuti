// d730 · 2026-10-04 文件类（任务书 §3.4 搜索/文件/OCR/导出）：settle 读文件的动作
// ① 只认本页上传目录下的文件（SETTLE_FILE_DIRS）——别人的 fileID（payproof/、export/、wenxi/）、乱串、带 .. 的一律拒，且一次都不下载
// ② 谁能识别/解析：客户、闻喜库、领导拒；岗位不对拒；拒的都不下载
// ③ 坏文件：空表、超大表、空图、超大图各回中文原因，不假成功
// ④ 下载失败：不回 ok:true，不回空结果
// ⑤（R1～R3 返修）action / fileID 只认字符串（数组、对象型的 action 不落到默认 parse 拿采购单价）；只认本环境（S.__env 注入）；带 % 的（%2e%2e）一律拒
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const st = load('cloudfunctions/settle/index.js');
// 识别密钥只配假值，空图/超大图在调腾讯云之前就该拦下；真图本演练不喂（不出网）
process.env.TENCENT_SECRET_ID = 'FAKE_ID'; process.env.TENCENT_SECRET_KEY = 'FAKE_KEY';
const stK = load('cloudfunctions/settle/index.js');
delete process.env.TENCENT_SECRET_ID; delete process.env.TENCENT_SECRET_KEY;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'FAKE_o-' + id, name: 'FAKE_人' + id, role, status: 'active', phoneVerified: true }, x || {});
S.__env = 'FAKE-env1';                      // 本演练的环境号（服务端取 getWXContext().ENV）
const H = 'cloud://FAKE-env1.FAKE-bkt/';    // 本环境的 fileID 前缀
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('pu', 'purchase'), U('sa', 'sales'), U('k', 'keeper'), U('ad', 'admin'), U('b', 'boss'), U('wx', 'wenxi'),
    U('g', 'guest', { company: 'FAKE_甲客户', companyKey: 'FAKE_甲客户', companyRole: 'staff' })];
  ['orders', 'requests', 'counters', 'oplogs', 'reqResults', 'switches', 'settlements', 'invoices'].forEach(c => { S[c] = []; });
}
let dl = 0, dlImpl = async () => ({ fileContent: Buffer.alloc(0) });
const D0 = stub.downloadFile;
stub.downloadFile = async function (o) { dl++; return dlImpl(o); };
const MUST = ['apply', 'invoiceApply', 'invoiceUnapply'];
const call = async (mod, who, ev) => { as(who); return mod.main(Object.assign({ _rawFiles: true }, MUST.indexOf(ev.action) >= 0 ? { reqId: 'r' + 'a'.repeat(32) } : {}, ev)); };
const FILE_MSG = '只能处理本页刚上传的文件，请重新上传';
(async () => {
  console.log('\n【d730】settle 读文件：目录白名单、岗位、坏文件、下载失败');
  // 演练自带一份目录表（取自小程序端 cloudPath），不从被测代码里读——撤掉修复时断言照样有东西可测
  const DIRS = { lookupStock: ['lookup/'], ocrPrice: ['ocr/'], ocrMill: ['millocr/'], sniff: ['ship/', 'settle/'], parse: ['ship/', 'settle/'], apply: ['ship/', 'settle/'],
    priceParse: ['ship/', 'settle/'], shipParse: ['ship/', 'settle/'], warehouseRecon: ['ship/', 'settle/'], stmtSniff: ['ship/', 'settle/'], stmtExport: ['ship/', 'settle/'], stmtRecon: ['ship/', 'settle/'], stmtLog: ['ship/', 'settle/'], invoiceParse: ['invoice/'], invoiceApply: ['invoice/'], invoiceUnapply: ['invoice/'],
    saleInvoiceParse: ['saleinv/'], ocrSaleInvoice: ['saleinvocr/'], ocrOutBill: ['outbill/'], outParse: ['outdoc/'], planParse: ['plan/'], saleQuoteParse: ['quote/'], ocrSaleQuote: ['quote/'] };
  const acts = Object.keys(DIRS);
  ok(JSON.stringify(st.SETTLE_FILE_DIRS || {}) === JSON.stringify(DIRS), '服务端白名单与演练对照表一致（23 个读文件动作）');

  // ① 别人的 / 乱的 fileID：每个动作一律拒、不下载
  const BADS = ['cloud://FAKE_env/payproof/FAKE_流水.jpg', 'cloud://FAKE_env/export/FAKE_成本.xlsx', 'cloud://FAKE_env/exports/FAKE_表.xlsx',
    'cloud://FAKE_env/wenxi/FAKE_单号/bill.jpg', 'FAKE_乱串', '', null, 'cloud://FAKE_env/ship/../payproof/FAKE_流水.jpg',
    'https://FAKE.example/ship/a.xlsx', 'cloud://FAKE_env/FAKE_ship/a.xlsx'];
  const miss = [];
  for (const a of acts) {
    for (const f of BADS) {
      seed(); dl = 0;
      const r = await call(st, 'FAKE_o-ad', { action: a, fileID: f, isImage: true });
      if (r.ok || r.msg !== FILE_MSG || dl) miss.push(a + ' ' + JSON.stringify(f) + '：' + (r.ok ? 'ok' : r.msg) + ' 下载' + dl);
    }
  }
  ok(!miss.length, '★ 23 个读文件动作 × 10 种别人的/乱的 fileID：一律「只能处理本页刚上传的文件」、一次都不下载' + (miss.length ? '｜' + miss.slice(0, 6).join('｜') + '…共' + miss.length : ''));
  // 跨动作串目录：物采把发票目录的文件喂给发货表解析、库管把车辆照片喂给出库单识别
  seed(); dl = 0; const x1 = await call(st, 'FAKE_o-pu', { action: 'shipParse', fileID: 'cloud://FAKE_env/invoice/FAKE.zip' });
  seed(); dl = 0; const x2 = await call(st, 'FAKE_o-k', { action: 'ocrOutBill', fileID: 'cloud://FAKE_env/carphoto/FAKE.jpg' });
  ok(x1.msg === FILE_MSG && x2.msg === FILE_MSG && !dl, '★ 串目录（发票包喂发货表、车辆照喂出库单识别）同样拒（' + x1.msg + ' / ' + x2.msg + '）');

  // 本页目录照常下载（白名单不误伤）
  const pass = [];
  for (const a of acts) {
    seed(); dl = 0;
    await call(st, 'FAKE_o-ad', { action: a, fileID: H + DIRS[a][0] + 'FAKE_' + a + '.xlsx' });
    if (!dl && ['lookupStock', 'ocrPrice', 'ocrMill', 'ocrSaleInvoice', 'ocrOutBill', 'ocrSaleQuote'].indexOf(a) < 0) pass.push(a);
  }
  ok(!pass.length, '本页目录下的文件照常去下载（非识别类动作）' + (pass.length ? '｜没下载：' + pass.join('、') : ''));

  // ② 岗位：客户、闻喜库、领导碰 sniff / lookupStock 拒；岗位不对的拒；都不下载
  const roleMiss = [];
  for (const who of ['FAKE_o-g', 'FAKE_o-wx', 'FAKE_o-b']) {
    for (const a of ['sniff', 'lookupStock', 'ocrPrice', 'parse', 'ocrOutBill', 'outParse']) {
      seed(); dl = 0; const r = await call(st, who, { action: a, fileID: H + DIRS[a][0] + 'a.xlsx' });
      if (r.ok || dl) roleMiss.push(who + ' ' + a + '：' + (r.ok ? 'ok' : r.msg) + ' 下载' + dl);
    }
  }
  for (const [who, a] of [['FAKE_o-sa', 'parse'], ['FAKE_o-sa', 'ocrPrice'], ['FAKE_o-k', 'shipParse'], ['FAKE_o-k', 'invoiceParse'], ['FAKE_o-pu', 'ocrOutBill'], ['FAKE_o-pu', 'outParse'], ['FAKE_o-k', 'saleInvoiceParse']]) {
    seed(); dl = 0; const r = await call(st, who, { action: a, fileID: H + DIRS[a][0] + 'a.xlsx' });
    if (r.ok || dl || !/仅限/.test(r.msg || '')) roleMiss.push(who + ' ' + a + '：' + (r.ok ? 'ok' : r.msg) + ' 下载' + dl);
  }
  ok(!roleMiss.length, '★ 客户 / 闻喜库 / 领导碰识别查库存一律拒；业务经理解析建龙结算单、库管解析发货表等跨岗一律拒；拒的都不下载' + (roleMiss.length ? '｜' + roleMiss.join('｜') : ''));
  seed(); const ua = await call(st, 'FAKE_o-ad', { action: 'constructor', fileID: H + 'ship/a.xlsx' });
  ok(!ua.ok && /不认识/.test(ua.msg), '乱写动作名不落到默认解析（' + ua.msg + '）');

  // ⑤ R1：数组 / 对象型的 action——原来 String(['lookupStock']) 过了岗位闸和目录闸，后面 === 一个不中，掉进默认 parse（库管、业务经理拿到采购单价）
  const actMiss = [];
  for (const who of ['FAKE_o-k', 'FAKE_o-sa', 'FAKE_o-pu', 'FAKE_o-ad']) {
    for (const act of [['lookupStock'], ['sniff'], ['parse'], { toString: () => 'lookupStock' }, ['ocrOutBill'], 1]) {
      seed(); dl = 0;
      dlImpl = async () => ({ fileContent: Buffer.from('FAKE') });
      const r = await call(st, who, { action: act, fileID: H + 'ship/FAKE_结算单.xlsx' });
      if (r.ok || dl || r.msg !== '不认识的操作') actMiss.push(who + ' ' + JSON.stringify(act) + '：' + (r.ok ? 'ok' : r.msg) + ' 下载' + dl);
    }
  }
  ok(!actMiss.length, '★ R1 数组 / 对象 / 数字型 action（[\'lookupStock\']、{toString} 等）：一律「不认识的操作」，不下载、不落默认 parse' + (actMiss.length ? '｜' + actMiss.slice(0, 4).join('｜') : ''));
  // R1：fileID 只认字符串（数组、对象里包一个本页目录的 ID 也拒、不下载）
  const fidMiss = [];
  for (const f of [[H + 'ship/a.xlsx'], { toString: () => H + 'ship/a.xlsx' }, [H + 'ocr/a.jpg']]) {
    for (const a of ['sniff', 'shipParse', 'ocrPrice', 'parse']) {
      seed(); dl = 0; const r = await call(st, 'FAKE_o-ad', { action: a, fileID: f });
      if (r.ok || dl || r.msg !== FILE_MSG) fidMiss.push(a + ' ' + JSON.stringify(f) + '：' + (r.ok ? 'ok' : r.msg) + ' 下载' + dl);
    }
  }
  ok(!fidMiss.length, '★ R1 数组 / 对象型 fileID：一律「只能处理本页刚上传的文件」、不下载' + (fidMiss.length ? '｜' + fidMiss.join('｜') : ''));
  // R2：别的环境的同目录路径拒；环境号做前缀 / 后缀的长得像也拒
  const envMiss = [];
  for (const a of acts) {
    for (const h of ['cloud://FAKE-env2.FAKE-bkt/', 'cloud://FAKE-env1x.FAKE-bkt/', 'cloud://xFAKE-env1.FAKE-bkt/', 'cloud://FAKE-env1/', 'cloud://FAKE-bkt.FAKE-env1/']) {
      seed(); dl = 0; const r = await call(st, 'FAKE_o-ad', { action: a, fileID: h + DIRS[a][0] + 'FAKE.xlsx' });
      if (r.ok || dl || r.msg !== FILE_MSG) envMiss.push(a + ' ' + h + '：' + (r.ok ? 'ok' : r.msg) + ' 下载' + dl);
    }
  }
  ok(!envMiss.length, '★ R2 23 个动作 × 别的环境（同目录）、环境号加前后缀、缺桶名：一律拒、不下载' + (envMiss.length ? '｜' + envMiss.slice(0, 4).join('｜') + '…共' + envMiss.length : ''));
  // 取不到环境号：一律不认（不退回放行）
  { const e0 = S.__env; S.__env = ''; seed(); dl = 0; const r = await call(st, 'FAKE_o-ad', { action: 'sniff', fileID: 'cloud://.FAKE-bkt/ship/a.xlsx' }); S.__env = e0;
    ok(!r.ok && r.msg === FILE_MSG && !dl, 'R2 取不到环境号：不放行（' + r.msg + '）'); }
  // R3：URL 编码——%2e%2e 绕 ..、%2F 换斜杠、单个 %
  const encMiss = [];
  for (const a of acts) {
    for (const t of ['%2e%2e/payproof/FAKE.jpg', '%2E%2E/export/FAKE.xlsx', '%2e%2e%2fpayproof%2fFAKE.jpg', 'FAKE%20a.xlsx', 'x%']) {
      seed(); dl = 0; const r = await call(st, 'FAKE_o-ad', { action: a, fileID: H + DIRS[a][0] + t });
      if (r.ok || dl || r.msg !== FILE_MSG) encMiss.push(a + ' ' + t + '：' + (r.ok ? 'ok' : r.msg) + ' 下载' + dl);
    }
  }
  ok(!encMiss.length, '★ R3 23 个动作 × 带 % 的路径（%2e%2e、%2E%2E、%2f、%20、尾 %）：一律拒、不下载' + (encMiss.length ? '｜' + encMiss.slice(0, 4).join('｜') + '…共' + encMiss.length : ''));
  dlImpl = async () => ({ fileContent: Buffer.alloc(0) });

  // ③ 坏文件
  const SHEET = H + 'ship/FAKE.xlsx';
  seed(); dlImpl = async () => ({ fileContent: Buffer.alloc(0) });
  const e0 = await call(st, 'FAKE_o-pu', { action: 'sniff', fileID: SHEET });
  ok(!e0.ok && /为空或已损坏/.test(e0.msg), '空表：说「文件为空或已损坏」（' + e0.msg + '）');
  seed(); dlImpl = async () => ({ fileContent: Buffer.alloc(20 * 1024 * 1024 + 1, 0x50) });
  const e1 = await call(st, 'FAKE_o-pu', { action: 'sniff', fileID: SHEET });
  ok(!e1.ok && /文件太大/.test(e1.msg), '★ 超过 20MB 的表：不硬解析，说「文件太大」（' + String(e1.msg).slice(0, 40) + '）');
  seed(); dlImpl = async () => ({ fileContent: Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]) });
  const e2 = await call(st, 'FAKE_o-pu', { action: 'shipParse', fileID: SHEET });
  ok(!e2.ok && /JPG/.test(e2.msg), '格式不对（图片当表传）：说清是图片（' + e2.msg + '）');
  const IMG = H + 'ocr/FAKE.jpg';
  seed(); dlImpl = async () => ({ fileContent: Buffer.alloc(0) });
  const i0 = await call(stK, 'FAKE_o-pu', { action: 'ocrPrice', fileID: IMG });
  ok(!i0.ok && /图片是空的/.test(i0.msg), '★ 空图：不白调付费识别，说「图片是空的」（' + i0.msg + '）');
  seed(); dlImpl = async () => ({ fileContent: Buffer.alloc(7 * 1024 * 1024 + 1, 0x41) });
  const i1 = await call(stK, 'FAKE_o-pu', { action: 'ocrPrice', fileID: IMG });
  ok(!i1.ok && /图片太大/.test(i1.msg), '★ 超过 7MB 的图：说「图片太大」（' + i1.msg + '）');

  // ④ 下载失败：不假成功、不当空
  const failMiss = [];
  for (const [who, a] of [['FAKE_o-pu', 'sniff'], ['FAKE_o-pu', 'shipParse'], ['FAKE_o-pu', 'parse'], ['FAKE_o-sa', 'outParse'], ['FAKE_o-k', 'lookupStock'], ['FAKE_o-sa', 'saleInvoiceParse'], ['FAKE_o-pu', 'invoiceParse']]) {
    seed(); dlImpl = async () => { const e = new Error('storage download timeout'); e.errCode = -501001; throw e; };
    const r = await call(st, who, { action: a, fileID: H + DIRS[a][0] + 'a.xlsx' });
    if (r.ok || !r.msg || /download|timeout|Error/i.test(r.msg) || Array.isArray(r.rows) || Array.isArray(r.data)) failMiss.push(a + '：' + JSON.stringify(r).slice(0, 80));
  }
  ok(!failMiss.length, '★ 下载超时：七个读文件动作都回失败（中文、不露英文原话），不回 ok、不回空列表' + (failMiss.length ? '｜' + failMiss.join('｜') : ''));

  stub.downloadFile = D0;
  console.log(bad ? '\n❌ d730 有 ' + bad + ' 条没过' : '\n✅ d730 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
