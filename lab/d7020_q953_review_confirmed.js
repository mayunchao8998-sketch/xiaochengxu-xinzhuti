// d7020 · 问953 审查裁定（11-12）确认项：①staleRangeFix 只换过期段、同轮别的工具真数保留；②rescue.garbage 不把 markdown 标记当乱码；
//   ③followups「上月同期」近 7 天对 7 天、整月对整月仍月末对月末，且追问标签带上 month／days／period。
// 反证：撤掉任一修法，对应断言必须变红。
const L = require('./lib_d313x');
L.mutate({
  stale_all: ['cloudfunctions/ai/assistant.js', "return rest && /\\d/.test(rest) ? head + '\\n' + rest : head;", 'return head;'],
  stale_keep_all: ['cloudfunctions/ai/assistant.js', 'ns.every(v => truth.has(norm(v)))', 'true'],
  md: ['cloudfunctions/ai/rescue.js', "()\\-*#_`~>|]/g) || []).length < 3", "()\\-]/g) || []).length < 3"],
  span7: ['cloudfunctions/ai/followups.js', 'if (whole || dn(a[0], a[1]) === dn(f, t)) return a;', 'return a;'],
  label: ['cloudfunctions/ai/followups.js', "a.days ? '近 ' + a.days + ' 天'", "a.days ? '' "]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), R = require('../cloudfunctions/ai/rescue.js'), FU = require('../cloudfunctions/ai/followups.js');
const O = (tool, args, result) => ({ tool, args, result });
const some = { text: 'x', data: { rows: 3 }, table: [{ a: 1 }] }, none = { text: '没有符合条件的出库', data: {}, table: [] };
// ① staleRangeFix
const stock = O('getStock', {}, { text: '库存', data: { total: 88.2 }, table: [{ spec: 'A', t: 88.2 }] });
const outs2 = [O('getOutbound', { from: '2026-10-01', to: '2026-10-31' }, some), O('getOutbound', { from: '2026-11-01', to: '2026-11-12' }, none), stock];
const txt = '当前库存88.2吨。上月出库1234吨，本月出库5678吨。';
const f1 = A.staleRangeFix(outs2, txt);
L.ok(/没查到符合条件的数据/.test(f1) && /88\.2/.test(f1), '1 同轮别的工具的真数（库存 88.2）保留：' + f1);
L.ok(!/1234|5678/.test(f1), '2 过期区间的数（1234、5678）删掉：' + f1);
const f3 = A.staleRangeFix(outs2.slice(0, 2), txt);
L.ok(/没查到符合条件的数据/.test(f3) && !/\d{3,}/.test(f3.replace(/\d{4}-\d{2}-\d{2}/g, '')), '3 【反向】只有这一个工具：照旧整段换，不留旧数：' + f3);
// ② garbage
L.ok(R.garbage('现在库存多少', '**好的**') === false && R.garbage('现在库存多少', '### 嗯') === false, '4 「**好的**」「### 嗯」是排版，不算乱码');
L.ok(R.garbage('现在库存多少', '＠＃￥％……嗯嗯') === true, '5 【反向】真乱码「＠＃￥％……嗯嗯」照判乱码');
// ③ followups
const INTENTS = A.INTENTS;
const bd = args => FU.build({ role: 'boss' }, [O('getOutbound', args, { text: 'x', table: [{ a: 1 }] })], { INTENTS, qText: '', unitBoss: false, mode: '分析', today: '2026-11-30' });
const cmp = l => l.filter(x => x.t === '和上月同期比')[0];
const sp = a => { const c = cmp(bd(a)); return c && c.calls.map(k => k.args.from + '~' + k.args.to).join('｜'); };
const dn = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
const c7 = cmp(bd({ days: 7 })), g = c7 && c7.calls.map(k => dn(k.args.from, k.args.to));
L.ok(g && g[0] === 7 && g[1] === 7, '6 近 7 天对上月同一段也是 7 天（不是 8 天）：' + JSON.stringify(g));
L.ok(sp({ month: '2026-10' }) === '2026-10-01~2026-10-31｜2026-09-01~2026-09-30' && sp({ month: '2026-11' }) === '2026-11-01~2026-11-30｜2026-10-01~2026-10-31', '7 【反向】整月对整月仍月末对月末：' + sp({ month: '2026-10' }) + ' ／ ' + sp({ month: '2026-11' }));
const lab = a => bd(a).map(x => x.q || x.text || x.t).join('|') + JSON.stringify(bd(a).map(x => x.label || ''));
const hasTxt = (a, re) => JSON.stringify(bd(a)).search(re) >= 0;
L.ok(hasTxt({ days: 7 }, /近 7 天/), '8 追问标签带上「近 7 天」');
L.ok(hasTxt({ period: 'week' }, /本周/) && hasTxt({ month: '2026-10' }, /2026-10/), '9 标签带上「本周」「2026-10」');
L.done(__filename, { stale_all: 1, stale_keep_all: 1, md: 1, span7: 1, label: 1 });
