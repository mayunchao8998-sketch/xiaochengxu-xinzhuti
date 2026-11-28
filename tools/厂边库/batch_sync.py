# -*- coding: utf-8 -*-
"""Mac 端按批次取数（同步线 S6 兼容 + 上线闸；2026-10-04 Codex 第 4 件，审核接手）。

为什么要有：云函数 dailyExportMail 现在把每一批文件放进 exports/YYYYMM/{exportId}/，最后写 manifest.json
当提交标记，并在 exports 集合记一条 type=batchManifest。fetch_cloud_exports.wanted() 还在找老路径
exports/YYYYMM/<文件名>，云端新版一上线，Mac 这边就一个文件都取不到。这里按 manifest 取：

  映射    manifest.files 每个 kind → 本机老位置、老文件名（daily_sync、sync_prices 照旧按名字找，一行不用改）；
          名字不是「闻喜库-<类>-YYYYMMDD.xlsx/.zip」形状、path 不在本批目录里的，整批不收
  水位    03-导出对账表/_批次水位.json 记已收的 exportId；新批必须沿 prevExportId 接得上水位，接不上只告警、不收
  幂等    收过的 exportId 不再下；同名文件内容一样不重写；不一样先把旧的挪进 _历史版/ 再写，不覆盖不删
  对账差异 下下来的每个文件 sha256 和 manifest 比，一个不对整批不收；changesSince（作废、跨期改单、补录）
          列进 03-导出对账表/_待核-changesSince.txt，不自动改账
  告警    「⚠ 」打头一行（fetch_cloud_exports 发通知时按 ⚠/✗ 计数）
  回滚    rollback()：只退最近收的一批——它写的文件挪进 _历史版/回滚-…，被它顶掉的旧版挪回原位，水位退回上一批

只读云端（查库、下载），不写云端；不碰大表。I/O 全部由调用方注入，演练用本地桩，不发网络请求。
"""
import datetime
import hashlib
import json
import os
import re
import shutil

STATE_NAME = '_批次水位.json'
PENDING_NAME = '_待核-changesSince.txt'
HIST_DIR = '_历史版'
NAME_RE = re.compile(r'^闻喜库-[^/\\\s]{1,20}-(\d{8})\.(xlsx|zip)$')
KINDS = {'flow', 'price', 'pickup', 'arrival', 'custstock', 'evidence'}


def sha256(b):
    return hashlib.sha256(b).hexdigest()


def sha256_file(p):
    with open(p, 'rb') as fh:
        return sha256(fh.read())


def load_state(export_dir):
    p = os.path.join(export_dir, STATE_NAME)
    if not os.path.exists(p):
        return {'schema': 1, 'accepted': []}
    with open(p, encoding='utf-8') as fh:
        return json.load(fh)


def save_state(export_dir, st):
    os.makedirs(export_dir, exist_ok=True)
    p = os.path.join(export_dir, STATE_NAME)
    tmp = p + '.part'
    with open(tmp, 'w', encoding='utf-8') as fh:
        json.dump(st, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, p)          # 水位最后写、整份替换：写到一半断电也不会留半个文件


def watermark(st):
    return st['accepted'][-1]['exportId'] if st.get('accepted') else ''


def manifest_path(rec):
    """批次记录 → 云存储里 manifest.json 的相对路径（云端：exports/ + 截至日 YYYYMM + / + exportId + /）"""
    return 'exports/%s/%s/manifest.json' % (str(rec.get('cutoffTag', ''))[:6], rec['exportId'])


def local_of(f, export_dir, tmp_dir):
    """映射：manifest 里一个文件 → 本机路径。和 fetch_cloud_exports.wanted() 的老落点一致。不认的返回 None。"""
    m = NAME_RE.match(str(f.get('name') or ''))
    if not m or f.get('kind') not in KINDS:
        return None
    if f['kind'] == 'evidence':
        return os.path.join(tmp_dir, f['name'])
    d = m.group(1)
    return os.path.join(export_dir, '%s-%s' % (d[:4], d[4:6]), f['name'])


def plan(records, st):
    """要收哪几批（从旧到新）＋告警。records：exports 集合里 type=batchManifest 的记录（任意顺序）。"""
    alerts = []
    ok = [r for r in records if r.get('status') == 'ok' and r.get('exportId')]
    ok.sort(key=lambda r: (r.get('generatedAtMs') or 0, r['exportId']))
    newest_any = sorted(records, key=lambda r: (r.get('generatedAtMs') or 0))[-1] if records else None
    if newest_any and newest_any.get('status') != 'ok':
        alerts.append('⚠ 云端最近一批 %s 状态是 %s（%s），没有收它' % (
            newest_any.get('exportId', '?'), newest_any.get('status'), '；'.join(newest_any.get('notes') or []) or '无备注'))
    if not ok:
        return [], alerts
    wm = watermark(st)
    done = {a['exportId'] for a in st.get('accepted', [])}
    latest = ok[-1]
    if latest['exportId'] in done:
        return [], alerts
    if not wm:
        return [latest], alerts        # 第一次：只收最新一批（流水表是 90 天全量快照，不用补历史批）
    by_id = {r['exportId']: r for r in ok}
    chain, cid, seen = [], latest['exportId'], set()
    while cid and cid != wm and cid not in seen and cid in by_id:
        seen.add(cid)
        chain.append(by_id[cid])
        cid = by_id[cid].get('prevExportId') or ''
    if cid != wm:
        alerts.append('⚠ 批次链断了：从最新一批 %s 沿 prevExportId 往回接不上本机水位 %s，这次一批都不收（人工核 exports 集合后再处理）'
                      % (latest['exportId'], wm))
        return [], alerts
    return list(reversed(chain)), alerts


def verify(rec, manifest, blobs):
    """manifest 本身和下下来的文件逐个核。返回不通过的原因（空 = 通过）。blobs：{path: bytes 或 None}"""
    why = []
    if not isinstance(manifest, dict):
        return ['manifest.json 取不到或不是 JSON（云端没写完这批就不算数）']
    if manifest.get('schema') != 1:
        why.append('manifest schema=%r，不认' % manifest.get('schema'))
    if manifest.get('exportId') != rec['exportId']:
        why.append('manifest 里的 exportId %r 和批次记录 %r 不一致' % (manifest.get('exportId'), rec['exportId']))
    if manifest.get('status') != 'ok':
        why.append('manifest 状态 %r' % manifest.get('status'))
    if (manifest.get('prevExportId') or '') != (rec.get('prevExportId') or ''):
        why.append('manifest 的 prevExportId 和批次记录不一致')
    d = manifest_path(rec)[:-len('manifest.json')]
    fs = manifest.get('files') or []
    if not fs:
        why.append('manifest 里没有文件')
    for f in fs:
        if f.get('path') != d + str(f.get('name')):
            why.append('%s 的 path 不在本批目录 %s 里' % (f.get('name'), d))
            continue
        b = blobs.get(f['path'])
        if b is None:
            why.append('%s 没下下来' % f['name'])
        elif sha256(b) != f.get('sha256'):
            why.append('%s 的 sha256 和 manifest 不一致（下 %s，单 %s）' % (f['name'], sha256(b)[:8], str(f.get('sha256'))[:8]))
    return why


def _move_aside(p, export_dir, tag):
    hd = os.path.join(export_dir, HIST_DIR)
    os.makedirs(hd, exist_ok=True)
    dst = os.path.join(hd, '%s-%s' % (tag, os.path.basename(p)))
    k = 1
    while os.path.exists(dst):
        k += 1
        dst = os.path.join(hd, '%s-%d-%s' % (tag, k, os.path.basename(p)))
    shutil.move(p, dst)
    return dst


def apply_batch(rec, manifest, blobs, export_dir, tmp_dir, st, now=None):
    """把核过的一批落到本机老位置，最后推水位。返回写了哪些文件。"""
    wm = watermark(st)
    rows = []
    for f in manifest['files']:
        dest = local_of(f, export_dir, tmp_dir)
        b = blobs[f['path']]
        row = {'kind': f['kind'], 'local': dest, 'sha256': f['sha256'], 'replaced': None, 'wrote': False}
        if os.path.exists(dest) and sha256_file(dest) == f['sha256']:
            rows.append(row)     # 同名同内容：不重写（老路径已经取过的那份，或上一批同内容）
            continue
        if os.path.exists(dest):
            row['replaced'] = _move_aside(dest, export_dir, wm or '旧取法')
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest + '.part', 'wb') as fh:
            fh.write(b)
        os.replace(dest + '.part', dest)
        row['wrote'] = True
        rows.append(row)
    ch = manifest.get('changesSince') or []
    if ch or manifest.get('changesSinceOk') is False:
        with open(os.path.join(export_dir, PENDING_NAME), 'a', encoding='utf-8') as fh:
            fh.write('# %s（上一批 %s）\n' % (rec['exportId'], rec.get('prevExportId') or '无'))
            if manifest.get('changesSinceOk') is False:
                fh.write('  changesSince 云端没算出来——这段时间的作废、跨期改单、补录要人工翻\n')
            for c in ch:
                fh.write('  %s %s %s rev%s\n' % (c.get('kind'), c.get('bizType'), c.get('bizId'), c.get('rev')))
    st.setdefault('accepted', []).append({
        'exportId': rec['exportId'], 'prevExportId': rec.get('prevExportId') or '', 'cutoffTag': rec.get('cutoffTag'),
        'at': (now or datetime.datetime.now()).isoformat(timespec='seconds'), 'files': rows})
    save_state(export_dir, st)
    return rows


def sync(records, fetch_manifest, fetch_files, export_dir, tmp_dir, check_only=False, out=print):
    """一次完整的按批次取数。
    fetch_manifest(path) → dict 或 None；fetch_files([path]) → {path: bytes 或 None}。
    返回 {'used': 云端有没有批次记录（没有就让调用方退回老取法）, 'accepted': [exportId], 'alerts': [...], 'wrote': [本机路径]}"""
    res = {'used': bool(records), 'accepted': [], 'alerts': [], 'wrote': []}
    if not records:
        return res
    st = load_state(export_dir)
    todo, alerts = plan(records, st)
    res['alerts'] += alerts
    for rec in todo:
        man = fetch_manifest(manifest_path(rec))
        paths = [f.get('path') for f in (man.get('files') or [])] if isinstance(man, dict) else []
        if check_only:
            out('  批次 %s：manifest %s，%d 个文件（只看，不下）' % (rec['exportId'], '在' if isinstance(man, dict) else '取不到', len(paths)))
            continue
        bad_map = [f.get('name') for f in (man.get('files') or []) if local_of(f, export_dir, tmp_dir) is None] if isinstance(man, dict) else []
        blobs = fetch_files(paths) if paths and not bad_map else {}
        why = verify(rec, man, blobs) + ['%s 认不出该放哪（名字或 kind 不对）' % n for n in bad_map]
        if why:
            res['alerts'].append('⚠ 批次 %s 不收：%s' % (rec['exportId'], '；'.join(why)))
            break                    # 后面的批次要接在它后面，前一批不收，后面也不收，水位停在这里
        rows = apply_batch(rec, man, blobs, export_dir, tmp_dir, st)
        res['accepted'].append(rec['exportId'])
        res['wrote'] += [r['local'] for r in rows if r['wrote']]
        ch = man.get('changesSince') or []
        if ch:
            res['alerts'].append('⚠ 批次 %s 带 %d 条 changesSince（作废/跨期改单/补录），已列进 %s 待核，不自动改账'
                                 % (rec['exportId'], len(ch), PENDING_NAME))
        if man.get('changesSinceOk') is False:
            res['alerts'].append('⚠ 批次 %s 的 changesSince 云端没算出来，这段时间的改动要人工翻' % rec['exportId'])
    for a in res['alerts']:
        out(a)
    return res


def rollback(export_dir, export_id, out=print):
    """回滚最近收的那一批（只许最近一批，按顺序一批一批退）。不删文件：本批写的挪进 _历史版/回滚-…，被顶掉的旧版挪回。"""
    st = load_state(export_dir)
    if not st.get('accepted') or st['accepted'][-1]['exportId'] != export_id:
        out('✗ %s 不是最近收的一批（最近是 %s），不回滚' % (export_id, watermark(st) or '无'))
        return False
    last = st['accepted'][-1]
    for r in last['files']:
        if not r.get('wrote'):
            continue
        if os.path.exists(r['local']):
            if sha256_file(r['local']) != r['sha256']:
                out('✗ %s 收下之后又被改过，不回滚，人工看' % os.path.basename(r['local']))
                return False
    for r in last['files']:
        if not r.get('wrote'):
            continue
        if os.path.exists(r['local']):
            _move_aside(r['local'], export_dir, '回滚-' + export_id)
        if r.get('replaced') and os.path.exists(r['replaced']):
            shutil.move(r['replaced'], r['local'])
    st['accepted'].pop()
    save_state(export_dir, st)
    out('✓ 已回滚 %s，水位退回 %s' % (export_id, watermark(st) or '（空）'))
    return True


def shadow_state(l4_dir, today=None):
    """U23 影子期：04-库存台账/_影子期.json = {"start": "YYYY-MM-DD", "days": 7}。
    start ≤ 今天 < start+days 期间总表不回写（daily_sync 的 --apply 当不带）。文件在但读不懂，按在影子期办（只算不写）。
    返回 (在不在影子期, 说明)。没有这个文件 = 不在影子期，行为和以前一样。"""
    p = os.path.join(l4_dir, '_影子期.json')
    if not os.path.exists(p):
        return False, ''
    today = today or datetime.date.today()
    try:
        with open(p, encoding='utf-8') as fh:
            j = json.load(fh)
        s = datetime.date.fromisoformat(str(j['start'])[:10])
        n = int(j.get('days', 7))
    except Exception as e:
        return True, '影子期文件读不懂（%s），按影子期办：只算不写' % type(e).__name__
    e_ = s + datetime.timedelta(days=n)
    if s <= today < e_:
        return True, '影子期 %s～%s（第 %d/%d 天，U23）：总表不回写，--apply 当不带' % (s, e_ - datetime.timedelta(days=1), (today - s).days + 1, n)
    return False, ''
