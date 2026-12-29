"""Run after build.py with the same ECDICT CSV. One POS code per dictionary entry."""
import csv, gzip, json, re, sys
from pathlib import Path
from collections import Counter

root=Path(__file__).resolve().parent
tags={'n':'n','v':'v','vi':'v','vt':'v','v.i':'v','v.t':'v','adj':'a','a':'a',
      'adv':'d','prep':'p','pron':'r','conj':'c','det':'t','num':'m','int':'i','interj':'i',
      'art':'b','aux':'u','pl':'n','n.pl':'n'}
parts={}
with open(sys.argv[1],encoding='utf-8-sig',newline='') as f:
    for row in csv.DictReader(f):
        word=row['word'].lower()
        if not re.fullmatch("[a-z]+(?:['-][a-z]+)*",word):continue
        if word!=row['word'] and word in parts:continue
        for line in row['translation'].split('\\n'):
            if not re.search('[一-龥]',line):continue
            match=re.match(r'([a-z.]+)\.',line.strip())
            if match and match[1] in tags:parts[word]=tags[match[1]]
            break

groups=[]
for i,first in enumerate(json.loads((root/'bounds.json').read_text())):
    rows=gzip.decompress((root/f'{i}.bin').read_bytes()).decode().splitlines()
    assert rows[0].split('\t')[0]==first
    groups.append(''.join(parts.get(row.split('\t')[0],'-') for row in rows))
print(Counter(''.join(groups)))
(root/'parts.bin').write_bytes(gzip.compress(json.dumps(groups).encode(),mtime=0))
