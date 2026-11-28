# C7E4E5 批 5-1、5-2 两道 preflight 闸（设计草稿 09-24，审核派；给代码抄进 lab/preflight.py，接在【五十一】后面，编号按当时顺延）
# 独立可跑：python3 docs/演练草稿-C7E4E5/preflight_E4_C7_gates.py（在项目根目录跑）。每道闸带反证：拿一段故意写坏的样本过同一个判据，必须红。
import os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
bad = 0
def fail(m):
    global bad; bad += 1; print('  ✗ ' + m)
def ok(m): print('  ✓ ' + m)
def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
def nocomment(s): return re.sub(r'/\*[\s\S]*?\*/', '', re.sub(r'(^|[^:\'"])//[^\n]*', r'\1', s))

# ─────────────────────────────────────────────────────────────
# 【E4】按 id 取 / 改：别人的单和不存在的单同一句「无权限或不存在」（E4 N-1，审核定；施工单 C7E4E5 5-1、断言 P-1 / P-2 / P-a）
#   ① api 里不许再出现 NOT_UNIT、NOT_YOURS 常量（引用和定义都算）；
#   ② 同一个动作函数里，既有说「不存在」的 fail，又有说「无权…」的 fail —— 两句能区分开，就能拿别人的单号试出存在不存在 → 红；
#   ③ 岗位整体拦截（「客户存货由库管确认」这类跟单子存不存在无关的）不算；真要两句并存的，进白名单并写理由。
E4_ALLOW = {
    # '函数名': '为什么两句并存不算泄露（审核认过才加）',
}
def e4_hits(src):
    src = nocomment(src)
    hits = []
    if re.search(r'\bNOT_(UNIT|YOURS)\b', src): hits.append('还有 NOT_UNIT / NOT_YOURS')
    parts = re.split(r'\n(?:async\s+)?function\s+(\w+)\s*\(', src)
    for i in range(1, len(parts), 2):
        name, body = parts[i], parts[i + 1]
        msgs = re.findall(r"fail\(\s*'([^']*)'", body) + re.findall(r"_fail:\s*'([^']*)'", body)
        nx = [m for m in msgs if '不存在' in m and m != '无权限或不存在']
        dn = [m for m in msgs if m.startswith('无权') and m != '无权限或不存在']
        if nx and dn and name not in E4_ALLOW:
            hits.append(name + '：「' + nx[0] + '」和「' + dn[0] + '」两句能区分')
    return hits

print('\n【E4】别人的单和不存在的单同一句（api、export、ai）')
h = e4_hits(rd('cloudfunctions/api/index.js')) + ['export ' + x for x in e4_hits(rd('cloudfunctions/export/index.js'))] + ['ai ' + x for x in e4_hits(rd('cloudfunctions/ai/index.js'))]   # 09-24 设计：ai 也扫——actApproveRisk 查出两句并存
if h: fail('这些地方还能区分「不存在」和「无权」：\n     ' + '\n     '.join(h[:20]))
else: ok('api、export、ai 里没有 NOT_UNIT / NOT_YOURS，没有一个函数两句并存（白名单 ' + str(len(E4_ALLOW)) + ' 个）')
# 反证
_BAD = "\nasync function actQX(me, e) {\n  if (!d) return fail('单据不存在');\n  if (d.o !== me.o) return fail('无权查看这张单');\n}\nconst NOT_UNIT = 'x';\n"
_h = e4_hits(_BAD)
if len(_h) == 2: ok('反证：故意写坏的样本（两句并存 + NOT_UNIT）判据照红')
else: fail('反证没红：判据失效（' + str(_h) + '）')

# ─────────────────────────────────────────────────────────────
# 【C7】状态统一（施工单 C7E4E5 5-2；d240 3-4、4-3）：
#   ① STATE_HOOK 至少含 16 个补挂的动作（改了单子状态却不挂钩子，stCode / 等谁就不跟着变）；
#   ② 服务端不许再写客户存货的旧字段 currentRole（统一读 st，state12 不读旧字段）
C7_NEED = ['updateMyPlan', 'fillLockTrucks', 'savePlanTrucks', 'uploadWarehouseBill', 'waiveWb', 'unwaiveWb', 'settleSale', 'settleSaleBatch', 'settleItem',
           'unsettleOrder', 'markSaleInvoice', 'resealOrder', 'reviewRetake', 'fixCustZone', 'noteCustMismatch', 'relinkPlan']
def c7_hits(src):
    hits = []
    m = re.search(r'const STATE_HOOK\s*=\s*\{([\s\S]*?)\n\};', src)
    keys = re.findall(r'^\s*([a-zA-Z]+)\s*:', m.group(1), re.M) if m else []
    miss = [k for k in C7_NEED if k not in keys]
    if not m: hits.append('找不到 STATE_HOOK')
    elif miss: hits.append('STATE_HOOK 还缺：' + '、'.join(miss))
    w = re.findall(r'currentRole:\s*[\'"a-zA-Z_]', nocomment(src))
    if w: hits.append('还有 ' + str(len(w)) + ' 处写 currentRole')
    return hits

print('\n【C7】STATE_HOOK 含 16 个补挂动作；不再写 currentRole')
h = c7_hits(rd('cloudfunctions/api/index.js'))
if h: fail('；'.join(h))
else: ok('STATE_HOOK 16 个都在；api 里没有写 currentRole 的地方')
_BAD = "const STATE_HOOK = {\n  submitPlan: [],\n};\nfunction f(){ db.update({ data: { currentRole: 'keeper' } }); }\n"
_h = c7_hits(_BAD)
if len(_h) == 2: ok('反证：缺钩子 + 写 currentRole 的样本判据照红')
else: fail('反证没红：判据失效（' + str(_h) + '）')

print('\n' + (f'✗ 共 {bad} 条要处理。' if bad else '✓ 两道闸都过。'))
sys.exit(1 if bad else 0)
