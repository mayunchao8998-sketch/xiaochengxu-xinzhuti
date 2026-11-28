// 演练九二 · 2026-09-18：A 类核销表里那 9 条「确认未落地」的守卫。
// 为什么写成演练而不是记在清单里：**人会忘，演练不会**（2026-09-18 定的办法）。
// 这 9 条都是"改回去也不会报错"的那种，只有断言守得住。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const R = p => fs.readFileSync(path.join(MP, p), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

console.log('\n【d92】A 类 9 条守卫');

// G24：业务日期不许选到未来
const addW = R('pages/add/index.wxml'), addJ = R('pages/add/index.js');
ok(/mode="date"[^>]*end="\{\{maxDate\}\}"/.test(addW), 'G24 登记页日期 picker 带 end 上限');
ok(/maxDate: today\(\)/.test(addJ) && /maxDate !== today\(\)/.test(addJ), 'G24 上限＝今天，且跨零点会刷新');

// G16：传过盖章单之后那一列是实发吨数
const detW = R('pages/detail/index.wxml'), detJ = R('pages/detail/index.js');
ok(/actualW \? '实发重量' : '理论重量'/.test(detW), 'G16 明细表头按有没有盖章单切换');
ok(/actualW: d\.mode === 'out'/.test(detJ), 'G16 只对出库单切（入库单没有盖章出库单这回事）');

// H18：我方送货时运费要让人看见
const planJ = R('pages/plan/index.js'), planW = R('pages/plan/index.wxml');
ok(/freightNote/.test(planJ) && /运费另计/.test(planJ), 'H18 送货时算出运费提示');
ok(/<text class="nmk">含运费<\/text><text class="nmv">\{\{sumAll\}\}/.test(planW), 'H18 页面给出含运费的总数（数格）');
ok(!/sumAmt: priced > 0 \? money\(Math\.round\(amt \+ /.test(planJ), 'H18 运费没有混进「单价 × 吨数」那个合计');

// G34：行情条不说「实时」、不吃纵向手势
const cusW = R('pages/customer/index.wxml');
// 2026-09-19 用户定撤绝对价后：行情条不写「实时」、也不写「挂牌」(挂牌二字暗示有绝对挂牌价给客户)，改写「行情」——只播涨跌
  ok(!/· 实时</.test(cusW) && !/挂牌</.test(cusW) && /行情</.test(cusW), 'G34 行情条写「行情」、不写「实时」也不写「挂牌」（挂牌暗示绝对价）');
ok(!/<swiper class="mboard-sw"[^>]*\bvertical\b/.test(cusW), 'G34 行情轮播不再吃纵向手势');

// H29：压货成本
const proW = R('pages/profit/index.wxml');
ok(/压货成本/.test(proW) && !/<view class="bk">资金成本/.test(proW), 'H29 「资金成本」改成「压货成本」');

// H21：电话 11 位、证件号 18 位
// 2026-10-04 用户定第 3 条期望值改（口径变化）：电话不卡格式——司机电话框不再限 11 位、不再出「电话要 11 位」；证件号 18 位照旧
ok(!/maxlength="11"[^>]*driverPhone|driverPhone[^>]*maxlength="11"/.test(planW), 'H21 司机电话框不限 11 位');
ok(/maxlength="18"[^>]*driverIdNo|driverIdNo[^>]*maxlength="18"/.test(planW), 'H21 证件号限 18 位');
ok(!/电话要 11 位/.test(planJ) && /证件号要 18 位/.test(planJ), 'H21 失焦只校验证件号并在车卡下给红字');

// J8：周报月报快切不许串数据
const repJ = R('pages/report/index.js');
ok(/this\._seq = \(this\._seq \|\| 0\) \+ 1/.test(repJ) && /if \(!mine\(\)\) return;/.test(repJ), 'J8 取数带请求序号，旧请求回来就丢');

// J7：日期显示与粘贴日期
const milJ = R('pages/millstock/index.js');
ok(/a\[0\]\.length === 4/.test(milJ), 'J7 「2026-09-18」这种带年份的能拆对月日');
ok(/这段里没有日期/.test(milJ), 'J7 粘贴内容没有日期时不让导，不再默默沿用上一次的日子');

// H10：日期选、车牌选
const pexW = R('pages/planexport/index.wxml');
ok(/picker mode="date"[^>]*end="\{\{maxDate\}\}"/.test(pexW), 'H10 发货日期改日历选、上限今天');
ok(/onWbTruckPick/.test(pexW), 'H10 多车单车牌从本单的车里选，不手打');

console.log(bad === 0 ? '\n✅ d92 全部通过' : ('\n❌ d92 有 ' + bad + ' 处不对'));
process.exit(bad === 0 ? 0 : 1);
