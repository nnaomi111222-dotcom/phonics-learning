"""Rebuild from the MIT ECDICT CSV: python build.py /path/to/ecdict.csv
Install espeakng-loader for the British reference pronunciations.
"""
import csv, ctypes as c, gzip, json, re, sys
from pathlib import Path
import espeakng_loader as loader

out = Path(__file__).resolve().parent
lib = loader.load_library()
assert lib.espeak_Initialize(2,0,str(Path(loader.get_data_path()).parent).encode(),0)>0
assert lib.espeak_SetVoiceByName(b'en-GB-x-rp')==0
lib.espeak_TextToPhonemes.restype=c.c_char_p

def transcribe(word):
    raw=c.c_char_p(word.encode())
    return lib.espeak_TextToPhonemes(c.byref(raw),1,2).decode()

def meaning(text):
    for line in text.split('\\n'):
        line=re.sub(r'^(?:[a-zA-Z.]+\.\s*|\[[^]]+\]\s*)+', '', line.strip())
        parts=[]
        for part in re.split(r'[,，;；]',line):
            part=part.strip()
            if not re.search('[一-龥]',part) or len(part)>48:continue
            if parts and len(parts[0])+len(part)>18:break
            parts.append(part)
            if len(parts)==2:break
        if parts:return '；'.join(parts)
    return ''

entries={}
with open(sys.argv[1],encoding='utf-8-sig',newline='') as f:
    for row in csv.DictReader(f):
        raw=row['word']
        if not re.fullmatch("[a-z]+(?:['-][a-z]+)*",raw,re.I|re.ASCII) or len(raw)>60:continue
        word=raw.lower()
        if raw!=word and word in entries:continue
        zh=meaning(row['translation'])
        if zh:entries[word]=zh
print(len(entries),flush=True)
words=sorted(entries)
# A lookup downloads only the slice whose lower bound precedes the word.
bounds=[]
for start in range(0,len(words),8000):
    chunk=words[start:start+8000]
    data=''.join(w+'\t'+transcribe(w)+'\t'+entries[w]+'\n' for w in chunk)
    (out/(str(len(bounds))+'.bin')).write_bytes(gzip.compress(data.encode(),compresslevel=8,mtime=0))
    bounds.append(chunk[0])
(out/'bounds.json').write_text(json.dumps(bounds,separators=(',',':'))+'\n')
