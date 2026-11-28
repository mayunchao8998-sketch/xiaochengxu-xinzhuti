// d3020 · 问054-11～17 删说明性灰字（问088 派 E）。逐条断言：解释规则/教人怎么填的句子不在 wxml 里；该留的（后果警示、冻结区）仍在。
// 反证 D3020_MUT=1：改读改前（8190574a）版本的 wxml，删字项必须全红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), cp = require('child_process');
const MUT = process.env.D3020_MUT || '';
const root = path.join(__dirname, '..');
const R = f => MUT ? cp.execFileSync('git', ['show', '8190574a:miniprogram/' + f], { cwd: root, encoding: 'utf8' }) : require('fs').readFileSync(path.join(root, 'miniprogram', f), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const L = R('pages/list/index.wxml'), ST = R('pages/settle/index.wxml'), SC = R('pages/add-tool/pg-settle/index.wxml'), AP = R('pages/approve/index.wxml'), IM = R('pages/import/index.wxml');
ok(!/入库单由公司统一管理/.test(L) && />\{\{scopeTag\}\}的单据<\/view>/.test(L), '问054-11 list：删「入库单由公司统一管理」，范围小标保留');
ok(!/前结算的单据不可撤销/.test(ST) && !/负责人批准后生效/.test(ST) && !/snote2">\{\{lockDayText/.test(ST), '问054-12 settle：撤销规则说明句已删');
ok(!/前结算的单据不可撤销/.test(SC), '问054-12 pg-settle 组件副本同步删');
ok(/申请撤销<\/view>/.test(ST), '问054-12 反向：「申请撤销」按钮仍在');
ok(!/改后对方下次进入即按新角色/.test(AP) && /<sheet[^>]*title="\{\{rsUser\.name\}\} 改为\{\{rsTarget\.name\}\}"/.test(AP), '问054-13 approve：角色变更弹层副句已删，标题保留');
ok(!/转交接手人决定/.test(AP) && /\{\{ho\.reqBiz\}\} 条<\/text>/.test(AP), '问054-14 approve：「转交接手人决定」尾缀已删');
ok(!/停用时撤回/.test(AP) && /\{\{ho\.reqProfile\}\} 条<\/text>/.test(AP), '问054-15 approve：「停用时撤回」尾缀已删');
ok(!/点灰色数字可替换/.test(IM) && !/未识别到建龙价列/.test(IM), '问054-16 import：「点灰色数字可替换」与整行建龙价列灰字都不在（10-19 审核裁：与 P052 定稿预览对齐，整行删）');
ok(!/会一直留在记录里/.test(IM) && /title="处理完"/.test(IM), '问054-17 import：处理说明弹层副标题已删，标题保留');
// 保留项（不许误删）
ok(/这个月不用装订/.test(R('pages/binder/index.wxml')), '问054-18 binder：空态句按审核裁定保留');
const CU = R('pages/customer/index.wxml');
ok(/锁货锁价 · 款到先锁、暂不提货/.test(CU) && /数量实时变动，以实际发货为准/.test(CU), '问054-19 客户现货首屏冻结：原文不动');
const APJ = R('pages/approve/index.js');
ok(!/改后对方下次进入即按新角色/.test(APJ) && /title: '改角色'/.test(APJ) && /confirmText: '确定改'/.test(APJ), '问088E approve.js：改角色确认弹窗副句已删，只留确认句');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
