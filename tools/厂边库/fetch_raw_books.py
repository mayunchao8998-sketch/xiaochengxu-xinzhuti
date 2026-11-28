# -*- coding: utf-8 -*-
"""问1303-01 路线 B：只读取云端原始集合（orders / prices / users / plans / diff_cases），
落成本机 JSON，供 build_flow_local.js 用线上同一份 exportCore 在本机重算三本账的流水表。
只读：只发 databasequery 查询，不写云端、不上传。用法：python3 fetch_raw_books.py <输出目录> [起始日期，默认 90 天前]"""
import io, json, os, sys, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_cloud_exports as F


def pull(tk, coll, where, fields=None):
    rows, last = [], None
    while True:
        w = where if last is None else "db.command.and([%s, {_id: db.command.gt(%s)}])" % (where, json.dumps(last))
        q = "db.collection('%s').where(%s).orderBy('_id','asc').limit(100)%s.get()" % (
            coll, w, ('.field(%s)' % json.dumps(fields)) if fields else '')
        data = F.post('/tcb/databasequery', {'env': F.ENV, 'query': q}, tk).get('data', [])
        part = [json.loads(s) if isinstance(s, str) else s for s in data]
        rows += part
        if len(part) < 100:
            return rows
        last = part[-1]['_id']


def main():
    out = sys.argv[1]
    start = sys.argv[2] if len(sys.argv) > 2 else (F.cn_today() - datetime.timedelta(days=90)).strftime('%Y-%m-%d')
    os.makedirs(out, exist_ok=True)
    tk = F.token()
    cfg = [
        ('orders', "{date: db.command.gte('%s')}" % start, None),
        ('prices', '{}', None),
        ('users', '{}', {'_id': True, 'name': True, 'role': True, 'orgUnit': True, 'company': True}),
        ('plans', '{}', {'payProof': True}),
        ('diff_cases', "{bizType: 'order', status: 'open'}", {'bizId': True, 'bizType': True, 'status': True}),
    ]
    for coll, where, fields in cfg:
        rows = pull(tk, coll, where, fields)
        with io.open(os.path.join(out, coll + '.json'), 'w', encoding='utf-8') as f:
            json.dump(rows, f, ensure_ascii=False)
        print('%s: %d 条' % (coll, len(rows)))


if __name__ == "__main__":
    main()
