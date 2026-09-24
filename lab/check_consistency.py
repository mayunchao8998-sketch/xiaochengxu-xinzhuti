# -*- coding: utf-8 -*-
# 这里只是个转发。真正的实现在 lab/audit/check_consistency.py，全项目只留那一份。
#
# 2026-09-02：lab/ 和 lab/audit/ 各躺着一份同名脚本，我随手挑一份跑、随手改一份，
# 两份就分叉了——同一道闸门两套实现，跑哪份得看运气。这正是自检表 3.8 说的
# 「别被自己的检查工具骗了」。合成一份，改哪儿都是改它。
import os, sys, runpy
_real = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audit', 'check_consistency.py')
runpy.run_path(_real, run_name='__main__')
