import fitz
import sys

sys.stdout.reconfigure(encoding='utf-8')

doc = fitz.open(r"D:\dev\LMS APP\Temporary files\398- CIVIL ENGINEERING_092025.pdf")
print("Total pages:", len(doc))

for page_num in range(min(5, len(doc))):
    page = doc[page_num]
    text = page.get_text()
    print(f"\n--- PAGE {page_num + 1} ---")
    print(text)

# Check last 3 pages
if len(doc) > 5:
    for page_num in range(len(doc) - 3, len(doc)):
        page = doc[page_num]
        print(f"\n--- LAST PAGE {page_num + 1} ---")
        print(page.get_text())
