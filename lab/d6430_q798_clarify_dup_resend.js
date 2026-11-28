// -*- coding: utf-8 -*-
// 问798②③（11-08 真机）：「盘螺 Φ6 的价格走势怎么看」→ 追问「查哪个规格？」
//   ②标题（选项组 lead）与正文是同一句，要只显示一次；③选完规格后不再追加整句用户气泡，只带所选项沿用已发问句续答。
//   只改前端输出层／界面层（pages/aiask），不为该句特判；反证：把修法撤掉本演练必红。
const fs = require('fs'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..');
const { loadPage } = require('./_n15_fake.js');
const PK = require('../miniprogram/pages/aiask/pk.js');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } else console.log('✓ ' + name); };
const F = 'miniprogram/pages/aiask/index.js';
const src = fs.readFileSync(path.join(root, F), 'utf8');

// ② 去重：正文与 lead 同句（忽略空白标点）→ lead 去掉；不同句 → 原样保留（不按具体句子特判）
const pk = { kind: 'ask', lead: '查哪个规格？', pid: 'P', opts: [{ oid: 'o1', t: '盘螺Φ6', send: '盘螺 Φ6 的价格走势怎么看（盘螺Φ6）', act: 'send' }] };
ok('②正文＝标题 → 标题不再显示', PK.dedupLead(pk, '查哪个规格？').lead === '');
ok('②忽略空白与标点差异', PK.dedupLead(pk, ' 查哪个规格 ').lead === '');
ok('②换一句别的追问同样去重（非特判）', PK.dedupLead({ kind: 'ask', lead: '要看哪一段时间？', opts: pk.opts }, '要看哪一段时间').lead === '');
ok('②正文与标题不同 → 标题保留', PK.dedupLead(pk, '这个规格有两种可能').lead === '查哪个规格？');
ok('②无 pk 或无 lead 原样返回', PK.dedupLead(null, 'x') === null && PK.dedupLead({ opts: [] }, 'x').lead === undefined);
ok('②不改原对象', (() => { const p2 = Object.assign({}, pk); PK.dedupLead(p2, '查哪个规格？'); return p2.lead === '查哪个规格？'; })());
ok('②回答与拒答两处出口都过 dedupLead', (src.match(/PK\.dedupLead\(/g) || []).length === 2);

// ③ 选完规格：不新增用户气泡，续答带 pid／oid 与完整问句
const mkPage = (code) => loadPage(F, {}, undefined, code || undefined);   // 问953：改过的源码直接传入，不再写 miniprogram 里的临时文件（冻结目录会被算进哈希）
const tap = (pg, kind) => {
  const runs = [];
  pg.run = (req, ut) => { runs.push([req, ut]); };
  pg.data.thinking = false; pg.data.typing = false; pg.data.usedUp = false;
  pg.data.msgs = [{ id: 'm1', who: 'me', text: '盘螺 Φ6 的价格走势怎么看' }, { id: 'm2', who: 'ai', kind: 'answer', text: '查哪个规格？', pk: Object.assign({}, pk, { kind }), done: true }];
  pg.tapPick({ currentTarget: { dataset: { id: 'm2' } }, detail: { oid: 'o1' } });
  return runs;
};
{
  const { pg } = mkPage();
  const r = tap(pg, 'ask');
  ok('③选完规格发了一次续答', r.length === 1);
  ok('③不追加用户气泡（userText 为空）', r[0][1] === null);
  ok('③续答带 pid／oid 与所选规格', r[0][0].pick && r[0][0].pick.pid === 'P' && r[0][0].pick.oid === 'o1' && /盘螺Φ6/.test(r[0][0].question));
  ok('③这一组收成一行（pkSel）', pg.data.msgs[1].pkSel === 'o1');
  const { pg: pg2 } = mkPage();
  const r2 = tap(pg2, 'next');
  ok('③非澄清类（接着问）照旧显示所选问句', r2.length === 1 && r2[0][1] === r2[0][0].question);
}
// 反证：撤掉 ③ 修法 → 会追加整句气泡；撤掉 ② → 标题照留
{
  const old3 = src.replace("m.pk.pid && m.pk.kind === 'ask' ? null : q)", 'q)');
  ok('反证③：撤修法后源码确有变化', old3 !== src);
  const { pg } = mkPage(old3);
  const r = tap(pg, 'ask');
  ok('反证③：撤修法 → 追加整句气泡（本演练必红）', r.length === 1 && r[0][1] === r[0][0].question && /盘螺Φ6/.test(r[0][1]));
  const raw = PK.ofServer({ kind: 'ask', lead: '查哪个规格？', pid: 'P', opts: [{ oid: 'o1', t: '盘螺Φ6', send: 'x', act: 'send' }] });
  ok('反证②：不过 dedupLead 时服务端下发的标题与正文同句并存（即真机所见重复）', raw.lead === '查哪个规格？' && PK.dedupLead(raw, '查哪个规格？').lead === '');
  const old2 = src.split('PK.dedupLead(').join('((p) => p)(');
  ok('反证②：撤掉出口调用后源码不再含 dedupLead 调用（本演练第 7 条必红）', (old2.match(/PK\.dedupLead\(/g) || []).length === 0);
}
console.log(bad ? '✗ d6430 ' + bad + ' 项失败／共 ' + n : '✓ d6430 问798 澄清重复与重发 ' + n + ' 项全过');
process.exit(bad ? 1 : 0);
