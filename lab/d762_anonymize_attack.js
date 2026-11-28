// d762 · 2026-10-04 R11-R5-d54 隔离审查退回：匿名化工具攻击用例（A1～A9）。每条先写攻击输入，改前红、改后绿。
// 数据全虚构：名字一律 FAKE 前缀；手机号用 130 0000 xxxx 这类不存在的号段、车牌用 00000，仅测形状识别，不加 FAKE_ 前缀（形状本身是被测对象）。
// 用法：node lab/d762_anonymize_attack.js
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const AN = require('../tools/anonymize.js');
const PC = require('../tools/parallel_compare.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SALT = 'FAKE_SALT_FOR_TEST_0123456789_ABCDEFGH';
const anz = (obj, file) => { try { const f = file || 'orders.json', r = AN.anonymize({ [f]: [obj] }, SALT); return r.out[f][0]; } catch (e) { return { __err: e.message }; } };
const dump = o => JSON.stringify(o);
const back = (o, keys) => { const r = Object.assign({}, o); keys.forEach(k => { if (!(k in r)) r[k] = o[AN.keyHash(SALT, k)]; }); return r; };   // 表外 ASCII 键名被哈希：按原键名取回
const PH = /^(客户|人|openid|手机|车牌|文本)-[0-9a-f]{16}$/;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd762-'));
const run = (script, args, extra) => cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', script)].concat(args), Object.assign({ encoding: 'utf8', env: Object.assign({}, process.env, { ANON_SALT: SALT }) }, extra || {}));

console.log('\n══ A1 白名单只看键名、不看值 ══');
let o = anz({ label: 'FAKE张三' }); ok(PH.test(o.label), "label:'FAKE张三' 哈希（label 不再只看键名）");
o = anz({ category: 'FAKE李四' }); ok(PH.test(o.category), "category:'FAKE李四' 哈希");
o = anz({ label: '螺纹钢', category: '盘螺', spec: 'Φ12×9000' }); ok(o.label === '螺纹钢' && o.category === '盘螺' && o.spec === 'Φ12×9000', '固定品类词与规格形仍原样（取价、规格分组要用）');
o = anz({ label: 'HRB400E', category: 'in_stock' }); ok(PH.test(o.label) && PH.test(o.category), '状态码形但不在品类词白名单的 label、category：哈希（label 与品名共用品类词白名单）');
o = anz({ unitName: 'FAKE某某钢贸公司' }); ok(PH.test(o.unitName), "unitName:'FAKE某某钢贸公司' 哈希（不在 ORG_UNITS 名单）");
o = anz({ orgUnit: 'FAKE某某钢贸公司' }); ok(PH.test(o.orgUnit), 'orgUnit 不在名单：哈希');
o = anz({ orgUnit: '贸易分公司', unitName: '租赁分公司' }); ok(o.orgUnit === '贸易分公司' && o.unitName === '租赁分公司', '名单内的单位名原样');
o = anz({ items: [{ name: 'x', supplier: { name: 'FAKE张三' } }] }); ok(PH.test(o.items[0].name) && PH.test(o.items[0].supplier.name), 'items[].supplier.name 是人名：哈希，不被 items 豁免');
o = anz({ items: [{ name: 'x', sub: [{ name: 'FAKE王五' }] }] }); o.items[0] = back(o.items[0], ['sub']); ok(PH.test(o.items[0].sub[0].name), 'items[].sub[].name：哈希，豁免只认 items 元素的直接子键');
o = anz({ items: [{ name: '螺纹钢' }] }); ok(o.items[0].name === '螺纹钢', 'items[].name（品名）仍原样');
o = back(anz({ operatorLABEL: 'FAKE张三', salesLabel: 'FAKE李四', someMANAGER: 'FAKE王五' }), ['operatorLABEL', 'someMANAGER']); ok(PH.test(o.operatorLABEL) && /^人-/.test(o.operatorLABEL) && /^人-/.test(o.salesLabel) && /^人-/.test(o.someMANAGER), 'kindOfKey：Label、Manager 大小写都认，按人名哈希');
ok(AN.kindOfKey('operatorLABEL') === 'person' && AN.kindOfKey('xlabel') === 'person' && AN.kindOfKey('label') === '', 'kindOfKey 判 Label 大小写都认（单独的 label 键是规格标签，不算）');

console.log('\n══ A2 变形手机号、全角车牌、日期字段夹带 ══');
const PHONES = ['１３８００００１２３４', '138/0000/1234', '(138)00001234', '138－0000－1234', '138_0000_1234', '+86 138 0000 1234', '１３８ ０００ ０１２３ ４'];
PHONES.forEach(v => {
  const hp = AN.hasPhone ? AN.hasPhone(v) : false;
  ok(hp, '手机号变形被认出：' + v);
  const s = AN.selfCheck({ 'orders.json': [{ code: v }] }, null, null);
  ok(s.length > 0, '  自检命中（code 字段里夹着）：' + v);
  const w = anz({ code: v }); ok(w.code !== v && PH.test(w.code), '  白名单 code 字段也哈希：' + v);
  const lr = AN.looksRaw({ orders: [{ x: v }] }); ok(lr.length > 0, '  looksRaw 判为非匿名：' + v);
});
ok(AN.selfCheck({ 'a.json': [{ x: '晋Ｍ１２３４５' }] }, null, null).indexOf('车牌形') >= 0, '全角车牌「晋Ｍ１２３４５」：NFKC 之后判，自检命中车牌形');
ok(PH.test(anz({ code: '晋Ｍ１２３４５' }).code), '全角车牌落在 code 字段：哈希');
let n = back(anz({ a: 8613800001234, b: 13800001234 }), ['a', 'b']); ok(/^手机-/.test(n.a) && /^手机-/.test(n.b), '数字型 8613800001234、13800001234：换成手机占位');
n = back(anz({ a: 1759500000000, b: 36.442, c: 20000 }), ['a', 'b', 'c']); ok(n.a === 1759500000000 && n.b === 36.442 && n.c === 20000, '毫秒时间戳、吨数、金额等正常数字不误换');
o = back(anz({ shipDate: '0359-5551234' }), ['shipDate']); ok(PH.test(o.shipDate), "shipDate:'0359-5551234'（座机号落在日期字段）：哈希");
o = back(anz({ birthDate: '140000199001011234' }), ['birthDate']); ok(PH.test(o.birthDate), "birthDate:'140000199001011234'（身份证号落在日期字段）：哈希");
o = anz({ date: '1380-00-00 12:34' }); ok(PH.test(o.date), '日期字段里夹造出来的 11 位数字（月日不合法）：哈希');
o = anz({ date: '2026-09-01', createTime: '2026-09-01T08:00:00Z', updatedAt: '2026-09-01 08:00:00', month: '2026-09' }); ok(o.date === '2026-09-01' && o.createTime === '2026-09-01T08:00:00Z' && o.updatedAt === '2026-09-01 08:00:00' && o.month === '2026-09', '严格格式的日期时间原样');
o = anz({ code: 'a1b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7' }); ok(o.code === 'a1b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7', '含字母的十六进制 id 不因「去掉非数字」误判');

console.log('\n══ A3 同一个串在别处按敏感类哈希过，白名单字段里也要哈希 ══');
let r3 = AN.anonymize({ 'orders.json': [{ customerName: '贸易分公司', orgUnit: '贸易分公司' }, { orgUnit: '贸易分公司' }] }, SALT);
ok(PH.test(r3.out['orders.json'][0].orgUnit) && PH.test(r3.out['orders.json'][1].orgUnit), '「贸易分公司」作客户名被哈希过：orgUnit 里同一个串（两处）也哈希');
ok(dump(r3.out).indexOf('贸易分公司') < 0 && r3.findings.length === 0, '输出里没有该串，自检通过');
r3 = AN.anonymize({ 'orders.json': [{ salesManager: 'in', mode: 'in' }] }, SALT);
ok(PH.test(r3.out['orders.json'][0].mode), '同理：人名恰好等于枚举值时 mode 也哈希');
const selfLeft = AN.selfCheck({ 'a.json': [{ orgUnit: '贸易分公司' }] }, new Set(['贸易分公司']), new Set(['贸易分公司']));
ok(selfLeft.length > 0, '自检：kept 与敏感原串有交集就命中（退出码 2 的依据）');

console.log('\n══ A4 文件名白名单 ══');
const fn = AN.anonymize({ 'orders.json': [], 'prices.json': [], 'notes.json': [], 'FAKE_ACME.json': [], 'customers.json': [] }, SALT).nameMap;
ok(fn['orders.json'] === 'orders.json' && fn['prices.json'] === 'prices.json' && fn['customers.json'] === 'customers.json', '集合名白名单内的文件名原样');
ok(/^file-[0-9a-f]{16}\.json$/.test(fn['notes.json']) && /^file-[0-9a-f]{16}\.json$/.test(fn['FAKE_ACME.json']), '不在白名单的文件名（含看似无害的 notes.json）一律 file-<哈希>');

console.log('\n══ A5 parallel_compare 反向校验 ══');
['byName', 'remark', 'driverNote', 'FAKE键'].forEach(k => ok(AN.looksRaw({ orders: [{ [k]: 'FAKE张三', date: '2026-09-01' }] }).length > 0, '未知字段「' + k + '」下的非占位字符串被拦下'));
ok(AN.looksRaw({ orders: [{ customerName: 'FAKE公司' }] }).length > 0, '客户键下非占位：拦下');
ok(AN.looksRaw({ orders: [{ label: 'FAKE张三' }], prices: [{ category: 'FAKE李四' }] }).length > 0, '白名单键下值形状不对（label、category）：拦下');
ok(AN.looksRaw({ orders: [{ items: [{ name: 'x', supplier: { name: 'FAKE张三' } }] }] }).length > 0, 'items 深层 name：拦下');
const good = AN.anonymize({ 'orders.json': [{ code: 'RK1', mode: 'in', date: '2026-09-01', customerName: 'FAKE公司', byName: 'FAKE张三', orgUnit: '贸易分公司', items: [{ name: '螺纹钢', spec: 'Φ12×9000', weight: 1 }] }] }, SALT).out['orders.json'];
ok(AN.looksRaw({ orders: good }).length === 0, '本工具匿名化后的输出：通过反向校验');
const rawDir = path.join(tmp, 'rawsnap'); fs.mkdirSync(rawDir);
fs.writeFileSync(path.join(rawDir, 'orders.json'), JSON.stringify([{ code: 'O1', mode: 'out', date: '2026-09-01', byName: 'FAKE张三', items: [{ spec: 'Φ12×9000', weight: 1, saleAmount: 100 }] }])); fs.writeFileSync(path.join(rawDir, 'prices.json'), '[]');
let r = run('parallel_compare.js', [rawDir]); ok(r.status === 1 && /i-know-raw/.test(r.stderr), '只有 byName 一个怪字段的原始快照：parallel_compare 拒绝（退出码 1）');

console.log('\n══ A6 输出文件权限 ══');
const src = path.join(tmp, 'src'); fs.mkdirSync(src); fs.writeFileSync(path.join(src, 'orders.json'), JSON.stringify([{ code: 'O1', customerName: 'FAKE公司', date: '2026-09-01' }]));
const sf = path.join(tmp, 'salt.txt'); fs.writeFileSync(sf, SALT + '\n');
const dst = path.join(tmp, 'dst'); r = run('anonymize.js', [src, dst, '--salt-file', sf], { env: Object.assign({}, process.env, { ANON_SALT: '' }) });
const m = p => (fs.statSync(p).mode & 0o777).toString(8);
ok(r.status === 0 && fs.readdirSync(dst).length === 2, 'CLI 用 --salt-file 成功（环境变量没给盐）');
ok(fs.readdirSync(dst).every(f => m(path.join(dst, f)) === '600') && m(dst) === '700', '输出文件（含清单）权限 600，目录 700');

console.log('\n══ A8 不得外发的提示 ══');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
ok(/金额[^\n]*不得外发/.test(rd('tools/anonymize.js')), 'anonymize.js 头注释写明：匿名快照仍含真实价格金额，不得外发');
ok(/不得外发/.test(rd('docs/新旧口径并行对照门槛-20261004.md')), '门槛文档写明匿名快照不得外发');

console.log('\n══ A9 盐 ══');
const salts = { '全是同一个字符': 'a'.repeat(40), '只有两种字符': 'ab'.repeat(20), '七种不同字符': 'abcdefg'.repeat(5), '31 个字符': 'abcdefgh'.repeat(3) + 'abcdefg' };
Object.keys(salts).forEach(k => { let e = null; try { AN.anonymize({}, salts[k]); } catch (x) { e = x; } ok(!!e, '低熵盐被拒：' + k); });
let okSalt = true; try { AN.anonymize({}, 'abcdefgh'.repeat(4)); } catch (x) { okSalt = false; } ok(okSalt, '八种不同字符、32 字符：通过');
r = run('anonymize.js', [src, path.join(tmp, 'd2')], { env: Object.assign({}, process.env, { ANON_SALT: 'a'.repeat(40) }) }); ok(r.status === 1 && /单一|不同字符/.test(r.stderr), 'CLI：低熵盐退出码 1');
r = run('anonymize.js', [src, path.join(tmp, 'd3'), '--salt-file', '-'], { input: SALT + '\n', env: Object.assign({}, process.env, { ANON_SALT: '' }) }); ok(r.status === 0 && fs.existsSync(path.join(tmp, 'd3', 'orders.json')), '--salt-file - 从标准输入读盐');
ok(/--salt-file/.test(rd('docs/新旧口径并行对照门槛-20261004.md')) && !/ANON_SALT=<随机串>/.test(rd('docs/新旧口径并行对照门槛-20261004.md')), '门槛文档示例改用 --salt-file');

console.log('\n══ B1 品名白名单（items[].name 与 label 共用）、变形手机号、嵌套数组、客户名开头的串 ══');
['FAKE张三', 'FAKE某某钢贸公司', 'FAKE李四螺纹', '贸易分公司'].forEach(v => {
  o = anz({ items: [{ name: v }] }); ok(PH.test(o.items[0].name), "items[].name 中文人名 / 单位名一律哈希：" + v);
  o = anz({ label: v }); ok(PH.test(o.label), '  label 同一规则：' + v);
  ok(AN.looksRaw({ orders: [{ items: [{ name: v }] }] }).length > 0, '  looksRaw 反向同一规则：items name ' + v);
});
['螺纹钢', '盘螺', '盘螺Φ6', '高线Φ8', '钢筋Φ12×9000'].forEach(v => { o = anz({ items: [{ name: v }], label: v }); ok(o.items[0].name === v && o.label === v, '品类词、品类词+规格形原样：' + v); });
ok(AN.looksRaw({ orders: [{ items: [{ name: '螺纹钢' }], label: '盘螺Φ6' }] }).length === 0, 'looksRaw：品类词不误报');
const PHONES2 = ['130,0000,1234', '130*0000*1234', '130‧0000‧1234', '130•0000•1234', '一三零零零零零一二三四', '壹叁零 零零零 零壹贰叁肆', '幺三零零零零零一二三四'];   // 虚构，测形状识别，不加 FAKE_ 前缀
PHONES2.forEach(v => {
  ok(AN.hasPhone(v), '手机号变形被认出：' + v);
  ok(AN.hasPhone('FAKE张三 ' + v + ' 呀') && AN.hasPhone('abc' + v), '  夹在字母汉字中间也认出：' + v);
  o = anz({ items: [{ name: 'FAKE张三 ' + v }] }); ok(PH.test(o.items[0].name) && dump(o).indexOf(v) < 0, '  items[].name 里夹着：哈希、无原串');
  o = anz({ code: v }); ok(PH.test(o.code), '  code 字段：哈希');
  ok(AN.looksRaw({ orders: [{ items: [{ name: v }] }] }).length > 0, '  looksRaw 判为非匿名');
});
ok(!AN.hasPhone('2026-09-01T13:45:12.123+08:00') && !AN.hasPhone('2026-09-01 13:45:12.123'), '严格日期时间串不因宽分隔符误判手机号');
const nest = anz({ items: [[{ name: 'FAKE张三' }]], remark: [['FAKE李四', ['130 0000 1234']]], status: [['FAKE王五']] });
ok(dump(nest).indexOf('FAKE') < 0 && dump(nest).indexOf('130 0000') < 0, '嵌套数组（数组里的数组）里的名字、手机号全部哈希');
ok(AN.looksRaw({ orders: [{ items: [[{ name: 'FAKE张三' }]] }] }).length > 0 && AN.looksRaw({ orders: [{ remark: [['FAKE李四']] }] }).length > 0, '嵌套数组：looksRaw 也拦下');
let r4 = AN.anonymize({ 'orders.json': [{ customerName: 'FAKEACMETRADE', code: 'FAKEACMETRADE-001', items: [{ name: 'FAKEACMETRADE螺纹' }] }] }, SALT);
let o4 = r4.out['orders.json'][0];
ok(PH.test(o4.code) && PH.test(o4.items[0].name) && dump(o4).indexOf('FAKEACME') < 0 && r4.findings.length === 0, '以客户名开头 / 含客户名的串（code、items.name）哈希：不只整串相等');
ok(AN.selfCheck({ 'a.json': [{ code: 'FAKEACMETRADE-001' }] }, new Set(['FAKEACMETRADE']), new Set(['FAKEACMETRADE-001'])).length > 0, '自检：白名单留下的串里含已哈希原串，也命中');

console.log('\n══ B2 状态固定字典、结构编号收紧、身份证号形、表外键名 ══');
['in', 'out', 'direct', 'settled', 'pending', 'wenxi_pending'].forEach(v => ok(anz({ status: v, mode: v }).status === v, '状态字典内原样：' + v));
['FAKEZHANGSAN', 'zhangsan', 'Alex-Wang2', '320202200205053333', 'in_stock_x'].forEach(v => { o = anz({ status: v, payStatus: v, mode: v }); ok(PH.test(o.status) && PH.test(o.payStatus) && PH.test(o.mode), '不在状态字典：哈希 ' + v); });
['110101200001010000', '110101000001010', '110101-2000-0101-0000', '11010120000101000X'].forEach(v => {   // 虚构，18 / 15 位身份证号形
  o = anz({ code: v, _id: v, spec: v }); ok(PH.test(o.code) && PH.test(o._id) && PH.test(o.spec), '身份证号形不留（code、_id、spec）：' + v);
  ok(AN.looksRaw({ orders: [{ code: v }] }).length > 0, '  looksRaw 拦下');
});
ok(anz({ code: 'RK-20260901-001', _id: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6' }).code === 'RK-20260901-001', '正常单号、32 位十六进制 _id 不误伤');
ok(PH.test(anz({ code: 'x'.repeat(41) }).code), '过长的 code（> 40）哈希');
n = anz({ n: 110101200001010000, m: 110101000001010 }); n = back(n, ['n', 'm']); ok(/^文本-/.test(n.n) && /^文本-/.test(n.m), '身份证号形整数也换');
const uk = anz({ zhangsan: 'FAKE x', ZhangSan: 5, items: [{ Alex: 'a', spec: 'Φ12×9000' }], '电话': 'FAKE' });
ok(!('zhangsan' in uk) && !('ZhangSan' in uk) && !('Alex' in uk.items[0]) && Object.keys(uk).filter(k => /^k-[0-9a-f]{16}$/.test(k)).length === 2, '表外 ASCII 键名（拼音名、人名当键）哈希成 k-<16 位十六进制>');
ok(uk.items[0].spec === 'Φ12×9000' && '电话' in uk, '已知键名（spec、items）与已知中文键名原样');
ok(uk[AN.keyHash(SALT, 'zhangsan')] === uk[AN.keyHash(SALT, 'zhangsan')] && /^文本-/.test(uk[AN.keyHash(SALT, 'zhangsan')]), '表外键下的字符串值哈希');
ok(AN.looksRaw({ orders: [{ zhangsan: 5 }] }).length > 0 && AN.looksRaw({ orders: [{ code: 'RK1', date: '2026-09-01', items: [{ spec: 'Φ12×9000', weight: 1 }] }] }).length === 0, '反向校验：表外键名拦下，已知键名不误报');

console.log('\n══ B3 报错只出文件名的哈希、盐 32、头注释无重复行 ══');
const bsrc = path.join(tmp, 'bsrc'); fs.mkdirSync(bsrc); fs.writeFileSync(path.join(bsrc, 'FAKE客户名.json'), '{"a": ');
r = run('anonymize.js', [bsrc, path.join(tmp, 'bo1')]); ok(r.status === 1 && r.stderr.indexOf('FAKE客户名') < 0 && /file-[0-9a-f]{16}/.test(r.stderr), 'anonymize 坏 JSON：报错用文件名的哈希，没有真实文件名');
const bpc = path.join(tmp, 'bpc'); fs.mkdirSync(bpc); fs.writeFileSync(path.join(bpc, 'orders.json'), '[1,'); fs.writeFileSync(path.join(bpc, 'prices.json'), '[]');
fs.mkdirSync(path.join(tmp, 'bpc2')); fs.writeFileSync(path.join(tmp, 'bpc2', 'FAKE客户名.json'), '{"orders": [1,');
r = run('parallel_compare.js', [path.join(tmp, 'bpc2', 'FAKE客户名.json')]); ok(r.status === 1 && r.stderr.indexOf('FAKE客户名') < 0 && /file-[0-9a-f]{16}/.test(r.stderr), 'parallel_compare 坏 JSON：同样用哈希名');
r = run('variant_scan.js', [bsrc]); ok(r.status === 1 && r.stderr.indexOf('FAKE客户名') < 0 && /file-[0-9a-f]{16}/.test(r.stderr), 'variant_scan 坏 JSON：同样用哈希名');
fs.writeFileSync(path.join(bsrc, 'FAKE客户名.json'), '[{"customerName":"FAKE甲","13000000001":1}]');   // 虚构
r = run('anonymize.js', [bsrc, path.join(tmp, 'bo2')]); ok(r.status === 1 && r.stderr.indexOf('FAKE客户名') < 0 && r.stderr.indexOf('13000000001') < 0 && /file-[0-9a-f]{16}/.test(r.stderr), 'anonymize 危险键名：报错用哈希名、不回显键');
ok(/openssl rand/.test(rd('docs/新旧口径并行对照门槛-20261004.md')) && /32/.test(rd('docs/新旧口径并行对照门槛-20261004.md')), '门槛文档：盐至少 32 个字符，用 openssl rand 生成');
ok(/openssl rand/.test(rd('tools/anonymize.js')), '工具头注释：用 openssl rand 生成盐');
const hdr = rd('tools/anonymize.js').split('\n').filter(l => /^\/\//.test(l)), dupL = hdr.filter((l, i) => hdr.indexOf(l) !== i);
ok(dupL.length === 0, '头注释没有重复行' + (dupL.length ? '：' + dupL[0].slice(0, 30) : ''));

console.log('\n══ B4 输出路径：realpath、符号链接、硬链接、目录权限 ══');
const csrc = path.join(tmp, 'csrc'); fs.mkdirSync(csrc); fs.writeFileSync(path.join(csrc, 'orders.json'), JSON.stringify([{ code: 'O1', customerName: 'FAKE公司', date: '2026-09-01' }]));
const lnk = path.join(tmp, 'lnk'); fs.symlinkSync(csrc, lnk);
r = run('anonymize.js', [csrc, path.join(lnk, 'sub')]); ok(r.status === 1 && /源目录里面/.test(r.stderr) && !fs.existsSync(path.join(csrc, 'sub')), '目标目录经符号链接落进源目录：拒绝（realpath）');
r = run('anonymize.js', [lnk, path.join(csrc, 'sub2')]); ok(r.status === 1 && /源目录里面/.test(r.stderr), '源目录给的是符号链接、目标在真实源目录里：拒绝');
const exist = path.join(tmp, 'exist'); fs.mkdirSync(exist, { mode: 0o755 }); fs.chmodSync(exist, 0o755);
r = run('anonymize.js', [csrc, exist]); ok(r.status === 0 && (fs.statSync(exist).mode & 0o777) === 0o700, '已存在的目标目录收紧到 700');
// parallel_compare --out
const psnap = path.join(tmp, 'psnap'); fs.mkdirSync(psnap); const pOrders = JSON.stringify([{ code: 'O1', mode: 'out', date: '2026-09-01', items: [{ spec: 'Φ12×9000', weight: 1, saleAmount: 100 }] }]);
fs.writeFileSync(path.join(psnap, 'orders.json'), pOrders); fs.writeFileSync(path.join(psnap, 'prices.json'), '[]');
const outdir = path.join(tmp, 'outdir'); fs.mkdirSync(outdir);
fs.symlinkSync(path.join(psnap, 'orders.json'), path.join(outdir, 'lnk.txt'));
r = run('parallel_compare.js', [psnap, '--out', path.join(outdir, 'lnk.txt'), '--force']); ok(r.status === 1 && fs.readFileSync(path.join(psnap, 'orders.json'), 'utf8') === pOrders, 'parallel_compare --out 是指向快照文件的符号链接：拒绝，源文件字节不变');
const ext = path.join(tmp, 'ext.txt'); fs.writeFileSync(ext, 'KEEP'); fs.symlinkSync(ext, path.join(outdir, 'lnk2.txt'));
r = run('parallel_compare.js', [psnap, '--out', path.join(outdir, 'lnk2.txt'), '--force']); ok(r.status === 1 && fs.readFileSync(ext, 'utf8') === 'KEEP', 'parallel_compare --out 是指向别处文件的符号链接：拒绝，目标文件不变');
fs.linkSync(ext, path.join(outdir, 'hard.txt'));
r = run('parallel_compare.js', [psnap, '--out', path.join(outdir, 'hard.txt'), '--force']); ok(r.status === 1 && fs.readFileSync(ext, 'utf8') === 'KEEP', 'parallel_compare --out 是硬链接（链接数 > 1）：拒绝，不改共享的 inode');
r = run('parallel_compare.js', [psnap, '--out', path.join(psnap, 'rep.txt')]); ok(r.status === 1 && !fs.existsSync(path.join(psnap, 'rep.txt')), 'parallel_compare --out 落在快照目录里：拒绝');
r = run('parallel_compare.js', [psnap, '--out', path.join(outdir, 'ok.txt')]); ok(r.status === 0 && (fs.statSync(path.join(outdir, 'ok.txt')).mode & 0o777) === 0o600, 'parallel_compare 正常 --out：写成、权限 600');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('\n' + (bad ? '❌ d762 有 ' + bad + ' 处不对' : '✅ d762 匿名化攻击用例全部通过'));
process.exit(bad ? 1 : 0);
