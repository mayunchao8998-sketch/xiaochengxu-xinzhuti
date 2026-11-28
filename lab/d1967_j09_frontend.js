// d1967 · 2026-10-16 J09 长任务断点·页面（静态核对页面源码）
//   1 顶部续做卡：只在有断点、非无痕、没在做、对话还空时显示；标题「上次的…做到第 N 步，接着做」；五段进度条带步骤名；「重新开始」「接着做」两颗
//   2 接着做＝带 resumeJob:true 重发上次的问（快捷或问句）、用户气泡「接着做」；重新开始＝调 aiJobRestart
//   3 只公司领导、运维才去读断点（getRole 闸）；读到的 job 来自服务端 aiJobGet
//   4 步骤清单（接着做后）：已完成对勾、进行中带序号和「进行中...」，这一问走完收起
//   5 样式：.jobc、.jobr 及 .lite 降级帧；没有说明性灰字
// 撤修反证：不带 resumeJob、不分无痕、不做角色闸、去掉 .lite，套件必须变红
const fs = require('fs'), path = require('path');
const K = require('./d1900_common');
const { ok } = K;
const R = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask', f), 'utf8');
function suite(tag, j, x, s) {
  ok('1', /class="jobc" wx:if="\{\{job && !incog && !jobRun && !msgs\.length\}\}"/.test(x) && /上次的\{\{job\.title\}\}做到第 \{\{job\.step\}\} 步，接着做/.test(x) && /wx:for="\{\{job\.steps\}\}"[\s\S]{0,200}\{\{item\.n\}\}/.test(x) && /catchtap="jobRestart">重新开始/.test(x) && /catchtap="jobResume">接着做/.test(x), tag + '1 续做卡条件、标题、五段进度条、两颗按钮');
  ok('2', /\{ quick: a\.quick, resumeJob: true \}/.test(j) && /\{ question: a\.question, resumeJob: true \}/.test(j) && /this\.run\(req, '接着做'\)/.test(j) && /askFull\('aiJobRestart'/.test(j), tag + '2 接着做带 resumeJob 重发、重新开始调 aiJobRestart');
  ok('3', /loadJob\(\) \{\s*if \(getRole\(\) !== 'boss' && getRole\(\) !== 'admin'\) return;/.test(j) && /askFull\('aiJobGet'/.test(j), tag + '3 只公司领导、运维去读，读服务端');
  ok('4', /class="jobr in-flow" wx:if="\{\{job && jobRun\}\}"/.test(x) && /item\.s === 'done'/.test(x) && /进行中\.\.\./.test(x) && /if \(this\.data && this\.data\.jobRun\) this\.setData\(\{ jobRun: false, job: null \}\)/.test(j), tag + '4 步骤清单、走完收起');
  ok('5', /\.jobc\{/.test(s) && /\.jobr\{/.test(s) && /\.lite \.jobc\{[^}]*backdrop-filter:none/.test(s) && !/\n\.jobr\{[^}]*(background|backdrop-filter|box-shadow)/.test(s) && !/class="(hint|tip2)"[^>]*>[^<]*(请|可以)/.test(x.match(/<view class="jobc"[\s\S]*?<\/view>\s*<view class="wnb"/)[0]), tag + '5 样式＋ .lite 降级帧（.jobc 玻璃卡去模糊；.jobr 步骤清单无底无模糊，基础帧即降级帧，旧合并选择器已拆）、无说明性灰字');
  // 6 顺序：步骤卡在消息循环之后（用户气泡「接着做」后面）、等待点之前，先有「接着做…：」一行；不在页面顶部
  const iLoop = x.indexOf('wx:for="{{msgs}}"'), iQ = x.indexOf('class="jobq"'), iC = x.indexOf('class="jobr in-flow"'), iW = x.search(/class="wait[ "]/), iTop = x.indexOf('class="jobc"');
  ok('6', iLoop > 0 && iTop > 0 && iTop < iLoop && iLoop < iQ && iQ < iC && iC < iW && /接着做\{\{job\.title\}\}：/.test(x), tag + '6 顺序：消息→「接着做周报研判：」→步骤卡→等待点，顶部只留续做卡');
}
(() => {
  console.log('\n【d1967】J09 断点页面');
  const a = [R('index.js'), R('index.wxml'), R('index.wxss')];
  suite('', ...a);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, i, f, t) => {
    const b0 = K.badN(), log = console.log, lines = [], b = a.slice();
    if (a[i].indexOf(f) < 0) { log('  ❌ 反证目标找不到：' + name); K.resetBad(b0); ok('r', false, name); return; }
    b[i] = a[i].replace(f, t);
    console.log = x => lines.push(x);
    try { suite('', ...b); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('接着做不带 resumeJob', 0, '{ quick: a.quick, resumeJob: true }', '{ quick: a.quick }');
  rev('无痕也显示', 1, 'job && !incog && !jobRun', 'job && !jobRun');
  rev('不做角色闸', 0, "if (getRole() !== 'boss' && getRole() !== 'admin') return;", '');
  rev('去掉 lite 降级', 2, '.lite .jobc{', '.xx .jobc{');
  rev('步骤清单套回玻璃', 2, '\n.jobr{ margin:24rpx 32rpx 0;', '\n.jobr{ backdrop-filter:blur(30px); margin:24rpx 32rpx 0;');
  rev('步骤卡钉回页面顶部', 1, '<view class="jobq"', '<view class="jobq0"');
  K.done('d1967');
})();
