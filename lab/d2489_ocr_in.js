// 演练 d2489 · 问044 拍照识别填数：入库登记单据（inBill）、进项发票（inInvoice）
// 守的硬原则：新两类只给库管/物采/运维；客户、领导、闻喜库、无关岗位一律拒；识别结果按人隔离；
// 留痕 edited（识别值与终值不同的格）、unconfirmed（提交时未确认的数字格）只由云端写；重拍不覆盖人已改的格。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as, stub, envHost } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const MP = path.join(__dirname, '..', 'miniprogram', 'utils');
const llm = require(path.join(AI, 'llm.js'));
const ocr = require(path.join(AI, 'ocr.js'));
const doc = require(path.join(AI, 'doc.js'));
const fs = require('fs');

let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/入库登记单据/.test(sys)) return { text: JSON.stringify({ truck: '晋a12345', ticketNo: 'RK 0088', party: '建龙钢铁', rows: [{ spec: 'Φ16×9000', pieces: 40, weight: 30.1234, heat: 'a1b2' }, { spec: 'Φ99×9000', pieces: 3, weight: 5 }] }), usage: { total_tokens: 30 } };
  if (/增值税发票/.test(sys)) return { text: JSON.stringify({ no: '12345678', date: '2026-10-01', inc: 11300, tax: 1300 }), usage: { total_tokens: 30 } };
  return { text: '{}', usage: { total_tokens: 1 } };
});
ocr._setClient({
  GeneralBasicOCR: async () => ({ TextDetections: ['到货入库单 RK0088', '晋A12345', 'Φ16×9000 40 30.123'].map((t, i) => ({ DetectedText: t, Polygon: [{ X: 10, Y: 10 + i * 30 }, { X: 200, Y: 10 + i * 30 }, { X: 200, Y: 30 + i * 30 }, { X: 10, Y: 30 + i * 30 }] })) })
});
stub.downloadFile = async ({ fileID }) => ({ fileContent: Buffer.from(fileID + '|x') });

// 2026-10-18 C035：服务端按上传人核 fileID（<目录><sha256(openid)前12位>/…）并核环境号；桩路径改成合法的带本人段路径，断言不动
const seg = o => require('crypto').createHash('sha256').update(String(o)).digest('hex').slice(0, 12);
const F = (o, p) => envHost() + p.replace(/^([a-z]+\/)/, '$1' + seg(o) + '/');
const BILL = o => F(o, 'inbill/1.jpg'), INV = o => F(o, 'invphoto/1.jpg');
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const u = (id, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true, company: '山西建投物资贸易有限公司', orgUnit: '物资贸易总部' }, extra || {});
  S.users = [u('g', 'guest', { company: '山西立昂钢铁有限公司' }), u('s', 'sales'), u('b', 'boss', { orgUnit: '公司领导' }), u('a', 'admin', { _openid: undefined, uid: 'o-a', phoneVerified: false }),
    u('w', 'wenxi'), u('p', 'purchase'), u('k', 'keeper'), u('k2', 'keeper')];
  S.prices = []; S.orders = []; S.plans = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 500000 }]; S.requests = []; S.oplogs = []; S.counters = [];
  ['ailogs', 'aichecks', 'aipredicts', 'aidocs', 'aidaily', 'aiconfig'].forEach(c => { S[c] = []; });
}
const mk = opts => { const ai = load('cloudfunctions/ai/index.js', opts); return async (o, ev) => { as(o); return ai.main(ev); }; };

(async () => {
  console.log('\n【d2489】问044 拍照识别：入库单据、进项发票');
  seed();
  let call = mk();
  const sh = (o, kind, f) => call(o, { action: 'docShadow', kind, fileID: f, rule: null });
  const cf = (o, kind, f, final, un) => call(o, { action: 'docConfirm', kind, fileID: f, final, adopted: [], unconfirmed: un });

  console.log('\n══ ① 权限 ══');
  let r;
  for (const [o, nm] of [['o-g', '客户'], ['o-b', '领导'], ['o-w', '闻喜库'], ['o-s', '业务经理(无关岗位)']]) {
    r = await sh(o, 'inBill', BILL(o)); ok(!r.ok, nm + ' 不能识别入库单据（' + r.msg + '）');
    r = await sh(o, 'inInvoice', INV(o)); ok(!r.ok, nm + ' 不能识别进项发票（' + r.msg + '）');
  }
  r = await sh('o-p', 'inBill', BILL('o-p')); ok(!r.ok && /无权/.test(r.msg), '物采不能识别入库单据（库管的单据）');
  r = await sh('o-k', 'inInvoice', INV('o-k')); ok(!r.ok && /无权/.test(r.msg), '库管不能识别进项发票（物采的单据）');
  r = await sh('o-k', 'inBill', BILL('o-k')); ok(r.ok && r.data.status === 'done', '库管可识别入库单据');
  r = await sh('o-p', 'inInvoice', INV('o-p')); ok(r.ok && r.data.status === 'done', '物采可识别进项发票');
  r = await sh('o-a', 'inBill', BILL('o-a')); ok(r.ok, '运维可识别入库单据');
  r = await sh('o-a', 'inInvoice', INV('o-a')); ok(r.ok, '运维可识别进项发票');
  r = await sh('o-k', 'inBill', F('o-k', 'outbill/1.jpg')); ok(!r.ok && /本页刚上传/.test(r.msg), '入库单据只认 inbill/ 目录的图');
  r = await sh('o-p', 'inInvoice', F('o-p', 'inbill/1.jpg')); ok(!r.ok && /本页刚上传/.test(r.msg), '进项发票只认 invphoto/ 目录的图');
  ok(doc.KINDS.inBill.roles.join() === 'keeper,admin' && doc.KINDS.inInvoice.roles.join() === 'purchase,admin', '角色表：inBill=库管+运维，inInvoice=物采+运维');

  console.log('\n══ ② 识别结果与按人隔离 ══');
  r = await call('o-k', { action: 'qDoc', kind: 'inBill', fileID: BILL('o-k') });
  ok(r.data.status === 'done' && r.data.ai.truck === '晋A12345' && r.data.ai.rows[0].weight === 30.123 && r.data.ai.rows[0].heat === 'A1B2', '入库单据归一：车牌大写、吨 3 位、炉号大写');
  ok(r.data.ai.rows[1].spec === null && r.data.low.indexOf('rows.1.spec') >= 0, '非法规格 Φ99 置空并标待核对');
  r = await call('o-p', { action: 'qDoc', kind: 'inInvoice', fileID: INV('o-p') });
  ok(r.data.ai.no === '12345678' && r.data.ai.inc === 11300 && r.data.ai.tax === 1300, '进项发票归一：号码、价税合计、税额');
  r = await call('o-k2', { action: 'qDoc', kind: 'inBill', fileID: BILL('o-k') });   // 读库管那份的 fileID
  ok(r.data.status === 'none' && !r.data.ai, '另一库管读不到原主的识别');
  await sh('o-k2', 'inBill', BILL('o-k2'));
  r = await call('o-k', { action: 'qDoc', kind: 'inBill', fileID: BILL('o-k') });
  ok(r.data.status === 'done' && r.data.ai, '另一库管重跑同一 fileID，原主结果不被盖');
  r = await cf('o-k2', 'inBill', BILL('o-k2'), { truck: '晋A12345' }, []);
  ok(r.ok && r.data.recorded === true, '另一库管确认的是自己那条');
  const rowsK = S.aidocs.filter(d => d.kind === 'inBill');
  ok(rowsK.length === 3 && new Set(rowsK.map(d => d._id)).size === 3, '按人分开存：库管、库管二、运维各一条（' + rowsK.length + '）');

  console.log('\n══ ③ 留痕 edited / unconfirmed ══');
  const final = { truck: '晋A12345', ticketNo: 'RK0089', party: '建龙钢铁', rows: [{ spec: 'Φ16×9000', pieces: 40, weight: 30.2, heat: 'A1B2' }, { spec: '', pieces: 3, weight: 5 }] };
  r = await cf('o-k', 'inBill', BILL('o-k'), final, ['rows.0.weight', 'rows.0.pieces', 'rows.0.weight', '../x', 'a b', '<script>']);
  const f = r.data.edited.map(e => e.field).sort().join();
  ok(r.ok && f === 'rows.0.weight,ticketNo', '只记识别值与终值不同的格：' + f);
  const ew = r.data.edited.find(e => e.field === 'rows.0.weight');
  ok(ew && ew.ai === 30.123 && ew.final === 30.2, 'edited 带识别值与终值');
  ok(r.data.unconfirmed.join() === 'rows.0.weight,rows.0.pieces', '未确认字段名去重、非法名丢弃：' + r.data.unconfirmed.join());
  const rec = S.aidocs.find(d => d.kind === 'inBill' && d.openid === 'o-k');
  ok(rec && rec.edited.length === 2 && rec.unconfirmed.length === 2, '落库的留痕同返回');
  ok(rec.edited.every(e => e.field !== 'rows.1.spec'), '识别没认出的格（空）不算被人改');
  r = await cf('o-p', 'inInvoice', INV('o-p'), { no: '12345678', date: '2026-10-01', inc: 11300, tax: 1300 }, []);
  ok(r.data.edited.length === 0 && r.data.unconfirmed.length === 0, '全按识别：edited、unconfirmed 皆空');
  r = await cf('o-p', 'inInvoice', INV('o-p'), { no: '12345678', date: '2026-10-02', inc: 11300.001, tax: 1200 }, 'tax');
  ok(r.data.edited.map(e => e.field).sort().join() === 'date,tax' && r.data.unconfirmed.length === 0, '金额误差 0.005 内不算改；unconfirmed 传非数组按空：' + r.data.edited.map(e => e.field).join());
  const many = []; for (let i = 0; i < 150; i++) many.push('rows.' + i + '.weight');
  r = await cf('o-k', 'inBill', BILL('o-k'), final, many); ok(r.data.unconfirmed.length === 100, 'unconfirmed 最多留 100 个');
  r = await call('o-k2', { action: 'docConfirm', kind: 'inBill', fileID: BILL('o-k2'), final, adopted: [], unconfirmed: ['truck'] });
  ok(r.ok, '另一库管确认自己那条不报错');
  const before = JSON.stringify(S.aidocs.find(d => d.kind === 'inBill' && d.openid === 'o-k').edited);
  r = await cf('o-s', 'inBill', BILL('o-k'), final, []); ok(r.ok && r.data.recorded === false, '无识别记录的人确认：不记（不能给别人的识别写留痕）');
  ok(JSON.stringify(S.aidocs.find(d => d.kind === 'inBill' && d.openid === 'o-k').edited) === before, '别人确认动不了原主的留痕');

  console.log('\n══ ④ 撤修反证（把守卫去掉，对应断言必须变红） ══');
  const origRoles = doc.KINDS.inBill.roles;
  doc.KINDS.inBill.roles = ['keeper', 'admin', 'sales'];
  seed(); call = mk();
  r = await sh('o-s', 'inBill', BILL('o-s')); ok(r.ok, '反证：放开 inBill 角色后业务经理能识别（说明上面的拒绝断言真在守这条）');
  doc.KINDS.inBill.roles = origRoles; seed(); call = mk();
  const origEdited = doc.editedOf;
  doc.editedOf = () => []; 
  await sh('o-k', 'inBill', BILL('o-k')); r = await cf('o-k', 'inBill', BILL('o-k'), final, []);
  ok(r.data.edited.length === 0, '反证：editedOf 被改空后留痕为空（说明 edited 断言真在守云端比对）');
  doc.editedOf = origEdited;
  const origClean = doc.cleanFieldNames;
  doc.cleanFieldNames = v => (Array.isArray(v) ? v.map(String) : []);
  seed(); call = mk(); await sh('o-k', 'inBill', BILL('o-k')); r = await cf('o-k', 'inBill', BILL('o-k'), final, ['../x']);
  ok(r.data.unconfirmed.indexOf('../x') >= 0, '反证：去掉清洗后非法字段名混入（说明清洗断言有效）');
  doc.cleanFieldNames = origClean; seed(); call = mk();
  const dirsSrc = fs.readFileSync(path.join(AI, 'index.js'), 'utf8');
  ok(/inBill:\s*\['inbill\/'\]/.test(dirsSrc) && /inInvoice:\s*\['invphoto\/'\]/.test(dirsSrc), '上传目录表里有 inbill/、invphoto/');
  let dirsLoose;
  try { const a2 = load('cloudfunctions/ai/index.js', { replace: [{ from: "inBill: ['inbill/']", to: "inBill: ['']" }] }); as('o-k'); dirsLoose = await a2.main({ action: 'docShadow', kind: 'inBill', fileID: envHost() + seg('o-k') + '/outbill-1.jpg', rule: null }); } catch (e) { dirsLoose = { ok: false, msg: String(e.message) }; }
  ok(dirsLoose.ok === true, '反证：目录限制放开后别目录图片被收（说明目录断言有效）');

  console.log('\n══ ⑤ 重拍不覆盖人已改的格（前端纯函数） ══');
  const OM = require(path.join(MP, 'ocrmark.js')), OW = require(path.join(MP, 'ocrwb.js'));
  const paths = ['billNo', 'rows.0.weight', 'rows.1.weight'];
  const ai1 = { billNo: 'A1', rows: [{ weight: '10.000' }, { weight: '20.000' }] };
  let m = OM.fresh(paths, ai1, [], {});
  ok(OM.counts(m).ai === 3 && OM.stained(m) === 0, '识别出的格只挂小标，不整格染色（问078）');
  m = OM.edit(m, 'rows.0.weight', '10.500');
  ok(m.rows_0_weight.st === 'edit' && m.rows_0_weight.tx === '识别 10.000', '人改后该格为已改，小标写识别原值');
  const m2 = OM.retake(m, OM.fresh(paths, { billNo: 'A2', rows: [{ weight: '11.000' }, { weight: '21.000' }] }, [], {}), {});
  ok(m2.rows_0_weight.st === 'edit' && m2.rows_0_weight.av === '10.000' && m2.rows_1_weight.av === '21.000' && m2.billNo.av === 'A2', '重拍：已改格保留，其余换成新识别');
  const bk = OW.build({ billNo: 'A2', rows: [{ spec: 'Φ16' }, { spec: 'Φ12' }], sumOk: true }, [{ spec: 'Φ16', wText: '11.000', pcText: '' }, { spec: 'Φ12', wText: '21.000', pcText: '' }], m, { wbNo: 'A1', rows: [{ wText: '10.500', pcText: '' }, { wText: '20.000', pcText: '' }] }, {});
  ok(bk.back.wbRows && bk.back.wbRows[0].wText === '10.500' && bk.back.wbRows[1].wText === '21.000', '重拍后已改格的值被还回去，未改格取新识别值');
  const bk2 = OW.build({ billNo: 'A2', rows: [{ spec: 'Φ16' }], sumOk: false }, [{ spec: 'Φ16', wText: '11.000', pcText: '' }], {}, null, {});
  ok(bk2.ocr.rows_0_weight.st === 'low' && OM.stained(bk2.ocr) === 1, '合计对不上时吨数记待核对（琥珀）');
  ok(OM.unconfirmed(OM.fresh(['rows.0.weight', 'truck'], { truck: 'x', rows: [{ weight: '1' }] }, [], {})).join() === 'rows.0.weight', '提交时只有数字格算未确认，文字格不算');
  ok(OM.unconfirmed(OM.tap(OM.fresh(['rows.0.weight'], { rows: [{ weight: '1' }] }, [], {}), 'rows.0.weight')).length === 0, '点一下算确认');
  const bkBad = { retake: OM.retake };
  OM.retake = (old, next) => next;
  const m3 = OM.retake(m, OM.fresh(paths, ai1, [], {}), {});
  ok(m3.rows_0_weight.st !== 'edit', '反证：retake 改成直接覆盖后已改格丢失（说明上面的保留断言有效）');
  OM.retake = bkBad.retake;


  console.log('\n══ ⑥ 问078/问044 新稿：已识别不填色、缺数合计为「—」、按钮留白 ══');
  const wx = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'app.wxss'), 'utf8');
  const rule = sel => { const m = new RegExp('(^|\\n)' + sel.replace(/[.:]/g, '\\$&') + '\\{([^}]*)\\}').exec(wx); return m ? m[2] : null; };
  ok(rule('.ocf-ai') === null && rule('.ocf-ai::before') === null, '已识别格没有整格底色规则（只挂小标）');
  ok(/background:/.test(rule('.ocf-low::before')) && /background:/.test(rule('.ocf-edit::before')), '待核对、已改是整格染色的内缩玻璃片');
  ok(rule('.ocf-miss::before') !== null && !/background/.test(rule('.ocf-miss::before')), '未识别格只描边不填色');
  const gp = OM.counts(OM.fresh(['rows.0.weight', 'rows.1.weight', 'rows.1.pieces'], { rows: [{ weight: '1.000' }, {}] }, [], {}));
  ok(gp.gap === 2, '缺数的数字格计入 gap：' + gp.gap);
  ok(OM.counts(OM.fresh(['rows.0.weight'], { rows: [{ weight: '1.000' }] }, [], {})).gap === 0, '识别全时 gap 为 0');
  ok(OM.counts(OM.edit(OM.fresh(['rows.1.weight'], { rows: [{}, {}] }, [], {}), 'rows.1.weight', '2.000')).gap === 0, '人补上缺的数后 gap 回 0');
  const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', f), 'utf8');
  ok(/ocrCnt\.gap \? '—' : totalWeight/.test(rd('pages/add/index.wxml')) && /ocrCnt\.gap \? '—' : totalPieces/.test(rd('pages/add/index.wxml')), '入库页：缺数时件数、吨数显示「—」');
  ok(/ocrCnt\.gap \? '—' : wbW/.test(rd('pages/detail/index.wxml')) && /ocrCnt\.gap \? '—' : wbW/.test(rd('pages/planexport/index.wxml')), '出库单：缺数时实发合计显示「—」');
  const bw = OW.build({ billNo: 'A', rows: [{ spec: 'Φ16' }], sumOk: true }, [{ spec: 'Φ16', wText: '1.000', pcText: '' }, { spec: 'Φ12', wText: '', pcText: '' }], {}, null, {});
  ok(bw.cnt.gap === 1, '出库单有行没认出时 gap 为 1（合计显示「—」）');
  ok(/\.ob-th\{width:88rpx;height:88rpx;border-radius:24rpx/.test(rd('components/ocr-bar/index.wxss')), '状态条缩略图 88×88 圆角 24rpx');
  ok(['ocr-bar/index.wxss', 'ocr-entry/index.wxss'].every(f => /padding:0 24rpx/.test(rd('components/' + f))), '按钮文字左右留白不低于 24rpx');
  const gpOld = OM.counts;
  OM.counts = () => ({ ai: 0, low: 0, edit: 0, miss: 0 });
  ok(OM.counts(OM.fresh(['rows.1.weight'], { rows: [{}, {}] }, [], {})).gap === undefined, '反证：counts 不算 gap 后断言变红');
  OM.counts = gpOld;

  // 同类灰底缩略图（问079 做法）：有图是真缩略图，无图/加载中是染色玻璃块+线性文件图标，不留灰底
  const GREY = /#CFCBC2|#E0DCD3|#EDE8E0|#F2EFE9/i;
  const thumbRules = [['app.wxss', /\.page\.v7 \.thumb\{[^}]*\}/], ['pages/add/index.wxss', /\n\.thumb\{[^}]*\}/], ['pages/add-tool/index.wxss', /\n\.thumb\{[^}]*\}/], ['pages/plan/index.wxss', /\.pp-ithumb\{[^}]*\}/], ['pages/add-tool/pg-plan/index.wxss', /\.pp-ithumb\{[^}]*\}/]];
  thumbRules.forEach(([f, re]) => {
    const m = rd(f).match(re);
    ok(!!m && !GREY.test(m[0]) && /rgba\(92,170,172/.test(m[0]), f + '：缩略图底不是灰、是青瓷染色玻璃');
  });
  ['app.wxss', 'pages/add/index.wxss', 'pages/add-tool/index.wxss'].forEach(f => ok(/\.thumb::before\{[^}]*#1F5A5C/.test(rd(f)), f + '：缩略图无图时有线性文件图标'));
  ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss'].forEach(f => ok(/\.pp-ith::before\{[^}]*#1F5A5C/.test(rd(f)), f + '：流水缩略图无图时也有线性文件图标（问079）'));
  ['pages/plan/index.wxml', 'pages/add-tool/pg-plan/index.wxml'].forEach(f => ok(/<view class="pp-ith" wx:else>\s*<image class="pp-ithumb"/.test(rd(f)), f + '：流水缩略图外包一层玻璃底（问079）'));
  // 问044-6/2/9：详情页与提货导出页入口回到青瓷染色行，识别中有骨架；入库页入口与状态条同宽、识别中有骨架
  ['pages/detail/index.wxml', 'pages/planexport/index.wxml'].forEach(f => {
    ok(/class="wbscan \{\{ocrSt \? '' : 'tint'\}\}/.test(rd(f)) && !/<ocr-entry/.test(rd(f)), f + '：入口是青瓷染色的拍照行，不用 ocr-entry（问044-6）');
  });
  ok(/skr/.test(rd('pages/detail/index.wxml')) && /\.line\.skr \.v\{/.test(rd('pages/detail/index.wxss')), 'detail：识别中有骨架占位（问044-2）');
  ok(/<ocr-entry [^>]*>/.test(rd('pages/add/index.wxml')) && !/<ocr-entry[^>]* inner/.test(rd('pages/add/index.wxml')), 'add：ocr-entry 不带 inner，边距与定稿一致（问044-1）');
  ok(/\.field\.skr \.v\.input\{/.test(rd('pages/add/index.wxss')) && /skr/.test(rd('pages/add/index.wxml')), 'add：识别中待填格有骨架占位（问044-9）');
  ok(/\.ob-doc\{[^}]*clip-path/.test(rd('components/ocr-bar/index.wxss')), 'ocr-bar：无图图标带折角（问079-1）');
  // 问044-⑨ 进项发票核销：入口常驻、不被状态条替换，没有多出的识别输入格，含税合计格挂小标
  const IS = rd('pages/add-tool/sheets/invoice-sheet/index.wxml');
  ok(/<ocr-entry wx:if="\{\{canWrite\}\}"/.test(IS) && !/<ocr-entry[^>]*!ocrSt/.test(IS), 'invoice-sheet：拍照识别入口常驻，不被状态条替换（问044-⑨）');
  ok(!/ocrv|class="nmc ocf|class="ocin/.test(IS) && !/\.ocrv|\.ocin/.test(rd('pages/add-tool/sheets/invoice-sheet/index.wxss')), 'invoice-sheet：没有多出的识别输入格（问044-⑨）');
  ok(/class="hs ocf ocf-\{\{ocr\.inc\.st\}\}"[^\n]*含税合计<ocr-tag inline m="\{\{ocr\.inc\}\}"/.test(IS), 'invoice-sheet：含税合计格按识别状态染色并挂小标（问044-⑨）');
  ok(/<ocr-bar[^>]*wx:if="\{\{canWrite && ocrSt\}\}"/.test(IS), 'invoice-sheet：状态条在入口下面（问044-⑨）');
  // 问044-⑩ 看不清：模型点名看不清且没读出字 → 小标「看不清」；没点名的空字段 → 「未识别」
  const bm = OM.fresh(['a', 'b', 'c'], { a: null, b: null, c: '1' }, ['a'], {}, ['a']);
  ok(bm.a.st === 'miss' && bm.a.tx === '看不清' && bm.b.st === 'miss' && bm.b.tx === '' && bm.c.st === 'ai', '看不清只给模型点名且没读出的字段，其余空格仍是未识别（问044-⑩）');
  const nb = doc.normalize ? doc.normalize('inInvoice', { no: '', date: '2026-10-18', inc: 100, tax: 1, _low: ['no'] }) : null;
  if (nb) ok(nb.blur.indexOf('no') >= 0 && nb.blur.indexOf('date') < 0 && nb.blur.indexOf('inc') < 0, 'doc.normalize：blur 只含模型点名且没读出值的字段（问044-⑩）');
  ok(/miss/.test(rd('components/ocr-tag/index.wxss')) && OM.fresh(['a'], {}, [], {}, []).a.tx === '', '反证：没点名时小标文字为空，走默认「未识别」（问044-⑩）');
  // 问044-⑪ 完成条标题「已回填」
  ['pages/add-tool/sheets/invoice-sheet/index.js', 'pages/detail/index.js', 'pages/planexport/index.js', 'pages/saleinvoice/index.js', 'pages/add-tool/sheets/saleinvoice-sheet/index.js', 'pages/add/index.js'].forEach(f => {
    ok(!/ocrTitle[^;\n]*'已识别'/.test(rd(f)) && /已回填/.test(rd(f)), f + '：完成条标题写「已回填」（问044-⑪）');
  });
  ok(OW.build({ truck: '晋MA8392', billNo: '', rows: [] }, [{ spec: 'Φ25 × 12000' }], {}, null, { head: [], pieces: false }).names.join('、') === '车牌', '只认出车牌：标题名单只含车牌（问044-⑪）');
  // 问044-⑫ 失败条用青瓷玻璃底（与默认条同底），不再另配白底
  ok(!/\.ob\.fail\{/.test(rd('components/ocr-bar/index.wxss')) && !/\.lite\.ob\.fail/.test(rd('components/ocr-bar/index.wxss')), 'ocr-bar：失败条不另配白底，沿用青瓷玻璃底（问079-⑫）');
  // 问044-⑬ 规格行「· 计划 N 吨」跟在规格后同一行；识别中占位条左缘对齐 200rpx 列；失败/完成条图标照定稿（折角方块＋两条等长横线）
  const dws = rd('pages/detail/index.wxss');
  ok(/\.line\.ocf \.sq\{\s*display:inline;/.test(dws), '出库详情：识别行里「· 计划」是行内，不折第二行（问044-⑬）');
  ok(!/\.line\.ocf \.sq\{\s*display:inline;/.test(dws.replace(/\.line\.ocf \.sq\{\s*display:inline;/, '.line.ocf .sq{display:block;')), '反证：改回 block 立刻不过（问044-⑬）');
  ok(/\.line\.skr \.k\{\s*width:200rpx;/.test(dws) && /\.line\.skr \.v\{\s*margin-left:0;/.test(dws), '占位条与「实发合计」「单据编号」同一列起点（问044-⑬）');
  const obw = rd('components/ocr-bar/index.wxss');
  ok(/\.ob-doc::before\{[^}]*border-left:3rpx[^}]*border-bottom:3rpx/.test(obw) && /\.ob-doc::after\{[^}]*top\/100% 3rpx[^}]*bottom\/100% 3rpx/.test(obw), 'ocr-bar：文档图标是折角方块＋上下两条等长横线（问044-⑬）');
  ok(!/\.ob-doc::after\{[^}]*right:12rpx/.test(obw), '反证：旧的「第二条线缩短」写法已去掉（问044-⑬）');
  // 问044-⑭ 核对弹层不写说明性灰字
  ok(!/标黄的建议/.test(rd('components/ai-confirm/index.wxml')) && !/acf-warn/.test(rd('components/ai-confirm/index.wxss')), 'ai-confirm：没有「还有 N 项标黄的建议再看一眼」一类说明（问044-⑭）');
  ok(/标黄的建议/.test('<view class="acf-warn">还有 1 项标黄的建议再看一眼</view>') && !/标黄的建议/.test(rd('components/ai-confirm/index.wxml')), '反证：把这句写回去，检测正则会命中（问044-⑭）');
  // 问044-⑮ 只认出车牌：按实际认出的字段写，没有任何字段才写「没认出来」
  ['pages/detail/index.js', 'pages/planexport/index.js'].forEach(f => {
    const t = rd(f);
    ok(/!got && !r\.names\.length/.test(t) && /'只认出' \+ r\.names\.join\('、'\)/.test(t), f + '：认出车牌就写「只认出车牌」，什么都没认出才写「没认出来」（问044-⑮）');
  });
  ok(/ocrNames/.test(rd('pages/add/index.js')) && /'只认出' \+ this\.ocrNames/.test(rd('pages/add/index.js')), '入库页：失败标题按实际认出的字段写（问044-⑮）');
  // 问044-⑯ 单据上本来没有的炉批号：不挂「未识别」、不计数；模型点名看不清的仍挂「看不清」
  const pth = ['truck', 'rows.0.spec', 'rows.0.heat', 'rows.1.heat'];
  const kept = OM.skipAbsent(pth, { truck: '晋A', rows: [{ spec: 'Φ25×12000' }, {}] }, []);
  ok(kept.join() === 'truck,rows.0.spec', '炉批号没读到又没被点名：不进标记清单（问044-⑯）');
  ok(OM.skipAbsent(pth, { truck: '晋A', rows: [{}, {}] }, ['rows.1.heat']).indexOf('rows.1.heat') >= 0, '反证：模型点名看不清的炉批号仍保留，挂「看不清」（问044-⑯）');
  ok(OM.skipAbsent(['rows.0.weight'], { rows: [{}] }, []).length === 1, '反证：非炉批号的空格照旧算未识别（问044-⑯）');
  const mh = OM.fresh(kept, { truck: '晋A', rows: [{ spec: 'Φ25×12000' }, {}] }, [], {}, []);
  ok(OM.counts(mh).miss === 0 && !mh.rows_0_heat, '炉批号缺席时「未识别」计数为 0，不出「未识别 2」胶囊（问044-⑯）');
  const addw = rd('pages/add/index.wxml');
  ok(/sx\.gap\(item\.spec\)/.test(addw) && /' × '/.test(addw), '入库页：规格显示成「Φ25 × 12000」，乘号两边带空格（问044-⑯）');
  ok(/OM\.skipAbsent\(paths/.test(rd('pages/add/index.js')), '入库页识别回填走 skipAbsent（问044-⑯）');
  // 问044-⑰ 缺数时底栏吨数显示「— 吨」，不是 0.000；add 页不在闻喜库链路
  ok(/<text class="smn">\{\{ocrCnt\.gap \? '—' : totalWeight\}\}<\/text>/.test(addw), '入库页底栏：有没认出的数字格就显示「—」吨（问044-⑰）');
  ok(!/<text class="smn">\{\{totalWeight\}\}<\/text>/.test(addw), '反证：不再无条件显示 totalWeight（问044-⑰）');
  ok(!/pages\/add\b/.test(rd('pages/wxtask/index.js')) && !/pages\/add\b/.test(rd('pages/wxtask/index.wxml')), '入库页不在闻喜库链路：wxtask 不引用 pages/add（问044-⑰）');
  const greyOld = '.pp-ithumb{ width:72rpx; height:72rpx; border-radius:10rpx; display:block; background:#EDE8E0;';
  ok(GREY.test(greyOld), '反证：把灰底写回去，灰底检测正则立刻命中（断言会变红）');

  console.log(bad === 0 ? '\n✅ d2489 全部通过' : ('\n❌ d2489 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
