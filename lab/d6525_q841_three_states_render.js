// -*- coding: utf-8 -*-
// d6525 · 问841／问838 渲染核：审批首页「多条／单条／无业务」三态，AI 建议（山晋智能体一格）同在招呼语之下、分段之前同一位置，只换内容。
// 桩数据前后对齐（待我办几张、列表几张、底部有没有「没有待审批的计划」同一件事）。真浏览器出图并四角放大另存；
// 断言带反证：把顺序弄反、把无业务态补回「今天没有要处理的事」、桩数据不对齐，同一判据必须翻红。
// 用法：node lab/d6525_q841_three_states_render.js [输出目录]   只读 miniprogram。末行「共 N 项，通过 M，失败 K」
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), Module = require('module'), cp = require('child_process');
const out = path.resolve(process.argv[2] || path.join(__dirname, 'render_out/q841')); fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
const { build } = require('../miniprogram/pages/approve/aisug/cards.js');
let bad = 0, n = 0;
const ok = (c, msg) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + msg); if (!c) bad++; };
const txt = h => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const cnt = (t, re) => (t.match(re) || []).length;

const plan = (i, cust) => ({ _id: 'p' + i, schemeCode: 'JH-202611-00' + i, customerName: cust, w: '48.000', amt: '186,240.00', t: '11-09 10:2' + i, byName: '杨经理', arTxt: '先款后货', credit: false, abnK: '', canReview: true, canPass: true,
  pl: { has: true, grossText: '12,480.00', rateNum: '6.7', fifo: true, perTonText: '260.00' }, sp2: [{ disp: 'Φ12×9000', wText: '30.000', quoteText: '3,880.00' }, { disp: 'Φ25×9000', wText: '18.000', quoteText: '3,840.00' }], spMore: 0 });
const SEGS = (nTodo, nDone) => [{ k: 'todo', t: '待我办', n: nTodo, red: nTodo > 0 }, { k: 'done', t: '已完成', n: nDone }];
const base = { navH: 64, sbH: 20, lite: false, loading: false, error: false, seg: 'todo', greet: '下午好，马总', todayOk: true, abnN: 0, normN: 0, normOpen: false, withdraws: [], aip: [], ldr: [], rpTag: '', rpGone: false, noMoney: false };
const ROWS3 = [{ tag: '价格', text: '毛利率比上月同期跌 3.0 个百分点，主要是 Φ12 拉低 1.5。' }, { tag: '资金', text: '额度快满：山晋剩 12.500 万元，占用 91%。' }, { tag: '库存', text: 'Φ25 在库 38 天，库存 40.200 吨。' }];
const SUG = { approved: 3, rejected: 0, tons: 96.5, days: [1, 0, 1, 1, 0], today: 3, types: { plan: 3, out: 0, data: 0 } };
const STATES = {
  多条: { rows: ROWS3, cards: build(SUG), peT: '', data: Object.assign({}, base, { list: [plan(1, '太原宏远钢构有限公司'), plan(2, '晋中恒信建材有限公司')], segs: SEGS(2, 10), topCells: [{ label: '待批（张）', n: 2 }, { label: '异常（张）', n: 0 }, { label: '正常（张）', n: 2 }], peOn: false }) },
  单条: { rows: [ROWS3[1]], cards: build({ approved: 1, rejected: 0, tons: 30, days: [0, 1, 0, 0, 0], today: 2, types: {} }).slice(0, 1), peT: '', data: Object.assign({}, base, { list: [plan(1, '太原宏远钢构有限公司')], segs: SEGS(1, 10), topCells: [{ label: '待批（张）', n: 1 }, { label: '异常（张）', n: 0 }, { label: '正常（张）', n: 1 }], peOn: false }) },
  无业务: { rows: [], cards: [], peT: '今天是周一，本周才刚开始，还没有出入库，暂时给不出本周的具体数据；可以看上周。', data: Object.assign({}, base, { list: [], segs: SEGS(0, 10), topCells: [], peOn: true }) }
};
function html(name, st) {
  globalThis.__COMPOV = { 'approve/aisug': { cards: st.cards, peT: st.peT } };
  return pageHtml('components/pg-approve/index', Object.assign({}, st.data, { brief: { rows: st.rows } }), false);   // 不用宽松占位：空列表就是空，不替它编示例行
}
// 判据：返回问题清单（空＝合格）
function problems(name, h, st) {
  const t = txt(h), p = [];
  const iG = t.indexOf('下午好，马总'), iA = t.search(/山晋\s*智能体(?!\s*建议)/), iS = t.indexOf('待我办');
  if (!(iG >= 0 && iA > iG && iS > iA)) p.push('顺序不对：要 招呼语 < 山晋智能体 < 待我办（' + [iG, iA, iS] + '）');
  if (cnt(t, /山晋\s*智能体(?!\s*建议)/g) !== 1) p.push('山晋智能体一格不是恰好一份');
  const nList = st.data.list.length, seg0 = st.data.segs[0].n;
  if (nList !== seg0) p.push('桩数据不对齐：待我办 ' + seg0 + '，列表 ' + nList);
  if ((nList === 0) !== (t.indexOf('没有待审批的计划') >= 0)) p.push('「没有待审批的计划」与列表张数不一致');
  if (name === '无业务') {
    if (cnt(t, /待批金额（万元）/g) > 0) p.push('无业务出现待批金额');
    if (t.indexOf('今天没有要处理的事') >= 0) p.push('无业务态「今天没有要处理的事」与一句话重复');
    if (cnt(t, /还没有出入库/g) !== 1) p.push('一句话不是恰好一遍');
    if (cnt(t, /AI 建议/g) > 0) p.push('无业务态不应出 AI 建议卡');
  } else {
    if (cnt(t, /AI 建议/g) !== 1) p.push('AI 建议标签不是恰好一份');
    if (t.indexOf('还没有出入库') >= 0) p.push('有业务态出现了无业务一句话');
    if (t.indexOf('待批金额（万元）') >= 0 && cnt(t, /待批金额（万元）/g) > 1) p.push('待批金额重复');
    st.rows.forEach(r => { if (cnt(t, new RegExp(r.text.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) !== 1) p.push('建议行重复或缺：' + r.text.slice(0, 12)); });
  }
  // AI 建议整块在招呼语与分段之间，不在列表之后
  if (name !== '无业务') { const iR = t.indexOf(st.rows[0].text.slice(0, 12)); if (!(iR > iA && iR < iS)) p.push('建议行不在招呼语与分段之间'); }
  return p;
}
const jobs = [], htmls = {};
Object.keys(STATES).forEach(name => {
  const h = html(name, STATES[name]); htmls[name] = h;
  const p = problems(name, h, STATES[name]);
  ok(p.length === 0, name + '：位置与桩数据判据全过' + (p.length ? '（' + p.join('；') + '）' : ''));
  jobs.push({ tag: '审批首页-' + name, w: 750, html: prep(h, 750), png: path.join(out, '审批首页-' + name + '-375.png') });
});
// 四态位置同一：三态里山晋智能体一格距招呼语的字数偏移一致（招呼语后紧跟，中间只有数格）
const gap = name => { const t = txt(htmls[name]); return t.slice(t.indexOf('下午好，马总'), t.search(/山晋\s*智能体(?!\s*建议)/)); };
ok(/^下午好，马总(\s*(今天要处理|待批（张）|异常（张）|正常（张）|\d+))*\s*$/.test(gap('多条') + ' ') && /^下午好，马总\s*$/.test(gap('无业务')), '三态：招呼语与山晋智能体之间只有数格，没有别的块');
// 反证
const sw = STATES.多条; const hh = txt(htmls.多条);
const moved = pageHtml.length && htmls.多条.replace(/(<[^>]*data-wx="aisug"[\s\S]*?<\/div>\s*<\/div>)/, '') + '山晋智能体 AI 建议';   // 把 AI 建议整块弄到整页最底
ok(problems('多条', moved, sw).length > 0, '反证：AI 建议被放到列表之后 → 判据变红');
ok(problems('无业务', htmls.无业务 + '今天没有要处理的事', STATES.无业务).length > 0, '反证：无业务态补回「今天没有要处理的事」→ 判据变红');
ok(problems('无业务', htmls.无业务, Object.assign({}, STATES.无业务, { data: Object.assign({}, STATES.无业务.data, { list: [plan(1, '某')] }) })).length > 0, '反证：待我办 0 却列着单子 → 判据变红');
// 去重：建议行已说「已批」时，本周已批卡不再出
globalThis.__COMPOV = { 'approve/aisug': { cards: sw.cards, peT: '' } };
const dd = txt(pageHtml('components/pg-approve/index', Object.assign({}, sw.data, { brief: { rows: [{ tag: '审批', text: '本周已批 2 单，驳回 0 单。' }] } }), false));
ok(cnt(dd, /本周已批 \d+ 单/g) === 1 && cnt(dd, /最近批的多是/g) === 1, '去重：建议行已说「已批」时不再出本周已批卡（只出一遍），其余卡照留');
ok(cnt(txt(htmls.多条), /本周已批 3 单/g) === 1 && cnt(txt(htmls.多条), /最近批的多是计划单/g) === 1, '多条态：两张卡（问138 N13 原卡，随问838 由待审批页搬来）各一份');
renderBatch(jobs, path.join(out, '_tmp')).then(got => {
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  got.forEach(g => {
    const r = g.res, ovl = ((r.num && r.num.overlap) || []).filter(x => !/^db /.test(x)).length, spx = (r.sp || []).filter(x => !/^(n|u|days|bar):/.test(x)), chk = (r.overN || 0) + ((r.num && (r.num.wrapN + r.num.clipN + r.num.squeezeN)) || 0) + ovl;   // 数字滚轮 db 叠放、N13 原卡的 n／u／days／bar 间距是动效与原卡自带，不在本次范围
    if (process.env.DBG) console.log('DBGX', JSON.stringify({ hide: r.hide, cut: r.cut }).slice(0, 1500));
    ok(chk === 0 && spx.length === 0 && !(r.bad || []).length && !(r.hide || []).filter(x => !/^db /.test(x)).length && !(r.cut || []).filter(x => !/^db /.test(x)).length, g.tag + '：页检查 横溢出' + r.overN + ' 数字断行重叠出框挤字 ' + (r.num ? [r.num.wrapN, r.num.overlapN, r.num.clipN, r.num.squeezeN] : '-') + ' 非8倍数（除原卡）' + spx.length + ' undefined类' + (r.bad || []).length + ' 被盖' + (r.hide || []).length + ' 硬切' + (r.cut || []).length);
  });
  const py = "# -*- coding: utf-8 -*-\nimport sys\nfrom PIL import Image\nfor f in sys.argv[1:]:\n    im = Image.open(f); w, h = im.size; s = 375\n    for nm, box in (('左上', (0, 0, s, s)), ('右上', (w - s, 0, w, s)), ('左下', (0, h - s, s, h)), ('右下', (w - s, h - s, w, h))):\n        im.crop(box).resize((s * 2, s * 2), Image.LANCZOS).save(f.replace('-375.png', '-' + nm + '放大.png'))\n    print(f, w, h)\n";
  fs.writeFileSync(path.join(out, '_crop.py'), py);
  const r = cp.spawnSync('python3', [path.join(out, '_crop.py')].concat(jobs.map(j => j.png)), { encoding: 'utf8' }); console.log(r.stdout + (r.stderr || ''));
  fs.rmSync(path.join(out, '_crop.py'), { force: true });
  console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad);
  process.exit(bad ? 1 : 0);
}).catch(e => { console.error(e); process.exit(1); });
