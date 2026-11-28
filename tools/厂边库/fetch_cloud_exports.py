#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""每天把小程序的导出文件和凭证照片取到这台 Mac，再跑一遍对账。

之前靠「17:30 那封邮件的附件有人存进 03-导出对账表」，9 月 10 日以后就没人存了，
对账一直拿着旧表在比。dailyExportMail 从 09-10 起会把当天的附件同时存进云存储
exports/YYYYMM/<文件名>（09-24 同步线 S6 起改为 exports/YYYYMM/<exportId>/<文件名>，按批次清单取路径），这里直接用微信服务端接口去取，不经过邮件。

    python3 fetch_cloud_exports.py            # 取最近 7 天的文件 + 跑对账（大表一个字不动）
    python3 fetch_cloud_exports.py --days 30  # 补取更早的
    python3 fetch_cloud_exports.py --check    # 只测连得上连不上、云端有哪些文件，不下载不对账

需要的密钥只放钥匙串，不写进任何文件（首次在终端里自己存一次）：
    security add-generic-password -s shanjin-wx-appsecret -a wx120bc68c9dac2928 -w
回车后粘贴小程序 AppSecret（公众平台 → 开发管理 → 开发设置），屏幕上不显示。

取到的文件：
    流水表 / 指导价 / 提货单与凭证清单 / 到货通知单 → 厂边库/03-导出对账表/YYYY-MM/
    凭证包（照片原件）                               → 厂边库/99-临时/，由 daily_sync.py 按单号解进各文件夹
对账报告：厂边库/04-库存台账/对账日志/YYYY-MM-DD.txt
"""
import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request

APPID = 'wx120bc68c9dac2928'
ENV = 'cloud1-d8gm4yyok2f032df9'
KEYCHAIN_SERVICE = 'shanjin-wx-appsecret'
WH = '闻喜库'
KINDS = [('出入库流水表', '.xlsx'), ('指导价', '.xlsx'), ('提货单与凭证清单', '.xlsx'),
         ('到货通知单', '.xlsx'), ('凭证', '.zip')]

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)
EXPORT_DIR = os.path.join(BASE, '03-导出对账表')
TMP_DIR = os.path.join(BASE, '99-临时')
LOG_DIR = os.path.join(HERE, '对账日志')
API = 'https://api.weixin.qq.com'


class Stop(Exception):
    pass


def cn_today():
    return (datetime.datetime.utcnow() + datetime.timedelta(hours=8)).date()


def secret():
    r = subprocess.run(['security', 'find-generic-password', '-s', KEYCHAIN_SERVICE, '-a', APPID, '-w'],
                       capture_output=True, text=True)
    if r.returncode != 0 or not r.stdout.strip():
        raise Stop('钥匙串里没有小程序密钥。在终端里运行下面这行，回车后粘贴 AppSecret：\n'
                   '    security add-generic-password -s %s -a %s -w' % (KEYCHAIN_SERVICE, APPID))
    return r.stdout.strip()


def post(path, body, token=None):
    url = API + path + ('?access_token=' + token if token else '')
    # 中文文件名必须原样发 UTF-8：\uXXXX 转义微信那头不还原，会报文件不存在
    req = urllib.request.Request(url, data=json.dumps(body, ensure_ascii=False).encode('utf-8'),
                                 headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode('utf-8'))
    code = data.get('errcode', 0)
    if code:
        hint = {40164: '这台 Mac 的公网 IP 不在小程序的 IP 白名单里（公众平台 → 开发管理 → 开发设置 → IP 白名单）',
                40125: 'AppSecret 不对，重新存一次钥匙串',
                40001: 'AppSecret 不对或已重置，重新存一次钥匙串'}.get(code, '')
        raise Stop('微信接口 %s 报错 %s：%s%s' % (path, code, data.get('errmsg', ''), ('\n  ' + hint) if hint else ''))
    return data


def token():
    return post('/cgi-bin/stable_token', {'grant_type': 'client_credential', 'appid': APPID,
                                          'secret': secret()})['access_token']


def bucket_prefix(tk):
    """云存储文件地址形如 cloud://<环境>.<存储桶>/路径，存储桶号本地没记，从库里任一张照片的地址里取。"""
    if os.environ.get('WX_BUCKET_PREFIX'):
        return os.environ['WX_BUCKET_PREFIX']
    q = ("db.collection('orders').where({photos: db.command.exists(true)})"
         ".orderBy('createTime','desc').limit(20).field({photos:true, warehouseBill:true}).get()")
    data = post('/tcb/databasequery', {'env': ENV, 'query': q}, tk)
    for s in data.get('data', []):
        m = re.search(r'cloud://%s\.[^/"]+/' % re.escape(ENV), s)
        if m:
            return m.group(0)
    raise Stop('库里没找到任何照片地址，推不出存储桶号。可以手动设环境变量 WX_BUCKET_PREFIX=cloud://%s.xxxx/' % ENV)


def batch_paths(tk, days):
    """09-24（同步线 S6）起 dailyExportMail 按批次存：exports/YYYYMM/<exportId>/<文件名>。
    先读 exports 集合里最新的 batchManifest（status ok），再读每批云存储里的 manifest.json，
    用 files[].path 当下载路径；同名文件新批次覆盖旧批次。读不到就返回空表，调用方退回旧路径。"""
    out = {}
    try:
        q = ("db.collection('exports').where({type: 'batchManifest', status: 'ok'})"
             ".orderBy('generatedAtMs','desc').limit(%d).get()" % max(20, days * 6))
        docs = [json.loads(x) if isinstance(x, str) else x for x in post('/tcb/databasequery', {'env': ENV, 'query': q}, tk).get('data', [])]
        cutoff = cn_today() - datetime.timedelta(days=days + 1)
        prefix = bucket_prefix(tk)
        for d in docs:   # 已按生成时间新→旧；同名先到先得
            ms = d.get('generatedAtMs') or 0
            day = (datetime.datetime.utcfromtimestamp(ms / 1000) + datetime.timedelta(hours=8)).date()
            if day < cutoff or not d.get('exportId'):
                continue
            ym = day.strftime('%Y%m')
            fid = prefix + 'exports/%s/%s/manifest.json' % (ym, d['exportId'])
            res = post('/tcb/batchdownloadfile', {'env': ENV, 'file_list': [{'fileid': fid, 'max_age': 600}]}, tk)
            x = (res.get('file_list') or [{}])[0]
            if x.get('status') != 0 or not x.get('download_url'):
                continue
            with urllib.request.urlopen(x['download_url'], timeout=60) as r:
                m = json.loads(r.read().decode('utf-8'))
            for f in m.get('files') or []:
                if f.get('name') and f.get('path') and not f.get('skipped'):
                    out.setdefault(f['name'], f['path'])
    except Exception as e:   # 清单读不到不拦取数：退回旧路径，旧路径取不到照常报缺
        print('⚠ 批次清单没读出来，退回旧路径：%r' % e)
    return out


def wanted(days, paths=None):
    today = cn_today()
    # 从旧到新：daily_sync.py 按修改时间挑「最新的表」，倒着下会让最旧那份最后落盘、被当成最新
    for i in reversed(range(days)):
        d = today - datetime.timedelta(days=i)
        ymd = d.strftime('%Y%m%d')
        for kind, ext in KINDS:
            name = '%s-%s-%s%s' % (WH, kind, ymd, ext)
            local_dir = TMP_DIR if kind == '凭证' else os.path.join(EXPORT_DIR, d.strftime('%Y-%m'))
            yield {'name': name, 'cloud': (paths or {}).get(name) or 'exports/%s/%s' % (d.strftime('%Y%m'), name),
                   'local': os.path.join(local_dir, name)}


def fetch(tk, days, check_only):
    prefix = bucket_prefix(tk)
    todo = [w for w in wanted(days, batch_paths(tk, days)) if not os.path.exists(w['local'])]
    got, absent = [], []
    for i in range(0, len(todo), 50):
        part = todo[i:i + 50]
        res = post('/tcb/batchdownloadfile', {'env': ENV, 'file_list': [
            {'fileid': prefix + w['cloud'], 'max_age': 3600} for w in part]}, tk)
        by_id = {x.get('fileid'): x for x in res.get('file_list', [])}
        for w in part:
            x = by_id.get(prefix + w['cloud']) or {}
            if x.get('status') != 0 or not x.get('download_url'):
                absent.append(w['name'])
                continue
            if check_only:
                got.append(w['name'])
                continue
            os.makedirs(os.path.dirname(w['local']), exist_ok=True)
            download(x['download_url'], w['local'])
            got.append(w['name'])
    return got, absent


# ── 照片同步 ───────────────────────────────────────────────
# 云端凭证包每天限 40 张 / 20MB，只收盖章出库单和入库凭证，下载失败的那张水位一过就再也不发。
# 这里直接查库里记着的每一张照片，本地没有就下，漏了下次自动补。命名与 dailyExportMail/evidence.js 一致，
# 对账脚本按单号找得到。
PARTY_TAIL = ['有限责任公司', '股份有限公司', '集团有限公司', '有限公司', '分公司', '集团',
              '建筑材料', '供应链管理', '供应链', '建材', '商贸', '贸易', '实业',
              '物资', '钢铁', '工程', '科技', '建设']
CODE_RE = re.compile(r'^(SJTH|XS)-\d{6}-\d{3}$')


def party_short(s):
    t = str(s or '').strip()
    for _ in range(4):
        for w in PARTY_TAIL:
            if len(t) > len(w) and t.endswith(w):
                t = t[:-len(w)]
                break
        else:
            break
    return t[:10]


def seg(s):
    return re.sub(r'[\\/:*?"<>|\r\n\t]', '', str(s or '')).strip()


def ext_of(fid):
    m = re.search(r'\.([A-Za-z0-9]{1,5})(?:\?|$)', str(fid or ''))
    return m.group(1).lower() if m else 'jpg'


def first_plate(s):
    return seg(re.split(r'[\s,，、]+', str(s or '').strip())[0] if s else '')


def name_of(parts, tail, fid, maxlen=80):
    base = '-'.join(p for p in parts if p) + tail
    ext = '.' + ext_of(fid)
    return base[:maxlen - len(ext)] + ext


def photo_plan(o):
    """一张单据上所有照片 → [(fileID, 厂边库下相对路径)]"""
    out = []
    day = str(o.get('date') or '')[:10]
    ym = day[:7] or cn_today().strftime('%Y-%m')
    ticket_raw = str(o.get('ticketNo') or '').strip()
    code = ticket_raw if CODE_RE.match(ticket_raw) else str(o.get('code') or o.get('_id') or '')
    who = party_short(o.get('party'))
    many = lambda lst, i: ('-%d' % (i + 1)) if len(lst) > 1 else ''

    wbs = o.get('warehouseBills') or ([o['warehouseBill']] if (o.get('warehouseBill') or {}).get('at') else [])
    for wb in wbs:
        files = (wb or {}).get('files') or []
        bill = str(wb.get('billNo') or '').strip()
        tk = bill if CODE_RE.match(bill) else code
        ship = str(wb.get('shipDate') or day).replace('-', '')
        plate = first_plate(wb.get('truck') or o.get('truck'))
        for i, f in enumerate(files):
            out.append((f, '09-我方销售结算单/%s/%s' % (ym, name_of(['出库单', who, ship, seg(tk), plate], many(files, i), f))))

    photos = o.get('photos') or []
    for i, f in enumerate(photos):
        out.append((f, '99-临时/小程序凭证/%s/%s' % (ym, name_of(['凭证', day.replace('-', ''), seg(code), first_plate(o.get('truck'))], many(photos, i), f))))

    label = {'bill': '盖章提货单', 'stamp': '章面', 'head': '车头', 'tail': '车尾'}
    for b in o.get('wenxiBills') or []:
        plate = first_plate((b or {}).get('truck'))
        for k, lab in label.items():
            lst = b.get(k) or []
            for i, f in enumerate(lst):
                out.append((f, '01-装车单与磅单/%s/%s' % (ym, name_of(['闻喜库', day.replace('-', ''), seg(code), plate, lab], many(lst, i), f))))

    for truck, m in (o.get('carMedia') or {}).items():
        plate = first_plate(truck)
        for k, lab in (('head', '车头'), ('tail', '车尾'), ('unload', '卸货')):
            if (m or {}).get(k):
                out.append((m[k], '01-装车单与磅单/%s/%s' % (ym, name_of(['车辆', day.replace('-', ''), seg(code), plate, lab], '', m[k]))))
        tr = (m or {}).get('tracks') or []
        for i, f in enumerate(tr):
            out.append((f, '01-装车单与磅单/%s/%s' % (ym, name_of(['物流轨迹', day.replace('-', ''), seg(code), plate], many(tr, i), f))))
    return out


def query_all(tk, coll, where, fields):
    rows, skip = [], 0
    while True:
        q = "db.collection('%s').where(%s).orderBy('_id','asc').skip(%d).limit(100).field(%s).get()" % (
            coll, where, skip, json.dumps(fields))
        data = post('/tcb/databasequery', {'env': ENV, 'query': q}, tk).get('data', [])
        rows += [json.loads(s) for s in data]
        if len(data) < 100:
            return rows
        skip += 100


def archived_dup(rel):
    """这张照片是不是已经被 daily_sync 体检②当「同图不同名」挪进 _to_delete 了（2026-10-04 修，待用户定第 12 条）。
    daily_sync.evidence_health 把多出来的那份挪到 <同目录>/_to_delete/重名同图-<文件名>（没扩展名的再补 .jpg），
    原位置就空了；以前这里只看原位置在不在，于是每轮重下一遍、下一轮再被挪走，一直循环。
    挪走的那份在，就算已归档，不再下载。只认这两个确切的名字，不做模糊配对。"""
    d, n = os.path.split(os.path.join(BASE, rel))
    td = os.path.join(d, '_to_delete')
    cands = [os.path.join(td, '重名同图-' + n)]
    if not n.lower().endswith(('.jpg', '.jpeg', '.png', '.pdf')):
        cands.append(cands[0] + '.jpg')
    return any(os.path.isfile(c) for c in cands)


def sync_photos(tk, check_only):
    F = {k: True for k in ('code', 'ticketNo', 'date', 'party', 'truck', 'photos', 'warehouseBill',
                           'warehouseBills', 'wenxiBills', 'carMedia')}
    orders = query_all(tk, 'orders', '{voided: db.command.neq(true)}', F)
    plans = query_all(tk, 'plans', '{payProof: db.command.exists(true)}',
                      {'schemeCode': True, 'customerName': True, 'planDate': True, 'payProof': True})
    plan, seen = [], set()
    for o in orders:
        for f, p in photo_plan(o):
            if f and f not in seen:
                seen.add(f)
                plan.append((f, p))
    for p in plans:
        lst = p.get('payProof') or []
        ym = str(p.get('planDate') or '')[:7] or cn_today().strftime('%Y-%m')
        for i, f in enumerate(lst):
            if f and f not in seen:
                seen.add(f)
                plan.append((f, '99-临时/客户付款凭证/%s/%s' % (ym, name_of(
                    ['付款凭证', party_short(p.get('customerName')), seg(p.get('schemeCode'))],
                    ('-%d' % (i + 1)) if len(lst) > 1 else '', f))))
    todo = [(f, p) for f, p in plan if not os.path.exists(os.path.join(BASE, p)) and not archived_dup(p)]
    if check_only:
        return len(plan), todo, []
    got, bad = [], []
    for i in range(0, len(todo), 50):
        part = todo[i:i + 50]
        res = post('/tcb/batchdownloadfile', {'env': ENV, 'file_list': [
            {'fileid': f, 'max_age': 3600} for f, _ in part]}, tk)
        by_id = {x.get('fileid'): x for x in res.get('file_list', [])}
        for f, p in part:
            x = by_id.get(f) or {}
            if x.get('status') != 0 or not x.get('download_url'):
                bad.append(p + '（云端取不到：%s）' % x.get('errmsg', ''))
                continue
            dest = os.path.join(BASE, p)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            try:
                download(x['download_url'], dest)
                got.append(p)
            except OSError as e:
                bad.append(p + '（下载失败：%s）' % e)
    return len(plan), got, bad


def download(url, dest):
    # 下载链接的路径里带中文，urllib 不会自己转码
    url = urllib.parse.quote(url, safe=':/?&=%#+~')
    tmp = dest + '.part'
    with urllib.request.urlopen(url, timeout=120) as resp, open(tmp, 'wb') as fh:
        fh.write(resp.read())
    os.replace(tmp, dest)


def notify(title, text):
    subprocess.run(['osascript', '-e', 'display notification %s with title %s'
                    % (json.dumps(text), json.dumps(title))], capture_output=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', type=int, default=7)
    ap.add_argument('--check', action='store_true', help='只测连接、列出云端文件，不下载不对账')
    # 2026-09-28 V5 ⑥（用户：改，自动改）：18:10 定时任务带这个，对账时顺手补绿灯行；黄灯红灯只进对账日志
    ap.add_argument('--apply', action='store_true', help='对账时让 daily_sync 自动改表（只写绿灯，写前整表备份）')
    a = ap.parse_args()
    now = datetime.datetime.now()
    print('闻喜库 云端取数　%s' % now.strftime('%Y-%m-%d %H:%M'))
    try:
        tk = token()
        got, absent = fetch(tk, a.days, a.check)
        n_ph, ph_got, ph_bad = sync_photos(tk, a.check)
    except Stop as e:
        print('✗ ' + str(e))
        notify('闻喜库对账：取数失败', str(e).split('\n')[0])
        return 2
    except OSError as e:
        print('✗ 连不上微信服务器：%s' % e)
        notify('闻喜库对账：取数失败', '连不上微信服务器，下次再试')
        return 2
    except Exception as e:
        print('✗ 取数出错：%r' % e)
        notify('闻喜库对账：取数出错', str(e)[:80])
        raise
    verb = '云端有' if a.check else '新取到'
    print('%s %d 个文件%s' % (verb, len(got), '：' if got else ''))
    for n in got:
        print('  + ' + n)
    today_flow = '%s-出入库流水表-%s.xlsx' % (WH, cn_today().strftime('%Y%m%d'))
    if today_flow in absent and now.hour >= 18:
        print('⚠ 今天的流水表云端还没有：17:30 的定时导出可能没跑，去云开发控制台看 dailyExportMail 日志。')
    if a.check:
        print('照片：云端共记着 %d 张，本机还缺 %d 张' % (n_ph, len(ph_got)))
        return 0
    print('照片：云端共 %d 张，新存 %d 张%s' % (n_ph, len(ph_got), '，%d 张没取到' % len(ph_bad) if ph_bad else ''))
    for p in ph_got[:30]:
        print('  + ' + p)
    for p in ph_bad:
        print('  ✗ ' + p)

    os.makedirs(LOG_DIR, exist_ok=True)
    log = os.path.join(LOG_DIR, now.strftime('%Y-%m-%d') + '.txt')
    r = subprocess.run([sys.executable, os.path.join(HERE, 'daily_sync.py'),
                        *(['--apply', '--unattended'] if a.apply else [])], cwd=HERE,
                       capture_output=True, text=True, timeout=1800)
    with open(log, 'w', encoding='utf-8') as f:
        f.write('新取到文件：%d 个\n' % len(got) + ''.join('  + %s\n' % n for n in got))
        f.write('新存照片：%d 张\n' % len(ph_got) + ''.join('  + %s\n' % n for n in ph_got)
                + ''.join('  ✗ %s\n' % n for n in ph_bad) + '\n')
        f.write(r.stdout)
        if r.stderr:
            f.write('\n[stderr]\n' + r.stderr)
    print(r.stdout[-3000:])
    diff = re.findall(r'^\s*[✗⚠].*$', r.stdout, re.M)
    notify('闻喜库对账 ' + now.strftime('%m-%d'),
           ('有 %d 处要看，报告在 04-库存台账/对账日志' % len(diff)) if diff or r.returncode else '小程序与大表一致')
    # 2026-09-24 审核 S1：透传 daily_sync 的退出码（3 = 数据过期，1 = 对不上），不再压成 1
    return r.returncode


if __name__ == '__main__':
    sys.exit(main())
