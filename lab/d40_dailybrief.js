// ============ 演练四十 · 每日经营日报 ============
// 2026-09-02 用户定：每天 17:30 前给领导邮箱发一份日报——进了多少、出了多少、利润多少，
// 外加要办的事。口径收在 miniprogram/utils/brief.js 一处，云函数用逐字镜像。
//
// 这份演练盯的就是「同一个指标两套算法」那条老命：镜像一分叉，领导收到的数和小程序上
// 看到的就是两个数，而且不会有人发现。
const fs = require('fs');
const path = require('path');
const ROOT = require('path').resolve(__dirname, '..');
const U = ROOT + '/miniprogram/utils';
const C = ROOT + '/cloudfunctions/dailyExportMail';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const near = (a, b, e) => Math.abs(Number(a) - Number(b)) <= (e === undefined ? 0.01 : e);

console.log('① 四份镜像一字不差（分叉了领导和小程序就看到两个数）');
['brief.js', 'price.js', 'specs.js', 'cars.js'].forEach(f => {
  ok(fs.readFileSync(path.join(U, f), 'utf8') === fs.readFileSync(path.join(C, f), 'utf8'),
     f + ' 前端与云函数一致');
});

const { buildBrief } = require(path.join(U, 'brief.js'));

// ---- 造一组能把每条口径都踩到的数据 ----
// 2026-10-11 夹具补单号 code（=_id）：终审 P1-X2 起先进先出遇无单号即判来源有误、日报利润待核，不再退回旧口径；只补夹具字段，判定条件和期望数不动。
const P = [
  { date: '2026-08-13', spread: 103, category: '螺纹钢', diameter: 14, mill: 3125 },
  { date: '2026-08-28', spread: 103, category: '螺纹钢', diameter: 14, mill: 3215 },
  { date: '2026-08-13', spread: 103, category: '螺纹钢', diameter: 20, mill: 2945 },
];
const IN1 = { _id: 'i1', code: 'i1', mode: 'in', date: '2026-08-13', settleStatus: 'settled', photos: ['x'],
  items: [{ spec: 'Φ14×9000', weight: 100 }] };                       // 100 吨 @3022
const IN2 = { _id: 'i2', code: 'i2', mode: 'in', date: '2026-09-02', settleStatus: 'settled', photos: ['x'],
  items: [{ spec: 'Φ14×9000', weight: 100 }] };                       // 100 吨 @3112（今天进的）
const OUT1 = { _id: 'o1', code: 'o1', mode: 'out', wxStatus: 'done', date: '2026-09-02', payStatus: 'paid', totalSale: 320000,
  truck: '晋A11111', items: [{ spec: 'Φ14×9000', weight: 100, salePrice: 3200, saleAmount: 320000, truck: '晋A11111' }] };   // 2026-10-03 V1-2：生产写单 salePrice、saleAmount 总是成对写（api 2821/7435、add 822），种子补齐成真数据的样子

console.log('② 车次走 cars.js：一张单派两辆车就是 2 车，不是 1 单');
const two = { _id: 'o2', code: 'o2', mode: 'out', wxStatus: 'done', date: '2026-09-02', payStatus: 'paid', totalSale: 0,
  items: [{ spec: 'Φ20×9000', weight: 10, salePrice: 3000, truck: '晋B22222' },
          { spec: 'Φ20×9000', weight: 10, salePrice: 3000, truck: '晋C33333' }] };
const b2 = buildBrief([IN1, two], P, {}, '2026-09-02');
ok(b2.out.cars === 2, '一单两车 → 2 车（' + b2.out.cars + '）');
ok(b2.out.orders === 1, '单数仍是 1，车数和单数分得开');

console.log('③ 出库成本按先进先出（V1-2 C3）：先扣最早的层，后来/同日的进货不回填早先的出库');
const b3 = buildBrief([IN1, IN2, OUT1], P, {}, '2026-09-02');
// 2026-10-03 V1-2 口径变更（报审核）：原期望 = 截至当日均价 (3022+3112)/2 = 3067 × 100 = 306,700；
// 先进先出下 100 吨全扣 8-13 那层 @3022 = 302,200。不是为变绿改数，是口径换了，手算如上。
ok(near(b3.out.cost, 100 * 3022), '出库成本 100 吨 × 最早层 3022 = ' + (100 * 3022) + '（实得 ' + b3.out.cost + '）');
ok(near(b3.out.sale, 320000), '销售额逐行算 = 320,000');
ok(near(b3.out.gross, 320000 - 302200), '毛利 = 销售额 − 出库成本');
const b3b = buildBrief([IN1, OUT1], P, {}, '2026-09-02');
ok(near(b3b.out.cost, 100 * 3022), '把当天的进货拿掉，成本不变 3022 —— 当天/以后的进货不倒改');

console.log('④ 采购总额 − 先进先出出库成本 = 先进先出剩余层（这条不平就是引擎漏扣或多扣）');
const buy = 100 * 3022 + 100 * 3112;
ok(near(b3.fund.used, buy, 0.05), '已用（采购总额）= ' + buy + '（实得 ' + b3.fund.used + '）');
const FF = require(path.join(U, 'fifo.js'));
const { lineCost } = require(path.join(U, 'price.js'));
const L3 = FF.fifoLeft(FF.fifoBuild([IN1, IN2, OUT1], (it, o) => lineCost(it, o.date, P)));
const left3 = Object.keys(L3).reduce((t, k) => t + L3[k].costFen, 0) / 100;
ok(near(buy - b3.out.cost, left3, 0.01), '采购 ' + buy + ' − 出库成本 ' + b3.out.cost + ' = 剩余层 ' + left3);
// 2026-10-11 用户令②（在库货值全改先进先出，剩余入库层）：原期望 = 旧均价 (3022+3112)/2 = 3067 × 100 = 306,700（V1-2 时货值不动、差额挂残留）；
// 新期望 = 剩余层手算：进 100 吨@3022 + 100 吨@3112，出 100 吨先扣最早层（8-13 那 100 吨@3022 全扣光），剩 9-02 那 100 吨@3112 → 100 × 3112 = 311,200；
// 与上一条用引擎算出的 left3 对得上（311,200），残留差从此为 0。手算值定期望，不是抄实得值。
ok(near(b3.stock.cost, 100 * 3112, 1) && near(b3.stock.cost, left3, 0.01), '在库货值＝先进先出剩余层 = 100 × 3112 = 311,200（原旧均价 306,700，2026-10-11 用户令②改；与剩余层 ' + left3 + ' 无差）');
ok(near(b3.stock.tons, 100), '在库吨 = 200 进 − 100 出 = 100');

console.log('⑤ 没有销售单价：不瞎补价，销售额少算要说破，并进异常清单');
const nop = { _id: 'o3', code: 'o3', mode: 'out', wxStatus: 'done', date: '2026-09-02', payStatus: 'unpaid', totalSale: 0,
  code: 'SJTH-202608-006', truck: '晋D44444',
  items: [{ spec: 'Φ20×9000', weight: 37.678, truck: '晋D44444' }] };
const b5 = buildBrief([IN1, nop], P, {}, '2026-09-02');
ok(b5.out.sale === 0, '没单价就不折算销售额，绝不拿指导价或邻近价顶上');
ok(b5.out.noSaleLines === 1, '少算了几行要报出来（' + b5.out.noSaleLines + ' 行）');
ok(b5.alerts.some(a => a.indexOf('SJTH-202608-006') >= 0 && a.indexOf('缺销售单价') >= 0),
   '异常清单点名到具体单号');

console.log('⑥ 预付额度：提货就扣，卖掉不还；销售额不进额度');
const b6 = buildBrief([IN1, OUT1], P, { fundLimit: 400000 }, '2026-09-02');
ok(near(b6.fund.used, 302200, 0.05), '已用只认入库+直发的采购额，跟卖没卖掉无关');
ok(near(b6.fund.avail, 400000 - 302200, 0.05), '可用 = 已预付 − 已用');
ok(b6.fund.pct === 76, '使用率 76%（' + b6.fund.pct + '）');
const dir = { _id: 'd1', code: 'd1', mode: 'direct', date: '2026-09-02', settleStatus: 'settled', photos: ['x'],
  items: [{ spec: 'Φ14×9000', weight: 10 }] };
const b6b = buildBrief([IN1, dir], P, {}, '2026-09-02');
// 直发那 10 吨是 9-02 发的，按 8-28 那期取价（3215−103=3112），不是 8-13 的 3022。
ok(near(b6b.fund.used, 302200 + 31120, 0.05), '直发也从厂里提货，照样扣额度（'
   + b6b.fund.used + '）');
ok(near(b6b.stock.tons, 100), '但直发不进库存结存');

console.log('⑦ 额度逼近红线要单独喊一句');
ok(buildBrief([IN1], P, { fundLimit: 310000 }, '2026-09-02').alerts.some(a => a.indexOf('预付额度已用') >= 0),
   '使用率 ≥90% 时进异常清单');

console.log('⑦.5 数字自检：发出去之前自己先验一遍');
const bc = buildBrief([IN1, IN2, OUT1], P, {}, '2026-09-02');
ok(bc.checks && bc.checks.length >= 6, '自检有 ' + (bc.checks || []).length + ' 条');
ok(bc.checksOk === true, '这组干净数据应当全过');
ok(bc.checks.some(c => /在库吨 = 入库吨 − 出库吨/.test(c.name) && c.ok), '在库吨那条对得上');
ok(!bc.checks.some(c => /在库货值/.test(c.name)),
   '不放跨基准的恒等式——日报按截至当日均价、在库货值按全历史均价，两把尺子量不到一起');
const bn = buildBrief([IN1, nop], P, {}, '2026-09-02');
ok(bn.checksOk === false && bn.checks.some(c => !c.ok && /销售单价/.test(c.name)),
   '有一行没单价 → 自检不通过，并且指名是哪条');

console.log('⑧ 云函数那头的接线');
const idx = fs.readFileSync(C + '/index.js', 'utf8');
ok(/require\('\.\/report\.js'\)/.test(idx), 'index.js 引了 report.js');
ok(/const bossTo = process\.env\[bookCfg\.reportEnv\] \|\| '';/.test(idx) && /reportEnv: 'REPORT_TO'/.test(fs.readFileSync(C + '/mailbook.js', 'utf8')) && /const toBoss = !!bossTo && rep\.ok;/.test(idx),
   '没配 REPORT_TO 就不往外发——用户要先审内容，默认只发给他自己');
ok(/【待审·未发给领导】/.test(idx), '草稿模式标题打「待审」，一眼看得出没发给领导');
ok(/cc: toBoss \? to : undefined,/.test(idx), '正式发送时抄送马自己');
const rp2 = fs.readFileSync(C + '/report.js', 'utf8');
// 2026-09-02 用户定：「数字自检这个不要，给领导需要看这个吗」。
// 自检不是撤掉，是从「印在信上」改成「一道发不发得出去的闸」——这更硬。
ok(/const toBoss = !!bossTo && rep\.ok;/.test(idx),
   '自检没过就不发给领导（比印在信上硬：不合格的信压根出不去）');
ok(/【数字自检未通过·未发给领导】/.test(idx), '没过时标题写明白，且这封只发给马');
ok(/text: head \+ \(toBoss \? rep\.text : rep\.selfText\)/.test(idx),
   '领导那版用 text（不带自检），发给马的用 selfText（带自检明细）');
ok(/function renderText\(b, forBoss\)/.test(rp2), 'report.js 分两版排版');
// 2026-09-26 审核 5ej ⑤ 76d：原来是源码正则（if (!forBoss) { 后 80 字内），改成行为断言——领导版不含、给马那版含
{ const RP = require('./load').load('cloudfunctions/dailyExportMail/report.js');
  const bb = buildBrief([], [], { fundDown: true }, '2026-09-26');
  ok(RP.renderText(bb, true).indexOf('【数字自检】') < 0 && RP.renderText(bb, false).indexOf('【数字自检】') >= 0, '【数字自检】只出现在非领导那一版（renderText 行为）'); }
{
  // 真跑一遍，别只看源码：领导版里一个「自检」字样都不许有
  // 走 lab 的 load()：report.js 顶上 require 了 wx-server-sdk，裸 require 会 MODULE_NOT_FOUND
  const mk = require('./load').load('cloudfunctions/dailyExportMail/report.js');
  const tb = mk.renderText(bc, true), ts = mk.renderText(bc, false);
  ok(!/数字自检/.test(tb), '领导版正文里没有「数字自检」四个字');
  ok(/数字自检/.test(ts), '给马那版里有');
  ok(tb.length < ts.length, '领导版更短——少的正是自检那一段');
}
ok(/catch \(e\) \{[\s\S]{0,120}经营日报发送失败/.test(idx), '日报出错被吞，不连累对账那封主邮件');
// 比的是「调用」的先后，不是 require 的位置——buildDailyReport 在文件头也出现一次。
ok(idx.indexOf('await transporter.sendMail') < idx.indexOf('const bossTo'),
   '日报是第二封：主邮件先发出去，再发日报');
const rep = fs.readFileSync(C + '/report.js', 'utf8');
ok(/orderBy\('_id', 'asc'\)\.skip\(skip\)\.limit\(100\)/.test(rep), '分页定序取数，不会漏单漏价');
ok(!/function\s+(avgAsOf|carsOf|stockRemain)/.test(rep), 'report.js 不自己写口径，只排版');

console.log(bad ? '\n❌ d40 有 ' + bad + ' 处不对' : '\n✅ d40 全过');
process.exit(bad ? 1 : 0);
