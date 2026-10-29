import urllib.request
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.stdout.reconfigure(encoding='utf-8')

API_KEY = 'sk-170c8d86a2844112b5305f95b05c9d53'
URL = 'https://api.deepseek.com/chat/completions'
INPUT_FILE = r'D:\dev\LMS APP\next-app\scripts\folder_685_questions.json'
OUT_FILE = r'D:\dev\LMS APP\Temporary files\classified_685.json'

# Load 121 chapters
chapters_file = r'D:\dev\LMS APP\next-app\scripts\all_chapters.json'
with open(chapters_file, 'r', encoding='utf-8') as f:
    all_chapters = json.load(f)

taxonomy_text = "\n".join([f"{c['id']}: {c['name']} (Unit: {c['unit']})" for c in all_chapters])
chapter_ids_set = {c['id'] for c in all_chapters}

# Load Folder 685 questions
with open(INPUT_FILE, 'r', encoding='utf-8') as f:
    questions = json.load(f)

print(f"Total questions to classify for Folder 685: {len(questions)}")

# Remove old truncated file if exists
if os.path.exists(OUT_FILE):
    try:
        os.remove(OUT_FILE)
    except Exception:
        pass

classified_map = {}

def classify_batch(batch):
    batch_str = "\n\n".join([f"Q{q['position']} (ID: {q['question_id']}): {q['question_text']}\nOptions: {json.dumps(q.get('options', []))}" for q in batch])
    prompt = f"""You are an expert Civil Engineering professor & TNPSC examiner.
Assign each of the following exam questions to the MOST ACCURATE Chapter ID from the official syllabus list below.

OFFICIAL SYLLABUS CHAPTERS:
{taxonomy_text}

QUESTIONS TO CLASSIFY:
{batch_str}

RULES:
1. Output valid JSON with key 'classifications' containing a list of objects:
{{
  "classifications": [
    {{
      "position": 1,
      "question_id": 68096,
      "chapter_id": 549
    }}
  ]
}}
"""
    payload = {
        'model': 'deepseek-chat',
        'messages': [{'role': 'user', 'content': prompt}],
        'temperature': 0.1,
        'response_format': {'type': 'json_object'}
    }

    for attempt in range(3):
        try:
            req = urllib.request.Request(URL, data=json.dumps(payload).encode('utf-8'), headers={
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {API_KEY}'
            })
            with urllib.request.urlopen(req, timeout=60) as resp:
                res = json.loads(resp.read().decode('utf-8'))
                content = json.loads(res['choices'][0]['message']['content'])
                return content.get('classifications', [])
        except Exception as e:
            print(f"Retry on batch Q{batch[0]['position']}-Q{batch[-1]['position']}: {e}")
            time.sleep(2)
    return []

# Build 10-question batches
batches = []
batch_size = 10
for i in range(0, len(questions), batch_size):
    b = questions[i:i+batch_size]
    unclassified = [q for q in b if q['question_id'] not in classified_map]
    if unclassified:
        batches.append(unclassified)

print(f"Batches to process: {len(batches)}")

if batches:
    with ThreadPoolExecutor(max_workers=5) as executor:
        future_to_batch = {executor.submit(classify_batch, b): b for b in batches}
        for future in as_completed(future_to_batch):
            b = future_to_batch[future]
            try:
                items = future.result()
                for it in items:
                    q_id = it.get('question_id')
                    ch_id = it.get('chapter_id')
                    if q_id and ch_id in chapter_ids_set:
                        classified_map[q_id] = it
                    elif q_id:
                        print(f"Warning: Invalid chapter_id {ch_id} for question {q_id}")
                print(f"✅ Classified batch Q{b[0]['position']}-Q{b[-1]['position']} ({len(items)} items). Total classified: {len(classified_map)}/{len(questions)}")
                
                # Save progress
                sorted_res = sorted(list(classified_map.values()), key=lambda x: x.get('position', 0))
                with open(OUT_FILE, 'w', encoding='utf-8') as f:
                    json.dump(sorted_res, f, indent=2)
            except Exception as e:
                print(f"❌ Error in batch Q{b[0]['position']}-Q{b[-1]['position']}: {e}")

sorted_res = sorted(list(classified_map.values()), key=lambda x: x.get('position', 0))
with open(OUT_FILE, 'w', encoding='utf-8') as f:
    json.dump(sorted_res, f, indent=2)

print(f"\n🎉 Classification complete! Saved {len(sorted_res)}/{len(questions)} to {OUT_FILE}")
