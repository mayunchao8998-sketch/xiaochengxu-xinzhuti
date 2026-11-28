# -*- coding: utf-8 -*-
import sys, hashlib; sys.path.insert(0, '.')
from build import *
b = io.open(SP + 'main_add.html', encoding='utf-8').read(); a = io.open(SP + 'int_add.html', encoding='utf-8').read()
b = put_photo(b, 'class="photos"'); a = put_photo(a, 'class="photos"')
io.open(SP + 'c1_b.html', 'w', encoding='utf-8').write(b); io.open(SP + 'c1_a.html', 'w', encoding='utf-8').write(a)
sel = "document.querySelector('.photos').closest('.card')"
print(shot(SP + 'c1_b.html', sel, SP + 'c1_b.png'), shot(SP + 'c1_a.html', sel, SP + 'c1_a.png'))
print(hashlib.md5(open(SP + 'c1_b.png','rb').read()).hexdigest(), hashlib.md5(open(SP + 'c1_a.png','rb').read()).hexdigest())
