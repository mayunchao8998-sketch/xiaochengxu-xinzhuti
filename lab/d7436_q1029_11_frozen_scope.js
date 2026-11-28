// -*- coding: utf-8 -*-
// d7436 · 问1029-11：改动范围守卫——只许动「工具描述／选工具词表／守则」这三层的承载文件，冻结区和别的层一字不动——
//  ①相对 HEAD 的改动文件里没有冻结区：pages/wxtask、utils/role.js（ROLE_TABS）、看板首屏、aiask 外观、route.js、policy.js、aitrade、示范库、miniprogram 目录整个
//  ②toolcfg.js、toolcfg_act.js 不引 route／policy／示范库／aitrade（新模块不借道改别的层）③toolsel.js 对基线的行为：不传 cfg 时 create 结果与旧代码一致（d7430 全量核）这里只核模块常量仍原样导出
//  ④守则、示范条数不加：基线 agentSystem 各岗位总长与 HEAD 一致（git show 取旧文件比）。反证 D7436_MUT：touch（把 role.js 算进改动）、grow（守则总长比旧多）必须变红。
const path = require('path'), cp = require('child_process'), fs = require('fs');
const L = require('./d743x_lib');
L.boot();
const MUT = process.env.D7436_MUT || '';
const c = L.counter();
const sh = (a, o) => cp.spawnSync('git', a, Object.assign({ cwd: L.ROOT, encoding: 'utf8' }, o || {})).stdout || '';
const changed = sh(['diff', '--name-only', 'HEAD']).split('\n').concat(sh(['ls-files', '--others', '--exclude-standard']).split('\n')).filter(Boolean).concat(MUT === 'touch' ? ['miniprogram/utils/role.js'] : []);
const FROZEN = [/^miniprogram\//, /(^|\/)pages\/wxtask\//, /utils\/role\.js$/, /cloudfunctions\/ai\/route\.js$/, /cloudfunctions\/ai\/policy\.js$/, /cloudfunctions\/ai\/aitrade/, /cloudfunctions\/ai\/(demo|shots|fewshot)/];
// 代码已提交后工作区干净：落地提交（b1dd623df，问1029-11 落地）对其前一提交的改动＝这一件的改动范围，守卫对它同样生效
const LAND = sh(['diff', '--name-only', 'b1dd623df^', 'b1dd623df']).split('\n').filter(Boolean);
c.ok(LAND.length > 0, '①落地提交改动范围取得到（' + LAND.length + ' 个文件；取不到＝守卫空转）');
changed.push.apply(changed, LAND);
const hit = changed.filter(f => FROZEN.some(re => re.test(f)));
c.ok(hit.length === 0, '①改动文件里没有冻结区／别的层（共 ' + changed.length + ' 个改动文件' + (hit.length ? '，碰了：' + hit.join('、') : '') + '）');
c.ok(changed.some(f => /cloudfunctions\/ai\/toolcfg\.js$/.test(f)), '①改动里有 toolcfg.js（守卫不是空转）');
['toolcfg.js', 'toolcfg_act.js'].forEach(f => { const s = fs.readFileSync(path.join(L.AI, f), 'utf8'); c.ok(!/require\(['"]\.\/(route|policy|aitrade|demo|fewshot|shots)/.test(s), '②' + f + ' 不引 route／policy／示范库／aitrade'); });
const TSm = require(path.join(L.AI, 'toolsel.js'));
c.ok(TSm.CATALOG && TSm.KW && TSm.OF_CAT && TSm.TYPO && typeof TSm.create === 'function', '③toolsel 仍照旧导出 CATALOG／KW／OF_CAT／TYPO／create');
const { load } = require('./load'); load('cloudfunctions/ai/index.js');
const A = require(path.join(L.AI, 'assistant.js'));
const oldSrc = sh(['show', 'HEAD:cloudfunctions/ai/assistant.js'], { maxBuffer: 256 * 1024 * 1024 });
const tmp = path.join(L.AI, '__d7436_old_assistant.js'); fs.writeFileSync(tmp, oldSrc); process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) {} });
const OLD = require(tmp);
L.ROLES.forEach(role => { const nw = A.agentSystem({ role }, {}), od = OLD.agentSystem({ role }); const a = nw.length + (MUT === 'grow' ? 9 : 0); c.ok(a <= od.length && nw === od, '④' + role + ' 岗位：基线守则全文与 HEAD 一字不差（' + nw.length + ' 字）'); });
if (!MUT) L.needRed(c, __filename, 'D7436_MUT', ['touch', 'grow']);
c.end();
