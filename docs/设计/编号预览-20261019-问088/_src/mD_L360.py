# -*- coding: utf-8 -*-
from mD_common import *
gen.CSS += '''
.errd{display:flex;align-items:center;margin:12px 16px 0;padding:12px 16px;border-radius:16px;font-size:13px;color:#B24A38;line-height:1.6;background:linear-gradient(158deg,rgba(178,74,56,.16),rgba(178,74,56,.07) 60%,rgba(255,255,255,.4));box-shadow:inset 0 1.5px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(178,74,56,.22)}
.errd i{width:10px;height:10px;border-radius:50%;background:#B24A38;margin-right:8px;flex-shrink:0;box-shadow:0 0 0 3px rgba(178,74,56,.18)}
.lite .errd{background:#F1DAD4;box-shadow:none}
.ngc.sm .v{font-size:15px;font-weight:600}
.pk{display:flex;justify-content:space-between;align-items:center;font-size:14px}
'''
def pick(): return GL('<div class=pk><span>发货表 0412.xlsx</span><span class="kb s">重新选择</span></div><div style="margin-top:8px"><span class="gb s">拍照识别报价单</span></div>')
ERR = '<div class=errd><i></i>读取失败：缺少「日期」列</div>'
ASK = '<div class=dcr style="margin-left:16px"><span class="kb s">让 AI 看看</span></div>'
def g1(l): return NAV('一键导入') + pick() + ERR, ''
def g2(l): return NAV('一键导入') + pick() + ERR + ASK, ''
def g3(l):
    det = NG([('文件', '发货表 0412'), ('失败行（行）', '126'), ('缺少列', '日期')], 'sm')
    return TOP() + UM('导入失败，帮我看看原因') + A('导入报错详情', det, '带入：错误详情') + INB(role='物采'), ''
def h1(l): return NAV('提货计划导出') + GL('<div class=pk><span>计划 JH-1012-03</span><span>三级螺纹 25</span></div>') + '<div class=errd><i></i>导出失败：网络中断</div>', ''
def h2(l): return NAV('提货计划导出') + GL('<div class=pk><span>计划 JH-1012-03</span><span>三级螺纹 25</span></div>') + '<div class=errd><i></i>导出失败：网络中断</div>' + ASK, ''
def h3(l):
    det = NG([('计划', 'JH-1012-03'), ('步骤', '生成文件'), ('错误', '网络中断')], 'sm')
    return TOP() + UM('导出失败，帮我看看原因') + A('导出报错详情', det, '带入：错误详情') + INB(role='业务经理'), ''
def mk(lab, f, lite=False):
    h, e = f(lite); return FR(lab, h, lite, e)
rows = [
 [mk('改前　导入页　读取失败只有红条', g1), mk('改后　红条下多「让 AI 看看」', g2)],
 [mk('改后　点后进问 AI 页　错误详情自动带入', g3), mk('改后 .lite 降级　导入页', g2, True)],
 [mk('改前　导出页　失败只有红条', h1), mk('改后　导出页多「让 AI 看看」', h2)],
 [mk('改后　导出页点后　错误详情自动带入', h3), mk('改后 .lite 降级　导出页', h2, True)],
]
SH('L360-让AI看看', 'L360 导出或导入失败处出现「让 AI 看看」，错误详情自动带入新消息，详情不含密钥',
   '左改前、右改后；导入页与导出页各两排。落在：业务经理、物采，导出页、导入页。', rows)
