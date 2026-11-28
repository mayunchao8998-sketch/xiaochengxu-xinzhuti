// -*- coding: utf-8 -*-
// 问1259-02～05：AI 建议详情页＋任务中心优先块 375 实渲，走 render_safe 自检。用法：node lab/render_q1259.js 输出目录
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { pageHtml } = require('./e5b_expand'), RS = require('./render_safe');
const OUT = process.argv[2]; if (!OUT) { console.error('用法：node lab/render_q1259.js 输出目录'); process.exit(2); }
const g = (label, num) => ({ key: label, label: label, num: num });
const sc = (id, letter, label, nums) => ({ id: id, letter: letter, label: label, grid: [g('数量（吨）', nums[0]), g('让价（元）', nums[1]), g('预计回款（天）', nums[2])], chips: [{ key: 'ag', label: '库龄', display: '35 天' }], note: '' });
const det = { lite: false, state: 'ok', staleAt: '', scopeLabel: '集采', pick: 'a', pickLetter: 'A', canAct: true, dpOn: true, vok: true, verOn: true, rb: { unit: false, btns: [], prog: [] }, hrows: [], busy: false, msg: '', saved: false, dtip: '', showDock: false, mo: '',
  d: { taskKind: 'decide', viewRole: 'boss', role: 'boss', verify: { reverify: false }, headline: '三级螺纹 25 库存偏高，建议降价促销', title: '', deadlineText: '今天 18:00 前', version: 3, stale: false, finished: false,
    why: '在库 86.400 吨、库龄 35 天，待出只有 28.000 吨；让价 30.00 元可在 5 天内回款。', whySrc: '库存结存',
    scenarios: [sc('a', 'A', '降价促销', ['28.000', '30.00', '5']), sc('b', 'B', '保持原价', ['0.000', '0.00', '12'])],
    evidence: [{ key: 'k1', label: '在库（吨）', display: '86.400' }, { key: 'k2', label: '待出（吨）', display: '28.000' }], sources: [{ route: '/pages/detail/index?id=1', label: '库存结存' }], missing: [] } };
const tc = { lite: false, ready: true, tab: 'auto', cur: 'mine', seg: false, tiles: [{ g: 'mine', name: '该我办', n: 4, on: true }, { g: 'waiting', name: '等别人办', n: 2 }, { g: 'started', name: '已开始', n: 5 }, { g: 'exception', name: '有异常', n: 1, er: true }, { g: 'completed', name: '已完成', n: 37 }],
  top: [{ i: 0, icon: 'tag', day: '11-20', name: '太原鑫宏物资', bk: '集采', type: '出库单', st: '等你审批', waitH: 26, tail: '出库单已等 26 小时', text: '太原鑫宏物资出库单已等 26 小时集采' },
        { i: 1, icon: 'box', day: '11-21', name: '晋中建材商行', bk: '', type: '出库单', st: '等你审批', waitH: '', tail: '出库单等你审批', text: '晋中建材商行出库单等你审批' },
        { i: 2, icon: 'tag', day: '11-21', name: '临汾东方贸易', bk: '本部', type: '报价单', st: '等你确认', waitH: '', tail: '报价单等你确认', text: '临汾东方贸易报价单等你确认' }],
  list: [], bars: [], head: '该我办', headN: 4, gstate: '', more: false };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    for (const [pg, d, nm] of [['pages/aitrade/detail', det, 'AI建议详情'], ['pages/taskcenter/index', tc, '任务中心优先块']]) {
      const html = pageHtml(pg, d, true) + '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>';
      const chk = RS.problems(await RS.check(b, html, 750));
      const r = await RS.shot(b, html, { w: 750, png: path.join(OUT, '问1259-' + nm + '-375.png'), tag: nm, allowBad: true });
      console.log(nm + ' 自检问题 ' + chk.length + '（' + chk.join('｜') + '）相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN);
    }
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
