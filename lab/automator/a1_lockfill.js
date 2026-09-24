// a1 · 2026-09-23 待办 A7：第一条 automator 演练——锁货锁价补司机，连输四格（对上返修 B1 用户真机症状：
// 「输完车牌去点电话，车牌没了；输身份证时，电话又没了」）。在开发者工具模拟器里真点真输，不是桩。
//
// 前提（用户本人）：开发者工具 → 设置 → 安全设置 → 打开「服务端口」。
// ★ 不碰线上：模拟器默认连真云环境。进页面之前先把 wx.cloud.callFunction 换成本地假数据，
//   任何没被假数据接住的调用一律抛错、演练判失败——一条真请求都不许出去。样本全是假数据。
// 跑法：node lab/automator/a1_lockfill.js（不进 runall：要开着开发者工具）
const path = require('path');
const automator = require('miniprogram-automator');
const ROOT = path.resolve(__dirname, '..', '..');
const CLI = '/Applications/wechatwebdevtools.app/Contents/MacOS/cli';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 假数据：一张锁货锁价、待补司机的计划（车号、人名、号码都是编的）
const FAKE = {
  me: { user: { _id: 'u-k', name: '演练库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' } },
  qPlans: [{ _id: 'pA', schemeCode: 'JH-演练', status: 'locked', lockMode: true, customerName: '演练客户公司', planDate: '2026-09-23',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 23.4, pieces: 9, quotePrice: 3100, salePrice: 3100 }], totalWeight: 23.4,
    trucks: [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 23.4, pieces: 9 }] }],
    acts: [], st: { code: 'locked', label: '已锁货', role: 'keeper' }, createTime: '2026-09-23T00:00:00Z' }]
};

(async () => {
  console.log('\n【a1】锁货锁价补司机：连输四格不丢（automator 真点真输）');
  const mp = await automator.launch({ cliPath: CLI, projectPath: ROOT });
  try {
    // 先断网：所有云函数调用走假数据，没有的动作直接失败
    await mp.evaluate(function (fake) {
      const bad = [];
      getApp().__labBlocked = bad;
      wx.cloud.callFunction = function (o) {
        const a = o && o.data && o.data.action;
        const hit = Object.prototype.hasOwnProperty.call(fake, a);
        if (!hit) bad.push(String(a));
        const res = hit ? { result: { ok: true, data: fake[a] } } : { result: { ok: false, msg: '演练：未准备的假数据 ' + a } };
        return Promise.resolve(res).then(function (r) { if (o.success) o.success(r); if (o.complete) o.complete(r); return r; });
      };
    }, FAKE);
    const page = await mp.reLaunch('/pages/planexport/index');
    await sleep(1500);
    const inputs = {};
    for (const f of ['truckNo', 'driver', 'driverPhone', 'driverIdNo']) inputs[f] = await page.$('input[data-f="' + f + '"][data-li="0"]');
    ok(Object.values(inputs).every(Boolean), '锁价卡四个输入框都在');
    const want = { truckNo: '晋M00001', driver: '演练司机', driverPhone: '13000000000', driverIdNo: '000000000000000000' };
    // 用户原样的顺序：输一格 → 点下一格 → 输；中间停一下让轮询有机会跑
    for (const f of Object.keys(want)) {
      await inputs[f].tap(); await inputs[f].input(want[f]); await sleep(800);
    }
    await sleep(31000);   // 过一轮 30 秒轮询（原来冲掉没保存格子的就是它）
    const got = {};
    for (const f of Object.keys(want)) got[f] = await inputs[f].value();
    ok(Object.keys(want).every(f => got[f] === want[f]), '四格输完、过一轮轮询，都还在：' + JSON.stringify(got));
    const blocked = await mp.evaluate(function () { return getApp().__labBlocked || []; });
    ok(blocked.length === 0, '没有一条请求漏到真云环境（没接住的：' + (blocked.join('、') || '无') + '）');
  } finally {
    await mp.close();
  }
  console.log(bad ? '\n❌ a1 有 ' + bad + ' 处不对' : '\n✅ a1 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('a1 没跑起来：' + (e && e.message) + '\n（先确认开发者工具「服务端口」已打开）'); process.exit(2); });
