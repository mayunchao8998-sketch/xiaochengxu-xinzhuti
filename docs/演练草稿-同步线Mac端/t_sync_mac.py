#!/usr/bin/env python3
# 同步线 Mac 端（S4、S7～S10、S12、S13）检查草稿——设计 09-24；审核派
# 依据：docs/演练断言-同步线Mac端-20260924.md。只读：只读脚本源码、只在临时目录造文件，不碰正式总表、不跑 --apply（D20）
# 用法：python3 t_sync_mac.py [脚本目录]   默认核正式目录；传 S2 改好副本的目录就核副本
import os, re, sys, glob
D = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Desktop/厂边库/04-库存台账')
bad = 0
def ok(c, m):
    global bad
    print(('  ✅ ' if c else '  ❌ ') + m)
    if not c: bad += 1
def src(name):
    p = os.path.join(D, name)
    return open(p, encoding='utf-8').read() if os.path.exists(p) else ''
ALL = '\n'.join(open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(D, '*.py')))
print('【同步线 Mac 端】核的目录：' + D)

# ───────────── S4 / S7 按行为判（09-24 晚补，审核派；另一助手在 S2 副本里做，名字代码定——改下面三个入口名即可）─────────────
# 约定的最小入口（放在脚本目录里）：
#   photo_archive.py：sync_photos(root, items, fetch) → 汇总；rebuild_index(root) → 索引 dict（同时写 photo_index.json）
#       items：[{bizType, bizId, vehicleId, group, verId, fileID, name, voided}]；fetch(fileID) → bytes，失败抛异常
#       root 下：photo_events.jsonl（只追加）、photo_index.json（重放得到）、_未归档.json、_作废/、_历史版/
#   sync_status.py：status_card(day, facts) → 纯文本；acceptance(days) → {'accepted': bool, 'streak': int}
#       facts：{trusted, written, in_w, out_w, red, reason}；days：[{day, pass, fresh}]
# 全部在临时目录里造，不碰正式总表、不跑 --apply
import importlib.util, json, shutil, tempfile
def mod(name):
    p = os.path.join(D, name + '.py')
    if not os.path.exists(p): return None
    sp = importlib.util.spec_from_file_location(name + '_t', p); m = importlib.util.module_from_spec(sp)
    sys.path.insert(0, D)
    try: sp.loader.exec_module(m)
    except Exception as e: print('  （载入 ' + name + ' 出错：' + str(e)[:80] + '）'); return None
    finally: sys.path.pop(0)
    return m
def events(root):
    f = os.path.join(root, 'photo_events.jsonl')
    return [json.loads(l) for l in open(f, encoding='utf-8') if l.strip()] if os.path.exists(f) else []
def kinds(root): return [e.get('event') or e.get('type') or e.get('kind') for e in events(root)]
def walk(root, sub): return [f for dp, dn, fn in os.walk(os.path.join(root, sub)) for f in fn] if os.path.isdir(os.path.join(root, sub)) else []

print('\nS4 照片四漏口（按行为）')
PA = mod('photo_archive')
ok(PA is not None and hasattr(PA, 'sync_photos') and hasattr(PA, 'rebuild_index'), 'S4 入口：photo_archive.sync_photos / rebuild_index 在（名字代码定，改这里）')
def _s4():
    R = tempfile.mkdtemp(prefix='s4_')
    got = []
    def fetch(fid):
        got.append(fid)
        if fid.startswith('BAD'): raise IOError('下载失败（演练）')
        return ('content-' + fid).encode()
    base = dict(bizType='out', bizId='SJTH-T-01', vehicleId='V1', group='车尾', name='出库-客户甲-20260924-SJTH-T-01-晋A11111-车尾')
    it1 = dict(base, verId=1, fileID='cloud://a1', voided=False)
    PA.sync_photos(R, [it1], fetch)
    ev0 = open(os.path.join(R, 'photo_events.jsonl'), 'rb').read() if os.path.exists(os.path.join(R, 'photo_events.jsonl')) else b''
    # P-2：补拍新版（同车同组 verId 2、不同 fileID，文件名一样）
    it2 = dict(base, verId=2, fileID='cloud://a2', voided=False)
    PA.sync_photos(R, [it1, it2], fetch)
    ok(got.count('cloud://a1') == 1 and got.count('cloud://a2') == 1, 'P-2 按 fileID 判重：同一张不下第二次，补拍新版（文件名一样）照下（下载：' + '、'.join(got) + '）')
    ok(len(walk(R, '_历史版')) >= 1 and 'moved' in kinds(R), 'P-2 旧版挪 _历史版/，追加 moved 事件（_历史版 ' + str(len(walk(R, '_历史版'))) + ' 个）')
    ev1 = open(os.path.join(R, 'photo_events.jsonl'), 'rb').read() if os.path.exists(os.path.join(R, 'photo_events.jsonl')) else b''
    ok(len(ev0) > 0 and ev1.startswith(ev0) and len(ev1) > len(ev0), 'P-3 photo_events.jsonl 只追加：第二次跑后前面的字节一个没变')
    # P-3：删索引重建，结果一样
    ip = os.path.join(R, 'photo_index.json')
    idx0 = json.load(open(ip, encoding='utf-8')) if os.path.exists(ip) else None
    if os.path.exists(ip): os.remove(ip)
    idx1 = PA.rebuild_index(R)
    ok(idx0 is not None and idx1 == idx0, 'P-3 删掉 photo_index.json → 从事件日志重放，和删之前一样')
    # P-1：作废单照片照取，进 _作废/，追加 voided + moved
    it3 = dict(base, bizId='SJTH-T-02', verId=1, fileID='cloud://v1', voided=True, name='出库-客户甲-20260924-SJTH-T-02-晋A22222-车头')
    PA.sync_photos(R, [it1, it2, it3], fetch)
    ok('cloud://v1' in got and len(walk(R, '_作废')) >= 1 and 'voided' in kinds(R), 'P-1 作废单照片照取，放 _作废/，追加 voided（和 moved）')
    # P-4：失败进未归档，补成功追加 fetched / placed、出清单
    it4 = dict(base, bizId='SJTH-T-03', verId=1, fileID='BAD-1', voided=False, name='出库-客户甲-20260924-SJTH-T-03-晋A33333-车尾')
    PA.sync_photos(R, [it4], fetch)
    un = os.path.join(R, '_未归档.json'); pend = json.load(open(un, encoding='utf-8')) if os.path.exists(un) else []
    ok('archive_failed' in kinds(R) and 'BAD-1' in json.dumps(pend, ensure_ascii=False), 'P-4 下载失败：追加 archive_failed，进 _未归档.json')
    fetch_ok = lambda fid: ('content-' + fid).encode()
    n0 = len(events(R)); PA.sync_photos(R, [it4], fetch_ok)
    pend2 = json.load(open(un, encoding='utf-8')) if os.path.exists(un) else []
    k2 = [e.get('event') or e.get('type') or e.get('kind') for e in events(R)[n0:]]
    ok('BAD-1' not in json.dumps(pend2, ensure_ascii=False) and ('fetched' in k2 or 'placed' in k2), 'P-4 补成功：追加 fetched / placed，从未归档清单里出来')
    # 反证：按文件名判重的实现会把补拍新版跳过——上面 P-2 的下载计数会只有 1 个，照红
    shutil.rmtree(R, ignore_errors=True)
if PA is not None and hasattr(PA, 'sync_photos'):
    try: _s4()
    except Exception as e: ok(False, 'S4 跑崩了（实现抛错，不是断言的事）：' + repr(e)[:120])

print('\nS7 同步状态卡 / 验收计数（按行为）')
SS = mod('sync_status')
ok(SS is not None and hasattr(SS, 'status_card') and hasattr(SS, 'acceptance'), 'S7 入口：sync_status.status_card / acceptance 在（名字代码定，改这里）')
if SS is not None and hasattr(SS, 'status_card'):
    t_bad = SS.status_card('2026-09-24', dict(trusted=False, written=False, in_w=12.345, out_w=8.765, red=True, reason='撞键'))
    t_nw = SS.status_card('2026-09-24', dict(trusted=True, written=False, in_w=12.345, out_w=8.765, red=True, reason='本批未写'))
    t_ok = SS.status_card('2026-09-24', dict(trusted=True, written=True, in_w=12.345, out_w=8.765, red=False, reason=''))
    ok(str(t_ok).splitlines()[0].startswith('■ 同步状态 · 2026-09-24'), 'H-1 状态卡第一行「■ 同步状态 · 日期」')
    ok('12.345' not in t_bad and '8.765' not in t_bad and '—' in t_bad, 'H-2 数据不可信（撞键等）：今日入 / 出写「—」，不写数')
    ok('12.345' in t_nw and '本批未写入' in t_nw, 'H-2 数据可信只是没写：照写数，标「本批未写入」')
    ok('本批未写入' not in t_ok and '12.345' in t_ok, 'H-2 反证：正常写了的日子不标「本批未写入」')
if SS is not None and hasattr(SS, 'acceptance'):
    D7 = [dict(day='09-%02d' % (d + 1), **{'pass': True, 'fresh': True}) for d in range(7)]
    ok(SS.acceptance(D7).get('accepted') is True, 'H-3 连着 7 个验收通过日：验收')
    ok(SS.acceptance(D7[:6]).get('accepted') is False, 'H-3 反证：只有 6 天不算')
    mid = D7[:3] + [dict(day='09-04', **{'pass': False, 'fresh': True})] + D7[3:]
    ok(SS.acceptance(mid).get('accepted') is False and SS.acceptance(mid).get('streak') == 4, 'H-3 中间一天红（撞键、缺货权，只算「有新鲜取数日」）：连续清零，从后面重算（streak 4）')
ok(re.search(r'shadow|影子', src('daily_sync.py')) is not None, 'H-4（静态，脚本定型后改动态）：daily_sync 有影子模式——只算不写；动态核要在副本上跑一轮、总表 sha256 不变')

print('\nS8 绿灯写表')
ok(re.search(r'green|绿灯', ALL) is not None and re.search(r'yellow|黄灯', ALL) is not None, 'W-1 绿灯写、黄灯列待核、红灯整批停')
ok('lineId' in ALL, 'W-2 重复跑不重记：按 S3 稳定键（orderId / lineId / rev）认同一行')

print('\nS9 回款')
sff = src('sync_from_flow.py')
ok(not re.search(r"O_PAY\s*,\s*'已回款'", sff), 'R-1 补录行不写死「已回款」')
ok('人工' in sff and ('只读' in sff or '绝不改' in sff), 'R-2 总表人工填过的 R 值不清、不改（只读来比）')

print('\nS10 5 张云端已不存在的照片结案')
ok('missing_in_cloud' in ALL and 'closed' in ALL, 'X-2 本地没有等价件的追加 missing_in_cloud + closed，状态卡不再每天报失败')

print('\nS12 指导价页扩容')
cols = src('cols.py')
m = re.search(r'PRICE_ROW_MIN,\s*PRICE_ROW_MAX\s*=\s*\d+,\s*(\d+)', cols) or re.search(r'^PRICE_ROW_MAX\s*=\s*(\d+)', cols, re.M)
mx = int(m.group(1)) if m else 0
ok(mx >= 1000, 'Q-1 cols.PRICE_ROW_MAX 放大到 1000（现在 ' + str(mx) + '）')
ok(os.path.exists(os.path.join(D, 'expand_price_range.py')), 'Q-1 有扩容脚本 expand_price_range.py（清点 470 处、逐格证明、原子替换）')
ok('formula_cap_mismatch' in ALL, '写表脚本动手前都核「公式上限 = PRICE_ROW_MAX」，对不上就停')

print('\nS13 每日报价页配对（按行为：拿 09-11 以后的新写法真登一遍）')
C = mod('cols')
NEW = [dict(cat='螺纹钢', spec='Φ25', dia=25, mill=3165), dict(cat='螺纹钢', spec='Φ14', dia=14, mill=3245), dict(cat='盘螺', spec='Φ8（盘螺）', dia=8, mill=3305),
       dict(cat='盘螺', spec='Φ10（盘螺）', dia=10, mill=3305), dict(cat='高线', spec='Φ6（高线）', dia=6, mill=3405)]   # 09-22 真导出里的写法
OLD = [dict(cat='螺纹钢', spec='25mmHRB400E', mill=3100), dict(cat='盘螺', spec='8-10mm', mill=3200), dict(cat='高线', spec='6mmHPB300', mill=3300)]
if C is not None and hasattr(C, 'log_daily_quote') and hasattr(C, 'daily_unmatched'):
    import openpyxl
    def cell(wb, date, col):
        ws = wb[C.DAILY]; hdr = {ws.cell(row=C.DAILY_HEADER_ROW, column=j).value: j for j in range(1, ws.max_column + 1)}
        for r in range(C.DAILY_FIRST_ROW, ws.max_row + 1):
            if str(ws.cell(row=r, column=1).value)[:10] == date: return ws.cell(row=r, column=hdr.get(col, 0) or 1).value if hdr.get(col) else None
        return None
    wb = openpyxl.Workbook(); C.log_daily_quote(wb, '2026-09-22', NEW)
    ok(cell(wb, '2026-09-22', '螺纹Φ25') == 3165 and cell(wb, '2026-09-22', '螺纹Φ14') == 3245, 'D-1 新写法「Φ25」「Φ14」登进「螺纹Φ25」「螺纹Φ14」（现在 ' + str(cell(wb, '2026-09-22', '螺纹Φ25')) + '）')
    ok(cell(wb, '2026-09-22', '盘螺Φ8-10') == 3305 and cell(wb, '2026-09-22', '高线Φ6') == 3405, 'D-1 新写法「Φ8（盘螺）」「Φ10（盘螺）」同价 → 「盘螺Φ8-10」；「Φ6（高线）」→「高线Φ6」')
    um = C.daily_unmatched(NEW)
    ok('螺纹Φ25' not in um and '盘螺Φ8-10' not in um, 'D-1 daily_unmatched 不再把新写法报成对不上（现在报：' + '、'.join(um[:6]) + '）')
    wb2 = openpyxl.Workbook(); C.log_daily_quote(wb2, '2026-09-09', OLD)
    ok(cell(wb2, '2026-09-09', '螺纹Φ25') == 3100 and cell(wb2, '2026-09-09', '盘螺Φ8-10') == 3200, 'D-2 反证：9-10 以前的老写法照旧登得上（不回归）')
    ok(cell(wb, '2026-09-22', '螺纹Φ32') in (None, '') and '螺纹Φ32' in C.daily_unmatched(NEW),
       'D-3 反证：当天没给的档（Φ32）留空、照样报「对不上 / 没有」，不瞎填')
else:
    ok(False, 'S13 入口：cols.log_daily_quote / daily_unmatched 在')
hits = [os.path.basename(f) for f in glob.glob(os.path.join(D, '*.py')) if re.search(r'每日报价', open(f, encoding='utf-8').read())]
ok(len([h for h in hits if h != 'cols.py']) <= 1, 'D-1（静态）规格写法配对收成一份（现在散在：' + '、'.join(hits) + '）')

print('\n❌ 有 %d 处不对' % bad if bad else '\n✅ 全部通过')
sys.exit(1 if bad else 0)
