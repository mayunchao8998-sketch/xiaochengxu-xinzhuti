// d5425 · 问385 G2 组静态断言（每条带反证：把修法撤掉，断言必须变红）
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages', p), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('【d5425】问385 G2 页面返修');
const CHECKS = [
  ['385-01 aistats 头块为染色玻璃', s => /\.tint\s*\{[^}]*rgba\(92,170,172/.test(s.wxss), 'aistats/index.wxss', null],
  ['385-08 费用数格两列', s => /\.costcard > \.nq\.cg2\s*\{[^}]*grid-template-columns:1fr 1fr/.test(s.wxss) && /nq cg2/.test(s.wxml), 'aistats/index.wxss', 'wxss'],
  ['385-16 错题岗位用中文名', s => /ROLE_NAME/.test(s.js) && /faceText\(it\.face\)/.test(s.js), 'aiexam/wrong.js', 'js'],
  ['385-17 按功能子格不裁切', s => /\.tbi \.lrow \.lsub \.nc\s*\{[^}]*min-width:max-content/.test(s.wxss), 'aistats/index.wxss', 'wxss'],
  ['385-18 用量/优先级长文本换行', s => /overflow-wrap:anywhere/.test(s.usage) && /overflow-wrap:anywhere/.test(s.prio), 'opsfix/usage.wxss', 'usage'],
    ['385-26 无「小时时」「天时」、结果类型出中文', s => !/小时时|天时/.test(s.remind) && /TYPE_NAME\[a\.type\]/.test(s.oc), 'aitrade/remind.wxml', 'remind'],
  ['385-17 按功能表末列放宽到 400rpx', s => /\.tbi\.tfn\s*\{\s*width:824rpx/.test(s.wxss) && /\.tbi \.lrow \.lsub\s*\{\s*flex:0 0 400rpx/.test(s.wxss), 'aistats/index.wxss', 'wxss'],
  ['385-17 结果列表两数走数格、数字不折断', s => /cells: ledgerCells\(/.test(s.oc) && /class="rcs"/.test(s.ocIW) && /\.rcv\{[^}]*white-space:nowrap/.test(s.ocIWss), 'aioutcome', 'oc'],
  ['385-08 提醒列表三格一行', s => /item\.grid\.length === 3 \? 'g3'/.test(s.listW) && /\.grid\.g3 \.gc\{[^}]*33\.3333%/.test(s.listS), 'aitrade/list', 'list'],
  ['205-67b 页面级错误条带编号与重试', s => ['st', 'ocI', 'ocD'].every(k => /加载失败 E-/.test(s[k])) && !/下拉重试|下拉刷新重试|稍后下拉/.test(s.st + s.ocI + s.ocD) && /重试/.test(s.stW) && /重试/.test(s.ocIW) && /重试/.test(s.ocDW), 'aistats/index.js', 'err'],
];
function load() {
  return {
    wxss: R('aistats/index.wxss'), wxml: R('aistats/index.wxml'), js: R('aiexam/wrong.js'),
    usage: R('opsfix/usage.wxss'), prio: R('aiprio/index.wxss'), remind: R('aitrade/remind.wxml'), oc: R('aioutcome/aiOutcome.js'),
    ocIWss: R('aioutcome/index.wxss'), listW: R('aitrade/list.wxml'), listS: R('aitrade/list.wxss'),
    st: R('aistats/index.js'), ocI: R('aioutcome/index.js'), ocD: R('aioutcome/detail.js'),
    stW: R('aistats/index.wxml'), ocIW: R('aioutcome/index.wxml'), ocDW: R('aioutcome/detail.wxml'),
  };
}
const S = load();
for (const [name, fn] of CHECKS) ok(fn(S), name);
// 反证：撤修后必须红
const rev = {
  '385-01 aistats 头块为染色玻璃': s => Object.assign({}, s, { wxss: s.wxss.replace(/rgba\(92,170,172/g, 'rgba(60,60,60') }),
  '385-08 费用数格两列': s => Object.assign({}, s, { wxml: s.wxml.replace('nq cg2', 'nq') }),
  '385-16 错题岗位用中文名': s => Object.assign({}, s, { js: s.js.replace('faceText(it.face)', 'it.face') }),
  '385-17 按功能子格不裁切': s => Object.assign({}, s, { wxss: s.wxss.replace(/\.tbi \.lrow \.lsub \.nc\s*\{[^}]*\}/g, '') }),
  '385-18 用量/优先级长文本换行': s => Object.assign({}, s, { usage: s.usage.replace(/overflow-wrap:anywhere/g, '') }),
  '385-26 无「小时时」「天时」、结果类型出中文': s => Object.assign({}, s, { remind: s.remind + '小时时' }),
  '385-17 按功能表末列放宽到 400rpx': s => Object.assign({}, s, { wxss: s.wxss.replace('width:824rpx', 'width:728rpx') }),
  '385-17 结果列表两数走数格、数字不折断': s => Object.assign({}, s, { ocIW: s.ocIW.replace('class="rcs"', 'class="x"') }),
  '385-08 提醒列表三格一行': s => Object.assign({}, s, { listS: s.listS.replace(/33.3333%/g, '50%') }),
  '205-67b 页面级错误条带编号与重试': s => Object.assign({}, s, { st: s.st + '稍后下拉重试' }),
};
for (const [name, fn] of CHECKS) ok(!fn(rev[name](S)), '反证变红：' + name);
console.log(bad ? '❌ d5425 有失败 ' + bad : '✅ d5425 全过');
process.exit(bad ? 1 : 0);
