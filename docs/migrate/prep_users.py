#!/usr/bin/env python3
"""把老库导出的 users.json 改成新库能用的样子。

换主体重注册小程序后，同一个人的 openid 会变，老的 _openid 在新小程序里认不出任何人。
本脚本把每条记录的 _openid 挪到 oldOpenid 留底、把 _openid 置空——
人在新小程序用**原账号原密码**登一次，云函数 tryClaim 会把新 openid 绑到 uid 上，
姓名、岗位、角色、状态一概不变，不用重新审批。oldOpenid 留着是为了让他还能看见
搬家前自己提的计划和申请。

用法：
    python3 prep_users.py users.json            → 生成 users-new.json
    python3 prep_users.py users.json -o out.json

云开发数据库导出的是「一行一个 JSON 文档」的格式，本脚本按行读、按行写，
导入时在新环境「数据库 → 集合 → 导入」选 JSON、冲突处理选 insert。
"""
import json
import sys
import argparse


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('-o', '--out')
    a = ap.parse_args()
    out = a.out or (a.src.rsplit('.', 1)[0] + '-new.json')

    n = ok = nopwd = noopen = 0
    lines = []
    with open(a.src, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            n += 1
            d = json.loads(line)
            oid = d.get('_openid') or ''
            if oid:
                d['oldOpenid'] = oid
            else:
                noopen += 1
            d['_openid'] = ''
            d.pop('uid', None)          # 新库里还没人认领，清干净
            d.pop('claimTime', None)
            if d.get('account') and d.get('pwdHash') and d.get('pwdSalt'):
                ok += 1
            else:
                nopwd += 1
                print('  ⚠ 认领不了（没设账号密码）：%s / %s / %s'
                      % (d.get('name', '?'), d.get('role', '?'), d.get('status', '?')))
            lines.append(json.dumps(d, ensure_ascii=False))

    with open(out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')

    print('\n共 %d 人 → %s' % (n, out))
    print('  能自助认领（有账号密码）：%d 人' % ok)
    print('  认领不了，要在新小程序重新注册 + 审批：%d 人' % nopwd)
    if noopen:
        print('  原本就没有 _openid 的：%d 条（多半是脏数据，导入前先看一眼）' % noopen)
    print('\n下一步：新环境 → 数据库 → 新建集合 users → 导入 %s（JSON，冲突处理 insert）' % out)


if __name__ == '__main__':
    main()
