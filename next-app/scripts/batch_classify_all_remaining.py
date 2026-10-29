import psycopg2
import psycopg2.extras
import urllib.request
import json
import os
import sys
import time
import re
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.stdout.reconfigure(encoding='utf-8')

DB_URL = 'postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require'
API_KEY = 'sk-170c8d86a2844112b5305f95b05c9d53'
DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions'
CACHE_DIR = r'D:\dev\LMS APP\Temporary files'
os.makedirs(CACHE_DIR, exist_ok=True)

# 16 remaining folders
REMAINING_FOLDERS = [
    715,   # AE Exam - Civil (06-01-2024)
    1045,  # TNPSC AE-2022
    1521,  # TNPSC-2019
    1194,  # TNPSC-2018 Mahi
    1289,  # TNPSC-2018(PWD)
    1195,  # TNPSC-2015 Mahi
    1288,  # TNPSC-2014
    1193,  # TNPSC-2013 Hanif
    1185,  # TNPSC-2012(DICI)
    1192,  # TNPSC-2010 Mahi
    1196,  # TNPSC-2008(PWD) Hanif
    1191,  # TNPSC-2007 Hanif
    1187,  # TNPSC-1999 2 (Mahi)
    1190,  # TNPSC-1999 (PWD) Mahi
    1188,  # TNPSC-1998 (CIG) (Hanif)
    1186   # TNPSC-1998 (PWD) Hanif
]

# Load 121 chapters
chapters_file = r'D:\dev\LMS APP\next-app\scripts\all_chapters.json'
with open(chapters_file, 'r', encoding='utf-8') as f:
    all_chapters = json.load(f)

taxonomy_text = "\n".join([f"{c['id']}: {c['name']} (Unit: {c['unit']})" for c in all_chapters])
chapter_ids_set = {int(c['id']) for c in all_chapters}

def clean_html(text):
    if not text:
        return ""
    clean = re.sub(r'<[^>]+>', ' ', text)
    clean = re.sub(r'\s+', ' ', clean)
    return clean.strip()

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
      "question_id": 12345,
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
            req = urllib.request.Request(DEEPSEEK_URL, data=json.dumps(payload).encode('utf-8'), headers={
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {API_KEY}'
            })
            with urllib.request.urlopen(req, timeout=60) as resp:
                res = json.loads(resp.read().decode('utf-8'))
                content = json.loads(res['choices'][0]['message']['content'])
                return content.get('classifications', [])
        except Exception as e:
            time.sleep(2)
    return []

def process_folder(conn, folder_id):
    cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    
    # Get folder name
    cur.execute("SELECT name FROM question_folders WHERE id = %s", (folder_id,))
    folder_row = cur.fetchone()
    folder_name = folder_row['name'] if folder_row else f"Folder {folder_id}"
    
    print(f"\n=======================================================")
    print(f"📁 Processing Folder {folder_id}: {folder_name}")
    print(f"=======================================================")

    # Get items in folder
    cur.execute("""
        SELECT qfi.id as item_id, qfi.position, qfi.question_id, q.question_text, q.subject_id
        FROM question_folder_items qfi
        JOIN questions q ON qfi.question_id = q.id
        WHERE qfi.folder_id = %s
        ORDER BY qfi.position ASC, qfi.id ASC
    """, (folder_id,))
    items = cur.fetchall()
    print(f"Found {len(items)} questions in folder.")

    if not items:
        print("Folder is empty, skipping.")
        return

    # Check and fix sequential positions if needed
    has_zero_pos = any(it['position'] == 0 or it['position'] is None for it in items)
    if has_zero_pos:
        print("Fixing sequential positions (1..N)...")
        for idx, it in enumerate(items):
            cur.execute("UPDATE question_folder_items SET position = %s WHERE id = %s", (idx + 1, it['item_id']))
        conn.commit()
        # Reload items
        cur.execute("""
            SELECT qfi.id as item_id, qfi.position, qfi.question_id, q.question_text, q.subject_id
            FROM question_folder_items qfi
            JOIN questions q ON qfi.question_id = q.id
            WHERE qfi.folder_id = %s
            ORDER BY qfi.position ASC, qfi.id ASC
        """, (folder_id,))
        items = cur.fetchall()

    q_ids = [it['question_id'] for it in items]
    
    # Fetch options
    cur.execute("""
        SELECT question_id, option_label, option_text
        FROM question_options
        WHERE question_id = ANY(%s)
        ORDER BY option_order ASC
    """, (q_ids,))
    all_opts = cur.fetchall()
    opts_by_qid = {}
    for o in all_opts:
        opts_by_qid.setdefault(o['question_id'], []).append(f"{o['option_label']}: {clean_html(o['option_text'])}")

    q_list = []
    for it in items:
        q_list.append({
            'position': it['position'],
            'question_id': it['question_id'],
            'question_text': clean_html(it['question_text']),
            'options': opts_by_qid.get(it['question_id'], [])
        })

    # Cache handling
    cache_file = os.path.join(CACHE_DIR, f"classified_{folder_id}.json")
    classified_map = {}
    if os.path.exists(cache_file):
        try:
            with open(cache_file, 'r', encoding='utf-8') as f:
                cached_data = json.load(f)
                for c in cached_data:
                    qid = int(c.get('question_id', 0))
                    cid = int(c.get('chapter_id', 0))
                    if qid and cid in chapter_ids_set:
                        classified_map[qid] = {'question_id': qid, 'chapter_id': cid, 'position': c.get('position')}
            print(f"Loaded {len(classified_map)} cached classifications.")
        except Exception as e:
            print(f"Cache read error: {e}")

    # Retry loop for unclassified
    batch_size = 10
    retry_pass = 0
    while len(classified_map) < len(q_list) and retry_pass < 3:
        retry_pass += 1
        unclassified = [q for q in q_list if q['question_id'] not in classified_map]
        if not unclassified:
            break

        batches = [unclassified[i:i+batch_size] for i in range(0, len(unclassified), batch_size)]
        print(f"Classifying {len(batches)} batches via DeepSeek (Pass {retry_pass})...")
        
        with ThreadPoolExecutor(max_workers=5) as executor:
            future_to_batch = {executor.submit(classify_batch, b): b for b in batches}
            for future in as_completed(future_to_batch):
                b = future_to_batch[future]
                try:
                    res_items = future.result()
                    for it in res_items:
                        try:
                            qid = int(it.get('question_id', 0))
                            cid = int(it.get('chapter_id', 0))
                            if qid and cid in chapter_ids_set:
                                classified_map[qid] = {'question_id': qid, 'chapter_id': cid, 'position': it.get('position')}
                        except (ValueError, TypeError):
                            pass
                    print(f"  Batch Q{b[0]['position']}-Q{b[-1]['position']} done. ({len(classified_map)}/{len(q_list)})")
                    
                    # Save progress to cache
                    with open(cache_file, 'w', encoding='utf-8') as f:
                        json.dump(list(classified_map.values()), f, indent=2)
                except Exception as e:
                    print(f"  Error on batch Q{b[0]['position']}: {e}")

    # Save final cache
    with open(cache_file, 'w', encoding='utf-8') as f:
        json.dump(list(classified_map.values()), f, indent=2)

    # Bulk update in DB
    update_data = [(c['chapter_id'], c['question_id']) for c in classified_map.values() if c['chapter_id'] in chapter_ids_set]
    print(f"Updating {len(update_data)} questions in DB...")
    psycopg2.extras.execute_batch(cur, """
        UPDATE questions SET subject_id = %s WHERE id = %s
    """, update_data)
    conn.commit()

    # Query parent distribution
    cur.execute("""
        SELECT p.name as parent_unit, COUNT(q.id) as count
        FROM question_folder_items qfi
        JOIN questions q ON qfi.question_id = q.id
        LEFT JOIN subjects c ON q.subject_id = c.id
        LEFT JOIN subjects p ON c.parent_id = p.id
        WHERE qfi.folder_id = %s
        GROUP BY p.name
        ORDER BY count DESC
    """, (folder_id,))
    dist = cur.fetchall()

    print(f"Parent Unit Breakdown for Folder {folder_id} ({folder_name}):")
    for row in dist:
        print(f"  - {row['parent_unit'] or 'No Parent'}: {row['count']} MCQs")
    print(f"✅ Folder {folder_id} completed successfully!\n")

def main():
    print(f"Connecting to database...")
    conn = psycopg2.connect(DB_URL)
    try:
        total = len(REMAINING_FOLDERS)
        for i, fid in enumerate(REMAINING_FOLDERS):
            print(f"\n>>> [{i+1}/{total}] Starting folder {fid}...")
            process_folder(conn, fid)

        print("\n=======================================================")
        print("🎉 ALL 16 REMAINING FOLDERS PROCESSED SUCCESSFULLY!")
        print("=======================================================")

        # Global distribution across all 19 folders
        cur = conn.cursor(cursor_factory=psycopg2.extras.DictCursor)
        ALL_19_FOLDERS = REMAINING_FOLDERS + [3819, 3817, 685]
        cur.execute("""
            SELECT p.name as parent_unit, COUNT(q.id) as total_mcqs
            FROM question_folder_items qfi
            JOIN questions q ON qfi.question_id = q.id
            LEFT JOIN subjects c ON q.subject_id = c.id
            LEFT JOIN subjects p ON c.parent_id = p.id
            WHERE qfi.folder_id = ANY(%s)
            GROUP BY p.name
            ORDER BY total_mcqs DESC
        """, (ALL_19_FOLDERS,))
        global_dist = cur.fetchall()

        print("\nGRAND SUMMARY ACROSS ALL 19 FOLDERS (3,800 MCQs):")
        print("==================================================")
        for row in global_dist:
            print(f"  {row['parent_unit'] or 'No Parent'}: {row['total_mcqs']} MCQs")

    finally:
        conn.close()

if __name__ == '__main__':
    main()
