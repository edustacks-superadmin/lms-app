import fitz
import sys

sys.stdout.reconfigure(encoding='utf-8')

doc = fitz.open(r"D:\dev\LMS APP\Temporary files\398- CIVIL ENGINEERING_092025.pdf")

page = doc[0]
blocks = page.get_text("dict")["blocks"]
for b in blocks:
    if "lines" in b:
        for line in b["lines"]:
            spans_text = " | ".join([f"'{s['text']}' (font={s['font']}, flags={s['flags']}, bbox={[round(x,1) for x in s['bbox']]})" for s in line["spans"]])
            print(spans_text)
