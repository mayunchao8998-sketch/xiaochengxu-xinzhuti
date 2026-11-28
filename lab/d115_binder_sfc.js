// d115 · 收发存报表并进装订清单页做弹层（2026-09-19 设计出界面、2026-09-20 代码落 js）。
// 由来：两页原来互相跳（binder → sfc、sfc:42 → binder），同一个月份、同一批人（库管/领导/运维）、同一件事（月度归档）。
// 设计那批界面是"挂好但故意不生效"（入口仍跳老页），所以落 js 前后都没有半截状态——这条守的是落完之后。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d115】收发存报表并进装订清单');

const js = R('pages/binder/index.js'), w = R('pages/binder/index.wxml'),
      ws = R('pages/binder/index.wxss'), n = R('pages/binder/index.json'), sj = R('pages/sfc/index.js');

console.log('\n① js 落齐了，wxml 绑的方法一个不缺');
['openSfc', 'closeSfc', 'onSfcStart', 'onSfcEnd', 'toggleCalc', 'exportSfc'].forEach(m => {
  ok(new RegExp('\\b' + m + '\\s*\\(').test(js), 'js 有 ' + m);
});
ok(/sfcOpen:\s*false/.test(js) && /sfcBusy:\s*false/.test(js) && /sfcStart:\s*''/.test(js)
   && /sfcEnd:\s*''/.test(js) && /calcOpen:\s*false/.test(js), 'data 五个状态齐');

console.log('\n② 入口不跳走了，箭头一并撤，孤儿方法/样式清干净');
ok(/bindtap="openSfc"/.test(w), '入口卡绑 openSfc');
ok(!/bindtap="goSfc"/.test(w) && !/\bgoSfc\s*\(\)\s*\{/.test(js), 'goSfc 孤儿方法和绑定都删了');
ok(!/class="[^"]*sfcarr/.test(w), '入口卡上的 › 已撤（不跳走了）');
ok(!/\.sfcarr\s*\{/.test(ws), '.sfcarr 孤儿样式一并删（踩坑：改口径连样式一起清）');
ok(!/等代码把 js 落上|代码落 js 时改两行/.test(w), '施工图注释已改成现状说明（陈旧注释=下个人的错前提）');

console.log('\n③ 打开就对准当前月份（合并的意义就是"同一个月一次归档"）');
ok(/openSfc\s*\(\)\s*\{[\s\S]{0,700}?sfcStart:\s*start/.test(js), '打开时把首末日填进去，不用再选一遍月份');
ok(/ym === this\.data\.thisMonth \? today\(\)/.test(js), '当月到今天为止、往月到月末——口径同 pages/sfc 的 monthRange');

console.log('\n④ 导出逻辑原样搬 pages/sfc 的 exportIt，服务端一个字不改');
ok(/exportXls\(Object\.assign\(\{\s*type:\s*'sfc'[^\n]*\},\s*this\._ub\(\)\)\)/.test(js), "调的是 export 云函数 type='sfc'：只认 Object.assign({ type:'sfc' … }, this._ub()) 一种形态（多账带 unit）");
ok(/_ub\(\)\s*\{[^}]*bookItems\.length > 1[^}]*\{ unit: it\.unit \}\s*:\s*\{\}/.test(js), '单账不带 unit：_ub 只在 bookItems.length > 1 时返回 { unit }，否则 {}');
{ const bad1 = js.replace('this._ub())))', '{})))'), bad2 = js.replace('bookItems.length > 1', 'true');
  ok(!/exportXls\(Object\.assign\(\{\s*type:\s*'sfc'[^\n]*\},\s*this\._ub\(\)\)\)/.test(bad1), '反证：sfc 导出不带 _ub 即红');
  ok(!/_ub\(\)\s*\{[^}]*bookItems\.length > 1[^}]*\{ unit: it\.unit \}\s*:\s*\{\}/.test(bad2), '反证：单账也带 unit 即红'); }
ok(/开始日期不能晚于结束日期/.test(js) && /开始日期不能晚于结束日期/.test(sj), '倒序日期那道拦截跟老页一字不差');
ok(/sfcBusy: true/.test(js) && /if \(this\.data\.sfcBusy\) return;/.test(js), '生成中不重复点');
ok(/closeSfc\s*\(\)\s*\{\s*if \(this\.data\.sfcBusy\) return;/.test(js), '生成中不给关（壳的 mask-close 之外再兜一道）');

console.log('\n⑤ 老路保留 + 分三步各自可回退（设计的安排，照做）');
ok(!!sj, 'pages/sfc 整页保留不删');
ok(/"sheet"\s*:\s*"\/components\/sheet\/index"/.test(n), 'binder 注册了通用壳');
ok(/goSfc\s*\(\)/.test(R('pages/mine/index.js')), 'mine 那个入口还在');

console.log('\n⑥ ★ 2026-09-20 用户实机：「点收发存报表跳到装订清单」——指对了页，没落到那件事上');
// 病根不是跳错页（合并是有意的），是**参数没人接**：原来带 `?from=mine`，而 binder 的 onLoad
// 从头到尾没读过它（全项目搜零命中），于是他落在装订清单列表上，收发存那张弹层根本没开。
// 这条闸钉两头：**入口说清要办哪件事**，**目标页真接住它**。只有一头就还是现在这个样子。
const mj = R('pages/mine/index.js');
const mjNc = mj.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');   // 判据只读代码
const bjNc = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
ok(/binder\/index\?sfc=1/.test(mjNc), '★「我的」页入口带 sfc=1（说的是"要办哪件事"，不是"我从哪来"）');
// 2026-09-20 当天又查出**第二个入口同一个坑**：一键导入页也跳 binder，带的是 `?from=import`。
// 所以判据从「mine 那一处」扩成「**凡是跳 binder 开收发存的，都得带 sfc=1**」——
// 点名一处就只能守一处，下一个加入口的人照样会漏第三次。
const goers = ['pages/mine/index.js', 'pages/import/index.js'];
goers.forEach(function (f) {
  const t = R(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const m = t.match(/goSfc\s*\(\)[^\n]*/);
  ok(!!m && /binder\/index\?sfc=1/.test(m[0]), f + ' 的 goSfc 带 sfc=1');
});
// 全项目不许再有跳 binder 却带别的参数的（那种参数没人读＝落不到那件事上）
const allSrc = goers.map(R).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
ok(!/binder\/index\?(?!sfc=1)/.test(allSrc), '★ 没有「跳 binder 却带别的参数」的入口（带了也没人读，等于没带）');
ok(/q\.sfc === '1'[\s\S]{0,120}this\.openSfc\(\)/.test(bjNc), '★ binder 的 onLoad 真接住它、就地开弹层');
ok(/q\.sfc === '1' && \(r === 'keeper' \|\| r === 'boss' \|\| r === 'admin'\)/.test(bjNc),
   '★ 权限跟本页一致——别的岗位手拼这个参数也开不出来');

console.log(bad ? `\n❌ d115 有 ${bad} 处不对` : '\n✅ d115 全部通过');
process.exit(bad ? 1 : 0);
