// 问085 路 2：AI 子页（历史记录／拍单据结果表／我的数分岗卡／E03 数格）照定稿。
// 独立运行：node lab/d2601_p2_aisub.js；每条断言带「撤修反证」：把修改撤回（对源文本做反向替换）后断言应变红。
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const H = 'miniprogram/pages/aiask/hist/', SN = 'miniprogram/pages/aiask/snap/';
const src = {
  hw: R(H + 'index.wxml'), hs: R(H + 'index.wxss'), hj: R(H + 'index.js'), hjs: R(H + 'index.json'),
  ss: R(SN + 'index.wxss'), am: R('miniprogram/pages/aiask/aimine.js'), ls: R('miniprogram/pages/list/index.wxss'),
};
let n = 0, pass = 0, fail = 0;
// t：断言函数(源文本集)->bool；undo：[键, 正则, 替换]，撤回后断言必须为假
function t(name, f, undo) {
  n++;
  let good = !!f(src), why = '';
  if (good && undo) {
    const s2 = Object.assign({}, src);
    const before = s2[undo[0]];
    s2[undo[0]] = before.replace(undo[1], undo[2]);
    if (s2[undo[0]] === before) { good = false; why = '（反证撤不动，替换未命中）'; }
    else if (f(s2)) { good = false; why = '（反证未变红）'; }
  }
  console.log((good ? '  ✅ ' : '  ❌ ') + name + why);
  good ? pass++ : fail++;
}
// hist
t('hist 分组玻璃块 .hgc 承载行 .hrw', s => /class="hgc"/.test(s.hw) && /class="hrw/.test(s.hw), ['hw', /class="hgc"/, 'class="x"']);
t('hist 行有圆形图标 .hic，无结论行 .hc', s => /class="hic /.test(s.hw) && !/class="hc"/.test(s.hw), ['hw', /class="hic /, 'class="zz ']);
t('hist 行含标题 .ht 与时间 .htm', s => /class="ht"/.test(s.hw) && /class="htm"/.test(s.hw), ['hw', /class="htm"/, 'class="q"']);
t('hist 昨天分组时间加「昨天 」前缀', s => /昨天 /.test(s.hj), ['hj', /昨天 /g, '']);
t('hist 删除确认居中小对话框 取消／删除，无 sheet', s => /class="hdg/.test(s.hw) && />取消</.test(s.hw) && />删除</.test(s.hw) && !/<sheet/.test(s.hw), ['hw', /class="hdg/, 'class="sheet']);
t('hist 删除确认不写「删除后不能恢复」解释灰字', s => !/不能恢复/.test(s.hw), null);
t('hist 空态「还没有聊过」＋「去问一个」胶囊（N15-v3，10-19 改）', s => /还没有聊过/.test(s.hw) && /去问一个/.test(s.hw) && !/暂无历史对话/.test(s.hw), ['hw', /还没有聊过/, '暂无历史对话']);
t('hist 标题「历史记录」', s => /"历史记录"/.test(s.hjs), ['hjs', /历史记录/, '历史会话']);
t('hist 玻璃块 backdrop-filter 且 lite 降级实色无模糊', s => /\.hgc\{[^}]*backdrop-filter/.test(s.hs) && /\.hp\.lite \.hgc[^{]*\{[^}]*background:#FAFAF8/.test(s.hs), ['hs', /\.hp\.lite \.hgc/, '.hp.lite .zzz']);
t('hist 无纯白实色 #fff（用 #FDFBF7）', s => !/#fff(?![0-9a-f])/i.test(s.hs.replace(/rgba?\([^)]*\)/g, '')), ['hs', /#FDFBF7/, '#fff']);
// snap
t('snap 出处不换行：.src nowrap 药丸', s => /\.src\{[^}]*white-space:nowrap/.test(s.ss) && /\.src\{[^}]*border-radius:24rpx/.test(s.ss), ['ss', /\.src\{ flex:none; display:flex; align-items:center; white-space:nowrap;/, '.src{']);
t('snap 值列 .hv／.rv 宽 200rpx', s => /\.hv[^{]*\{[^}]*width:\s*200rpx/.test(s.ss) || /\.hv[^{]*,[^{]*\.rv[^{]*\{[^}]*width:\s*200rpx/.test(s.ss) || /\.rv\{[^}]*width:\s*200rpx/.test(s.ss), ['ss', /200rpx/g, '240rpx']);
t('snap .rk 标签 nowrap', s => /\.rk\{[^}]*white-space:nowrap/.test(s.ss), ['ss', /(\.rk\{[^}]*)white-space:nowrap;?/, '$1']);
// aimine（行为）
const loadAm = code => { const m = { exports: {} }; new Function('module', 'exports', code)(m, m.exports); return m.exports; };
const qm = { cards: [{ key: 'cars', cells: [{ k: '今日出库车数', v: '2', u: '' }] }, { key: 'inquiry', cells: [{ k: '有效询价', v: '3', u: '' }] }] };
const mine = [{ go: 'planexport', n: 4 }, { go: 'fixcannot', n: 1 }, { go: 'settle', n: 5 }, { go: 'invoice', n: 2 }];
function cellsOf(code, role, qmx, key) { const b = loadAm(code).build(role, qmx, mine, null); const c = (b.cards || []).filter(x => x.key === key)[0]; return c ? c.cells.map(x => x.k).join(',') : 'X'; }
t('我的数 库管 一张 out 卡三格（待出库确认／资料缺项／今日出库车数），不另出 cars 卡', s => cellsOf(s.am, 'keeper', qm, 'out') === '待出库确认,资料缺项,今日出库车数' && cellsOf(s.am, 'keeper', qm, 'cars') === 'X', ['am', /const cars = cellsOfKey\(qm, 'cars'\);/, 'const cars = null;']);
t('我的数 物采 一张 recon 卡三格（含有效询价），不另出 inquiry 卡', s => cellsOf(s.am, 'purchase', qm, 'recon') === '待对账结算单,待收进项票,有效询价' && cellsOf(s.am, 'purchase', qm, 'inquiry') === 'X', ['am', /const inq = cellsOfKey\(qm, 'inquiry'\);/, 'const inq = null;']);
t('我的数 物采 大数标签「待对账结算单」', s => /bigLabel: '待对账结算单'/.test(s.am), ['am', /bigLabel: '待对账结算单'/, "bigLabel: '采购'"]);
t('我的数 运维大数优先取失败任务卡', s => /role === 'admin'/.test(s.am) && /fail/.test(s.am), ['am', /role === 'admin'/g, 'role === "zz"']);
// E03 数格
t('E03 .fcnt 一块白玻璃，列间 1rpx 分隔线', s => /\.fcnt\{[^}]*linear-gradient[^}]*\}/.test(s.ls) && /\.fc \+ \.fc\{border-left:1rpx/.test(s.ls), ['ls', /\.fc \+ \.fc\{border-left/, '.fc + .zz{border-left']);
t('E03 .fcnt lite 降级实色', s => /\.lite \.fcnt\{background:#FAFAF8/.test(s.ls), ['ls', /\.lite \.fcnt\{background:#FAFAF8/, '.lite .fcnt{background:#fff']);
console.log('共 ' + n + ' 项，通过 ' + pass + '，失败 ' + fail);
if (fail) process.exit(1);
