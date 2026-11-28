#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""凌晨写稿云函数 briefDesk 的运行副本生成（问1241，与 marketBrief 同清单同做法）。副本只许由本脚本生成，禁止手改：

    python3 tools/build_briefdesk_runtime.py           # 写 cloudfunctions/briefDesk/runtime/
    python3 tools/build_briefdesk_runtime.py --check   # 只核：副本缺、生成头 SHA 不对、正文和正本不一致 → 退出 1

云函数各自独立部署，briefDesk 要复用 ai 的库存口径（core.stockBySpec、consignrep.stock）与价格序列（priceband.publishedSeries），
只能带副本：副本 = 首行生成头（正本路径＋sha256）＋正本原文逐字。正本是 cloudfunctions/ai 下的文件；清单是 core.js、consignrep.js 两个入口的 require 闭包。
"""
import hashlib, io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET = 'cloudfunctions/briefDesk/runtime'
SRC = 'cloudfunctions/ai'
NAMES = ['core.js', 'consignrep.js', 'price.js', 'api.js', 'bjday.js', 'holiday.js', 'specs.js', 'speckey.js', 'fifo.js', 'cents.js', 'planpl.js', 'priceband.js', 'kpi.js']
HEAD = '// 生成文件，禁止手改：正本 %s，由 tools/build_briefdesk_runtime.py 生成。正本 sha256 %s\n'


def sha(b):
    return hashlib.sha256(b).hexdigest()


def want(name):
    p = os.path.join(ROOT, SRC, name)
    with open(p, 'rb') as f:
        b = f.read()
    h = sha(b)
    return (HEAD % (SRC + '/' + name, h)).encode('utf-8') + b


def check():
    errs = []
    d = os.path.join(ROOT, TARGET)
    if not os.path.isdir(d):
        return ['副本目录缺：' + TARGET]
    for n in NAMES:
        p = os.path.join(d, n)
        if not os.path.isfile(p) or os.path.islink(p):
            errs.append('副本缺或是软链：' + TARGET + '/' + n)
            continue
        with open(p, 'rb') as f:
            if f.read() != want(n):
                errs.append('副本和正本不一致（正本改了没重生成，或手改过）：' + TARGET + '/' + n)
    for n in sorted(os.listdir(d)):
        if n not in NAMES:
            errs.append('多出未登记文件：' + TARGET + '/' + n)
    return errs


def main():
    if '--check' in sys.argv:
        errs = check()
        for e in errs:
            print('错：' + e)
        print('briefDesk 副本核对：%s（%d 个）' % ('通过' if not errs else '不通过', len(NAMES)))
        sys.exit(1 if errs else 0)
    d = os.path.join(ROOT, TARGET)
    os.makedirs(d, exist_ok=True)
    for n in NAMES:
        with open(os.path.join(d, n), 'wb') as f:
            f.write(want(n))
    print('已生成 %d 个副本 → %s' % (len(NAMES), TARGET))


if __name__ == '__main__':
    main()
