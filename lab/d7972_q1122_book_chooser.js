// -*- coding: utf-8 -*-
// 演练 d7972 · 问1122（流水＋库存台账加「单位」分段）＋问1129（总卡标签数字深灰、销售万元 3 位）。
// 每条：断言照定稿写；反证＝内存里把被测文本改回旧样子，同一断言必须变红（本仓不动）。
const { rd, ok, done } = require('./d2590_lib');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
const nm = x => x.replace(/>\s+</g, '><').replace(/\n\s*/g, ' ');
const w = nm(rd('pages/list/index.wxml')), c = rd('pages/list/index.wxss'), j = rd('pages/list/index.js'), jn = rd('pages/list/index.json');
const gw = nm(rd('pages/list-tool/index.wxml')), gj = rd('pages/list-tool/logic.js');

t('页内没有账分段、没有「全部」、没有导出半屏的账选择（问1300-11）', s => !/bookItems|bookIdx|onBookPick|_bookInit|expBooks|onExpBook|label: '全部'/.test(s), j, s => s + "\n  _bookInit() { const items = [{ i: 0, label: '全部', k: '' }]; }");
t('页内 wxml 不放 unitseg 账分段', s => !/<unitseg|class="lbook"/.test(s), w, s => s.replace('<block wx:if="{{view === \'ledger\'}}">', '<view class="lbook"><unitseg items="{{bookItems}}" /></view><block wx:if="{{view === \'ledger\'}}">'));
t('页内账取自 curbook（看板当前账）', s => /require\('\.\.\/\.\.\/utils\/curbook\.js'\)\.get\(\)/.test(s), j, s => s.replace("curbook.js').get()", "curbook.js').zz()"));
t('流水三处 qFlow（翻页、原地换、重取保留）都带 book', s => (s.match(/call\('qFlow', Object\.assign\(\{[^}]*\}, this\._bk\(\)\)\)/g) || []).length === 3, j, s => s.replace("Object.assign({ start: start, end: end, cur: this._cur || null }, this._bk())", '{ start: start, end: end, cur: this._cur || null }'));
t('台账三处（qLedger、qOrders 经 loadPriced、qUnitCost）都带 book', s => /call\('qLedger', Object\.assign\(\{ start: start, end: end \}, this\._bk\(\)\)\)/.test(s) && /loadPriced\(Object\.assign\(\{ dateTo: end \}, this\._bk\(\)\)\)/.test(s) && /call\('qUnitCost', Object\.assign\(\{ dates: \[end\] \}, this\._bk\(\)\)\)/.test(s), j, s => s.replace("loadPriced(Object.assign({ dateTo: end }, this._bk()))", 'loadPriced({ dateTo: end })'));
t('问1129：总卡标签与数字用 --cel-ink，无字面色', s => /\.fcx \.fl,\.fcx \.fxv,\.fcx \.fxn\{color:var\(--cel-ink\);\}/.test(s) && !/#4A4F4E/.test(s.replace(/\/\*[\s\S]*?\*\//g, '')), c, s => s.replace('.fcx .fl,.fcx .fxv,.fcx .fxn{color:var(--cel-ink);}', ''));
t('问1129：未结算警示色排在深灰之后、仍生效', s => s.indexOf('.fcx .fxn{color:var(--cel-ink)') < s.indexOf('.fxn.fxw{color:var(--warnfg)'), c, s => s.replace('.fxn.fxw{color:var(--warnfg);}', '').replace('/* 问1129', '.fxn.fxw{color:var(--warnfg);}\n/* 问1129'));
t('问1129：「销售（万元）」仍是 3 位（wan3）', s => /wan3\(v\) \{[\s\S]{0,200}toFixed\(3\)/.test(s) && /saleText: wan3\(sale\)/.test(s), rd('pages/list/flowview.js'), s => s.replace('saleText: wan3(sale)', 'saleText: String(sale)'));
t('生成物同步：list-tool 同样没有页内账分段、取 curbook', s => !/bookItems|onBookPick/.test(s) && /curbook\.js'\)\.get\(\)/.test(s), gj, s => s + ' bookItems');
t('生成物同步：list-tool 逻辑带 book 取数', s => /_bk\(\)/.test(s), gj, s => s.replace(/_bk\(\)/g, '_zz()'));
// 行为：加载真页面代码，换三种身份跑一遍
const path = require('path'), root = path.join(__dirname, '..', 'miniprogram');
let cap; global.Page = d => { cap = d; }; global.Component = () => {}; global.getApp = () => ({ globalData: {} });
const store = {}; global.wx = new Proxy({ getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v }, getSystemInfoSync: () => ({}), getAppBaseInfo: () => ({}), getWindowInfo: () => ({}), getDeviceInfo: () => ({}), cloud: { callFunction: () => Promise.resolve({}) } }, { get: (t, k) => k in t ? t[k] : () => ({}) });
const U = require(path.join(root, 'utils/user.js')); let me = null; U.peekMe = () => me;
require(path.join(root, 'pages/list/index.js'));
const mk = () => { const o = Object.create(cap); o.data = JSON.parse(JSON.stringify(cap.data)); o.setData = (p, cb) => { Object.assign(o.data, p); cb && cb(); }; o.calls = []; o.reload = () => o.calls.push('reload'); o.loadLedger = () => o.calls.push('ledger'); return o; };
const CB = require(path.join(root, 'utils/curbook.js'));
const bk = who => { CB.set(who); return mk()._bk(); };
CB.reset(); ok(JSON.stringify(mk()._bk()) === '{}', '看板在自营：流水、台账不带 book（服务端不带＝自营）');
ok(bk('物资贸易总部').book === '物资贸易总部', '看板切本部：流水、台账带本部账名');
ok(bk('集采分公司').book === '集采分公司', '看板切集采：流水、台账带集采账名');
CB.reset(); ok(JSON.stringify(mk()._bk()) === '{}', '回自营：不带 book，没有「全部」');
done('d7972');
