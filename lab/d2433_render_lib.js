// 渲染公共件：把 e5b_expand 展开出的 HTML 按设备宽整形（750 画布→窄屏、媒体查询按 rpx 换算），整批只起一个 Chrome，逐页检查并截图（窗口高＝页面总高，固定底条落在页面最底部）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { launch } = require('./cdp_lib');
const CHK = require('./d2433_page_check.js').src();
const { fit } = require('./_rpxfit.js');   // 问1049：320pt（640 画布）按 1rpx＝640÷750 px 缩，不再当 640rpx 宽
function prep(h, w) {
  h = fit(h, w);
  h = h.replace('</style>', '*{animation-delay:-9s!important;animation-duration:.01s!important}.sheet.in[data-c]{height:auto!important;line-height:normal!important;padding:0 0 env(safe-area-inset-bottom)!important;margin:0!important;font-size:inherit!important;color:inherit!important;box-shadow:0 -8px 40px rgba(40,30,20,.18)!important}</style>').replace('width:750px', 'width:' + w + 'px').replace(/<canvas[^>]*>/g, '<div>').replace(/<\/canvas>/g, '');
  return h.replace(/(@media[^{]*?(?:max|min)-width:\s*)(\d+)px/g, (_, a, n) => a + (Number(n) * 2) + 'px');   // 渲染一像素＝一 rpx（750 画布），媒体查询里的设备宽 pt 值乘 2
}
function commitInfo(root) {
  const g = a => cp.spawnSync('git', ['-C', root].concat(a), { encoding: 'utf8' }).stdout.trim();
  const sha = process.env.RENDER_COMMIT || g(['rev-parse', '--short=8', 'HEAD']);
  const dirty = g(['status', '--porcelain', '--', 'miniprogram', 'cloudfunctions', 'lab']).length > 0 && !process.env.RENDER_COMMIT;
  return { sha: sha + (dirty ? '+未提交改动' : ''), when: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ') };
}
// jobs: [{ html, w, png, badge(res)->string | null, tag }]  返回 [{tag, w, res}]；html 是整形后的完整页面串
async function renderBatch(jobs, tmp) {
  fs.mkdirSync(tmp, { recursive: true });
  let b = await launch(); const out = []; let used = 0;
  try {
    for (const j of jobs) for (let tryN = 1; ; tryN++) { let pg;
      try {
      if (used >= 6) { await b.close(); b = await launch(); used = 0; }   // 同一个 Chrome 连渲十来页后偶发卡死，每 6 页换一个（仍是同一时刻只有一个）
      used++;
      const f = path.join(tmp, j.tag + '-' + j.w + '.html'); fs.writeFileSync(f, j.html.replace('</body>', '<script>' + CHK + '</script></body>').replace(/$/, j.html.includes('</body>') ? '' : '<script>' + CHK + '</script>'));
      pg = await b.page(j.w, 1700);
      await pg.load(f, j.wait);
      let r = JSON.parse(await pg.eval('JSON.stringify(pageCheck())'));
      const H = Math.max(900, r.scrollH);
      await pg.resize(j.w, H);
      r = JSON.parse(await pg.eval('JSON.stringify(pageCheck())'));
      if (process.env.DBG_EVAL) console.log('DBG', j.tag, j.w, await pg.eval(process.env.DBG_EVAL));
      if (j.png) {
        if (j.badge) await pg.eval('(function(){var d=document.createElement("div");d.style.cssText="position:fixed;right:8px;top:8px;z-index:99999;padding:4px 12px;border-radius:8px;background:rgba(0,0,0,.78);color:#fff;font:20px/1.4 monospace";d.textContent=' + JSON.stringify(j.badge(r)) + ';document.body.appendChild(d);})()');
        await pg.shot(j.png);
      }
      await pg.close(); fs.rmSync(f, { force: true });
      out.push({ tag: j.tag, w: j.w, res: r }); break;
      } catch (e) { try { await Promise.race([pg ? pg.close() : 0, new Promise(r => setTimeout(r, 3000))]); } catch (e2) {} try { await b.close(); } catch (e3) {} b = await launch(); used = 0; console.error('重试', j.tag, tryN, e.message); if (tryN >= 3) throw e; }
    }
  } finally { await b.close(); }
  return out;
}
module.exports = { prep, renderBatch, commitInfo };
