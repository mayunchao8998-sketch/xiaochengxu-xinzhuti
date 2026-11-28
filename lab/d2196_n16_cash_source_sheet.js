// d2196 N16 帧 5「出处 ›」可用现金半屏：额度／已用／可用三格＋各批余额；额度只两类领导＋运维；没批次就不出批次段
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const js = rd('miniprogram/pages/aiask/index.js'), wx = rd('miniprogram/pages/aiask/index.wxml'), as = rd('cloudfunctions/ai/assistant.js'), ix = rd('cloudfunctions/ai/index.js');
// 服务端：各批余额
const a = as.indexOf('function cashCard'), b = as.indexOf('function unitBoss');
const mk = new Function('require', as.slice(a, b) + '\nreturn { cashCard, cashBatches };');
const fakeFB = { allocFundBatches: (raw) => ({ batches: raw.map((x, i) => ({ id: x.id, date: x.date, amount: x.amount, remain: i === 1 ? 0 : x.amount / 2 })) }) };
const { cashCard, cashBatches } = mk(p => (p === './fundbatch.js' ? fakeFB : require(p)));
const bats = cashBatches({ fundBatches: [{ id: 'a', date: '2026-09-05', amount: 1640000 }, { id: 'b', date: '2026-09-22', amount: 100 }, { id: 'c', date: '2026-10-08', amount: 882000 }] }, [], []);
ok('只留有余额的批，带日期和余额（元）', bats.length === 2 && bats[0].date === '2026-09-05' && bats[0].remain === 820000);
ok('取不到就空数组（不编）', cashBatches({ fundBatches: [] }, [], []).length === 0 && cashBatches(null, [], []).length === 0);
ok('cashCard 有批次才带 bats', 'bats' in cashCard(1, 1, 1, undefined, bats) && !('bats' in cashCard(1, 1, 1, undefined, [])));
ok('只在公司领导／运维分支（非单位领导那条）算批次', /bats = cashBatches\(cfg, od, pr, bk\)/.test(as) && /let used, bats = \[\]/.test(as));
ok('回包透传 bats', /bats: Array\.isArray\(last\.result\.cash\.bats\)/.test(ix));
// 页面：shape
const sa = js.indexOf('function shapeAns'), ea = js.indexOf('\n}\n', sa);
ok('页面 shape 带 cashSh（三格＋批次）', /cashSh: cashOk/.test(js) && /d\.cash\.bats/.test(js));
ok('旧守卫字面保留（d2130）', /\{ src: d\.cash\.src \}/.test(js) && /class="cashchip"[^>]*bindtap="goCashSrc"/.test(wx));
// 行为：goCashSrc
const m = {}; let pg; const Page = o => { pg = o; };
const stubs = { go: [] };
new Function('Page', 'wx', 'require', 'getApp', js.replace(/^const /m, 'const ').replace(/Page\(\{/, 'Page({'))(o => { pg = o; }, { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, cloud: {}, getSystemInfoSync: () => ({}), getMenuButtonBoundingClientRect: () => ({}) }, p => { if (p === '../../utils/go.js') return { go: (...a) => stubs.go.push(a) }; try { return require(path.join(root, 'miniprogram/pages/aiask', p)); } catch (e) { return {}; } }, () => ({ globalData: {} }));
pg.data = Object.assign({}, pg.data, { msgs: [{ id: 'm1', cashSh: { cells: [{ k: '额度', v: '500.0', u: '万' }], bats: [{ k: '0905 批', v: '82.0 万' }] } }, { id: 'm2' }] });
pg.setData = o => Object.assign(pg.data, o);
pg.goCashSrc({ currentTarget: { dataset: { id: 'm1' } } });
ok('点出处弹半屏，不跳页', pg.data.cashShow === true && pg.data.cashSh.bats.length === 1 && stubs.go.length === 0);
pg.cashClose();
ok('关闭', pg.data.cashShow === false);
pg.goCashSrc({ currentTarget: { dataset: { id: 'm2' } } });
ok('旧回答没半屏数据：照旧进额度页', stubs.go.length === 1 && stubs.go[0][1] === '/pages/climit/index');
ok('wxml 半屏：sheet pull＋三格＋批次段只在有批次时出', /<sheet neutral="\{\{true\}\}" pull="\{\{true\}\}"[^>]*show="\{\{cashShow\}\}"/.test(wx) && /wx:if="\{\{cashSh\.bats\.length\}\}"/.test(wx));
ok('json 注册 sheet 组件', /"sheet": "\/components\/sheet\/index"/.test(rd('miniprogram/pages/aiask/index.json')));
// 反证
ok('反证：批次不筛余额 → 检查失败', (() => { const f = new Function('require', as.slice(a, b).rg('Number(b.remain) > 0', 'true') + '\nreturn cashBatches;')(p => (p === './fundbatch.js' ? fakeFB : require(p))); return f({ fundBatches: [{ id: 'a', date: '2026-09-05', amount: 2 }, { id: 'b', date: '2026-09-22', amount: 2 }] }, [], []).length !== 1; })());
ok('反证：goCashSrc 改回只跳页 → 检查失败', !/m && m\.cashSh/.test(js.rg('if (m && m.cashSh)', 'if (false)')));
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
