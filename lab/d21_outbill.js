// d21 · 库房盖章出库单：识别 → 库管核定实发吨数 → 业务经理才能开销售结算单
require('./clock_after_launch');   // 2026-09-17 封账线挪到 9-18：本演练的「当天结算后撤销」按上线后时间跑
//
// 这条链是 2026-08-30 用户定的：计划吨数是客户报的预估，实发多少只有库房那张盖章的纸算数。
// 以前订正吨数是开单时顺手填，等于让收钱的人自己改要收钱的吨数。现在依据是纸。
//
// 这里验四件事：
//   ① 识别能从那张实物单的版式里认出编号、日期、车号、明细，合计能自校验
//   ② 只有库管能传，业务经理和领导传不了
//   ③ 传上去按实发订正吨数，出库单和合计一起变
//   ④ 没传出库单，业务经理开不了销售结算单；传了之后开出来的吨数是盖章单上的数，不是他自己填的
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load: _load } = require('./load');
const apiFn = _load('cloudfunctions/api/index.js');
const settleFn = _load('cloudfunctions/settle/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock'].forEach(k => {
  if (!Array.isArray(S[k])) S[k] = [];
});

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const eq = (m, got, want) => {
  const c = String(got) === String(want);
  console.log((c ? '  ✅ ' : '  ❌ ') + m + '  ' + JSON.stringify(got) + (c ? '' : '  期望 ' + JSON.stringify(want)));
  if (!c) FAIL++;
};
function login(role) {
  S.users.length = 0;
  S.users.push({ _id: 'u-' + role, _openid: 'lab', role: role, status: 'active', orgUnit: ['sales', 'keeper', 'purchase'].indexOf(role) >= 0 ? '贸易分公司' : undefined,
                 name: { keeper: '张库管', sales: '王业务', boss: '马超', purchase: '李物采' }[role] || role });
  sdk.__setOpenid('lab');
}
const find = id => S.orders.find(o => o._id === id);

// 照用户 2026-08-30 发的实物照片排的行：一行一个 cy，同行内按 cx 排开
function cells(lines) {
  const out = [];
  lines.forEach((L, i) => {
    L.split('|').forEach((seg, j) => {
      out.push({ text: seg.trim(), cx: 100 + j * 400, cy: 40 + i * 40, h: 20 });
    });
  });
  return out;
}
const REAL = cells([
  '山晋国际·闻喜库出库明细',
  '发货单位：西安五创万鑫供应链管理有限公司|单据编号：SJTH-202608-002',
  '收货单位：山西省运城市闻喜县|发货时间：2026-8-27',
  '产品名称|规格|件数|重量（吨）|车号：晋M06865D',
  '螺纹钢|Φ32*12000|15|37.485',
  '合计|15|37.485'
]);

(async () => {
  require('./lossfix').inject();   // 问055～057：亏损闸算不出即送领导，造数补一张带成本的底货，断言不动
  console.log('\n【d21】库房盖章出库单');

  console.log('\n══ ① 识别那张实物单 ══');
  const b = settleFn.__parseOutBillImage(REAL);
  eq('单据编号', b.billNo, 'SJTH-202608-002');
  eq('发货日期', b.shipDate, '2026-08-27');
  // 车牌这一栏最容易看错：这张单上是 晋M06865D，第一次照图读成了「晋M68650」，
  // 拿大表 8-27 那两行一对（15 件 37.485 吨那车）才发现。所以车牌只做预填、必须能改，
  // 也别拿它当对单键——对单只认单据编号。
  eq('车号', b.truck, '晋M06865D');
  eq('认出几行明细', b.rows.length, 1);
  eq('规格归一（星号→×）', b.rows[0].spec, 'Φ32×12000');
  eq('件数', b.rows[0].pieces, 15);
  eq('重量', b.rows[0].weight, 37.485);
  eq('明细加总', b.sum, 37.485);
  ok(b.sumOk, '合计与明细加总对得上');

  console.log('\n══ ①之二 库房那本老版式也要认 ══');
  // 2026-08-30 拿归档里的实物单（SJTH-202608-001）核出来的：库房现在用的连打纸是老版式——
  // 编号印的是 CK+8位日期+3位序（单子底下就印着这条规则），规格写成 HRB400E/Φ28/12，
  // 定尺用米不用毫米。只认新版式的话，库房正在用的单子一行都认不出来。
  const oldFmt = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细',
    '发货单位：山晋国际贸易（海南）有限公司|单据编号：CK20260826-001',
    '收货单位：西安五创万鑫供应链管理有限公司|发货时间：2026-08-26|车号：晋M05377D',
    '产品名称|规格|件数|重量（吨）',
    '螺纹钢|HRB400E/Φ28/12|8|19.472',
    '螺纹钢|HRB400E/Φ32/12|7|17.493',
    '合计|15|36.965'
  ]));
  eq('老版编号 CK 也认', oldFmt.billNo, 'CK20260826-001');
  eq('认出两行', oldFmt.rows.length, 2);
  eq('米制定尺换算成毫米', oldFmt.rows[0].spec, 'Φ28×12000');
  eq('第二行规格', oldFmt.rows[1].spec, 'Φ32×12000');
  eq('件数', oldFmt.rows[0].pieces, 8);
  eq('重量', oldFmt.rows[0].weight, 19.472);
  eq('明细加总', oldFmt.sum, 36.965);
  ok(oldFmt.sumOk, '合计 36.965 对得上（跟大表、跟盖章单原件都一致）');

  console.log('\n══ ①之三 合计对不上要能发现 ══');
  const bad = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细', '单据编号：SJTH-202608-003',
    '产品名称|规格|件数|重量（吨）',
    '螺纹钢|Φ32*12000|15|37.485',
    '合计|15|38.485'
  ]));
  ok(!bad.sumOk, '合计 38.485 ≠ 明细 37.485，识别结果自己报不一致');

  console.log('\n══ ①之三之二 识别的六个坑（2026-08-30 巡检逐个补的）══');

  // 一、磅单不能当出库单认——它印的也是「发货单位/收货单位」，
  //     原来会把「皮重 13.7」当成实发吨数，净重 37.5 反而丢掉，还判校验通过
  const bang = settleFn.__parseOutBillImage(cells([
    '过磅单',
    '发货单位：山晋国际贸易（海南）有限公司|收货单位：西安五创万鑫供应链管理有限公司',
    'HRB400E/Φ28/12|毛重 51.200|皮重 13.700|净重 37.500'
  ]));
  eq('磅单不认', bang.rows.length, 0);
  ok(/磅单/.test(String(bang.notOutBill || '')), '而且说清楚为什么：' + bang.notOutBill);

  // 二、一行只认出一个数就别猜——重量那格被印章压住时，15 件会被读成 15 吨
  const one = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细', '单据编号：SJTH-202608-030',
    '产品名称|规格|件数|重量（吨）',
    '螺纹钢|Φ32*12000|15'
  ]));
  eq('只有一个整数的行不认（宁可让人手填，也不能把件数当吨数）', one.rows.length, 0);

  // 三、合计写成「总计」也要能自校验，不能静默关掉
  const zj = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细', '单据编号：SJTH-202608-031',
    '产品名称|规格|件数|重量（吨）',
    '螺纹钢|Φ32*12000|15|37.485',
    '总计|15|38.000'
  ]));
  ok(!zj.sumOk, '写「总计」照样能发现对不上：单上 ' + zj.total + ' / 明细 ' + zj.sum);

  // 三之二、压根没有合计行时，sumOk 只是「没得校验」，不是「校验通过」
  const noT = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细', '单据编号：SJTH-202608-032',
    '产品名称|规格|件数|重量（吨）',
    '螺纹钢|Φ32*12000|15|37.485'
  ]));
  ok(noT.noTotal === true, '没有合计行会单独标出来，让人多看一眼');

  // 四、盘螺、高线没有定尺，规格写法是「盘螺Φ8」，原来整行认不出
  const pan = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细', '单据编号：SJTH-202608-033',
    '产品名称|规格|件数|重量（吨）',
    '螺纹钢|Φ32*12000|9|22.000',
    '盘螺|Φ8|5|5.120',
    '高线|Φ6|3|3.000',
    '合计|17|30.120'
  ]));
  eq('三行都认出来', pan.rows.length, 3);
  eq('盘螺的规格跟库存清单里的写法对齐', pan.rows[1].spec, '盘螺Φ8');
  eq('高线同理', pan.rows[2].spec, '高线Φ6');
  ok(pan.sumOk, '合计 30.120 对得上（原来盘螺高线丢了两行，会报「合计对不上」，指错方向）');

  // 五、单子拍歪一度：每格 y 漂几像素，原来一行会被劈成两半、重量掉到下一行
  const tilt = [];
  [['山晋国际·闻喜库出库明细'], ['单据编号：SJTH-202608-034'],
   ['产品名称', '规格', '件数', '重量（吨）'],
   ['螺纹钢', 'Φ32*12000', '15', '37.485'],
   ['合计', '15', '37.485']].forEach(function (row, i) {
    row.forEach(function (seg, j) {
      tilt.push({ text: seg, cx: 100 + j * 400, cy: 40 + i * 60 + j * 6, h: 22 });
    });
  });
  const tl = settleFn.__parseOutBillImage(tilt);
  eq('倾斜的单子也切得对', tl.rows.length, 1);
  eq('重量没掉到下一行去', tl.rows[0].weight, 37.485);
  ok(tl.sumOk, '合计照样对得上');

  // 六、车牌带字母 X：原来整行 x→× 的归一把它毁了
  const px = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细', '单据编号：SJTH-202608-035|车号：晋MX8866',
    '产品名称|规格|件数|重量（吨）',
    '螺纹钢|Φ32*12000|15|37.485',
    '合计|15|37.485'
  ]));
  eq('车牌里的字母 X 不能被当成乘号换掉', px.truck, '晋MX8866');
  eq('规格照样认得对', px.rows[0].spec, 'Φ32×12000');

  console.log('\n══ ①之四 不是出库单就别认 ══');
  const nope = settleFn.__parseOutBillImage(cells([
    '太原建筑钢材工程采购指导价', '规格|建龙|长钢', 'Φ32*12000|3175|3160'
  ]));
  eq('指导价表不当出库单认', nope.rows.length, 0);

  // ---- 建一张出库单（计划 36 吨）----
  login('sales');
  let r = await apiFn.main({ action: 'addOrder', order: {
    mode: 'out', date: '2026-08-27', truck: '晋M06865D', party: '西安五创万鑫供应链管理有限公司',
    channel: 'external', grade: 'HRB400E',
    items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36, salePrice: 3400 }]
  } });
  ok(r.ok, '业务经理建出库单：' + (r.msg || r.data.code));
  const id = r.data.id;

  console.log('\n══ ② 只有库管能传 ══');
  const payload = { action: 'uploadWarehouseBill', id: id, files: ['cloud://outbill.jpg'],
    billNo: b.billNo, shipDate: b.shipDate, truck: b.truck,
    ocr: b.rows, rows: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.485 }] };
  r = await apiFn.main(payload);
  ok(!r.ok && /库管/.test(r.msg), '业务经理传不了：' + r.msg);
  login('boss');
  r = await apiFn.main(payload);
  ok(!r.ok && /库管/.test(r.msg), '领导也传不了：' + r.msg);

  console.log('\n══ ③ 库管传上去，按实发订正吨数 ══');
  login('keeper');
  r = await apiFn.main(payload);
  ok(r.ok, '库管上传成功：' + (r.msg || ''));
  eq('订正后合计吨数', find(id).totalWeight, 37.485);
  eq('明细行吨数也改了', find(id).items[0].weight, 37.485);
  eq('金额按新吨数跟上', find(id).items[0].saleAmount, Number((37.485 * 3400).toFixed(2)));
  ok((r.data.wFix || []).length === 1 && /36\.000→37\.485/.test(r.data.wFix[0]), '订正明细写清楚了：' + r.data.wFix);
  const lg = (find(id).logs || []).filter(x => x.act === '上传库房出库单');
  eq('留痕一条', lg.length, 1);
  eq('留痕记了角色', lg[0].byRole, 'keeper');
  ok(/SJTH-202608-002/.test(lg[0].note) && /37\.485/.test(lg[0].note), '留痕里有单号和实发数');
  eq('凭证存了照片', (find(id).warehouseBill.files || []).length, 1);

  console.log('\n══ ③之二 库管改了识别值也要留痕 ══');
  login('sales');
  r = await apiFn.main({ action: 'addOrder', order: {
    mode: 'out', date: '2026-08-27', truck: '晋M07730D', party: '西安五创万鑫供应链管理有限公司',
    channel: 'external', grade: 'HRB400E',
    items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36, salePrice: 3400 }]
  } });
  const id2 = r.data.id;
  login('keeper');
  r = await apiFn.main({ action: 'uploadWarehouseBill', id: id2, files: ['cloud://b2.jpg'],
    billNo: 'SJTH-202608-003',
    ocr: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.485 }],
    rows: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.400 }] });
  ok(r.ok, '改过识别值也能传');
  ok((r.data.edits || []).length === 1 && /37\.485/.test(r.data.edits[0]) && /37\.400/.test(r.data.edits[0]),
     '识别值和确认值的差记下来了：' + r.data.edits);

  console.log('\n══ ④ 没传出库单，开不了销售结算单 ══');
  login('sales');
  r = await apiFn.main({ action: 'addOrder', order: {
    mode: 'out', date: '2026-08-27', truck: '晋M11111', party: '西安五创万鑫供应链管理有限公司',
    channel: 'external', grade: 'HRB400E',
    items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36, salePrice: 3400 }]
  } });
  const id3 = r.data.id;
  r = await apiFn.main({ action: 'issueSaleBill', id: id3,
    rows: [{ spec: 'Φ32×12000', weight: 36, price: 3400 }] });
  ok(!r.ok && /库房出库单/.test(r.msg), '被卡口拦住：' + r.msg);

  console.log('\n══ ④之二 传了之后能开，且吨数以盖章单为准 ══');
  login('keeper');
  await apiFn.main({ action: 'keeperConfirmBill', id: id });   // 09-06 库管确认闸
  login('sales');
  r = await apiFn.main({ action: 'issueSaleBill', id: id,
    rows: [{ spec: 'Φ32×12000', weight: 36, price: 3400 }] });   // 业务经理故意填计划吨数
  ok(r.ok, '传过出库单的能开：' + (r.msg || r.data.saleNo));
  eq('开单吨数不听业务经理的，按盖章单 37.485', r.data.totalWeight, 37.485);
  eq('销售额按 37.485 算', r.data.totalSale, Number((37.485 * 3400).toFixed(2)));
  eq('单据置已结算', find(id).saleSettleStatus, 'settled');

  console.log('\n══ ④之三 已开单的只补存凭证，一个吨数都不许动 ══');
  // 2026-08-31 用户报「现在已经销售的没法儿补出库单」。原来这里是直接拒，
  // 结果货卖了、钱结了，那张盖章单就永远归不了档，台账上一直挂着「缺票」。
  // 改成「仅存档」：凭证照存，吨数一个不碰。真要改数走改单申请撤销结算后重开。
  login('keeper');
  const wBefore = find(id).totalWeight;
  const itemsBefore = JSON.stringify(find(id).items);
  const saleBefore = find(id).totalSale;
  r = await apiFn.main({ action: 'uploadWarehouseBill', id: id, files: ['cloud://again.jpg'],
    billNo: 'SJTH-202608-099',
    rows: [{ spec: 'Φ32×12000', pieces: 15, weight: 30 }] });
  ok(r.ok, '已结算单能补存凭证了：' + (r.msg || '已存档'));
  ok(r.data && r.data.archiveOnly === true, '走的是「仅存档」这条路');
  eq('单头吨数没被那张 30 吨的照片改掉', find(id).totalWeight, wBefore);
  eq('销售额也没动', find(id).totalSale, saleBefore);
  eq('明细一个字没动', JSON.stringify(find(id).items), itemsBefore);
  eq('结算状态不受影响', find(id).saleSettleStatus, 'settled');
  eq('凭证确实存下来了', find(id).warehouseBill.billNo, 'SJTH-202608-099');
  ok(find(id).warehouseBill.archiveOnly === true, '凭证上标着这是补存的，日后追账看得见');

  console.log('\n══ ④之四 同一规格开两行，吨数不许翻倍 ══');
  // 钢材按捆发货，同规格分两捆开两行是常态。盖章单给的是「一个规格一个总吨数」，
  // 要是给每一行都贴上这个总数，两行就翻倍——库存、销售额、毛利、应收全错，
  // 而且没有任何地方会报警（2026-08-30 巡检实测：计划两行各 13 吨、实发 25.480，
  // 落库变成 50.96 吨、销售额翻一倍）。正确做法是按原行比例把总数分摊回去。
  login('sales');
  r = await apiFn.main({ action: 'addOrder', order: {
    mode: 'out', date: '2026-08-27', truck: '晋M22222', party: '西安五创万鑫供应链管理有限公司',
    channel: 'external', grade: 'HRB400E',
    items: [
      { cat: '螺纹钢', spec: 'Φ20×12000', grade: 'HRB400E', weight: 13, salePrice: 3600 },
      { cat: '螺纹钢', spec: 'Φ20×12000', grade: 'HRB400E', weight: 13, salePrice: 3600 }
    ]
  } });
  ok(r.ok, '建一张同规格两行的单：' + (r.msg || r.data.code));
  const twoId = r.data.id;
  eq('原单两行', find(twoId).items.length, 2);

  login('keeper');
  r = await apiFn.main({ action: 'uploadWarehouseBill', id: twoId, files: ['cloud://two.jpg'],
    billNo: 'SJTH-202608-020',
    rows: [{ spec: 'Φ20×12000', pieces: 20, weight: 25.480 }] });   // 盖章单：这个规格总共 25.480
  ok(r.ok, '库管传盖章单：' + (r.msg || ''));
  eq('**总吨数就是盖章单上的数，不是它的两倍**', find(twoId).totalWeight, 25.48);
  eq('两行分摊后加起来还是 25.480',
     Number((find(twoId).items[0].weight + find(twoId).items[1].weight).toFixed(3)), 25.48);
  eq('原来两行各占一半，分摊后也各占一半', find(twoId).items[0].weight, 12.74);
  eq('件数也分摊，不是每行都 20', find(twoId).items[0].pieces + find(twoId).items[1].pieces, 20);

  login('keeper');
  await apiFn.main({ action: 'keeperConfirmBill', id: twoId });   // 09-06 库管确认闸
  login('sales');
  r = await apiFn.main({ action: 'issueSaleBill', id: twoId, rows: [
    { spec: 'Φ20×12000', weight: 13, price: 3600 }
  ] });
  ok(r.ok, '开销售结算单：' + (r.msg || r.data.saleNo));
  eq('**开单吨数也不翻倍**', r.data.totalWeight, 25.48);
  eq('销售额 = 25.48 × 3600', r.data.totalSale, Number((25.48 * 3600).toFixed(2)));

  console.log('\n══ ④之五 三行不等分的也要按原比例分摊 ══');
  r = await apiFn.main({ action: 'addOrder', order: {
    mode: 'out', date: '2026-08-27', truck: '晋M33333', party: '西安五创万鑫供应链管理有限公司',
    channel: 'external', grade: 'HRB400E',
    items: [
      { cat: '螺纹钢', spec: 'Φ25×12000', grade: 'HRB400E', weight: 10, salePrice: 3500 },
      { cat: '螺纹钢', spec: 'Φ25×12000', grade: 'HRB400E', weight: 20, salePrice: 3500 },
      { cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 15, salePrice: 3500 }
    ]
  } });
  const thrId = r.data.id;
  login('keeper');
  r = await apiFn.main({ action: 'uploadWarehouseBill', id: thrId, files: ['cloud://t3.jpg'],
    rows: [{ spec: 'Φ25×12000', weight: 31.500 }, { spec: 'Φ32×12000', weight: 14.200 }] });
  ok(r.ok, '传盖章单：' + (r.msg || ''));
  const ti = find(thrId).items;
  eq('Φ25 两行按 1:2 分', ti[0].weight + ' / ' + ti[1].weight, '10.5 / 21');
  eq('Φ25 两行加起来 = 盖章单的 31.500', Number((ti[0].weight + ti[1].weight).toFixed(3)), 31.5);
  eq('Φ32 那一行不受影响', ti[2].weight, 14.2);
  eq('总吨数 31.5 + 14.2', find(thrId).totalWeight, 45.7);

  console.log('\n══ ⑤ 历史单据不能被卡死（3.7 历史数据兼容）══');
  // 库里已经躺着的老单一条 warehouseBill 都没有。要是一律卡死，
  // 部署当天所有在途的单全开不了——货早发出去了、盖章单早不在手边，
  // 逼着库管去补一堆补不出来的凭证。
  //
  // 分新老靠**单据自己带的 wbRequired 戳**，不靠日期（2026-08-30 用户定：
  // 「明天新版本一旦启用，我不想时时刻刻修改代码」——硬编码上线日期等于每次部署
  // 都得有人记着改，忘一次这道闸就等于没装）。老单没有戳，天然放行。
  const old1 = {
    _id: 'old-1', code: 'SJTH-202607-009', saleCode: 'XS-202607-009', salesOpenid: 'lab',  // 2026-09-23 待办 0.3：只按账号认单（0.9）
    mode: 'out', wxStatus: 'done', channel: 'external', payStatus: 'paid', voided: false,
    date: '2026-07-20', party: '西安五创万鑫供应链管理有限公司', truck: '晋M99999',
    createTime: new Date('2026-07-20T10:00:00+08:00'),
    items: [{ spec: 'Φ32×12000', grade: 'HRB400E', weight: 30, pieces: 12, salePrice: 3400 }],
    totalWeight: 30, settleStatus: 'none', saleSettleStatus: 'none', logs: []
  };
  S.orders.push(old1);
  login('sales');
  r = await apiFn.main({ action: 'issueSaleBill', id: 'old-1',
    rows: [{ spec: 'Φ32×12000', weight: 30, price: 3400 }] });
  ok(r.ok, '上线之前建的老单照老规矩能开：' + (r.msg || r.data.saleNo));
  eq('老单吨数还是听开单时填的', find('old-1').items[0].weight, 30);

  // 带戳的新单照样卡住（戳是建单时自动盖的，这里手写模拟）
  const newOne = {
    _id: 'new-1', code: 'SJTH-202609-001', saleCode: 'XS-202609-001', salesOpenid: 'lab',
    mode: 'out', channel: 'external', payStatus: 'paid', voided: false,
    date: '2026-09-02', party: '西安五创万鑫供应链管理有限公司', truck: '晋M88888',
    wbRequired: true,
    items: [{ spec: 'Φ32×12000', grade: 'HRB400E', weight: 30, pieces: 12, salePrice: 3400 }],
    totalWeight: 30, settleStatus: 'none', saleSettleStatus: 'none', logs: []
  };
  S.orders.push(newOne);
  r = await apiFn.main({ action: 'issueSaleBill', id: 'new-1',
    rows: [{ spec: 'Φ32×12000', weight: 30, price: 3400 }] });
  ok(!r.ok && /库房出库单/.test(r.msg), '带戳的新单照样卡住：' + r.msg);

  console.log('\n══ ⑤之二 戳是建单时自动盖的，三条路一条都不能漏 ══');
  // 漏盖的那条路建出来的单永远不卡，这道闸就有个洞，而且是静默的。
  login('sales');
  r = await apiFn.main({ action: 'addOrder', order: {
    mode: 'out', date: '2026-09-03', truck: '晋M55555', party: '西安五创万鑫供应链管理有限公司',
    channel: 'external', grade: 'HRB400E',
    items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 30, salePrice: 3400 }]
  } });
  ok(r.ok, '出入库页建单');
  eq('建出来就带戳', find(r.data.id).wbRequired, true);
  const inOrd = await (async () => {
    login('keeper');
    const x = await apiFn.main({ action: 'addOrder', order: {
      mode: 'in', stockOwner: '', date: '2026-09-03', truck: '晋M66666', supplier: '山西建龙实业有限公司',
      grade: 'HRB400E',
      items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 30 }]
    } });
    return x;
  })();
  ok(inOrd.ok, '入库单也建一张');
  eq('入库单不盖戳（它压根不走销售结算这条路）', find(inOrd.data.id).wbRequired, false);
  const src = require('fs').readFileSync(
    require('path').join(__dirname, '..', 'cloudfunctions', 'settle', 'index.js'), 'utf8');
  // 2026-09-27 第 74 条（审核 5dv ①）：出库清单导入 settle outImport 已下线，这条改核「确实下线了」
  ok(/if \(_act === 'create' \|\| _act === 'outImport'\) return \{ ok: false, msg: '这个功能已停用' \}/.test(src) && !/event\.action === 'outImport'/.test(src), '出库清单导入那条路已下线（扫 settle 真本，回「这个功能已停用」）');

  console.log('\n══ ⑥ 卡口不能只设在开单那一条路上 ══');
  // 销售结算有三条路：计划单待导出页开单(issueSaleBill)、单据详情手工回填(settleSale)、
  // 定价单批量回填(settleSaleBatch)。只在第一条上设卡等于留了两扇后门——
  // 业务经理走「定价单导入」就能按客户报的预估吨数把账定死，之后库管再传盖章单会被
  // 「已开单不能改吨数」拒掉，实发数永远进不来，只能领导撤销重来（2026-08-30 巡检抓到）。
  login('sales');
  r = await apiFn.main({ action: 'addOrder', order: {
    mode: 'out', date: '2026-09-04', truck: '晋M44444', party: '西安五创万鑫供应链管理有限公司',
    channel: 'external', grade: 'HRB400E',
    items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 30, salePrice: 3400 }]
  } });
  const noWb = r.data.id;
  r = await apiFn.main({ action: 'settleSale', id: noWb,
    prices: [{ spec: 'Φ32×12000', price: 3400 }] });
  ok(!r.ok && /库房出库单/.test(r.msg), '单据详情手工回填也被拦：' + r.msg);
  r = await apiFn.main({ action: 'settleSaleBatch',
    orders: [{ id: noWb, prices: [{ spec: 'Φ32×12000', price: 3400 }] }] });
  const b0 = (r.data && r.data.skipped) || [];
  ok(r.ok && b0.length === 1 && /库房出库单/.test(String(b0[0])),
     '定价单批量回填也被拦：' + JSON.stringify(b0));
  // 老单（没戳的）三条路都照旧放行，别把存量锁死
  r = await apiFn.main({ action: 'settleSale', id: 'old-1',
    prices: [{ spec: 'Φ32×12000', price: 3400 }] });
  ok(!r.ok && /已回填过|已结算/.test(r.msg), '老单没被卡口拦（它是被"已回填过"挡的）：' + r.msg);

  console.log(FAIL ? '\nd21 不通过：' + FAIL + ' 项' : '\nd21 通过');
  process.exit(FAIL ? 1 : 0);
})();
