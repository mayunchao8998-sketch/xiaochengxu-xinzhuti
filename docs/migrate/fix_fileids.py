#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把导出的集合 JSON 里的云存储 fileID 从老环境改写成新环境。

搬家时最容易漏的一步（2026-09-03 踩到）：云存储的 fileID 里**带着环境 ID**——

    cloud://cloud1-<老环境>.<桶>-cloud1-<老环境>-<数字>/outbill/1788143930146.jpg

同一张图上传到新环境，fileID 会整个换掉。文件搬过去了、集合也导过去了，
但单据里 warehouseBills[].files 存的还是老 fileID，新环境按老 ID 去读读不到，
详情页点开还是裂图，而且**不报错**。所以搬完文件必须把集合里的 fileID 一起改写。

新前缀怎么拿：先往新环境随便传一个文件（控制台「上传文件夹」最省事），
点开那一行把完整 File ID 复制出来，取到 .../ 为止那一段。

用法：
    python3 fix_fileids.py <老前缀> <新前缀> *.json
        → 每个含老前缀的文件旁边写出 xxx-fixed.json，拿它去导入

前缀形如（末尾那个斜杠要带上）：
    cloud://cloud1-d7g0p2c4o2c9cb588.636c-cloud1-d7g0p2c4o2c9cb588-1468079435/
"""
import io
import re
import sys


def main():
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(1)
    old, new = sys.argv[1], sys.argv[2]
    if not old.endswith('/') or not new.endswith('/'):
        print('前缀必须以 / 结尾'); sys.exit(1)
    total = 0
    for f in sys.argv[3:]:
        s = io.open(f, encoding='utf-8').read()
        n = s.count(old)
        # 既不是老前缀、也不是新前缀的 cloud:// —— 说明还有第三个环境混在里面，必须喊出来
        stray = [m for m in re.findall(r'cloud://[^"\\\s\]]+', s)
                 if not m.startswith(old) and not m.startswith(new)]
        if stray:
            print('⚠ %s 里有 %d 处认不出的 fileID，先查清楚再改：' % (f, len(stray)))
            for m in stray[:5]:
                print('    ' + m)
        if not n:
            continue
        out = f.rsplit('.', 1)[0] + '-fixed.json'
        io.open(out, 'w', encoding='utf-8').write(s.replace(old, new))
        print('%-20s 改写 %d 处 → %s' % (f, n, out))
        total += n
    print('\n共改写 %d 处。拿 -fixed.json 去导入，别再用原文件。' % total)
    print('导入前记得：目标集合先删掉重建（否则 _id 冲突会被 insert 跳过，改动不生效）。')


if __name__ == '__main__':
    main()
