// a3 · 2026-10-02 审核派「看板首屏建筑轮廓」：开发者工具里确认光带真在动、和建筑贴住。
// 2026-10-06 改四幕版：鹳雀楼、木塔两幕已撤；白塔＋上海三栋量对齐，平遥只看光带在不在；乔家无光带。正式仓的 sjhv2 类没并进来（克隆用 .sjhero 前缀）。
// 本脚本要拉起开发者工具，属屏幕自动化，放行前不跑（10-02 用户喊停）。
// 断网同 a1/a2（wx.cloud.callFunction 换成一律失败）；身份没核准时看板带 preready 整页藏着，这里只为看大图，把 pin 清掉。
// 四幕各截两张（间隔 1.5 秒），光带位置应变；并量光带盒子与建筑盒子中心、底边是否对齐。
// 跑法：node lab/automator/a3_board_band.js <输出目录>
const path = require('path');
const automator = require('miniprogram-automator');
const ROOT = path.resolve(__dirname, '..', '..');
const CLI = '/Applications/wechatwebdevtools.app/Contents/MacOS/cli';
const OUT = process.argv[2] || __dirname;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const mp = await automator.launch({ cliPath: CLI, projectPath: ROOT });
  try {
    await mp.evaluate(function () {
      wx.cloud.callFunction = function (o) { const r = { result: { ok: false, msg: '演练断网' } }; if (o && o.success) o.success(r); if (o && o.complete) o.complete(r); return Promise.resolve(r); };
    });
    const sys = await mp.systemInfo();
    console.log('模拟器：' + sys.model + ' / ' + sys.platform + ' / ' + sys.windowWidth + 'px');
    const page = await mp.reLaunch('/pages/stock/index');
    const t0 = Date.now();
    await sleep(800);
    await page.setData({ pin: '' });
    await sleep(300);
    ok(!!(await page.$('.sjhero')), '看板大图在');
    ok((await page.$$('.sjh-pav')).length === 0 && (await page.$$('.sjh-pagoda')).length === 0, '看板没有鹳雀楼、木塔');
    ok(!!(await page.$('.sjh-bd-pj')), '.sjh-bd-pj 在');
    ok((await page.$$('.sjh-dot')).length === 0, '看板没有三色光点');
    for (const [b, bd] of [['.sjh-ta', '.sjh-bd-ta'], ['.sjh-jinmao', '.sjh-bd-jinmao'], ['.sjh-swfc', '.sjh-bd-swfc'], ['.sjh-shtower', '.sjh-bd-shtower']]) {
      const e1 = await page.$(b), e2 = await page.$(bd);
      ok(!!e2, bd + ' 在');
      if (!e1 || !e2) continue;
      const o1 = await e1.offset(), s1 = await e1.size(), o2 = await e2.offset(), s2 = await e2.size();
      const cx1 = o1.left + s1.width / 2, cx2 = o2.left + s2.width / 2;
      console.log('  ' + b + ' ' + JSON.stringify([o1, s1]) + '  ' + bd + ' ' + JSON.stringify([o2, s2]));
      ok(Math.abs(cx1 - cx2) < 0.6, bd + ' 与建筑水平中心对齐（差 ' + (cx2 - cx1).toFixed(2) + 'px）');
      const by1 = o1.top + s1.height, by2 = o2.top + s2.height;
      ok(Math.abs((by2 - by1) - (s2.height - s1.height) / 2) < 0.6, bd + ' 与建筑上下居中对齐（四周放宽相同，差 ' + ((by2 - by1) - (s2.height - s1.height) / 2).toFixed(2) + 'px）');
      const bg = await e2.style('background-image');
      ok(/animate/.test(decodeURIComponent(bg)) && /stroke-dashoffset/.test(decodeURIComponent(bg)), bd + ' 背景里是 SMIL stroke-dashoffset 动画');
      const an = await e2.style('animation-name');
      ok(an === (await e1.style('animation-name')), bd + ' 浮动动画与建筑同名（' + an + '）');
    }
    // 四幕：s1 在 0～8 秒、s2 在 8～16 秒、s3 在 16～24 秒、s6 在 24～32 秒（sjhfade 32s，按页面载入算）
    for (const [name, at] of [['ta', 1.0], ['sh', 8.6], ['qj', 16.6], ['pj', 24.6]]) {
      for (const k of [0, 1]) {
        const want = (at + k * 1.5) * 1000 - (Date.now() - t0);
        if (want > 0) await sleep(want);
        await mp.screenshot({ path: path.join(OUT, 'band-' + name + '-' + k + '.png') });
        if (process.env.QUICK) return;
      }
    }
  } finally { await mp.close(); }
  console.log(bad ? '❌ a3 有失败' : '✅ a3 完成');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
