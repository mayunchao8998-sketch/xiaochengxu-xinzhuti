// a2 · 2026-10-02 审核派：隐私政策/用户协议编号条目贴边（text 上 padding-left 不生效、text-indent 生效）。
// 改成 view.li 包 text 后，在开发者工具模拟器里截两页，并量序号左边与正文左边是否对齐。
// 前提同 a1：开发者工具「服务端口」已开；进页前把 wx.cloud.callFunction 换成一律失败的假函数，不出真请求。
// 跑法：node lab/automator/a2_agreement_shot.js <输出目录>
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
    console.log('· 已连上');
    await mp.evaluate(function () {
      wx.cloud.callFunction = function (o) { const r = { result: { ok: false, msg: '演练断网' } }; if (o && o.success) o.success(r); if (o && o.complete) o.complete(r); return Promise.resolve(r); };
    });
    console.log('· 已断网');
    const sys = await mp.systemInfo();
    console.log('模拟器：' + sys.model + ' / ' + sys.platform + ' / ' + sys.windowWidth + 'px');
    for (const type of ['privacy', 'service']) {
      const page = await mp.reLaunch('/pages/agreement/index?type=' + type);
      await sleep(1200);
      const doc = await page.$('.doc'), t = await page.$('.t');
      const lis = await page.$$('.li');
      const dOff = await doc.offset(), tOff = await t.offset();
      console.log(type + '：.doc 左 ' + dOff.left + '，正文 .t 左 ' + tOff.left + '，编号条目 ' + lis.length + ' 条');
      if (lis.length) {
        const lOff = await lis[0].offset(), lSz = await lis[0].size();
        console.log('  第一条 .li 左 ' + lOff.left + ' 宽 ' + lSz.width);
        ok(lOff.left === tOff.left, type + '：编号条目盒子左边 = 正文左边');
        await mp.pageScrollTo(Math.max(0, lOff.top - 120));
        await sleep(600);
      }
      console.log('· 截图 ' + type);
      await mp.screenshot({ path: path.join(OUT, 'agreement-' + type + '-' + sys.platform + '.png') });
    }
  } finally { await mp.close(); }
  console.log(bad ? '❌ a2 有失败' : '✅ a2 截图完成');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
