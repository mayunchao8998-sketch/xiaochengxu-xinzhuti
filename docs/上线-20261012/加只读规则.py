# 给本项目加一条权限规则：允许 Claude 只读云数据库里的文档内容（只加「读」，不加「写」）。
# 由用户本人运行。写到本项目的 .claude/settings.local.json，不动全局设置；已有内容原样保留。
# 用法：python3 加只读规则.py [项目目录]   撤销：python3 加只读规则.py --undo [项目目录]
import json, os, sys

RULE = 'mcp__cloudbase__readNoSqlDatabaseContent'
args = [a for a in sys.argv[1:] if a != '--undo']
undo = '--undo' in sys.argv[1:]
root = args[0] if args else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
path = os.path.join(os.path.abspath(root), '.claude', 'settings.local.json')

data = {}
if os.path.exists(path):
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
allow = data.setdefault('permissions', {}).setdefault('allow', [])
if undo:
    if RULE in allow:
        allow.remove(RULE)
    msg = '已撤销'
else:
    if RULE not in allow:
        allow.append(RULE)
    msg = '已加上'
os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write('\n')
print(msg + '：' + RULE)
print('文件：' + path)
