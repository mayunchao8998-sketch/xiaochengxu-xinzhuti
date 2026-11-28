# -*- coding: utf-8 -*-
"""d781 厂边库第 12 条：体检挪进 _to_delete 的「同图不同名」照片，取数时不再重下（fetch_cloud_exports.archived_dup）。
post / download / query_all 全打桩，不发网络请求。流程：
  第一轮取数 4 张（a、b 同图 .jpg；c、d 同图 .heic）→ daily_sync.evidence_health(True) 各挪走一张
  → 第二轮取数：0 张要下、桩一次没被调；挪走的名字正好是 archived_dup 认的那两个（.heic 补 .jpg）。
  反向：_to_delete 里只有别的名字时照样下（不做模糊配对）；把归档件删掉后照样下。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox

D = Drill('d781')
S = Sandbox()
try:
    FC = S.mod('fetch_cloud_exports')
    DS = S.mod('daily_sync')
    IMG = {'cloud://FAKE/a.jpg': b'FAKE_IMG_1', 'cloud://FAKE/b.jpg': b'FAKE_IMG_1',
           'cloud://FAKE/c.heic': b'FAKE_IMG_2', 'cloud://FAKE/d.heic': b'FAKE_IMG_2'}
    order = {'_id': 'FAKE_o1', 'code': 'SJTH-202609-001', 'ticketNo': 'SJTH-202609-001', 'date': '2026-09-02',
             'party': 'FAKE_客户甲有限公司', 'truck': '',
             'warehouseBills': [{'files': list(IMG), 'billNo': 'SJTH-202609-001', 'shipDate': '2026-09-02', 'truck': ''}]}
    calls = {'post': 0, 'down': []}
    FC.query_all = lambda tk, coll, where, fields: [order] if coll == 'orders' else []

    def post(path, body, token=None):
        assert path == '/tcb/batchdownloadfile', path
        calls['post'] += 1
        return {'file_list': [{'fileid': f['fileid'], 'status': 0, 'download_url': 'stub://' + f['fileid']} for f in body['file_list']]}
    FC.post = post

    def download(url, dest):
        calls['down'].append(dest)
        open(dest, 'wb').write(IMG[url[len('stub://'):]])
    FC.download = download

    n, got, bad = FC.sync_photos('FAKE_TOKEN', False)
    D.ok(n == 4 and len(got) == 4 and not bad, '第一轮：4 张都下了（计划 %d、下 %d、坏 %d）' % (n, len(got), len(bad)))
    DS.evidence_health(True)
    plan = [p for _, p in FC.photo_plan(order)]
    moved = [p for p in plan if not os.path.exists(os.path.join(S.root, p))]
    D.ok(len(moved) == 2, '体检挪走 2 张同图（实际 %d）' % len(moved))
    D.ok(all(FC.archived_dup(p) for p in moved), '挪走的两张 archived_dup 都认（.heic 那张按补 .jpg 的名字认）')
    D.ok(any(p.endswith('.heic') for p in moved), '挪走的里面有一张 .heic（考补 .jpg 那条路）')

    calls['post'] = 0; calls['down'] = []
    n, got, bad = FC.sync_photos('FAKE_TOKEN', False)
    D.ok(got == [] and calls['down'] == [] and calls['post'] == 0, '第二轮：一张不下、桩没被调（下 %d、post %d）' % (len(calls['down']), calls['post']))
    n, todo, _ = FC.sync_photos('FAKE_TOKEN', True)
    D.ok(todo == [], '--check：本机不缺（%d）' % len(todo))

    # 反向一：归档件改成别的名字 → 不认，照下
    p0 = moved[0]
    d0, n0 = os.path.split(os.path.join(S.root, p0))
    td = os.path.join(d0, '_to_delete')
    arch = [f for f in os.listdir(td) if n0 in f][0]
    os.rename(os.path.join(td, arch), os.path.join(td, '重名同图-FAKE_别的名字.jpg'))
    n, got, bad = FC.sync_photos('FAKE_TOKEN', False)
    D.ok(got == [p0], '_to_delete 里只有别的名字：只重下这一张（%s）' % got)
    # 再跑一轮：重下的那张在原位、另一张仍在 _to_delete → 一张不下
    calls['down'] = []
    n, got, bad = FC.sync_photos('FAKE_TOKEN', False)
    D.ok(got == [] and calls['down'] == [], '再跑一轮一张不下（%s）' % got)
finally:
    S.cleanup()
D.done()
