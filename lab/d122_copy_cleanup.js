// d122 · 删啰嗦文案两批（wxml + js，2026-09-20）。规格：docs/规格-删啰嗦文案-20260920.md、…-js-20260920.md。
// 用户原话当尺：「很 low」「不要弄什么提示词」「类似这种啰嗦的话全部删掉」。**是删，不是压缩。**
// 判据：删＝提前解释字段/规则/机制、教界面、夸自己；留＝涉钱、不可逆、告诉他找谁；改＝行话翻成大白话。
// **这条演练一半在守"删掉的别回来"，一半在守"留下的别被下一个人删掉"。**
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };
// 只看会渲染到屏幕上的字：注释和变量名不算界面文案（2026-09-20 的教训：grep 命中 ≠ 用户看得见）
const seen = p => R(p).replace(/<!--[\s\S]*?-->/g, '').replace(/\/\/[^\n]*/g, '');

console.log('【d122】删啰嗦文案两批');

console.log('\n① 删掉的别回来（教界面 / 机制 / 夸自己）');
[['pages/list/index.wxml', '选择日期区间后导出', '按日导单弹层副标题：两个日期行就在下面'],
 ['pages/sfc/index.wxml', '格式同公司收发存报表模板', '生成按钮下方：格式对不对不是他能改的事'],
 ['pages/lookup/index.wxml', '上传规格清单，查询库存', '页顶常驻：两颗上传按钮自带说明'],
 ['pages/aistats/index.wxml', '口径见页底', '「口径见页底」＝教界面'],
 ['pages/planexport/index.wxml', '系统自动拆分填写', '同一个粘贴框教三遍，只留 placeholder 那一遍'],
 ['pages/profit/index.wxml', '选定规格后自动填入在库总量', 'placeholder 说这格是什么，不说系统会干什么'],
 ['pages/register/index.wxml', '为保证一人一号', '提前解释规则：为什么要验是我们的事'],
 ['pages/prices/index.wxml', '一键补齐全部', '夸自己'],
 ['pages/outimport/index.wxml', '点这里选规格', '教界面：它长得就是可点的'],
 ['pages/planexport/index.wxml', '点这里选日期', '同上'],
 ['pages/add/index.wxml', '未上传将标记为缺少凭证', '**系统里根本没有这个标**（§0.3 视觉错＝数据错）']
].forEach(([f, t, why]) => ok(seen(f).indexOf(t) < 0, f.split('/')[1] + '：「' + t + '」已删 —— ' + why));

console.log('\n② 行话翻成大白话');
['pages/settle/index.wxml', 'pages/add-tool/sheets/settle-sheet/index.wxml'].forEach(f => {
  ok(seen(f).indexOf('红冲') < 0, f.split('/')[1] + '：「红冲」全换成「作废重开／作废退货」（会计行话，物采和库管都看得到）');
});
ok(seen('pages/add-tool/sheets/invoice-sheet/index.wxml').indexOf('勾稽') < 0, 'invoice-sheet：「勾稽核对」→「发票和单据对一遍」');
ok(/等领导审批/.test(seen('pages/outimport/index.wxml')), 'outimport：「待审批」→「等领导审批」（不说明谁＝没说）');

console.log('\n③ 名字是接口：js 不许念一个已经被改掉的按钮名');
ok(seen('pages/detail/index.js').indexOf('「点这里传」') < 0, 'detail:168 不再引用按钮名（引用一个不存在的名字比不指路更糟）');
ok(seen('pages/prices/index.js').indexOf('没有能一键补的日子') < 0, 'prices:250 不再念「一键」——那颗按钮已经不叫这个了');
ok(seen('pages/request/index.js').indexOf('已解封待修正') < 0, 'request:326 两个自造词 + 「系统自动重新封账」机制尾巴已删');
ok(seen('pages/planexport/index.js').indexOf('粘进粘贴栏') < 0, 'planexport:703 同一件事的第三遍已删');
['pages/settle/index.js', 'pages/add-tool/sheets/settle-sheet/index.js'].forEach(f => {
  ok(seen(f).indexOf('本页仅用于建龙正式结算单的对账回填') < 0, f.split('/')[1] + '：删「本页仅用于…」机制话');
  ok(seen(f).indexOf('请到「出入库 → 一键导入」页') >= 0, f.split('/')[1] + '：**指路那半留着**——他传错了文件，正需要知道去哪');
});

console.log('\n④ 四处价格口径是两条，不是一条：分词，不许按重复删');
ok(!/货款先按出库报价算/.test(seen('pages/detail/index.wxml')), '口径句 1.16 删（D40）'); // 2026-09-23 待办 1.16（用户定「提示语全部删掉」，清单 docs/清单-删除提示语）：这句删了——与本条旧「留」判定冲突，已报审核裁
ok(!/成本：已结算按结算价/.test(seen('pages/report/index.wxml')), '口径句 1.16 删（D120）'); // 2026-09-23 待办 1.16（用户定「提示语全部删掉」，清单 docs/清单-删除提示语）：这句删了——与本条旧「留」判定冲突，已报审核裁
ok(seen('pages/profit/index.wxml').indexOf('已结算按结算价、未结算按发货当日指导价计算均价') < 0, 'profit 那半口径重复的删掉');
ok(!/保本价含压货成本/.test(seen('pages/profit/index.wxml')), '保本价说明 1.16 删（D111）——旧判定「涉钱留」，已报审核裁'); // 2026-09-23 待办 1.16（用户定「提示语全部删掉」，清单 docs/清单-删除提示语）：这句删了——与本条旧「留」判定冲突，已报审核裁

console.log('\n⑤ 留下的别被下一个人删掉（涉钱 / 不可逆 / 找谁）');
[['pages/customer/index.wxml', '以实际发货为准', '涉货免责，删了是我们承担风险（1.16 审核裁：留，同合规类）'],
   // aistats「数据每天 06:00 更新」（D128）1.16 审核裁：删
   // 2026-09-26 用户令（审核 5cs 第 72 条）：锁货锁价取消 3 天期限——「货即将自动退回现货」这句随期限一起删，不再「留着」
 // 后果警示已移到真正提交前的共享确认框，不再要求面板常驻重复提示。
   // 2026-09-29 用户令：说明性小字全删——binder「需要的话请联系库管」随之删（页上仍有「‹ 返回」）
 ['pages/planexport/index.wxml', '粘贴司机信息', 'placeholder 只写字段名（2026-09-23 占位字统一 §85-3，审核定：原「车牌、司机、电话、身份证一起粘进来」改字段名）']
].forEach(([f, t, why]) => ok(seen(f).indexOf(t) >= 0, f.split('/')[1] + '：「' + t + '」留着 —— ' + why));
ok(/content: SB\.confirmText\(rows,/.test(seen('pages/planexport/index.js')) && /开出即正式结算：销售额定案、不再是暂估/.test(seen('utils/salebill.js')), '开单前确认框保留正式结算后果，共享文字不能被删');

ok(seen('pages/planexport/index.wxml').indexOf('货即将自动退回现货') < 0, 'planexport：「货即将自动退回现货」随 3 天期限删了（用户 09-26 令）');

console.log('\n⑥ add 的凭证那条：说拦 + 按钮先不亮（能不让他白点一次就别让他点）');
const aw = seen('pages/add/index.wxml');
ok(!/不传交不上去/.test(aw), 'fromSettle 那句小字已删（2026-09-29 用户：说明性小字全删）');
// 2026-09-23 待办 1.16 D12（用户定「提示语全部删掉」）：:else 那句规则解释删了，fromSettle 真拦那句留
// 2026-09-29 审核（用户：「库管不需要再拍照核实到货」）：没有核实这一步了，这句后果警示跟着撤
ok(!/没核实/.test(aw), '★ 「不传的话这车货算没核实」已撤（09-29 撤核实到货）');
ok(/fromSettle && !photos\.length \? 'off' : ''/.test(aw) && /先拍一张凭证才能交/.test(aw), '补录没传凭证：按钮置灰 + 原因写在按钮上');
ok(/结算单补录不传凭证交不上去/.test(seen('pages/add/index.js')), 'js 那句同口径（服务端 api:1539 真拦）');

console.log('\n⑦ › 的语义：不跳页的不许带箭头');
ok(!/一键验证手机号 ›/.test(seen('pages/register/index.wxml')), 'register:136 那颗弹微信授权浮层、不跳页，› 撤掉');
ok(/一键验证手机号/.test(seen('pages/register/index.wxml')), '**「一键」留**（审核裁：说的是操作方式，不是夸自己——删了他会以为要手输 11 个数字）');

console.log(bad ? `\n❌ d122 有 ${bad} 处不对` : '\n✅ d122 全部通过');
process.exit(bad ? 1 : 0);
