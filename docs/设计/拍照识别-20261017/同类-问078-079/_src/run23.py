# -*- coding: utf-8 -*-
import sys, hashlib; sys.path.insert(0, '.')
from build import *
TEAL = 'radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%)'
AMBER = 'radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%),linear-gradient(158deg,rgba(214,168,76,.40) 0%,rgba(214,168,76,.20) 52%,rgba(255,255,255,.40) 100%)'
ICON = "content:'';position:absolute;z-index:-1;left:50%;top:50%;width:24px;height:30px;transform:translate(-50%,-50%);box-sizing:border-box;border:3px solid #1F5A5C;border-radius:6px;background:linear-gradient(#1F5A5C,#1F5A5C) 4px 6px/12px 3px no-repeat,linear-gradient(#1F5A5C,#1F5A5C) 4px 14px/8px 3px no-repeat;"
# 拟改（未落地）：失败块染琥珀；付款凭证小图同缩略图配方
CSS_PLAN = '<style>.pp-bad.pp-ithumb{background:%s!important;color:#7A5A1E!important;box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 2px rgba(255,255,255,.45)!important}</style>' % AMBER
CSS_PAY = ('<style>.pp-tw{isolation:isolate;background:%s;box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 2px rgba(255,255,255,.45)}'
  '.pp-tw::before{%s}.pp-tw .pp-img{background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.72)}'
  '.pp-badover{background:%s;color:#7A5A1E;box-shadow:inset 0 2px 0 rgba(255,255,255,.7),inset 0 0 0 2px rgba(255,255,255,.45)}.pp-tw:has(.pp-badover)::before{display:none}.pp-tw:has(.pp-badover){background:none;box-shadow:none}</style>') % (TEAL, ICON.replace('24px','32px').replace('30px','40px').replace('6px 6px','6px 6px'), AMBER)
def case(n, bsrc, asrc, mk, sel, extra_a='', marker=None):
    b = io.open(SP + bsrc, encoding='utf-8').read(); a = io.open(SP + asrc, encoding='utf-8').read() + extra_a
    b = put_photo(b, marker); a = put_photo(a, marker)
    io.open(SP + 'c%s_b.html' % n, 'w', encoding='utf-8').write(b); io.open(SP + 'c%s_a.html' % n, 'w', encoding='utf-8').write(a)
    print(n, shot(SP + 'c%s_b.html' % n, sel, SP + 'c%s_b.png' % n, pad=8), shot(SP + 'c%s_a.html' % n, sel, SP + 'c%s_a.png' % n, pad=8))
    print(hashlib.md5(open(SP + 'c%s_b.png' % n,'rb').read()).hexdigest(), hashlib.md5(open(SP + 'c%s_a.png' % n,'rb').read()).hexdigest())
if __name__ == '__main__':
    case(2, 'main_plan.html', 'int_plan.html', 0, "document.querySelector('.pp-inbox').closest('.card')", CSS_PLAN, 'class="pp-inbox"')
    case(3, 'main_pay.html', 'int_pay.html', 0, "document.querySelector('.pp-wrap')", CSS_PAY, 'class="pp-thumbs"')
