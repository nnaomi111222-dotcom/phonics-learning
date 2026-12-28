# Student English–Chinese index

The Chinese glosses are abbreviated from [ECDICT](https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a) under the [MIT licence](LICENSE.txt). The British reference pronunciations are machine estimates generated with eSpeak NG (espeakng-loader 0.2.4, en-GB-x-rp). These estimates are not dictionary transcriptions. For spellings outside this index the browser can use phonemizer 1.2.1, DictionaryAPI and MyMemory.

To rebuild, install espeakng-loader==0.2.4, then run `python lexicon/build.py /path/to/ecdict.csv`. The bounds in bounds.json select one gzip file. Each row contains spelling, pronunciation and gloss, separated at the first two tabs.
