// 问088补 A 组（L312 L339 L355 L398 L354 L315 L348）：问 AI 本机草稿、暂存、登录失效保草稿、清理本机缓存、偏好分设、导入超限报数。
// 两层：①功能层——用 wx 桩跑 utils/x088a_local.js 的真逻辑；②源文本层——页面钩子、wxml/wxss 在不在。
// 每号一条「撤修反证」：把修复从源文本里撤掉，同一断言必须变红，红的原文打印留证。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const ok = (c, m) => { if (c) console.log('  通过 ' + m); else { bad++; console.log('  红   ' + m); } };

// ── 功能层：wx 桩 + 假身份
const store = {};
global.wx = {
  getStorageSync: k => (k in store ? JSON.parse(store[k]) : ''),
  setStorageSync: (k, v) => { store[k] = JSON.stringify(v); },
  removeStorageSync: k => { delete store[k]; },
  getStorageInfoSync: () => ({ keys: Object.keys(store) }),
  getSystemInfoSync: () => ({}), getWindowInfo: () => ({})
};
let me = { _openid: 'o1', role: 'sales', companyKey: 'c1' };
const userPath = require.resolve(path.join(ROOT, 'utils/user.js'));
require.cache[userPath] = { id: userPath, filename: userPath, loaded: true, exports: { peekMe: () => me, fetchMe: () => Promise.resolve(me) } };
const rolePath = require.resolve(path.join(ROOT, 'utils/role.js'));
require.cache[rolePath] = { id: rolePath, filename: rolePath, loaded: true, exports: { getRole: () => 'sales', isPreview: () => false } };
const L = require(path.join(ROOT, 'utils/x088a_local.js'));

console.log('L312 输入草稿');
L.draftSave('盘螺 8 本月出库汇总，再按客户拆开');
ok(L.draftLoad() === '盘螺 8 本月出库汇总，再按客户拆开', '草稿存了能取回');
L.draftClear(); ok(L.draftLoad() === '', '清掉后取不回');
L.draftSave('   '); ok(L.draftLoad() === '', '纯空白不存');
const keyA = Object.keys(store).join('|');
L.draftSave('甲的草稿'); me = { _openid: 'o2', role: 'sales', companyKey: 'c1' };
ok(L.draftLoad() === '', '换人看不到上一个人的草稿（按身份分开）'); me = { _openid: 'o1', role: 'sales', companyKey: 'c1' };
ok(L.draftLoad() === '甲的草稿', '换回来还在'); L.draftClear();

console.log('L398 暂存');
L.parkAdd('三级螺纹 32 还剩几吨'); L.parkAdd('盘螺 8 还剩几吨');
ok(L.parkList().length === 2 && L.parkList()[0].text === '盘螺 8 还剩几吨', '新的在前');
L.parkAdd('三级螺纹 32 还剩几吨'); ok(L.parkList().length === 2, '同一句不重复');
for (let i = 0; i < 30; i++) L.parkAdd('问题' + i);
ok(L.parkList().length === 20, '最多 20 条');
const id0 = L.parkList()[0].id; ok(L.parkTake(id0) === '问题29' && L.parkList().length === 19, '恢复＝取走并从列表去掉');
ok(/^(今天|昨天|\d+月\d+日) \d{2}:\d{2}$/.test(L.parkView()[0].at), '时间文字：今天 11:42 的写法');
ok(L.dayLabel(Date.parse('2026-10-25T03:42:00Z'), Date.parse('2026-10-25T08:00:00Z')) === '今天 11:42', '北京时间 11:42');

console.log('L354 清理本机缓存');
L.draftSave('一条草稿');
const c = L.counts(); ok(c.d === 1 && c.p === 19, '数格：草稿 1、暂存 19');
L.clearAll(); const c2 = L.counts(); ok(c2.d === 0 && c2.p === 0, '一键清空后都是 0');

// 2026-10-25 审核合主仓：pages/register 属 d3720 冻结区（零差异），L355「登录后先进主页再自动回问 AI 页」那段撤回，改钉 register 不碰草稿模块；踢出时存草稿、登录页找回提示、问 AI 页取回草稿照旧钉住。自动回跳列部署清单「上线不开」
console.log('L355 登录失效保草稿');
global.getCurrentPages = () => [{ route: 'pages/aiask/index', qaSnap: () => ({ sid: 'sabc12345678', text: '三级螺纹 32 还剩几吨' }) }];
L.onKick();
ok(L.draftLoad() === '三级螺纹 32 还剩几吨', '踢出时未发的字存进本机草稿');
ok(L.showPeek() && L.showPeek().text === '三级螺纹 32 还剩几吨', '落地页能看到草稿预览（没有身份也读得到）');
me = null;   // 模拟 clearCache 之后
ok(L.showPeek() && L.showPeek().text.length > 0, '身份清掉后落地页仍读得到显示副本');
me = { _openid: 'o1', role: 'sales', companyKey: 'c1' };
const rs = L.resume(); ok(rs && /sid=sabc12345678/.test(rs.url) && /qr=1/.test(rs.url), '登录后回到问 AI 页，带 sid 取回对话');
const st = L.takeStash(); ok(st && st.text === '三级螺纹 32 还剩几吨', '登录后草稿放回输入框');
ok(L.takeStash() === null, '取过一次就没了');
global.getCurrentPages = () => [{ route: 'pages/stock/index' }];
L.clearAll(); L.onKick(); ok(L.resume() === null, '不在问 AI 页被踢：什么都不存、登录后照常进主页');
global.getCurrentPages = () => [{ route: 'pages/aiask/index', qaSnap: () => ({ sid: '../../evil', text: '' }) }];
L.clearAll(); L.onKick(); ok(L.resume() === null || !/evil/.test(L.resume().url), 'sid 不合规不拼进跳转');

console.log('L315 偏好分设');
ok(L.prefGet('ask') === 'own' && L.prefGet('exp') === 'Excel', '默认值：仓库 own、格式 Excel');
ok(L.prefSet('ask', 'mill') === true && L.prefGet('ask') === 'mill' && L.prefGet('exp') === 'Excel', '仓库改成 mill：格式仍是 Excel');
{ const qk = Object.keys(store).filter(k => /qaPref/.test(k));
  ok(qk.length > 0, '偏好存在本机 qaPref');
  qk.forEach(k => { const o = JSON.parse(store[k]); const v = o && o.v !== undefined && typeof o.v === 'object' ? o.v : o; v.exp = 'PDF'; v.ask = '太原一库'; store[k] = JSON.stringify(o); });
  ok(L.prefGet('exp') === 'Excel', '手写 qaPref.exp＝PDF 后 prefGet(exp) 仍回 Excel（白名单兜底）');
  ok(L.prefGet('ask') === 'own', '旧存值「太原一库」不在白名单：prefGet(ask) 回默认 own，不会再显示');
  L.prefSet('ask', 'mill'); ok(L.prefGet('ask') === 'mill', '改回 mill 仍可存'); }
ok(L.prefSet('exp', 'PDF') === false && L.prefGet('exp') === 'Excel', 'prefSet(exp, PDF) 拒');
ok(L.prefSet('ask', '太原一库') === false && L.prefSet('ask', '随便什么库') === false && L.prefGet('ask') === 'mill', '不在选项里的值（含旧库名）不存');
// 10-25 Fable 裁：库名不是示例数据——选项键对得上别名表，源文本不留示例库名／没有的格式
{ const AL = require(path.join(__dirname, '..', 'cloudfunctions/ai/alias.js'));
  ok(L.PREF.ask.opts.length === 2 && L.PREF.ask.opts.every(k => L.PREF.ask.labels[k] && AL.warehouse(L.PREF.ask.labels[k]) === k), '守卫①：每个选项的显示名经别名表 warehouse() 回到自己的键');
  ok(Array.isArray(AL.validate()) && AL.validate().length === 0, '守卫①：别名表 validate() 为空');
  const PF = ['utils/x088a_local.js', 'pages/aimem/pref.js', 'pages/aimem/pref.wxml', 'pages/aimem/pref.wxss', 'pages/aimem/pref.json'];
  PF.forEach(f => ok(!/太原|阳泉|PDF|图片/.test(rd(f)), '守卫②：' + f + ' 不含「太原」「阳泉」「PDF」「图片」')); }

console.log('L348 超限报数');
const ov = L.overView('文件', { mb: 32.64, max: 20 });
ok(ov.head === '文件超过上限' && ov.cells[0].k === '本次文件（MB）' && ov.cells[0].v === '32.6' && ov.cells[1].k === '上限（MB）' && ov.cells[1].v === '20.0', '文件：本次 32.6、上限 20.0');
const ov2 = L.overView('图片', { mb: 9.2, max: 7 });
ok(ov2.head === '图片超过上限' && ov2.cells[0].v === '9.2' && ov2.cells[1].v === '7.0', '图片：本次 9.2、上限 7.0');
// filesize／upimg 的回调
global.wx.showToast = () => { global.__toast = true; };
const FS = require(path.join(ROOT, 'utils/filesize.js'));
let got = null; global.__toast = false;
ok(FS.okSize({ size: 32.64 * 1048576 }, 'x', o => { got = o; }) === false && got && got.mb === 32.6 && got.max === 20 && !global.__toast, 'okSize 传回调：不弹旧 toast，交出具体数字');
ok(FS.okSize({ size: 32 * 1048576 }, 'x') === false && global.__toast === true, 'okSize 不传回调：老行为照旧');

// ── 源文本层 + 撤修反证
const S = {
  idx: rd('pages/aiask/index.js'), wxml: rd('pages/aiask/index.wxml'), wxss: rd('pages/aiask/index.wxss'), inp: rd('pages/aiask/x088a_input.js'),
  api: rd('utils/api.js'), brJs: rd('pages/browse/index.js'), brX: rd('pages/browse/index.wxml'), reg: rd('pages/register/index.js'),
  mineJs: rd('pages/mine/index.js'), mineX: rd('pages/mine/index.wxml'), mineS: rd('pages/mine/index.wxss'), app: rd('app.json'),
  toolX: rd('pages/aimem/toolset.wxml'), mtJs: rd('utils/mineTools.js'), prefJs: rd('pages/aimem/pref.js'), prefX: rd('pages/aimem/pref.wxml'), impJs: rd('pages/import/index.js'), impX: rd('pages/import/index.wxml'),
  upimg: rd('utils/upimg.js'), fsz: rd('utils/filesize.js'), drf: rd('utils/draft.js')
};
const T = {
  L312: s => /QA\.qaInit\.call\(this, options\)/.test(s.idx) && /QA\.qaOnInput\.call\(this, e\.detail\.value\)/.test(s.idx) && /qaFind\(e\)/.test(s.idx) && /bindtap="qaFind"/.test(s.wxml) && /class="qa-dr"/.test(s.wxml) && /\.lite \.qa-dr/.test(s.wxss) && /qaAfterSend\.call\(this\)/.test(s.idx),
  L339: s => /const qaKeep = this\._qaLast/.test(s.idx) && /usedUp: true, limitDup: true, input: qaKeep/.test(s.idx) && !/usedUp: true, limitDup: true, input: ''/.test(s.idx) && !/usedUp: true, input: ''/.test(s.idx),
  L355: s => /x088a_local\.js'\)\.onKick\(\)/.test(s.api) && s.api.indexOf('onKick()') < s.api.indexOf("require('./user.js').clearCache()") && /showPeek\(\)/.test(s.brJs) && /class="qa-chip"/.test(s.brX) && !/x088a_local/.test(s.reg) && /qaSnap\(\) \{ return QA\.qaSnap/.test(s.idx),
  L398: s => /bindlongpress="qaLong"/.test(s.wxml) && /class="qa-menu"/.test(s.wxml) && /bindtap="qaOpenPark"/.test(s.wxml) && /title="暂存的输入"/.test(s.wxml) && /neutral="\{\{true\}\}"[^>]*show="\{\{qaSheet\}\}"/.test(s.wxml) && /qaRestore\(e\)/.test(s.idx) && /qaDel\(e\)/.test(s.idx) && /\.lite \.qa-pk/.test(s.wxss),
  L354: s => /clrOpen\(\)/.test(s.mineJs) && /bindtap="clrOpen"/.test(s.mineX) && /清理本机缓存/.test(s.mineX) && /对话草稿（条）/.test(s.mineX) && /暂存输入（条）/.test(s.mineX) && /clearAll\(\)/.test(s.mineJs) && /canClr: role !== 'wenxi'/.test(s.mineJs) && /aiqsShow/.test(s.drf),
  L315: s => /"pref"/.test(s.app) && /wx:if="\{\{r\.pref\}\}" bindtap="goPref"/.test(s.toolX) && /pref: !!f\.canPref/.test(s.mtJs) && /canPref: role === 'sales' \|\| role === 'keeper'/.test(s.mineJs) && /prefSet\(entry, v\)/.test(s.prefJs) && /默认仓库/.test(s.prefX) && /默认格式/.test(s.prefX),
  L348: s => /okSize\(f, '入库\/报价表', o =>/.test(s.impJs) && /UP\.prep\(res\.tempFiles\[0\]\.tempFilePath, o =>/.test(s.impJs) && /qaOver\.head/.test(s.impX) && /typeof onOver === 'function'/.test(s.upimg) && /typeof onOver === 'function'/.test(s.fsz)
};
// 撤修：把每号的修复从源文本里还原成旧写法
const undo = {
  L312: s => Object.assign({}, s, { idx: s.idx.replace('QA.qaInit.call(this, options);', '') }),
  L339: s => Object.assign({}, s, { idx: s.idx.replace('usedUp: true, limitDup: true, input: qaKeep', "usedUp: true, limitDup: true, input: ''") }),
  L355: s => Object.assign({}, s, { api: s.api.replace(/.*x088a_local\.js'\)\.onKick\(\).*\n/, '') }),
  L398: s => Object.assign({}, s, { wxml: s.wxml.replace('bindlongpress="qaLong"', '') }),
  L354: s => Object.assign({}, s, { mineX: s.mineX.replace(/清理本机缓存/g, '') }),
  L315: s => Object.assign({}, s, { toolX: s.toolX.replace('bindtap="goPref"', '') }),
  L348: s => Object.assign({}, s, { impJs: s.impJs.replace("okSize(f, '入库/报价表', o => this.setData({ qaOver: qaOver('文件', o) }))", "okSize(f, '入库/报价表')") })
};
Object.keys(T).forEach(k => {
  console.log(k + ' 源文本');
  ok(T[k](S), k + ' 修复在位');
  const reverted = undo[k](S);
  const red = !T[k](reverted);
  ok(red, k + ' 撤修反证：撤掉修复后断言变红' );
  if (red) console.log('     红的原文：' + k + ' 撤修后「' + { L312: '进页不再 qaInit', L339: '次数用完 input 又被清成空串', L355: '踢出时不再 onKick', L398: '长按不再绑 qaLong', L354: '我的页没有清理本机缓存', L315: '偏好格没有入口', L348: '导入仍只弹「文件太大」' }[k] + '」断言不成立');
});
// 每个 wxml 绑定的方法在 Page 里有同名方法
const needIdx = ['qaFind', 'qaDrop', 'qaLong', 'qaMenuOff', 'qaPark', 'qaSelAll', 'qaOpenPark', 'qaClose', 'qaRestore', 'qaDel'];
ok(needIdx.every(n => new RegExp('\\b' + n + '\\(e\\) \\{').test(S.idx)), '问 AI 页新绑定的方法都有同名 Page 方法');
ok(['clrOpen', 'clrClose', 'clrDo', 'goPref'].every(n => new RegExp('\\b' + n + '\\(').test(S.mineJs)), '我的页新绑定的方法都有同名 Page 方法');
ok(['openWh', 'openFmt', 'closePick', 'choose'].every(n => new RegExp('\\b' + n + '\\(').test(S.prefJs)), '偏好页新绑定的方法都有同名 Page 方法');
ok(!/cloudfunctions/.test(S.inp), '没动云函数');
console.log(bad ? 'd3741 有 ' + bad + ' 条红' : 'd3741 问088补 A 组 全部通过');
process.exit(bad ? 1 : 0);
