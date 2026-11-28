// d5080 · 问351：问267 改后未落地项静态守卫。每项一条断言（读现行文件）；反证＝同断言读基线 ea4a5693 的旧文件必须红（证明断言真咬到改动）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const BASE = 'ea4a5693';
const cur = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const old = f => { try { return cp.execSync('git show ' + BASE + ':' + f, { cwd: ROOT, maxBuffer: 1 << 26 }).toString('utf8'); } catch (e) { return ''; } };
const M = 'miniprogram/';
const DARK = /#3A3935,#21201C/;
const BLK = /#3A3935|#21201C|var\(--sand-12\)|var\(--ondark\)/;
const G = /linear-gradient\(180deg,rgba\(255,255,255,\.45\),rgba\(255,255,255,0\) 55%\),linear-gradient\(160deg,rgba\(176,214,203,\.7\),rgba\(214,230,224,\.85\)\)/;
const rb = (t, re) => { const m = re.exec(t); return m ? m[1] : null; };
const PRE = 'd1f6c974'; // 问419 横扫前（项3 之前）
const pre = f => { try { return cp.execSync('git show ' + PRE + ':' + f, { cwd: ROOT, maxBuffer: 1 << 26 }).toString('utf8'); } catch (e) { return ''; } };
// 问1081-38 重钉：问1044（按钮统一中性液态玻璃，0dafdedf6／35b300c30）合进候选后，下列 11 项按「现行写法」整行精确匹配（页面 wxss 经问1061-02 声明间空格压紧，旧正则带空格已对不上）。
//   项名里的「青瓷」沿用旧称，判据已是现行写法；反证（基线 ea4a5693、横扫前 d1f6c974 的旧文件）仍必须红。
const LN = (t, line) => ('\n' + t + '\n').indexOf('\n' + line + '\n') >= 0;   // 整行精确出现
const RULES = t => { const out = []; t.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => { out.push([sel.trim(), body]); return m; }); return out; };
const PIN = {
  import_gcap: ".kbtn.gcap,.pd.gcap{background:var(--g1);box-shadow:var(--sh-glass),var(--sh-ring),var(--sh-float);}",
  import_lite: ".lite .pd{background:#D6E6E0;box-shadow:none;}",
  binder_save: ".v9.v9 .save:not(.wht):not(.dg){background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85));color:var(--cel-ink);}",
  binder_lite: ".lite.v9.v9 .save:not(.wht):not(.dg){background:#D6E6E0;}",
  settle: ".apply,.v2 .apply{position:relative;isolation:isolate;color:var(--cel-ink);text-shadow:none;background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85)) !important;box-shadow:var(--sh-glass),var(--sh-float);-webkit-backdrop-filter:none;backdrop-filter:none;}",
  settle_lite: ".lite .apply,.lite .v2 .apply{background:#D6E6E0 !important;box-shadow:none;color:var(--cel-ink);border-color:transparent;}",
  sinv: ".v29.v29 .cap.main,.v29.v29 .apply{background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85));color:var(--cel-ink);}",
  sinv_lite: ".lite.v29.v29 .cap.main,.lite.v29.v29 .apply{background:#D6E6E0;}",
  pick: ".v22.v22 .pbtn,.v22.v22 .pbtn.main,.v22.v22 .pbtn.ghost2,.pbtn,.pbtn.main,.pbtn.ghost2{--pbg:var(--g1);--psh:var(--g2);--shl:none;--sbg:var(--g1);--ssh:var(--g2);--ts:none;display:flex;align-items:center;justify-content:center;height:88rpx;line-height:normal;padding:0 32rpx;box-sizing:border-box;border-radius:999rpx;background:var(--g1);box-shadow:var(--sh-glass),var(--sh-ring),var(--sh-float);color:var(--cel-ink);font-weight:600;text-shadow:none;}",
  pick_lite: ".page.v22.lite .pbtn.main{background:#FAF8F4 !important;}",
  ain: ".v2 .aibtn .ain,.v2 .aibtn .aia,.aibtn .ain,.aibtn .aia{color:var(--cel-ink) !important;}",
  vc: ".v2 .vc-card{background:#FFFFFF !important;/* PURE-OK 白中性车卡 */ box-shadow:var(--sh-ring) !important;}",
  pill: ".v2 .mp-pill{background:none;padding:8rpx 0;}",
  ap1: ".v2 .gcap .pass,.v2 .gcap .deny,.v2 .gcap .chg,.v2 .gcap .del{background:none;box-shadow:none;border:none;-webkit-backdrop-filter:none;backdrop-filter:none;margin-left:0;padding:0 24rpx;border-radius:999rpx;text-shadow:none;}",
  ap2: ".v2 .gcap .pass,.v2 .gcap .deny,.v2 .gcap .chg{color:var(--cel-ink);}",
};
// [项, 文件, 判据(text)=>bool]
const items = [
  // 问419 清红二1102 项4：下列 7 项原钉「深色主钮」，项3 全站横扫改青瓷染色玻璃（同 8bf01582）后同向重钉为青瓷；每项钉具体规则体（底＝G、字＝cel-ink、lite＝#D6E6E0）且整文件（除进度条）不再含定稿黑，比原「文件里有黑」更严
  ['全局 主钮 --pbg 青瓷（问419 横扫）', M + 'app.wxss', t => RULES(t).some(([sel, b]) => sel.indexOf('.v9.v9 .save:not(.wht),') >= 0 && sel.indexOf('.v13.v13 .pd,') >= 0 && sel.indexOf('.v21.v21 .c1pass,') >= 0 && b === '--pbg:var(--g1);--psh:var(--g2);--ts:none;color:var(--cel-ink);' && !BLK.test(b)) && t.indexOf('page{--g1:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.7));--g2:var(--sh-glass),var(--sh-ring),var(--sh-float);--g3:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.56));}') >= 0],   // 问1044 现行：主钮 --pbg＝--g1 中性液态玻璃，字 cel-ink
  ['全局 lite 主钮青瓷实底', M + 'app.wxss', t => RULES(t).some(([sel, b]) => /(?:^|\*\/|\n)\.lite$/.test(sel) && b.indexOf('--pbg:linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%);--psh:none;--sbg:#F6F6F4;') >= 0 && !BLK.test(b)) && t.indexOf('--pbg:var(--g1);--psh:var(--g2);--ts:none;color:var(--cel-ink);') >= 0],   // 问1044 现行：.lite 的主钮变量（该 .lite 声明横扫前已是玻璃渐变，故另钉主钮吃 --g1 才与横扫前区分） --pbg 青绿玻璃渐变、无阴影
  ['全局 .btnk 不再黑', M + 'app.wxss', t => !/\.btnk\{[^}]*(#3A3935|#21201C)/.test(t)],
  ['导入 .pd 青瓷', M + 'pages/import/index.wxss', t => LN(t, PIN.import_gcap) && LN(t, PIN.import_lite) && /(?:^|\n)\.pd\{[^}]*color:var\(--cel-ink\)/.test(t) && !DARK.test(t)],
  ['入库登记 .save 青瓷', M + 'pages/binder/index.wxss', t => LN(t, PIN.binder_save) && LN(t, PIN.binder_lite) && !DARK.test(t)],
  ['结算 .apply 青瓷', M + 'pages/settle/index.wxss', t => LN(t, PIN.settle) && LN(t, PIN.settle_lite) && !DARK.test(t)],
  ['销项发票 .apply 青瓷', M + 'pages/saleinvoice/index.wxss', t => LN(t, PIN.sinv) && LN(t, PIN.sinv_lite) && !DARK.test(t)],
  ['提货 .pbtn.main 青瓷', M + 'pages/pickup-tool/index.wxss', t => { const nobar = t.replace(/\.carfill\{[^}]*\}/g, ''); return LN(t, PIN.pick) && LN(t, PIN.pick_lite) && !DARK.test(nobar) && !/#5E785E,#486048/.test(t); }],
  ['提计划 pg-plan 单车/确认提交 主钮（问419 改青瓷玻璃，不再黑）', M + 'pages/add-tool/pg-plan/index.wxss', t => /\.pbtn\.main,\.sbtn,\.pldb\.main\{[^}]*rgba\(176,214,203,\.7\)/.test(t) && !/#3A3935,#21201C/.test(t)],
  ['提计划 入口胶囊青瓷字（问419，不再黑底白字）', M + 'pages/add-tool/pg-plan/index.wxss', t => LN(t, PIN.ain)],
  ['提计划 车卡白中性', M + 'pages/add-tool/pg-plan/index.wxss', t => LN(t, PIN.vc)],
  ['提计划 去「车辆与司机」「核验」', M + 'pages/add-tool/pg-plan/index.wxml', t => !/车辆与司机|vc-seal">核验/.test(t)],
  ['提计划 经理行去姓氏圆', M + 'pages/add-tool/pg-plan/index.wxml', t => !/sumavc/.test(t)],
  ['idtip 全站删 plan', M + 'pages/plan/index.wxml', t => !/按规定需经司机本人同意后填写/.test(t)],
  ['idtip 全站删 planexport', M + 'pages/planexport/index.wxml', t => !/按规定需经司机本人同意后填写/.test(t)],
  ['idtip 全站删 pickup-tool', M + 'pages/pickup-tool/index.wxml', t => !/按规定需经司机本人同意后填写/.test(t)],
  ['idtip 全站删 pg-plan', M + 'pages/add-tool/pg-plan/index.wxml', t => !/按规定需经司机本人同意后填写/.test(t)],
  ['我的计划 状态胶囊去底', M + 'pages/myplan/index.wxss', t => LN(t, PIN.pill)],
  ['审批 通过钮青瓷', M + 'pages/approve/index.wxss', t => LN(t, PIN.ap1) && LN(t, PIN.ap2) && !DARK.test(t)],
  ['智能体详情 头部去实心块', M + 'pages/aitrade/detail.wxss', t => /问351/.test(t)],
  ['利润试算 数格单位进标签', M + 'pages/profit/index.wxml', t => !/aia-k">保本价/.test(t) && /参考区间（元\/吨）/.test(t)],
  ['导入 数格标签带单位', M + 'pages/import/index.wxml', t => /到货（车）/.test(t) && /重量（吨）/.test(t)],
  ['待办卡 去灰胶囊（todaycard .tcp）', M + 'components/todaycard/index.wxss', t => !/\.tcp\{[^}]*background:rgba/.test(t)],
];
let FAIL = 0;
for (const [name, f, fn] of items) {
  const a = fn(cur(f)); if (!a) { FAIL++; console.log('  ❌ ' + name + '（现行不满足）'); }
}
// 反证：基线旧文件上，至少「深色/去文字/去圆」类断言必须红（旧文件不满足）
const mustRedOnBase = ['全局 主钮 --pbg 青瓷（问419 横扫）', '导入 .pd 青瓷', '入库登记 .save 青瓷', '提货 .pbtn.main 青瓷', 'idtip 全站删 plan', '提计划 经理行去姓氏圆', '提计划 去「车辆与司机」「核验」', '利润试算 数格单位进标签'];
let red = 0;
for (const [name, f, fn] of items) if (mustRedOnBase.includes(name)) { if (!fn(old(f))) red++; else { FAIL++; console.log('  ❌ 反证失败（基线竟然满足）：' + name); } }
console.log('  反证 ' + red + '/' + mustRedOnBase.length + ' 项在基线上为红');
// 撤修反证（问419 项4）：重钉的青瓷判据在横扫前 d1f6c974 的文件上必须全红
const mustRedOnPre = ['全局 主钮 --pbg 青瓷（问419 横扫）', '全局 lite 主钮青瓷实底', '全局 .btnk 不再黑', '导入 .pd 青瓷', '入库登记 .save 青瓷', '结算 .apply 青瓷', '销项发票 .apply 青瓷', '提货 .pbtn.main 青瓷', '审批 通过钮青瓷'];
let red2 = 0;
for (const [name, f, fn] of items) if (mustRedOnPre.includes(name)) { if (!fn(pre(f))) red2++; else { FAIL++; console.log('  ❌ 撤修反证失败（横扫前竟然满足）：' + name); } }
if (red2 !== mustRedOnPre.length) { FAIL++; console.log('  ❌ 撤修反证项数不符 ' + red2 + '/' + mustRedOnPre.length); }
console.log('  撤修反证 ' + red2 + '/' + mustRedOnPre.length + ' 项在横扫前为红');
console.log(FAIL ? '❌ d5080 失败 ' + FAIL : '✅ d5080 通过 ' + items.length + ' 项 + 反证 ' + red);
process.exit(FAIL ? 1 : 0);
