"""
Publish the official RRB 2027 Annual Recruitment Calendar blog post to Supabase `posts`
and generate + upload the breaking-news Tanglish YouTube Short.

Usage:
  python scripts/publish_rrb_2027_calendar.py
"""

import asyncio
import datetime
import subprocess
import sys
import tempfile
from pathlib import Path

from supabase import create_client

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from yt_concept_shorts_automation import render_concept_slides  # noqa: E402
from yt_shorts_automation import (  # noqa: E402
    _get_ffmpeg_bin,
    build_video,
    get_audio_duration,
    get_youtube_service,
    load_config,
    post_youtube_comment,
    record_uploaded,
    synthesize_gemini_tts,
    synthesize_tts,
    upload_short,
)

SLUG = "rrb-2027-annual-recruitment-calendar-je-sse-alp-ntpc"
POST_TITLE = "RRB Annual Calendar 2027 Released (Official Circular): RRB JE in March, SSE in May, ALP, Technician & NTPC Dates"
POST_SUMMARY = (
    "Ministry of Railways (Railway Board) has released Circular No. 2026/E(RRB)/25/32 dated 31.12.2026 "
    "announcing the Annual Calendar for RRB Recruitments 2027 across 11 categories including ALP, JE/DMS/CMA, "
    "Senior Section Engineer (SSE), Technician, Station Master, NTPC, Paramedical, and Level-1."
)

POST_HTML = """
<div style="font-family: system-ui, -apple-system, sans-serif; line-height: 1.7; color: #1e293b;">
  <div style="background: linear-gradient(135deg, #0f172a, #1e3a8a); color: #ffffff; padding: 24px; border-radius: 16px; margin-bottom: 24px;">
    <span style="display: inline-block; background: #facc15; color: #0f172a; font-weight: 800; font-size: 12px; padding: 4px 12px; border-radius: 999px; text-transform: uppercase;">Official Railway Board Circular • 31 Dec 2026</span>
    <h2 style="margin: 12px 0 8px; font-size: 24px; font-weight: 800; color: #ffffff;">RRB Annual Recruitment Calendar 2027 (No. 2026/E(RRB)/25/32)</h2>
    <p style="margin: 0; color: #cbd5e1; font-size: 15px;">The Ministry of Railways (Railway Board) has officially notified the 2027 recruitment schedule for Zonal Railways, Production Units, and all Railway Recruitment Boards (RRBs).</p>
  </div>

  <p>On <strong>31 December 2026</strong>, the Railway Board issued official circular <strong>No. 2026/E(RRB)/25/32</strong> signed by <strong>Bathala Chandra Mohiyar, Director/E(RRB)</strong>, detailing the quarter-wise schedule for vacancy assessment, OIRMS indenting, and Draft Centralised Employment Notice (CEN) proposals for all <strong>11 major RRB recruitment categories in 2027</strong>.</p>

  <div style="background: #eff6ff; border-left: 5px solid #2563eb; padding: 16px 20px; border-radius: 10px; margin: 20px 0;">
    <h3 style="margin: 0 0 8px; color: #1e40af; font-size: 18px;">🔧 Big Alert for Diploma &amp; B.E./B.Tech Aspirants</h3>
    <ul style="margin: 0; padding-left: 20px;">
      <li><strong>RRB JE / DMS / CMA (Quarter 1):</strong> Vacancy assessment starts <strong>January 2027</strong> → Draft CEN proposal in <strong>March 2027</strong>.</li>
      <li><strong>Senior Section Engineer — SSE / Technical Entry Scheme (Quarter 2):</strong> Vacancy assessment in <strong>Feb–March 2027</strong> → Draft CEN proposal in <strong>May 2027</strong>.</li>
      <li><strong>RRB ALP (Quarter 1) &amp; Technicians (Quarter 2):</strong> Draft CEN in <strong>March 2027</strong> &amp; <strong>June 2027</strong>.</li>
    </ul>
  </div>

  <h3 style="font-size: 20px; font-weight: 800; color: #0f172a; margin-top: 28px;">📅 Complete Quarter-Wise RRB 2027 Calendar</h3>
  <div style="overflow-x: auto; margin: 16px 0;">
    <table style="width: 100%; border-collapse: collapse; font-size: 14px; border: 1px solid #cbd5e1;">
      <thead>
        <tr style="background: #0f172a; color: #ffffff; text-align: left;">
          <th style="padding: 12px; border: 1px solid #334155;">Quarter</th>
          <th style="padding: 12px; border: 1px solid #334155;">Recruitment Category</th>
          <th style="padding: 12px; border: 1px solid #334155;">Vacancies Assessed Upto</th>
          <th style="padding: 12px; border: 1px solid #334155;">Assessment Period</th>
          <th style="padding: 12px; border: 1px solid #334155;">OIRMS Indenting</th>
          <th style="padding: 12px; border: 1px solid #334155;">Draft CEN Proposal</th>
        </tr>
      </thead>
      <tbody>
        <tr><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q1 (Jan–Mar)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">Assistant Loco Pilot (ALP)</td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.06.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">January 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">February 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>March 2027</strong></td></tr>
        <tr style="background: #f8fafc;"><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q1 (Jan–Mar)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>JE / DMS / CMA</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.06.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">January 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">February 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>March 2027</strong></td></tr>
        <tr><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q1 (Jan–Mar)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">Section Controller</td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.06.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Feb–Mar 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Mar–Apr 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>April 2027</strong></td></tr>
        <tr style="background: #f8fafc;"><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q2 (Apr–Jun)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Technical Entry Scheme (SSE)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.06.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Feb–Mar 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Apr–May 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>May 2027</strong></td></tr>
        <tr><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q2 (Apr–Jun)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">Technicians</td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.06.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Feb–Mar 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Apr–May 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>June 2027</strong></td></tr>
        <tr style="background: #f8fafc;"><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q2 (Apr–Jun)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">Station Master</td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.06.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Feb–Mar 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Apr–May 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>June 2027</strong></td></tr>
        <tr><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q3 (Jul–Sep)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">NTPC (Graduate)</td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.09.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Mar–Apr 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">May–Jun 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>July 2027</strong></td></tr>
        <tr style="background: #f8fafc;"><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q3 (Jul–Sep)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">NTPC (Undergraduate)</td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.09.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">May–Jun 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Jun–Jul 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>August 2027</strong></td></tr>
        <tr><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q3 (Jul–Sep)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">Paramedical Categories</td><td style="padding: 10px; border: 1px solid #cbd5e1;">30.09.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">May–Jun 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Jun–Jul 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>August 2027</strong></td></tr>
        <tr style="background: #f8fafc;"><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q4 (Oct–Dec)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">Isolated Categories</td><td style="padding: 10px; border: 1px solid #cbd5e1;">31.12.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Jun–Jul 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Jul–Aug 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>September 2027</strong></td></tr>
        <tr><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>Q4 (Oct–Dec)</strong></td><td style="padding: 10px; border: 1px solid #cbd5e1;">Level-1 Categories (Group D)</td><td style="padding: 10px; border: 1px solid #cbd5e1;">31.12.2028</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Jun–Jul 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;">Jul–Aug 2027</td><td style="padding: 10px; border: 1px solid #cbd5e1;"><strong>September 2027</strong></td></tr>
      </tbody>
    </table>
  </div>

  <h3 style="font-size: 18px; font-weight: 800; color: #0f172a;">📌 Important Notes from the Circular</h3>
  <ul>
    <li>Vacancies already indented in 2026 (where recruitment is still in progress) will be deducted while finalizing 2027 assessed vacancies.</li>
    <li>Official notifications (CENs) and region-wise vacancy details will be published on <a href="https://rrb.indianrailways.gov.in" target="_blank" rel="noopener">rrb.indianrailways.gov.in</a>.</li>
  </ul>

  <div style="background: #0f172a; color: #ffffff; padding: 22px; border-radius: 16px; margin-top: 28px; text-align: center;">
    <h3 style="margin: 0 0 8px; color: #facc15; font-size: 20px;">🚀 Start Preparing Early for RRB JE &amp; SSE 2027</h3>
    <p style="margin: 0 0 16px; color: #cbd5e1; font-size: 14px;">Get solved PYQs, CBT-1 &amp; CBT-2 Test Series, and Formula Sheets on Mahesh IES Academy.</p>
    <a href="https://maheshiesacademy.edustacks.co.in/free-study-material" style="display: inline-block; background: #10b981; color: #ffffff; font-weight: 800; padding: 10px 20px; border-radius: 10px; text-decoration: none; margin: 4px;">📥 Download Free Study Material</a>
    <a href="https://maheshiesacademy.edustacks.co.in/store?search=RRB" style="display: inline-block; background: #2563eb; color: #ffffff; font-weight: 800; padding: 10px 20px; border-radius: 10px; text-decoration: none; margin: 4px;">🛒 Explore RRB Test Series</a>
  </div>
</div>
""".strip()

STORYBOARD = {
    "viral_title": "RRB 2027 Calendar OUT! 🚨 JE in March, SSE in May, ALP & NTPC Dates 🔥 #Shorts",
    "slides": [
        {
            "stage": "BREAKING",
            "headline": "RRB 2027 Official Calendar OUT! 🚨",
            "subhead": "Railway Board Circular 2026/E(RRB)/25/32 (31 Dec 2026)",
            "cards": [
                {"icon": "🏛️", "title": "11 Categories Scheduled", "body": "ALP, JE/DMS/CMA, SSE, Technician, NTPC & Group D — முழு 2027 Timetable வந்தாச்சு!"},
                {"icon": "⚡", "title": "Start Today, Beat Competition", "body": "Notification வரும்போது படிக்க ஆரம்பிக்காம, இன்னைக்கே Start பண்ணுங்க!"},
            ],
            "caption": "Official Ministry of Railways 2027 Calendar! 📌",
            "speech": "Breaking News Aspirants! Railway Board 2027-க்கான Official RRB Recruitment Calendar-ஐ இன்னைக்கு Release பண்ணிட்டாங்க!",
        },
        {
            "stage": "Q1 • MAR 2027",
            "headline": "RRB JE & ALP in March 2027 🔧",
            "subhead": "Quarter 1 (Jan–Mar 2027)",
            "cards": [
                {"icon": "🚆", "title": "ALP & JE / DMS / CMA", "body": "Vacancy Assessment: Jan 2027 → Draft CEN Proposal: March 2027!"},
                {"icon": "🎛️", "title": "Section Controller", "body": "Vacancy Assessment: Feb–Mar 2027 → Draft CEN: April 2027."},
            ],
            "caption": "Diploma & B.E. aspirants — only 3 months to March 2027! ⏳",
            "speech": "Quarter 1-ல Assistant Loco Pilot மற்றும் RRB JE / DMS / CMA-க்கு January-ல Vacancy Assessment நடந்து, March 2027-ல Draft CEN வரப்போகுது!",
        },
        {
            "stage": "Q2–Q4 2027",
            "headline": "SSE in May • NTPC in July–Aug 📅",
            "subhead": "Full Year RRB Pipeline",
            "cards": [
                {"icon": "👷", "title": "Senior Section Engineer (SSE)", "body": "Draft CEN: May 2027 | Technicians & Station Master: June 2027"},
                {"icon": "📚", "title": "NTPC & Group D (Level-1)", "body": "NTPC Grad: July | NTPC UG & Paramedical: Aug | Group D: Sep 2027"},
            ],
            "caption": "Save this schedule — 2027 is packed with Railway jobs! 🎯",
            "speech": "Quarter 2-ல Senior Section Engineer May 2027-லயும், Technician & Station Master June-லயும் வருது! NTPC July-August-லயும், Group D September 2027-லயும் Schedule பண்ணிருக்காங்க!",
        },
        {
            "stage": "ACTION",
            "headline": "Crack RRB 2027 With Us! 🚀",
            "subhead": "Mahesh IES Academy",
            "cards": [
                {"icon": "📥", "title": "Full Calendar & Free PDFs", "body": "Blog Post + Free Formula & PYQ PDFs link First Comment-ல இருக்கு!"},
                {"icon": "🛒", "title": "RRB Test Series & E-Notes", "body": "CBT-1 + Technical CBT-2 இன்னைக்கே Practice பண்ணுங்க!"},
            ],
            "caption": "Link in First Comment 👇 Subscribe for Daily Exam Alerts!",
            "speech": "Complete Calendar table-உம் Free Study Material link-உம் First Comment-ல இருக்கு! உடனே Check பண்ணி 2027 preparation-ஐ இன்னைக்கே Start பண்ணுங்க!",
        },
    ],
}


def publish_blog_post(cfg: dict) -> tuple[int, str]:
    sb = create_client(cfg["supabase_url"], cfg["supabase_key"])
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    existing = sb.table("posts").select("id, slug").eq("slug", SLUG).execute()
    payload = {
        "title": POST_TITLE,
        "summary": POST_SUMMARY,
        "description": POST_SUMMARY,
        "content": POST_HTML,
        "status": "published",
        "access_control": "Public",
        "is_featured": True,
        "is_deleted": False,
        "institute_id": 10,
        "slug": SLUG,
        "publication_date": now_iso,
    }
    if existing.data:
        pid = existing.data[0]["id"]
        sb.table("posts").update(payload).eq("id", pid).execute()
        print(f"Updated existing blog post id={pid}")
    else:
        res = sb.table("posts").insert(payload).execute()
        pid = res.data[0]["id"]
        print(f"Published new blog post id={pid}")

    post_url = f"https://maheshiesacademy.edustacks.co.in/posts/{SLUG}"
    print(f"Blog Post Live URL: {post_url}")
    return pid, post_url


def main():
    cfg = load_config()
    pid, post_url = publish_blog_post(cfg)

    out_mp4 = Path("rrb_2027_calendar_short.mp4").resolve()
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        print("[1/3] Rendering 4 breaking-news 1080x1920 slides...")
        slides = render_concept_slides(
            "RRB 2027 ALERT",
            "civil",
            "RRB Annual Calendar 2027",
            STORYBOARD,
            tmp_dir,
        )

        print("[2/3] Synthesizing Tanglish voiceover...")
        seg_files = []
        seg_durs = []
        for idx, s in enumerate(STORYBOARD["slides"]):
            speech = s["speech"]
            sw, sm = tmp_dir / f"rrb_s{idx}.wav", tmp_dir / f"rrb_s{idx}.mp3"
            if synthesize_gemini_tts(cfg["gemini_api_keys"], speech, sw):
                sf = sw
            else:
                asyncio.run(synthesize_tts(speech, sm))
                sf = sm
            seg_files.append(sf)
            seg_durs.append(get_audio_duration(sf))

        seg_durs[-1] += 0.45
        total_dur = sum(seg_durs)
        print(f"Total video duration: {total_dur:.1f}s")

        audio_wav = tmp_dir / "rrb_voice.wav"
        ffmpeg = _get_ffmpeg_bin()
        n_segs = len(seg_files)
        inputs = []
        for sf in seg_files:
            inputs.extend(["-i", str(sf)])
        norm_chains = "".join(f"[{i}:a]aresample=24000,aformat=channel_layouts=mono[a{i}];" for i in range(n_segs))
        concat_inputs = "".join(f"[a{i}]" for i in range(n_segs))
        filter_complex = (
            f"{norm_chains}"
            f"{concat_inputs}concat=n={n_segs}:v=0:a=1[fg];"
            f"aevalsrc='0.022*(sin(2*PI*220*t)+0.6*sin(2*PI*277.18*t)+0.5*sin(2*PI*329.63*t))':s=24000:c=mono:d={int(total_dur)+5}[bgm];"
            "[fg][bgm]amix=inputs=2:duration=first:dropout_transition=2,dynaudnorm[out]"
        )
        subprocess.run(
            [ffmpeg, "-y", *inputs, "-filter_complex", filter_complex, "-map", "[out]", "-ar", "24000", "-ac", "1", str(audio_wav)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        print(f"[3/3] Building MP4 -> {out_mp4}...")
        build_video(slides, seg_durs, audio_wav, out_mp4)
        print(f"Generated: {out_mp4} ({out_mp4.stat().st_size // 1024} KB)")

    yt = get_youtube_service()
    title = STORYBOARD["viral_title"]
    desc = (
        "🚨 Official Railway Board Circular No. 2026/E(RRB)/25/32 (31 Dec 2026) — RRB Annual Calendar 2027!\n\n"
        f"📅 Full Schedule & Details: {post_url}\n"
        "📥 Free Formula & PYQ PDFs: https://maheshiesacademy.edustacks.co.in/free-study-material\n"
        "🛒 RRB Test Series & E-Notes: https://maheshiesacademy.edustacks.co.in/store?search=RRB\n\n"
        "#RRB2027 #RRBJE #RRBSSE #RRBALP #RRBNTPC #RailwayJobs2027 #MaheshIESAcademy #Shorts"
    )
    tags = ["RRB Calendar 2027", "RRB JE 2027", "RRB SSE 2027", "RRB ALP 2027", "RRB NTPC 2027", "Railway Recruitment 2027", "Shorts"]
    video_id = upload_short(yt, out_mp4, title, desc, tags, privacy="public")
    sb = create_client(cfg["supabase_url"], cfg["supabase_key"])
    record_uploaded(sb, f"post:{pid}", video_id)
    yt_url = f"https://youtube.com/shorts/{video_id}"
    print(f"Uploaded YouTube Short: {yt_url}")

    post_youtube_comment(
        yt,
        video_id,
        f"📅 Full RRB 2027 Calendar Table: {post_url}\n"
        "📥 Free Study Material & Formula PDFs: https://maheshiesacademy.edustacks.co.in/free-study-material\n"
        "🛒 RRB Test Series & E-Notes: https://maheshiesacademy.edustacks.co.in/store?search=RRB",
    )


if __name__ == "__main__":
    main()
