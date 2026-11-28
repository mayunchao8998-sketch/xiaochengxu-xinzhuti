# -*- coding: utf-8 -*-
# 问904 基线：把云端只读取出的 ailogs（action=assistant，近 7 天）按会话、轮次排成表，并按问197 分层统计。
# 用法：python3 lab/aieval/base904.py <ailogs.json> <输出.md>
import io, json, sys, re, datetime
src, out = sys.argv[1], sys.argv[2]
rows = json.load(io.open(src, encoding='utf-8'))
rows.sort(key=lambda r: r['at']['$date'])
REF = re.compile(r'^(明天|后天|那|这个|它|给我具体|详情|还有|再|上面|刚才)|呢$|^(本周|本月|昨天|今天)[的]?(出|入|库存)?')
def q_of(r):
    for c in r.get('calls') or []:
        if c.get('prompt'): return c['prompt'].replace('\n', ' ')
    return ''
def layer(r):
    g = r.get('guard') or ''; e = r.get('err') or ''
    if g.startswith('pick-') or '选项已失效' in e: return '界面/上下文没接上（点选过期）'
    if '超时' in e or 'timeout' in e: return '模型思考超时（空着）'
    if g in ('data-fallback', 'route-fallback') or r.get('fallback'): return '模型思考超时（程序兜底出数，慢）'
    if (r.get('ms') or 0) > 15000: return '慢（模型思考，>15 秒）'
    return ''
def steps(r):
    s = []
    for c in r.get('calls') or []:
        for g in c.get('segs') or []:
            s.append('%s%s %.1fs' % (g.get('k'), ('·' + g['tools']) if g.get('tools') else '', (g.get('ms') or 0) / 1000.0))
        if not c.get('segs') and c.get('ms'): s.append('%s %.1fs' % (c.get('model') or '模型', c['ms'] / 1000.0))
    return '；'.join(s) if s else '无'
sess = []; last = None; n = 0; line = []
for r in rows:
    at = r['at']['$date']
    if last is None or at - last > 30 * 60 * 1000: sess.append(0); n = 0
    n += 1; last = at
    r['_s'] = len(sess); r['_n'] = n
cnt = {}; tot = len(rows)
md = ['# 问904 基线：近 7 天真实提问（ailogs，云端只读）', '', '数据范围：action=assistant，%s 起共 %d 条；全部来自运维账号（线上目前只有这一个账号在问），会话按「间隔>30 分钟」切。' % ('2026-11-04', tot), '',
      '「数对不对」列：本表只能看到留痕里的工具和耗时，没有程序独立重算的标准答案，故一律写「未独立核」；重放脚本 run904.js 才逐轮比数。', '',
      '| 会话 | 轮 | 时间 | 问句 | 答出 | 总耗时 | 各步耗时 | 工具 | 数对不对 | 指代 | 层 |', '|---|---|---|---|---|---|---|---|---|---|---|']
for r in rows:
    at = datetime.datetime.fromtimestamp(r['at']['$date'] / 1000).strftime('%m-%d %H:%M:%S')
    q = q_of(r); L = layer(r)
    ans = '是' if r.get('ok') and (r.get('chars') or 0) > 0 or (r.get('ok') and not r.get('err')) else '否'
    if r.get('ok') is False: ans = '否'
    tools = (r.get('intent') or '') or '—'
    ref = '是' if (REF.search(q) and r['_n'] > 1) else ('—' if not q else '否')
    ok_n = '未独立核' if ans == '是' else '—'
    if q in ('明天呢',) and 'getMyPlans' in tools: L = (L + '＋' if L else '') + '选错工具／指代没接上（「明天呢」问的是出库，走了提货计划）'
    if q == '给我具体详情' and tools == 'chat': L = (L + '＋' if L else '') + '上下文没接上（没取数，纯聊）'
    cnt[L or '正常'] = cnt.get(L or '正常', 0) + 1
    md.append('| S%d | %d | %s | %s | %s | %.1f 秒 | %s | %s | %s | %s | %s |' % (r['_s'], r['_n'], at, q[:28] or '（快路径）', ans, (r.get('ms') or 0) / 1000.0, steps(r), tools, ok_n, ref, L or ''))
ms = sorted([(r.get('ms') or 0) for r in rows if r.get('ok') and (r.get('ms') or 0) > 1500])
p = lambda a, x: a[min(len(a) - 1, int(len(a) * x))] / 1000.0 if a else 0
md += ['', '## 分层统计', '', '| 层 | 条数 |', '|---|---|'] + ['| %s | %d |' % (k, v) for k, v in sorted(cnt.items(), key=lambda x: -x[1])]
md += ['', '答出且走了模型（>1.5 秒）的 %d 条：p50 %.1f 秒，p95 %.1f 秒。' % (len(ms), p(ms, .5), p(ms, .95))]
io.open(out, 'w', encoding='utf-8').write('\n'.join(md) + '\n')
print('\n'.join(md[-14:]))
