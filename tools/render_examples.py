"""Generate the British word audio packs from the IPA lesson catalog.

Run from the project root with numpy, onnxruntime and lameenc installed.
python tools/render_examples.py /path/to/model-directory

The directory holds tokenizer.json (renamed tok.json), voices/bf_emma.bin
(renamed emma.bin) and onnx/model_quantized.onnx (renamed model.onnx)
from https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX.
Only generated speech is distributed. No model is needed during playback.
"""
import json,onnxruntime as ort,numpy as np,lameenc,base64
from pathlib import Path
import sys,subprocess
lib=Path(sys.argv[1])
Path("audio/patterns").mkdir(parents=True,exist_ok=True)
g=json.loads(Path('ipa-guide.js').read_text().split(' = ')[1].strip(';\n'))
data=json.loads(Path('ipa-patterns.js').read_text().split(' = ')[1].strip(';\n'))
assert set(data)==set(item[0] for item in g)
vocab=json.loads((lib/'tok.json').read_text())['model']['vocab']
voices=np.fromfile(lib/'emma.bin',dtype='float32').reshape(-1,256)
options=ort.SessionOptions();options.intra_op_num_threads=2;options.inter_op_num_threads=1
model=ort.InferenceSession(str(lib/'model.onnx'),sess_options=options)
def generate(ipa,whole=False):
 text=ipa.replace('.','').replace('r','ɹ').replace('dʒ','ʤ').replace('tʃ','ʧ').replace('e','ɛ').replace('ɛɪ','eɪ')
 if 'ˈ' not in text:
  for i,ch in enumerate(text):
   if ch in 'aæɑɛeɪɒɔʊʌəɜui':
    text=text[:i]+'ˈ'+text[i:];break
 if whole:
  # Tokenization used by the British Kokoro voice. Retain each diphthong as a single sound.
  for source,token in [('eɪ','A'),('aɪ','I'),('aʊ','W'),('ɔɪ','Y'),('əʊ','Q'),('ɛə','ɛː')]:
   text=text.replace(source,token)
 text+='.'
 ids=[vocab[t] for t in text]
 o=model.run(None,{'input_ids':np.array([[0,*ids,0]],dtype='int64'),'style':voices[len(ids):len(ids)+1],'speed':np.array([1.0 if whole else .93],dtype='float32')})[0].flatten()
 assert abs(o).max()>.01 and 5800<len(o)<85000,(ipa,len(o))
 wav=(o*(26500/abs(o).max())).astype('<i2')
 enc=lameenc.Encoder();enc.set_bit_rate(96 if whole else 64);enc.set_in_sample_rate(24000);enc.set_channels(1);enc.set_quality(2)
 return base64.b64encode(enc.encode(wav.tobytes())+enc.flush()).decode()
# Reuse exactly the same verified British files as the existing study page.
# Resolve the local bank via the app's own priority order, including its embedded MP3s.
original=json.loads(subprocess.check_output(['node','-e',"""
const fs=require('fs');
eval(['audio/ipa-uk.js','audio/uk-lessons.js','audio/whole-words.js','ipa-patterns.js']
 .map(p=>fs.readFileSync(p,'utf8')).join('\\n')+ `
const out={};
for(const group of Object.values(ipaPatterns))for(const [word] of Object.values(group).flat()){
 const src=WholePronunciation.local(word);
 if(src)out[word]=src.startsWith("data:")?src.split(",")[1]:fs.readFileSync(src).toString("base64");
}
process.stdout.write(JSON.stringify(out));`)
"""]))
cache={}
for target,rows in data.items():
 name=next(x[1] for x in g if x[0]==target)
 out={}
 for chars,words in rows.items():
  for word,ipa,gloss in words:
   assert chars in word and target in ipa and word not in out,(chars,word,ipa,target)
   if word in original:out[word]=original[word]
   else:
    if ipa not in cache:cache[ipa]=generate(ipa,whole=True)
    out[word]=cache[ipa]
 Path('audio/patterns/'+name+'.json').write_text(json.dumps(out,separators=(',',':')))
 print(name,len(out),len(cache),flush=True)

if '--words-only' in sys.argv:sys.exit(0)

# Single phonemes and verified syllables are already bundled with the player.
existing=json.loads(Path("audio/ai-syllables.js").read_text().split("const aiSyllables=")[1].strip(";\n"))["uk"]
phones={row[0] for row in g}|{"i","u"}
out={}
for rows in data.values():
 for examples in rows.values():
  for word,ipa,_ in examples:
   parts=ipa.replace("r.",".r").replace("əˈ","ə.ˈ").replace("ɪˈ","ɪ.ˈ").replace("ˈ","").replace("ˌ","").split(".")
   if len(parts)<2:continue
   for part in parts:
    if part not in phones and part not in existing and part not in out:
     out[part]=generate(part)
     print(part,flush=True)
Path("audio/group-syllables.json").write_text(json.dumps(out,separators=(",",":")))
