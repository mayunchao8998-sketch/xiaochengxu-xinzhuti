# -*- coding: utf-8 -*-
# 本组（E/F/G/H）截图补丁：独立用户目录加重试，避免多代理并发抢同一个 Chrome 配置
import os, subprocess, tempfile, time, shutil
import lcommon
g = lcommon.gen
def shot(html, name, w, h):
    p = os.path.join(g.OUT, name + '.html')
    import io
    io.open(p, 'w', encoding='utf-8').write(html)
    last = None
    for i in range(8):
        ud = tempfile.mkdtemp(prefix='mshot_')
        try:
            subprocess.run([g.CH, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + ud, '--force-device-scale-factor=2', '--window-size=%d,%d' % (w, h), '--screenshot=' + os.path.join(g.OUT, name + '.png'), 'file://' + p], check=True, capture_output=True, timeout=120)
            return
        except Exception as e:
            last = e; time.sleep(2)
        finally:
            shutil.rmtree(ud, ignore_errors=True)
    raise last
g.shot = shot
lcommon.shot = shot
import sys
for _m in list(sys.modules.values()):
    try:
        if getattr(_m,'shot',None) is not None and _m.__name__ in ('lcommon','common','p16','__main__'): _m.shot = shot
    except Exception: pass
for _n in ('SHEET','build','three','G'):
    _f = getattr(lcommon, _n, None)
    if hasattr(_f,'__globals__'): _f.__globals__['shot'] = shot
