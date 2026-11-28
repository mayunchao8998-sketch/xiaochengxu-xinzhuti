# -*- coding: utf-8 -*-
# 27 欢迎页 · 用户 10-04「A」案：深底、印章在上（seal-logo.png 原图，不重画）、SHANJIN GUOMAO、判定玻璃条在下。
import os, common, p27
SEAL=os.path.abspath('../../../../../miniprogram/images/seal-logo.png')
p27.TOWER='<div class="sealA"><img src="file://%s"><div class="en">SHANJIN GUOMAO</div></div>'%SEAL
common.CSS+='''
.wbg{background:radial-gradient(120% 90% at 50% 34%,#2a2622 0%,#161412 58%,#0d0c0b 100%)}
.wbg:before{content:"";position:absolute;left:50%;top:34%;width:480px;height:480px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,rgba(255,240,205,.14),rgba(255,240,205,0) 62%)}
.sealA{position:absolute;left:0;right:0;top:128px;text-align:center}
.sealA img{width:146px;display:block;margin:0 auto}
.sealA .en{margin-top:16px;font-size:12px;letter-spacing:.42em;color:rgba(253,251,247,.5);padding-left:.42em}
.wv{background:linear-gradient(180deg,rgba(255,255,255,.14),rgba(255,255,255,.05));border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 14px 36px rgba(0,0,0,.35);color:#FDFBF7}
.wv .nb2{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.32)}
.lite .wbg{background:#181614}.lite .wbg:before{display:none}.lite .wv{background:#2A2724;border:1px solid #4A4540;box-shadow:none}.lite .wv .nb2{background:#3A3632}
'''
p27.main_w()
