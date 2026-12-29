"""Pack complete British recordings from a local, approved recording library.

Run with the path to a folder of <word>.mp3 recordings. No speech synthesis,
cutting or re-timing. Existing lesson recordings follow the app's source order.
"""
import base64, json, subprocess, sys
from pathlib import Path

library=Path(sys.argv[1])
guide=json.loads(Path('ipa-guide.js').read_text().split(' = ')[1].strip(';\n'))
data=json.loads(Path('ipa-patterns.js').read_text().split(' = ')[1].strip(';\n'))
original=json.loads(subprocess.check_output(['node','-e',r"""
const fs=require('fs');
eval(['audio/ipa-uk.js','audio/uk-lessons.js','audio/whole-words.js','ipa-patterns.js']
 .map(p=>fs.readFileSync(p,'utf8')).join('\n')+`
const out={};
for(const group of Object.values(ipaPatterns))for(const [word] of Object.values(group).flat()){
 const src=WholePronunciation.local(word);
 if(src)out[word]=src.startsWith("data:")?src.split(",")[1]:fs.readFileSync(src).toString("base64");
}
process.stdout.write(JSON.stringify(out));`)
"""]))
def full(word):
    if word in original:return original[word]
    path=Path("audio/whole")/(word+".mp3")
    if path.exists():return base64.b64encode(path.read_bytes()).decode()
    audio=(library/(word+'.mp3')).read_bytes()
    if not audio.startswith((b'ID3',b'\xff')):raise ValueError(word)
    return base64.b64encode(audio).decode()
def write(path,clips):
    Path(path).write_text(json.dumps(clips,separators=(',',':')))
for symbol,name,*_ in guide:
    clips={w:full(w) for items in data[symbol].values() for w,_,_ in items}
    write('audio/patterns/'+name+'.json',clips)
# Homophones must match the whole isolated syllable, including vowel quality.
parts={'strɔː':'straw','dɔː':'door','æp':'app','bʌb':'bub','bʌt':'but','fɒɡ':'fog',
       'sɪt':'sit','rəʊ':'row','neɪ':'neigh','tel':'tell','sʌm':'some','dɪn':'din',
       'jel':'yell','baʊt':'bout','ɡəʊ':'go','tiː':'tea','dɒk':'dock'}
write('audio/group-syllables.json',{ipa:full(word) for ipa,word in parts.items()})
