import sys; sys.path.insert(0,'.')
from inj import *; from render import render
for k in sys.argv[1:]:
    fn=build(k); i=render(fn,A+k+'.png',750,1000)
    print(k,{x:v for x,v in i.items() if x not in('txt','lab')})
