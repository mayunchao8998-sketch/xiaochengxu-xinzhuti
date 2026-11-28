// d761 · 2026-10-04 R11-R5-d54：tools/anonymize.js（白名单制）与 tools/parallel_compare.js 演练（R5 新旧口径并行对照）。
// 全部虚构种子：人名、客户名、单位、备注一律 FAKE_ 前缀。手机号、车牌、openid 的「形状」用例是为了测正则能不能认出来，
//   值是虚构的（号段 1300000xxxx、车牌 00000、openid 全是 FAKE000…），仅测正则，不对应任何真人真车。
// 对照期望值纸笔手算（不引项目代码）：
//   场景一  规格甲：入库 10 吨 @3000（9-01）、10 吨 @3400（9-03）；9-04 出库 5 吨售 20000。
//     旧：均价 (30000+34000)/20=3200 → 成本 16000、毛利 4000；在库 15 吨 ×3200=48000
//     新 FIFO：先扣 9-01 那层 5 吨 ×3000 → 成本 15000、毛利 5000；剩 5×3000+10×3400=49000
//   场景二  规格乙：入库 1 吨 @3000（9-01）；9-05 出库 3 吨售 9000（只有 1 吨货）
//     旧：均价 3000 → 成本 9000、毛利 0；结存 −2 吨
//     新：计入 1 吨（收入 3000、成本 3000），待核 2 吨（待核收入 6000）；剩 0
//   场景三（取价）  未结算入库 10 吨（8-31），指导价当周五 mill3500−价差100=3400；9-02 出库 4 吨售 20000 → 新成本 4×3400=13600
// 用法：node lab/d761_parallel_compare.js
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const PC = require('../tools/parallel_compare.js');
const AN = require('../tools/anonymize.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const SALT = 'FAKE_SALT_FOR_TEST_0123456789_ABCDEFGH';

const SPEC_A = 'Φ12×9000', SPEC_B = 'Φ16×9000';
const IN = (code, date, spec, w, price, extra) => Object.assign({ code, mode: 'in', date, customerName: 'FAKE_SUPPLIER_1', items: [{ spec, weight: w, settled: true, costPrice: price, costAmount: w * price }] }, extra || {});
const OUT = (code, date, spec, w, sale, extra) => Object.assign({ code, mode: 'out', wxStatus: 'done', date, customerName: 'FAKE_CUSTOMER_1', salesManager: 'FAKE_MGR_BING', driverPhone: 'FAKE_PHONE_1', drvPlate: 'FAKE_PLATE_1', _openid: 'FAKE_OPENID_1', items: [{ spec, weight: w, saleAmount: sale, name: '螺纹钢' }] }, extra || {});
const orders = [
  IN('I1', '2026-09-01', SPEC_A, 10, 3000), IN('I2', '2026-09-03', SPEC_A, 10, 3400), OUT('O1', '2026-09-04', SPEC_A, 5, 20000),
  IN('I3', '2026-09-01', SPEC_B, 1, 3000), OUT('O2', '2026-09-05', SPEC_B, 3, 9000, { salesManager: 'FAKE_MGR_DING', customerName: 'FAKE_CUSTOMER_2', remark: 'FAKE_REMARK 送往 FAKE_CUSTOMER_1 仓库' })
];

console.log('\n══ 对照：手算 ══');
const rep = PC.compare({ orders, prices: [] }, '2026-09-01', '2026-09-30');
const row = (scope, name, R) => (R || rep).rows.find(r => r.scope === scope && r.name === name);
const chk = (scope, name, o, n) => { const r = row(scope, name); ok(!!r && near(r.old, o) && near(r.new, n) && near(r.diff, Math.round((n - o) * 1000) / 1000), scope + ' ' + name + '：旧 ' + o + ' 新 ' + n + (r ? '（实际 ' + r.old + ' / ' + r.new + '）' : '（缺行）')); };
chk('总计', '销售额（计入）', 29000, 23000);
chk('总计', '成本', 25000, 18000);
chk('总计', '毛利', 4000, 5000);
chk('总计', '出库吨', 8, 8);
chk('总计', '待核吨', 0, 2);
chk('总计', '待核收入', 0, 6000);
chk('总计', '期末结存吨', 13, 15);
chk('总计', '在库货值', 48000, 49000);
chk('规格 ' + SPEC_A, '在库货值', 48000, 49000);
chk('规格 ' + SPEC_B, '期末结存吨', -2, 0);
chk('规格 ' + SPEC_B, '在库货值', 0, 0);
chk('经理 FAKE_MGR_DING', '毛利', 0, 0);
chk('经理 FAKE_MGR_DING', '待核吨', 0, 2);
chk('经理 FAKE_MGR_BING', '毛利', 4000, 5000);
chk('经理 FAKE_MGR_BING', '出库吨', 5, 5);
chk('经理 FAKE_MGR_DING', '出库吨', 3, 3);
ok(rep.fifoVer && rep.from === '2026-09-01', '报告带新口径版本号、区间');

console.log('\n══ 旧口径来源 ══');
const leg = fs.readFileSync(path.join(__dirname, '..', 'tools', '_legacy', 'kpi.legacy.js'), 'utf8');
ok(/cb0b62b651d782e9e0ef36a8fcef39b7675abf4e/.test(leg), '旧口径文件头注明来源 SHA（FIFO 改造前最后一版）');
ok(!/fifoWin/.test(leg), '旧口径文件里没有 fifoWin（确是改造前的版本）');
ok(/cloudfunctions\/api\/fifo\.js/.test(leg) && !/shared\/fifo\.js/.test(leg), '旧口径文件头写的是 cloudfunctions/api/fifo.js，不写 shared/fifo.js');
const cur = require('../cloudfunctions/api/kpi.js'), LG = require('../tools/_legacy/kpi.legacy.js');
// 2026-10-09 夜用户定看板毛利「统一 FIFO」：钱的字段（成本、毛利、毛利率、待核）按 FIFO 变；吨、周转、销售额与旧口径逐字相同
{
  const c = cur.periodKpi(orders, [], '2026-09-01', '2026-09-30'), l = LG.periodKpi(orders, [], '2026-09-01', '2026-09-30');
  // 问894-9：现仓结存取 stockLayers 在库毫吨，超卖进 overM 不记负；旧口径把规格乙超卖的 −2 吨算进结存。本数据含超卖，故 endW 及随之的 avgStock／turns／turnDays 必须按手算分开断言，不放进「逐字相同」
  const same = ['sale', 'outSale', 'directSale', 'directCost', 'outW', 'directW', 'beginW', 'days'];
  ok(c.endW === 15 && l.endW === 13 && c.avgStock === 7.5 && l.avgStock === 6.5 && c.turns === 1.07 && l.turns === 1.23 && c.turnDays === 28.1 && l.turnDays === 24.4,
    '超卖规格结存：现仓 15 吨（乙剩 0，不记负）、旧口径 13 吨（含 −2）；平均库存／周转按各自结存算（现 ' + c.endW + '／' + c.avgStock + '／' + c.turns + '／' + c.turnDays + '）');
  ok(same.every(k => JSON.stringify(c[k]) === JSON.stringify(l[k])), '旧 periodKpi 与现仓：吨、周转、销售额逐字相同（' + same.filter(k => JSON.stringify(c[k]) !== JSON.stringify(l[k])).join('、') + '）');
  const FW = cur.fifoWin(require('../cloudfunctions/api/fifo.js').fifoBuild(orders.filter(o => o && !o.voided), (it, o) => require('../cloudfunctions/api/price.js').lineCost(it, o.date, [])), '2026-09-01', '2026-09-30', { pred: o => !(o && o._other) });   // 2026-10-11 用户令③（待核跟周报）：原 opt 无 wholeRow，期望 outCost 18000（规格乙 1 吨配上的 3000 部分计入）→ 新带 wholeRow:true 与 periodKpi 同口径：规格乙那一行只配上 1 吨、整行待核，成本只剩规格甲 5×3000＝15000（手算）
  ok(Math.abs(c.outCost - Math.round(FW.cogs * 100) / 100) < 0.005 && Math.abs(c.noAvgW - Math.round(FW.pendW * 1000) / 1000) < 0.0005, '现仓 periodKpi 出库成本／待核吨 = 同输入 fifoWin（' + c.outCost + '／' + FW.cogs + '）');
  ok(c.outCost === 18000, '只待核缺的部分（问820，取代 10-11 整行待核）：看板 periodKpi 出库成本＝规格甲 5×3000＋规格乙配上的 1 吨 3000＝18000（手算）');
}
const selfSrc = fs.readFileSync(__filename, 'utf8');
ok(!/晋[A-Z]\d{4}[1-9]/.test(selfSrc), '本演练里没有那类像真车牌的值（形状用例只用 00000，且注释写明仅测正则）');

console.log('\n══ 容忍度（本工具不设默认）══');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd761-')), sd = path.join(dir, 'snap'); fs.mkdirSync(sd);
fs.writeFileSync(path.join(sd, 'orders.json'), JSON.stringify(orders)); fs.writeFileSync(path.join(sd, 'prices.json'), '[]');
const run = (script, args, env) => cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', script)].concat(args), { encoding: 'utf8', env: Object.assign({}, process.env, env || {}) });
const pc = (args) => run('parallel_compare.js', args.concat(['--i-know-raw']));   // sd 是未匿名的虚构快照，显式声明
let r = pc([sd]);
ok(r.status === 0 && /未给容忍度/.test(r.stdout), '不给容忍度：只出差异表，退出码 0');
r = pc([sd, '--tol-yuan', '500', '--tol-ton', '5']); ok(r.status === 4 && /超容忍行数/.test(r.stdout), '容忍 500 元：毛利差 1000 超 → 退出码 4');
r = pc([sd, '--tol-yuan', '7000', '--tol-ton', '2']); ok(r.status === 0, '容忍 7000 元、2 吨：最大差 6000 元、2 吨都不超 → 退出码 0');
r = pc([sd, '--tol-yuan', '7000', '--tol-ton', '1.9']); ok(r.status === 4, '吨容忍 1.9：待核 2 吨超 → 退出码 4');
r = pc([sd, '--tol-yuan', '-1']); ok(r.status === 1, '负容忍度拒绝');
r = pc([path.join(dir, '不存在')]); ok(r.status === 1, '快照不存在：退出码 1');
const half = path.join(dir, 'half'); fs.mkdirSync(half); fs.writeFileSync(path.join(half, 'orders.json'), '[]');
r = pc([half]); ok(r.status === 1 && /prices/.test(r.stderr), '缺 prices.json：退出码 1，不当通过');
const brk = path.join(dir, 'brk'); fs.mkdirSync(brk); fs.writeFileSync(path.join(brk, 'orders.json'), '[{"customerName":"FAKE_SECRET_NAME" "x"]'); fs.writeFileSync(path.join(brk, 'prices.json'), '[]');
r = pc([brk]); ok(r.status === 1 && /字符位置/.test(r.stderr) && r.stderr.indexOf('FAKE_SECRET_NAME') < 0, 'parallel_compare 坏 JSON：只报文件名和字符位置，不带原文片段');
const jf = path.join(dir, 'raw.json'); r = pc([sd, '--json', '--out', jf]); let j; try { j = JSON.parse(fs.readFileSync(jf, 'utf8')); } catch (e) {} ok(!!j && j.rows.length > 0, '--json 可解析（原始模式写文件）');
ok(!/FAKE_MGR|FAKE_CUSTOMER/.test(r.stdout) && (fs.statSync(jf).mode & 0o777) === 0o600, '原始数据模式：stdout 只出摘要（无名字），输出文件权限 600');
const tf = path.join(os.tmpdir(), 'd761-tmp-' + process.pid); fs.mkdirSync(tf);
r = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'parallel_compare.js'), sd, '--i-know-raw'], { encoding: 'utf8', env: Object.assign({}, process.env, { TMPDIR: tf }) });
ok(r.status === 0 && !/FAKE_MGR/.test(r.stdout) && fs.readdirSync(tf).length === 1 && fs.readFileSync(path.join(tf, fs.readdirSync(tf)[0]), 'utf8').indexOf('FAKE_MGR') >= 0, '原始模式不给 --out：差异表落在系统临时目录，含名字的内容只在文件里');
fs.rmSync(tf, { recursive: true, force: true });

console.log('\n══ 非匿名输入拒绝 ══');
r = run('parallel_compare.js', [sd]); ok(r.status === 1 && /不是匿名|匿名快照/.test(r.stderr) && /i-know-raw/.test(r.stderr), '原始（未匿名）快照不加 --i-know-raw：拒绝，退出码 1');
r = run('parallel_compare.js', [sd, '--i-know-raw']); ok(r.status === 0, '加 --i-know-raw 才放行');
const an1 = path.join(dir, 'an1');
r = run('anonymize.js', [sd, an1], { ANON_SALT: SALT }); ok(r.status === 0, '匿名化成功');
r = run('parallel_compare.js', [an1]); ok(r.status === 0, '匿名快照不加任何开关即可跑');

console.log('\n══ 匿名化：白名单制 ══');
const anz = (files) => AN.anonymize(files, SALT);
const PH = /^(客户|人|openid|手机|车牌|文本)-[0-9a-f]{16}$/;
const back = (o, keys) => { const r = Object.assign({}, o); keys.forEach(k => { if (!(k in r)) r[k] = o[AN.keyHash(SALT, k)]; }); return r; };   // 表外 ASCII 键名被哈希：按原键名取回
const W0 = anz({ 'orders.json': [{
  _id: 'abc123', code: 'RK001', correctsCode: 'RK000', mode: 'in', status: 'locked', settleStatus: 'settled', date: '2026-09-01', createTime: '2026-09-01T08:00:00Z', orgUnit: '贸易分公司',
  customerName: 'FAKE_CUSTOMER_1', foo: 'FAKE_UNKNOWN_FIELD', remark: 'FAKE_REMARK', ticketNo: 'FAKE_TICKET_1', weightNote: 5, voided: false,
  items: [{ spec: SPEC_A, weight: 1.5, saleAmount: 3000, settled: true, name: '螺纹钢' }]
}] }).out['orders.json'][0];
const W = back(W0, ['foo', 'weightNote']);
ok(W._id === 'abc123' && W.code === 'RK001' && W.correctsCode === 'RK000', '白名单：_id、code、correctsCode 原样');
ok(W.mode === 'in' && W.status === 'locked' && W.settleStatus === 'settled', '白名单：枚举状态原样');
ok(W.date === '2026-09-01' && W.createTime === '2026-09-01T08:00:00Z', '白名单：日期时间原样');
ok(W.orgUnit === '贸易分公司', '白名单：单位名原样');
ok(W.items[0].spec === SPEC_A && W.items[0].weight === 1.5 && W.items[0].saleAmount === 3000 && W.items[0].settled === true && W.weightNote === 5 && W.voided === false, '白名单：规格、数字、布尔原样');
ok(W.items[0].name === '螺纹钢', 'items 下面的 name 是品名，原样、不当人名');
ok(PH.test(W.foo) && PH.test(W.remark) && PH.test(W.ticketNo) && /^客户-/.test(W.customerName), '不在白名单的字符串（未知字段、备注、发货单号、客户名）一律哈希');
const G = anz({ 'a.json': [{ date: 'FAKE_NOT_A_DATE', spec: '130 0000 0001', status: 'FAKE STATUS WITH SPACE', orgUnit: 'oFAKE000000000000000001', code: '晋A·00000' }] }).out['a.json'][0];   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(PH.test(G.date) && PH.test(G.spec) && PH.test(G.status) && PH.test(G.orgUnit) && PH.test(G.code), '白名单字段的值形状不对（不是日期、像手机号、像 openid、像车牌）也哈希');
ok(/^客户-[0-9a-f]{16}$/.test(W.customerName), '哈希取 16 个十六进制字符');
const top = anz({ 'a.json': [{ customerName: 'FAKE_C' }, { customerName: 'FAKE_C' }, { customerName: 'FAKE_D' }] }).out['a.json'];
ok(top[0].customerName === top[1].customerName && top[0].customerName !== top[2].customerName, '同一客户同一占位、不同客户不同占位');

console.log('\n══ 匿名化：手机号、车牌、openid（形状用例，虚构，仅测正则）══');
const P0 = anz({ 'a.json': [{
  driverPhone: '130 0000 0001', phone2: '130-0000-0001', phone3: '130.0000.0001', mobile: 13000000001, contactNo: 13000000002,   // 虚构，测形状识别，不加 FAKE_ 前缀
  telephone: 'FAKE_TEL_1', contact: 'FAKE_CONTACT_1', '电话': 'FAKE_CN_TEL', '联系人': 'FAKE_CN_CONTACT',
  note: '请打 130 0000 0001 或 130-0000-0001'   // 虚构，测形状识别，不加 FAKE_ 前缀
}] }).out['a.json'][0];
const P = back(P0, ['phone2', 'phone3', 'contactNo', 'note', 'mobile', 'telephone', 'contact']);
ok(['driverPhone', 'phone2', 'phone3'].every(k => /^手机-/.test(P[k])), '手机号夹空格、横线、点号：判定前先去分隔，一律换');
ok(/^手机-/.test(P.mobile) && typeof P.mobile === 'string', '数字型手机号（mobile:13000000001）换成占位');   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(/^手机-/.test(P.contactNo), '任意键名下的 11 位手机号形整数也换');
ok(/^手机-/.test(P.telephone) && /^人-/.test(P.contact) && /^手机-/.test(P['电话']) && /^人-/.test(P['联系人']), 'telephone、contact、中文键「电话」「联系人」都覆盖');
ok(PH.test(P.note), '备注里夹的手机号随整串哈希');
const L0 = anz({ 'a.json': [{ drvPlate: '晋A·00000', plate: '晋 A 00000', carNo: 'FAKE_ANY_SHAPE', plateX: '晋AD00000', plates: ['晋A00000', 'FAKE_PLATE_2'] }] }).out['a.json'][0];
const L = back(L0, ['drvPlate', 'plateX', 'plates', 'carNo', 'plate']);   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(/^车牌-/.test(L.drvPlate) && /^车牌-/.test(L.plate) && /^车牌-/.test(L.plateX), '车牌中间夹「·」或空格、新能源，都换');
ok(/^车牌-/.test(L.carNo), '键名命中 carNo 的值不管长什么样一律换');
ok(L.plates.every(x => /^车牌-/.test(x)), '车牌数组逐项换');
const O2_0 = anz({ 'a.json': [{ remark: 'xxoFAKE000000000000000001yy', openid: 'FAKE_OPENID_1', _openid: 'oFAKE000000000000000001' }] }).out['a.json'][0];
const O2 = back(O2_0, ['openid']);   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(PH.test(O2.remark) && /^openid-/.test(O2.openid) && /^openid-/.test(O2._openid), 'openid 夹在文字中间（无词边界）也不漏；openid 键下的值一律换');
const inh0 = anz({ 'a.json': [{ customer: { title: 'FAKE_TITLE', spec: SPEC_A, orgUnit: '贸易分公司', date: '2026-09-01', deep: { x: 'FAKE_X' } } }] }).out['a.json'][0].customer;
const inh = back(inh0, ['title', 'deep']); inh.deep = back(inh.deep, ['x']);
ok(/^客户-/.test(inh.title) && /^客户-/.test(inh.spec) && /^客户-/.test(inh.orgUnit) && /^客户-/.test(inh.date) && /^客户-/.test(inh.deep.x), '子树继承：父键 customer，下面所有字符串（含白名单字段）按客户哈希');

console.log('\n══ 匿名化：键名 ══');
const keyErr = (obj) => { try { anz({ 'k.json': [obj] }); return null; } catch (e) { return e; } };
let e1 = keyErr({ ['13000000001']: 1 }); ok(e1 && e1.exit === 1 && /手机号/.test(e1.message) && e1.message.indexOf('13000000001') < 0, '手机号当键名：拒绝，只说类别、不回显键');   // 虚构，测形状识别，不加 FAKE_ 前缀
e1 = keyErr({ ['oFAKE000000000000000001']: 1 }); ok(e1 && e1.exit === 1 && /openid|车牌/.test(e1.message) && e1.message.indexOf('FAKE000') < 0, 'openid 形键名：拒绝');   // 虚构，测形状识别，不加 FAKE_ 前缀
e1 = keyErr({ ['FAKE客户名甲']: 1 }); ok(e1 && e1.exit === 1 && /非常规键名/.test(e1.message) && e1.message.indexOf('FAKE客户名甲') < 0, '疑似人名客户名当键：拒绝');
e1 = keyErr({ ['晋A·00000']: 1 }); ok(e1 && e1.exit === 1, '车牌形键名：拒绝');   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(keyErr({ '电话': 'FAKE', customerName: 'FAKE', items: [] }) === null, '常规英文键和已知中文键不拒绝');

console.log('\n══ 匿名化：盐、碰撞 ══');
ok((() => { try { AN.anonymize({}, 'short'); return false; } catch (e) { return /32/.test(e.message); } })(), '盐不足 32 字符：拒绝（函数层）');
r = run('anonymize.js', [sd, path.join(dir, 'x1')], { ANON_SALT: 'FAKE_SALT_31_CHARS_0123456789AB' }); ok(r.status === 1 && /32/.test(r.stderr), '盐 31 字符：命令行退出码 1');
r = run('anonymize.js', [sd, path.join(dir, 'x2')], { ANON_SALT: 'FAKE_SALT_32_CHARS_0123456789ABCDEF' }); ok(r.status === 0, '盐 35 字符：通过');
r = run('anonymize.js', [sd, path.join(dir, 'x3')]); ok(r.status === 1 && /缺盐/.test(r.stderr), '没给盐：拒绝');
const col = AN.anonymize({ 'a.json': [{ customerName: 'FAKE_A1' }, { customerName: 'FAKE_A2' }] }, SALT, { hash: () => '0123456789abcdef' });
ok(col.collision === true, '占位撞车（不同原串同占位）被检出');

console.log('\n══ 匿名化：独立自检（宽松规则）══');
const sc = (o) => AN.selfCheck({ 'a.json': [o] }, null, new Set());
ok(sc({ x: '联系 130 0000 0001' }).indexOf('手机号形') >= 0, '自检：手机号夹空格');   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(sc({ x: '130-0000-0001' }).indexOf('手机号形') >= 0 && sc({ x: '130.0000.0001' }).indexOf('手机号形') >= 0, '自检：手机号夹横线、点号');   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(sc({ x: 13000000001 }).indexOf('数字型手机号') >= 0, '自检：数字型手机号');   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(sc({ x: '晋A·00000' }).indexOf('车牌形') >= 0 && sc({ x: '晋 A 00000' }).indexOf('车牌形') >= 0 && sc({ x: '晋AD00000' }).indexOf('车牌形') >= 0, '自检：车牌夹 · 和空格、新能源');   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(sc({ x: 'aaoFAKE000000000000000001bb' }).indexOf('openid 子串') >= 0, '自检：openid 子串');   // 虚构，测形状识别，不加 FAKE_ 前缀
ok(sc({ '电话': 'FAKE_CN_TEL' }).indexOf('敏感键下的值不是占位') >= 0 && sc({ '联系人': 'FAKE_CN_CONTACT' }).length > 0, '自检：中文电话、联系人键下的值不是占位');
ok(sc({ customerName: 'FAKE_C' }).length > 0 && sc({ customerName: '客户-0123456789abcdef' }).length === 0, '自检：客户键下必须是占位；占位通过');
ok(sc({ date: '2026-09-01', spec: SPEC_A, items: [{ spec: SPEC_A, weight: 3000, name: '螺纹钢' }] }).length === 0, '自检：正常结构字段不误报');
ok(AN.looksRaw({ orders: orders }).length > 0 && AN.looksRaw({ orders: [{ salesManager: '人-0123456789abcdef', date: '2026-09-01' }] }).length === 0, 'looksRaw：原始数据判为非匿名，匿名占位判为通过');

console.log('\n══ 匿名化：命令行（文件名、--force、报错）══');
const src2 = path.join(dir, 'src2'); fs.mkdirSync(src2);
fs.writeFileSync(path.join(src2, 'orders.json'), JSON.stringify([{ customerName: 'FAKE_ACME', date: '2026-09-01', items: [] }]));
fs.writeFileSync(path.join(src2, 'FAKE_ACME.json'), JSON.stringify([{ customerName: 'FAKE_ACME' }]));
fs.writeFileSync(path.join(src2, '客户FAKE_乙.json'), '[]');
const out2 = path.join(dir, 'out2');
r = run('anonymize.js', [src2, out2], { ANON_SALT: SALT }); ok(r.status === 0, '含原串的文件名：匿名化成功');
const names2 = fs.readdirSync(out2);
ok(names2.indexOf('FAKE_ACME.json') < 0 && names2.indexOf('客户FAKE_乙.json') < 0 && names2.filter(f => /^file-[0-9a-f]{16}\.json$/.test(f)).length === 2 && names2.indexOf('orders.json') >= 0, '输出文件名含原串或非常规字符的换成 file-<哈希>.json，普通名保留');
ok(names2.every(f => f.indexOf('FAKE_ACME') < 0 && f.indexOf('FAKE_乙') < 0), '输出目录里没有任何含原串的文件名');
r = run('anonymize.js', [src2, out2], { ANON_SALT: SALT }); ok(r.status === 1 && /非空/.test(r.stderr), '目标目录非空不加 --force：拒绝');
const src3 = path.join(dir, 'src3'); fs.mkdirSync(src3); fs.writeFileSync(path.join(src3, 'plans.json'), '[]');
r = run('anonymize.js', [src3, out2, '--force'], { ANON_SALT: SALT });
const names3 = fs.readdirSync(out2);
ok(r.status === 0 && names3.indexOf('plans.json') >= 0 && names3.indexOf('orders.json') < 0 && names3.filter(f => /^file-/.test(f)).length === 0, '--force：先清掉本工具上次的产物再写（旧产物没了）');
const foreign = path.join(dir, 'foreign'); fs.mkdirSync(foreign); fs.writeFileSync(path.join(foreign, '别人的.txt'), 'x');
r = run('anonymize.js', [src3, foreign, '--force'], { ANON_SALT: SALT }); ok(r.status === 1 && /清单/.test(r.stderr) && fs.existsSync(path.join(foreign, '别人的.txt')), '--force 遇到不是本工具产物的非空目录：拒绝、不动里面的文件');
fs.writeFileSync(path.join(src3, 'bad.json'), '{"customerName":"FAKE_SECRET_NAME" "x"');
r = run('anonymize.js', [src3, path.join(dir, 'out4')], { ANON_SALT: SALT }); ok(r.status === 1 && /file-[0-9a-f]{16}/.test(r.stderr) && r.stderr.indexOf('bad.json') < 0 && /字符位置/.test(r.stderr) && r.stderr.indexOf('FAKE_SECRET_NAME') < 0, '匿名化遇坏 JSON：只报文件名和字符位置，不带原文片段');
fs.unlinkSync(path.join(src3, 'bad.json'));
const kdir = path.join(dir, 'kd'); fs.mkdirSync(kdir); fs.writeFileSync(path.join(kdir, 'o.json'), JSON.stringify([{ ['13000000001']: 1 }]));   // 虚构，测形状识别，不加 FAKE_ 前缀
r = run('anonymize.js', [kdir, path.join(dir, 'out5')], { ANON_SALT: SALT }); ok(r.status === 1 && /file-[0-9a-f]{16}/.test(r.stderr) && r.stderr.indexOf('o.json') < 0 && r.stderr.indexOf('13000000001') < 0 && !fs.existsSync(path.join(dir, 'out5')), '命令行遇危险键名：退出码 1，说明哪个文件，不回显键，不写输出');   // 虚构，测形状识别，不加 FAKE_ 前缀

console.log('\n══ 匿名化：整体与对照一致 ══');
const txt = fs.readFileSync(path.join(an1, 'orders.json'), 'utf8');
['FAKE_CUSTOMER_1', 'FAKE_CUSTOMER_2', 'FAKE_SUPPLIER_1', 'FAKE_MGR_BING', 'FAKE_MGR_DING', 'FAKE_PHONE_1', 'FAKE_PLATE_1', 'FAKE_OPENID_1', 'FAKE_REMARK'].forEach(x => ok(txt.indexOf(x) < 0, '输出里没有原值「' + x + '」'));
run('anonymize.js', [sd, path.join(dir, 'an2')], { ANON_SALT: SALT }); run('anonymize.js', [sd, path.join(dir, 'an3')], { ANON_SALT: SALT + '_B' });
ok(txt === fs.readFileSync(path.join(dir, 'an2', 'orders.json'), 'utf8'), '同盐同输入：输出逐字节一致（稳定）');
ok(txt !== fs.readFileSync(path.join(dir, 'an3', 'orders.json'), 'utf8'), '换盐：占位不同');
const repAn = PC.compare(PC.loadSnap(an1), '2026-09-01', '2026-09-30');
ok(JSON.stringify(rep.rows.filter(x => x.scope === '总计')) === JSON.stringify(repAn.rows.filter(x => x.scope === '总计')), '匿名后总计对照逐项相同');
ok(JSON.stringify(rep.rows.filter(x => /^规格 /.test(x.scope))) === JSON.stringify(repAn.rows.filter(x => /^规格 /.test(x.scope))) && rep.rows.filter(x => /^规格 /.test(x.scope)).length > 0, '匿名前后规格分组（键、结存吨、货值）逐项相同');
ok(repAn.rows.filter(x => /^经理 /.test(x.scope)).length === rep.rows.filter(x => /^经理 /.test(x.scope)).length, '匿名后按经理分组数不变');
// 取价：未结算入库走指导价表
const priced = { orders: [
  { code: 'P1', mode: 'in', date: '2026-08-31', customerName: 'FAKE_SUPPLIER_9', items: [{ spec: SPEC_A, weight: 10 }] },
  { code: 'P2', mode: 'out', wxStatus: 'done', date: '2026-09-02', customerName: 'FAKE_CUSTOMER_9', salesManager: 'FAKE_MGR_WU', items: [{ spec: SPEC_A, weight: 4, saleAmount: 20000 }] }
], prices: [{ date: '2026-08-28', diameter: 12, category: '螺纹钢', mill: 3500, spread: 100, createTime: '2026-08-28T08:00:00Z', label: 'FAKE_LABEL' }] };
const pd = path.join(dir, 'pd'); fs.mkdirSync(pd); fs.writeFileSync(path.join(pd, 'orders.json'), JSON.stringify(priced.orders)); fs.writeFileSync(path.join(pd, 'prices.json'), JSON.stringify(priced.prices));
const pdAn = path.join(dir, 'pdAn'); run('anonymize.js', [pd, pdAn], { ANON_SALT: SALT });
const R3 = PC.compare(priced, '2026-09-01', '2026-09-30'), R3a = PC.compare(PC.loadSnap(pdAn), '2026-09-01', '2026-09-30');
ok(near(row('总计', '成本', R3).new, 13600), '取价手算：未结算入库按指导价 3400，出库 4 吨成本 13600');
ok(JSON.stringify(R3.rows.filter(x => !/^经理/.test(x.scope))) === JSON.stringify(R3a.rows.filter(x => !/^经理/.test(x.scope))), '匿名前后取价结果（成本、毛利、货值）逐项相同');

// 品类词前缀规格（盘螺Φ6、高线Φ8、线材Φ8）：匿名后整串原样留，取价靠它——匿名前后取价逐项相同（手算：盘螺 4000−100=3900，高线 4100−100=4000；2×3900+3×4000=19800）
const pfx = { orders: [
  { code: 'Q1', mode: 'in', date: '2026-08-31', customerName: 'FAKE_SUPPLIER_8', items: [{ spec: '盘螺Φ6', weight: 10 }, { spec: '高线Φ8', weight: 10 }] },
  { code: 'Q2', mode: 'out', wxStatus: 'done', date: '2026-09-02', customerName: 'FAKE_CUSTOMER_8', salesManager: 'FAKE_MGR_ZHAO', items: [{ spec: '盘螺Φ6', weight: 2, saleAmount: 10000 }, { spec: '高线Φ8', weight: 3, saleAmount: 15000 }] }
], prices: [{ date: '2026-08-28', diameter: 6, category: '盘螺', mill: 4000, spread: 100, createTime: '2026-08-28T08:00:00Z' }, { date: '2026-08-28', diameter: 8, category: '高线', mill: 4100, spread: 100, createTime: '2026-08-28T08:00:00Z' }] };
const qd = path.join(dir, 'qd'); fs.mkdirSync(qd); fs.writeFileSync(path.join(qd, 'orders.json'), JSON.stringify(pfx.orders)); fs.writeFileSync(path.join(qd, 'prices.json'), JSON.stringify(pfx.prices));
const qdAn = path.join(dir, 'qdAn'); r = run('anonymize.js', [qd, qdAn], { ANON_SALT: SALT }); ok(r.status === 0, '品类前缀规格快照匿名化成功');
const qa = JSON.parse(fs.readFileSync(path.join(qdAn, 'orders.json'), 'utf8')), qspecs = [].concat.apply([], qa.map(o => o.items.map(i => i.spec)));
ok(qspecs.indexOf('盘螺Φ6') >= 0 && qspecs.indexOf('高线Φ8') >= 0, '盘螺Φ6、高线Φ8 匿名后整串原样（不被规格形护栏哈希）');
const Q = PC.compare(pfx, '2026-09-01', '2026-09-30'), Qa = PC.compare(PC.loadSnap(qdAn), '2026-09-01', '2026-09-30');
ok(near(row('总计', '成本', Q).new, 19800), '取价手算：盘螺Φ6、高线Φ8 按各自指导价，成本 19800');
ok(JSON.stringify(Q.rows.filter(x => !/^经理/.test(x.scope))) === JSON.stringify(Qa.rows.filter(x => !/^经理/.test(x.scope))), '盘螺Φ6、高线Φ8 匿名前后取价结果逐项相同');
ok(['线材Φ8', '盘螺Φ6米', '钢筋Φ12mm', '高线 Φ8'].every(x => AN.anonymize({ 'orders.json': [{ spec: x }] }, SALT).out['orders.json'][0].spec === x), '线材Φ8、盘螺Φ6米、钢筋Φ12mm、高线 Φ8 同样原样');
ok(['张三Φ6', '盘螺张三', 'FAKE李四Φ8'].every(x => /^文本-/.test(AN.anonymize({ 'orders.json': [{ spec: x }] }, SALT).out['orders.json'][0].spec)), '前缀不是品类词、或品类词后跟人名：仍哈希');

fs.rmSync(dir, { recursive: true, force: true });
console.log('\n' + (bad ? '❌ d761 有 ' + bad + ' 处不对' : '✅ d761 新旧口径并行对照全部通过'));
process.exit(bad ? 1 : 0);
