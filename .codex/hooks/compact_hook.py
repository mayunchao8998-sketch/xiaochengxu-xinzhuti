#!/usr/bin/env python3
# 2026-09-27 用户定：压缩前后只记一行日志；压完注入恢复要求。不调模型、不改业务文件。
import json, sys, os, datetime
try:
    d = json.load(sys.stdin)
except Exception:
    d = {}
ev = d.get('hook_event_name', '?')
proj = os.environ.get('CLAUDE_PROJECT_DIR') or d.get('cwd') or '.'
log = os.path.join(proj, 'docs', '会话交接', '压缩日志.txt')
now = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
kind = d.get('trigger') or d.get('source') or '?'
try:
    os.makedirs(os.path.dirname(log), exist_ok=True)
    with open(log, 'a') as f:
        f.write(f"{now}\t{ev}\t{kind}\t{d.get('session_id','?')}\n")
except Exception:
    pass
if ev == 'SessionStart':
    msg = ('【刚自动压缩完】先做三件事再继续：'
           '①核最新一条用户消息有没有新指令或叫停；'
           '②按本会话角色读 docs/会话交接/代码.md、审核.md 或 设计.md（只读自己那份），再读总表相关项；'
           '③只读确认工作区和待办有没有被别人接手。'
           '然后从交接文件写的「下一步」接着做。不重读全部历史，不重做有证据的已完成工作；'
           '压缩不新增业务、付费、部署、改数据的权限，已暂停的仍暂停。正常压缩不报用户。')
    print(json.dumps({'hookSpecificOutput': {'hookEventName': 'SessionStart', 'additionalContext': msg}}, ensure_ascii=False))
