// 问003 P 号全站渲染核对（d2860，改自 d2430_stress_render）：MODE=normal 用常规短数据，默认 stress 用长数据；宽 750/640/860
// 间距丁长数据压测渲染（10-17 追加七、八）：node lab/d2430_stress_render.js <输出目录> [页面路径过滤...]
// 对负责范围内每一页：按 wxml 里用到的字段自动造「长数据」（30 字单位名、12,345,678.90 元、12,345.678 吨、规格盘螺、999+），
// 展开成 HTML，用 headless Chrome 在 320pt(640px) 和 430pt(860px) 各渲一次，窗口高 = 页面总高（固定底条落在页面最底部，验遮挡）。
// 2026-10-18 问023：整批只起一个无头 Chrome（lab/cdp_lib.js），图右上写渲染所用提交号＋生成时间；P72 用真页面逻辑夹具（lab/d2433_p72_fixture.js 的 base 态），不再用自动造数的「示例」「true」。
// 每页输出：<编号>-<页名>-压测.png（320pt）与 JSON 检查结果（横向溢出元素、固定条与最后一块内容的垂直关系）。
const fs = require('fs'), path = require('path'), cp = require('child_process'), Module = require('module');
// 审核 10-19：offrun.js 跑「(关)」时把演练文件名放在 argv[2]，当成输出目录会 EEXIST；是 .js 就当没给
const argOut = /\.js$/.test(process.argv[2] || '') ? '' : process.argv[2];
const out = path.resolve(argOut || '/tmp/sp3_stress'); fs.mkdirSync(out, { recursive: true });
const filt = process.argv.slice(3);
// 取 e5b_expand 里的 pageHtml 与 parse（不改它的文件）
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.parse = parse; module.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml, parse } = m.exports;
const { buildP72 } = require('./d2433_p72_fixture.js');
const { prep, renderBatch, commitInfo } = require('./d2433_render_lib.js');
const LONGN = process.env.MODE === 'normal' ? '山西某某贸易' : '某某钢铁贸易有限责任公司山西分公司太原仓储配送中心三号库管理处';
const SPEC = 'HRB400E Φ25 12m 盘螺';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const PAGES0 = [['P04','welcome/index'],['P06','add/index'],['P07','list/index'],['P08','settle/index'],['P09','mine/index'],['P11','myplan/index'],['P12','plan/index'],['P13','planapprove/index'],['P14','planexport/index'],['P15','salesplan/index'],['P20','taskcenter/index'],['P21','approve/index'],['P22','detail/index'],['P23','browse/index'],['P24','register/index'],['P25','inventory/index'],['P26','prices/index'],['P27','climit/index'],['P28','import/index'],['P29','outimport/index'],['P30','lookup/index'],['P31','invoice/index'],['P32','saleinvoice/index'],['P33','dayin/index'],['P34','market/index'],['P40','losspending/index'],['P44','unitstock/index'],['P46','unitstock/detail'],['P52','notices/index'],['P54','report/index'],['P57','profit/index'],['P58','request/index']];
const MODE = process.env.MODE || 'stress'; const PAGES = ONLY.length ? PAGES0.filter(x => ONLY.includes(x[0])) : PAGES0;
const KW = new Set(['true', 'false', 'null', 'undefined', 'length', 'index', 'item', 'lite', 'wx', 'Math', 'Number', 'String', 'JSON', 'Date', 'typeof']);
const NEG = /err|error|fail|empty|loading|busy|disabled|saving|none|gone|stale|unk|off|closed|hide/i;
let CUR_ROUTE = '';
function val(name) {
  if (CUR_ROUTE.endsWith('opsfix/usage')) { if (/^rate$/.test(name)) return '99.9%'; if (/^(cur|prev|steps|secs|n|given|adopted|rejected)$/.test(name)) return '12,345'; } // P65：这些都是人数、步数、秒数、次数，真数据是整数，不会带小数
  if (/name|title|who|customer|unit|company|label|^tl$|^h$|text|desc|why|note|line|reason|msg|tip|brief|sub|summary|^s$|content|^q$|^a$/i.test(name)) return LONGN;
  if (/spec|goods|material|kind|prod/i.test(name)) return SPEC;
  if (/amt|money|yuan|price|gross|cost|cash|fund|fee|net|profit|margin|wan/i.test(name)) return (MODE==='normal'?'12,345.60':'12,345,678.90');
  if (/qty|ton|weight|stock|kg|^v$|^cv$|^gv$|^num|^n$|cnt|count|cur|prev|reg|steps|secs|total|pend|^k$|rate|pct|day/i.test(name)) return /count|cnt|^n$|reg|pend/i.test(name) ? '999+' : (MODE==='normal'?'123.456':'12,345.678');
  return (MODE==='normal'?'12,345.60':'12,345,678.90');
}
function build(route) {
  CUR_ROUTE = route;
  const wxml = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', route + '.wxml'), 'utf8');
  const tree = parse(wxml);
  const root = { lite: false };
  const setp = (obj, segs, leaf) => { // 沿路径建对象/数组
    let o = obj;
    for (let i = 0; i < segs.length; i++) {
      const k = segs[i], last = i === segs.length - 1;
      if (last) { if (o[k] === undefined || (o[k] === true && typeof leaf === 'string')) o[k] = o[k] === true ? '示例' : leaf; return; } // 问021：先被 wx:if 记成 true、后又当文字打印的键，升成字符串（真模板打印的是字符串）
      if (o[k] === undefined || typeof o[k] !== 'object') o[k] = {};
      o = o[k];
    }
  };
  const asArr = (obj, segs) => { // 保证 segs 位置是 3 个元素的数组，返回元素模板（对象）
    let o = obj;
    for (let i = 0; i < segs.length - 1; i++) { if (o[segs[i]] === undefined || typeof o[segs[i]] !== 'object') o[segs[i]] = {}; o = o[segs[i]]; }
    const k = segs[segs.length - 1];
    if (!Array.isArray(o[k])) o[k] = [{}, {}, {}];
    return o[k];
  };
  function exprs(s) { const r = []; String(s || '').replace(/\{\{([\s\S]*?)\}\}/g, (a, e) => r.push(e)); return r; }
  function idents(e) {
    const clean = e.replace(/'[^']*'|"[^"]*"/g, ' ').replace(/\b\d[\d.]*\b/g, ' ');
    return (clean.match(/[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g) || []);
  }
  function walk(nodes, ctx) {
    for (const n of nodes) {
      if (n.text !== undefined) { for (const e of exprs(n.text)) use(e, ctx); continue; }
      let c2 = ctx;
      const at = n.attrs || {};
      if (at['wx:for']) {
        const e = exprs(at['wx:for'])[0] || '';
        const id = idents(e)[0];
        const itemName = at['wx:for-item'] || 'item', idxName = at['wx:for-index'] || 'index';
        if (id) {
          const segs = id.split('.');
          const arr = asArr(ctx.data, ctx.map(segs));
          c2 = Object.assign({}, ctx, { arr, itemName, idxName, parent: ctx });
        }
      }
      for (const k of Object.keys(at)) { if (k === 'wx:for') continue; for (const e of exprs(at[k])) use(e, c2, k); }
      if (n.children) walk(n.children, c2);
    }
  }
  function use(e, ctx, attr) {
    const ids = idents(e);
    const cmp = e.match(/^\s*([A-Za-z_$][\w$.]*)\s*===?\s*'([^']*)'/);
    ids.forEach((id, ii) => {
      const segs = id.split('.');
      const head = segs[0];
      if (KW.has(head) && head !== 'item') { if (head === 'index' || head === 'lite') return; }
      if (segs[segs.length - 1] === 'length') segs.pop();
      if (!segs.length) return;
      // item 引用：落在当前 for 的元素模板里
      let c = ctx, target = null;
      while (c && c.arr) {
        if (head === c.itemName) {
          target = { arr: c.arr, rest: segs.slice(1) }; break;
        }
        if (head === c.idxName) return;
        c = c.parent;
      }
      const leaf = (name) => (attr === 'wx:if' || attr === 'wx:elif' || (!attr && false)) && ids.length === 1 && !cmp ? true : val(name);
      if (target) {
        if (!target.rest.length) { target.arr.forEach((_, i) => { if (typeof target.arr[i] === 'object' && Object.keys(target.arr[i]).length === 0) target.arr[i] = val('title'); }); return; }
        target.arr.forEach((o, i) => { if (typeof o !== 'object') return; const v = cmp && ii === 0 ? cmp[2] : (NEG.test(target.rest[target.rest.length - 1]) ? false : leaf(target.rest[target.rest.length - 1])); setp(o, target.rest, typeof v === 'string' && v === LONGN && i > 0 ? '短名' : v); });
        return;
      }
      if (head === 'lite') return;
      const name = segs[segs.length - 1];
      let v = cmp && ii === 0 ? cmp[2] : (NEG.test(name) ? (attr && /wx:if|wx:elif/.test(attr) ? false : '') : leaf(name));
      if (/^(pv|res|vm|d|exam|df|vf|rb)$/.test(segs[0]) && segs.length === 1) v = {}; // 对象型容器：给空对象，字段由别处填
      setp(root, segs, v);
    });
  }
  walk(tree.children, { data: root, map: s => s });
  return root;
}
const root = path.join(__dirname, '..');
(async () => {
  const ci = commitInfo(root), P72 = (await buildP72(root)).base, jobs = [], meta = {};
  for (const [no, pg] of PAGES) {
    if (filt.length && !filt.some(f => pg.includes(f))) continue;
    const name = pg.split('/')[1] === 'index' ? pg.split('/')[0] : pg.split('/')[1];
    const route = 'pages/' + pg;
    let data; try { data = pg === 'aistats/index' ? P72 : build(route); } catch (e) { console.log(no, pg, '造数失败', e.message); continue; }
    // 问075：数字框（digit input）放数字，不灌长名；一次只开一个半屏（P76 暂缓与核实不会同时出现）
    const fixEv = o => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (k === 'ev' && Array.isArray(o[k])) o[k] = o[k].map(() => '12.500'); else fixEv(o[k]); } };
    fixEv(data); if (pg === 'aitrade/detail' && data.df && data.vf) data.vf = null;
    for (const k of Object.keys(data)) if (/(Open|Show|Sheet|Pop|Dlg|Dialog|Modal|Mask)$|^(show|open)[A-Z]|^(sheet|dlg|pop)/i.test(k) && (data[k] === true || typeof data[k] === 'string')) data[k] = false; // 半屏、弹层一律先合上，只核页面本体
    try { Object.assign(data, require('./d2860_fix.js')(pg, MODE !== 'normal')); } catch (e) { console.log('夹具失败', pg, e.message); }
    meta[no] = { pg, name };
    for (const [wl, w] of (MODE==='normal'?[['375',750]]:[['320', 640], ['430', 860]])) {
      let h; try { h = pageHtml(route, Object.assign({}, data, pg === 'aistats/index' ? { narrow: w < 680 } : {}), true); } catch (e) { console.log(no, pg, '展开失败', e.message); break; }
      jobs.push({ tag: no + '-' + name + '-' + wl, no, wl, w, html: prep(h, w), png: wl === (MODE==='normal'?'375':'320') ? path.join(out, no + '-' + name + '-'+MODE+'.png') : null, badge: null });
    }
  }
  const got = await renderBatch(jobs, path.join(out, '_tmp'));
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  got.forEach((g, i) => { const j = jobs[i]; if (j.png) { const r = g.res; const t = '提交 ' + ci.sha + '　' + ci.when + '　320pt 压测　scrollWidth=' + r.scrollW + ' / 页宽 640（' + (r.scrollW <= 640 ? '无横向滚动' : '有横向滚动') + '）'; const q = cp.spawnSync('python3', [path.join(__dirname, 'd2433_hdr.py'), j.png, t], { timeout: 60000 }); if (q.status !== 0) throw new Error('加页眉失败 ' + j.png + ' ' + String(q.stderr)); } });
  const byNo = {};
  got.forEach((g, i) => { const j = jobs[i]; (byNo[j.no] = byNo[j.no] || { no: j.no, pg: meta[j.no].pg, res: {}, commit: ci.sha, generated: ci.when }).res[j.wl] = g.res; });
  Object.values(byNo).forEach(x => { const r3 = x.res[MODE==='normal'?'375':'320'] || {}, r4 = x.res['430'] || {};
    const f = r => r.overN === undefined ? '无结果' : '横溢出' + r.overN + ' scrollW=' + r.scrollW + ' 内部溢出=' + JSON.stringify(r.wide) + ' 数字[' + r.num.n + '节点 断行' + r.num.wrapN + ' 重叠' + r.num.overlapN + ' 出框' + r.num.clipN + ' 挤字' + r.num.squeezeN + '] 坏值' + r.badN + ' 遮挡' + r.hideN + ' 硬切' + r.cutN + ' 非8倍数' + r.spN + ' 底条遮挡=' + r.occluded;
    console.log(x.no, x.pg, '320:', f(r3), '| 430:', f(r4)); });
  const jp = path.join(out, MODE+'结果.json');
  let old = []; try { old = JSON.parse(fs.readFileSync(jp, 'utf8')); } catch (e) {}
  const merged = old.filter(o => !byNo[o.no]).concat(Object.values(byNo)).sort((a, b) => a.no < b.no ? -1 : 1);
  fs.writeFileSync(jp, JSON.stringify(merged, null, 1));
  // 审核 10-19：Chrome 关后 WebSocket 留着句柄、进程不退，runall 会卡死；渲完显式退出（同 d2430）
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
