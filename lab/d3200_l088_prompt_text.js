// d3200 · 问088 I 批·守则措辞同长度替换：L002 L011 L018 L023 L024 L030 L162
// 守则长度只许持平或缩短（各岗位 agentSystem、GUIDE_DELTA、示范条数不增）。反证：MUT 撤回任一处，对应断言变红。
const L = require('./lib_d313x');
const A = 'cloudfunctions/ai/assistant.js', S = 'cloudfunctions/ai/style.js';
L.mutate({
  L002: [S, '只回是否而两数对不上，给倾向加依据。', ''],
  L011: [S, '被骂不松口、口径不变；', ''],
  L024: [S, '被批问「我不行吗」，一句承接再回事实。', ''],
  L018: [S, '建议末尾加一句最强反面理由，须出自工具结果。', ''],
  L023: [A, '(ROLE_LINE[me.role] || \'\')', '\'\''],
  L030: [S, '（手机上多一句多一屏）', ''],
  L162: [A, '查数、报行情三四句；写材料、讲步骤、解释原因可到十来句。', '查数、报行情 150 字上下；写材料、讲步骤、解释原因可以写到 400–600 字。']
});
require('./load');
const a = require('../cloudfunctions/ai/assistant.js'), g = require('../cloudfunctions/ai/guide.js');
const BASE = { boss: 4442, admin: 4258, keeper: 4274, purchase: 4271, sales: 4327, guest: 4236 };
const sys = r => a.agentSystem({ role: r, name: '测试' });
Object.keys(BASE).forEach(r => L.ok(sys(r).length <= BASE[r], '1 ' + r + ' 守则字数 ' + sys(r).length + ' ≤ 改前 ' + BASE[r]));
L.ok(String(g.GUIDE_DELTA).length <= 548, '2 GUIDE_DELTA 字数不增');
L.ok(JSON.parse(L.fs.readFileSync(L.path.join(L.ROOT, 'cloudfunctions/ai/guide_shots.json'), 'utf8')).length === 90, '3 示范条数 90 不变');
['boss', 'keeper', 'sales', 'guest'].forEach(r => {
  const s = sys(r);
  L.ok(/只回是否而两数对不上，给倾向加依据/.test(s) && !/各有利弊，请您自行判断/.test(s), '4 L002 ' + r + ' 单字回答遇两账对不上改给倾向加依据');
  L.ok(/被骂不松口、口径不变/.test(s), '5 L011 ' + r + ' 被骂不松口');
  L.ok(/被批问「我不行吗」，一句承接再回事实/.test(s), '6 L024 ' + r + ' 被批先承接再回事实');
  L.ok(/手机上多一句多一屏/.test(s) && /正文再串一遍会对不上/.test(s), '7 L030 ' + r + ' 硬规则带「为什么」');
});
L.ok(/最强反面理由，须出自工具结果/.test(sys('boss')) && !/最强反面理由/.test(sys('keeper')), '8 L018 反面理由只给领导');
const R = { boss: '出账顾问', admin: '运维助手', keeper: '仓位助手', purchase: '采购参谋', sales: '报价参谋', guest: '帮提计划的助手' };
Object.keys(R).forEach(r => L.ok(sys(r).indexOf('你是' + R[r]) > 0, '9 L023 ' + r + ' 岗位一句角色'));
['boss', 'sales'].forEach(r => L.ok(/三四句/.test(sys(r)) && !/150 字|400–600 字|400 字/.test(sys(r)), '10 L162 ' + r + ' 长度写成几句话、不写字数'));
L.ok(/当前用户岗位/.test(sys('boss')), '11 岗位标记不丢（各演练桩靠它识别 system）');
L.done(__filename, { L002: 1, L011: 1, L024: 1, L018: 1, L023: 1, L030: 1, L162: 1 });
