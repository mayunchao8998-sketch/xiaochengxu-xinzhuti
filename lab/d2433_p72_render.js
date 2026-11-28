// P72（pages/aistats/index）真实数据实渲：node lab/d2433_p72_render.js <代码树根> <输出目录> <标签 改前|改后>
// 状态：base／exam-run／exam-fresh（整页）、run-sheet／exam-sheet／quota-sheet（半屏）；宽 320pt／375pt／430pt（1pt＝2rpx，实渲 1rpx＝1px）。
// 每张 png 左上无任何叠字；右上黑色小条写「渲染所用提交号＋生成时间」，列在屏幕内容之外（浏览器视口外上沿 8px，验收时拼图把它裁到拼图页眉）。
const path = require('path'), fs = require('fs');
// 审核 10-19：这是出图工具不是判分演练，runall 不带参数跑它会因 path.resolve(undefined) 报错记成失败；不带参数只打用法、不出图
if (process.argv.length < 4) { console.log('d2433 出图工具：要带 <代码树根> <输出目录>，不带参数不出图'); process.exit(0); }
const root = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]), label = process.argv[4] || '';
const { pageHtml } = require(path.join(root, 'lab/e5b_expand.js'));
const { buildP72 } = require('./d2433_p72_fixture.js');
const { prep, renderBatch, commitInfo } = require('./d2433_render_lib.js');
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const ci = commitInfo(root), D = await buildP72(root), jobs = [];
  for (const st of Object.keys(D)) for (const [pt, w] of [['320', 640], ['375', 750], ['430', 860]]) {
    const d = Object.assign({}, D[st], { narrow: w < 680 });
    jobs.push({ tag: 'P72-' + st + '-' + pt, w, html: prep(pageHtml('pages/aistats/index', d, true), w), png: path.join(out, 'P72-' + st + '-' + pt + '-' + label + '.png'), badge: null });
  }
  const res = await renderBatch(jobs, path.join(out, '_tmp'));
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  fs.writeFileSync(path.join(out, 'P72-检查-' + label + '.json'), JSON.stringify({ commit: ci.sha, generated: ci.when, label, results: res }, null, 1));
  res.forEach(r => { const x = r.res; console.log(label, r.tag, 'W' + r.w, 'scrollW=' + x.scrollW, '溢出' + x.overN, '内部' + x.wide.length, '数字[' + x.num.n + ' 断' + x.num.wrapN + ' 叠' + x.num.overlapN + ' 框' + x.num.clipN + ' 挤' + x.num.squeezeN + ']', '坏值' + x.badN, '遮挡' + x.hideN, '硬切' + x.cutN, '非8倍数' + x.spN, '底条遮挡=' + x.occluded); });
  // 审核 10-19：Chrome 关后 WebSocket 留着句柄、进程不退，runall 会卡死；渲完显式退出（同 d2430）
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
