import json

with open(r'D:\dev\LMS APP\Temporary files\551_processed_cache.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

print("Count in 551_processed_cache:", len(data))
print("Sample item 0:", json.dumps(data[0], indent=2))
