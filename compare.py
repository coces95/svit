import json, re, time, os, urllib.request
import ctranslate2
from ctranslate2.converters import TransformersConverter
from transformers import AutoTokenizer

MODELS = {"pl": "Helsinki-NLP/opus-mt-tc-big-zlw-zle",
          "ru": "Helsinki-NLP/opus-mt-tc-big-zle-zle",
          "en": "Helsinki-NLP/opus-mt-tc-big-en-zle"}
EXTRA = {"pl": ["Rozejm świąteczny dobiega końca", "Bożonarodzeniowy rozejm dobiega końca. Rosja zapowiada wznowienie ataków",
                "Alarm w obwodzie królewieckim", "Karta pobytu dla obywateli Ukrainy. Zmiany od nowego roku"],
         "ru": [], "en": ["Christmas truce draws to an end"]}

def lang(x):
    if re.search("[а-яё]", x, re.I):
        return "uk" if re.search("[іїєґ]", x, re.I) else "ru"
    if re.search("[ąćęłńśźż]", x, re.I) or re.search(r"\b(w|na|się|z|do|nie|jest|po|przez|dla)\b", x):
        return "pl"
    return "en"

raw = urllib.request.urlopen("https://coces95.github.io/svit/state.json").read().decode("utf-8")
rows, seen = {"pl": [], "ru": [], "en": []}, set()
for n in json.loads(raw)["news"]:
    for i in n["items"]:
        for src, old in ((i.get("t"), i.get("uk")), (i.get("d"), i.get("ud"))):
            if src and old and src not in seen:
                seen.add(src)
                l = lang(src)
                if l in rows:
                    rows[l].append((src, old))

def sents(x):
    return [p for p in re.split(r"(?<=[.!?…])\s+|\n+", x.strip()) if p.strip()]

for l, name in MODELS.items():
    t0 = time.time()
    TransformersConverter(name).convert("m_" + l, quantization="int8")
    tok = AutoTokenizer.from_pretrained(name)
    tr = ctranslate2.Translator("m_" + l, device="cpu", inter_threads=1, intra_threads=os.cpu_count())
    size = sum(os.path.getsize(os.path.join("m_" + l, f)) for f in os.listdir("m_" + l)) / 1e6
    t1 = time.time()
    data = [(e, "") for e in EXTRA[l]] + rows[l]
    flat, owner = [], []
    for k, (src, _) in enumerate(data):
        for p in sents(src):
            flat.append(tok.convert_ids_to_tokens(tok.encode(">>ukr<< " + p, truncation=True, max_length=400)))
            owner.append(k)
    res = tr.translate_batch(flat, beam_size=4, max_batch_size=1024, batch_type="tokens", max_decoding_length=300)
    out = [""] * len(data)
    for k, r in zip(owner, res):
        out[k] = (out[k] + " " + tok.decode(tok.convert_tokens_to_ids(r.hypotheses[0]), skip_special_tokens=True)).strip()
    t2 = time.time()
    print(f"### {l}: texts {len(data)}, sentences {len(flat)}, prepare {t1-t0:.0f}s, translate {t2-t1:.0f}s, int8 {size:.0f} MB")
    step = max(1, len(rows[l]) // 24)
    e = len(EXTRA[l])
    for k in list(range(e)) + list(range(e, len(data), step))[:24]:
        print("SRC ", data[k][0][:400].replace("\n", " "))
        print("OLD ", data[k][1][:400].replace("\n", " "))
        print("NEW ", out[k][:400])
        print()