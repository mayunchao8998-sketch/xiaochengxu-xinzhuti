# -*- coding: utf-8 -*-
from lib import *
P='file://'+os.path.abspath('../../逐页规格-20261002/预览/')
old=ph('客户存货','<div style="text-align:center;margin-top:200px;font-size:15px;color:#80848A">待开发，下一版上线</div>')
H='file://'+os.path.abspath('.')
img=lambda n:'<img style="width:391px;display:block" src="%s/%s">'%(H,n)
out('客户存货页：本版去向','现在是暂停页（PAUSED）。本版：该路由整页由「单位寄存货」取代，「下一版」字样随暂停页一起删除；版式照 20 号定稿（入口、主页、申请、详情、闻喜库任务、更正流水均已有定稿预览，此处引两帧，已裁到机身、去掉编号标注）。旧客户存货保留原类型、不自动迁。',G(cell('现在（暂停页）',old),cell('本版·主页（20 号定稿）',img('c_main.png')),cell('本版·入口（20 号定稿，手机号遮挡）',img('c_entry.png'))),'客户存货页去向',3,1010)
