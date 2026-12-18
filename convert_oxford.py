# -*- coding: utf-8 -*-
# Chuyen du lieu tu file Oxford_3000_TOEIC_600_Bien_tap_batch_9.xlsx
# (cac sheet A1/A2/B1/B2 + TOEIC 600) thanh cac file JS dung cho giao dien hoc tieng Anh.
#   - Word       -> word
#   - POS        -> pos
#   - IPA        -> pinyin (giu ten field de tai su dung code hien thi)
#   - Nghia VI   -> meanings[]
#   - Vi du EN   -> examples[].sentence
#   - Dich vi du -> examples[].meaning (ban dich tieng Viet cua cau vi du)
import sys, os, json, re
sys.stdout.reconfigure(encoding='utf-8')
import openpyxl

BASE = os.path.dirname(os.path.abspath(__file__))
XLSX = os.path.join(BASE, "Oxford_3000_TOEIC_600_bien_tap_dot_22_muc_966_1025.xlsx")


def clean_str(v):
    if v is None:
        return ""
    return str(v).strip()


def parse_sheet(ws):
    vocab = []
    uid = 1
    for row in ws.iter_rows(min_row=2, values_only=True):
        word = clean_str(row[1])
        if not word:
            continue

        pos = clean_str(row[2])
        ipa = clean_str(row[4])
        meaning = clean_str(row[5])
        example = clean_str(row[6])
        example_vi = clean_str(row[7]) if len(row) > 7 else ""

        meanings = [m.strip() for m in re.split(r"[;\n]", meaning) if m.strip()]
        if not meanings and meaning:
            meanings = [meaning]

        examples = []
        if example:
            examples.append({"sentence": example, "pinyin": "", "meaning": example_vi})

        vocab.append({
            "id": uid,
            "word": word,
            "pinyin": ipa,
            "pos": pos,
            "meanings": meanings,
            "examples": examples
        })
        uid += 1
    return vocab


LEVELS = [("A1", "vocab_oxford_a1.js"),
          ("A2", "vocab_oxford_a2.js"),
          ("B1", "vocab_oxford_b1.js"),
          ("B2", "vocab_oxford_b2.js")]

wb = openpyxl.load_workbook(XLSX, read_only=True)
for level, outname in LEVELS:
    ws = wb[level]
    data = parse_sheet(ws)
    js = "const VOCAB_OXFORD_%s = " % level + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ";"
    with open(os.path.join(BASE, outname), "w", encoding="utf-8") as f:
        f.write(js)
    total_lessons = (len(data) + 49) // 50
    print("%s: %d tu -> %s (%d bai)" % (level, len(data), outname, total_lessons))

# ===== TOEIC 600 =====
# Doc tu sheet "TOEIC 600" (cung file bien tap).
# Duoc hien thi nhu mot cap do rieng, xep sau B2.
toeic_wb = openpyxl.load_workbook(XLSX, read_only=True)
toeic_data = parse_sheet(toeic_wb["TOEIC 600"])
toeic_js = "const VOCAB_OXFORD_TOEIC = " + json.dumps(toeic_data, ensure_ascii=False, separators=(',', ':')) + ";"
with open(os.path.join(BASE, "vocab_oxford_toeic.js"), "w", encoding="utf-8") as f:
    f.write(toeic_js)
print("TOEIC: %d tu -> vocab_oxford_toeic.js (%d bai)" % (len(toeic_data), (len(toeic_data) + 49) // 50))

print("Done!")
