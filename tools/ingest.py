#!/usr/bin/env python3
"""Ingest a pastopic.com topical PDF into the web app's data store.

Usage: python3 tools/ingest.py path/to/pastopic-9709-questions.pdf [more.pdf ...]

- Splits the PDF into per-question / per-mark-scheme images (public/data/img/)
- Merges metadata into public/data/questions.json (idempotent: re-ingesting
  the same PDF, or a different topic containing the same question, is safe).
"""
import json, re, subprocess, sys, tempfile, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
IMG = DATA / "img"
DB = DATA / "questions.json"

HEADER = re.compile(r"^(Feb/March|May/June|Oct/Nov) (\d{4}) · Paper (\d+) · Question (\d+) \[(\d+) marks?\]", re.M)
TITLE = re.compile(r"^(.+?) (\d{4}) · (.+?) · (\d+) questions", re.M)
SESSION_CODE = {"Feb/March": "m", "May/June": "s", "Oct/Nov": "w"}

def sh(*a): return subprocess.run(a, check=True, capture_output=True, text=True).stdout

def slug(s): return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def ingest(pdf: Path, db: dict):
    pages = sh("pdftotext", "-layout", str(pdf), "-").split("\f")
    m = re.search(r"^(.+?) (\d{4}) · (.+?) · (\d+) questions", pages[0], re.M)
    subject_name, code, topic = m.group(1), m.group(2), m.group(3)
    topic_id = slug(topic)
    db["subjects"].setdefault(code, {"name": subject_name})
    db["topics"].setdefault(topic_id, {"name": topic})

    # Layout: pdftohtml gives y-positions of headers and images, which is how we
    # tell apart several mark schemes stacked on one page.
    xdir = Path(tempfile.mkdtemp())
    subprocess.run(["pdftohtml", "-xml", str(pdf), str(xdir / "o")], check=True, capture_output=True)
    xml = (xdir / "o.xml").read_text()
    shutil.rmtree(xdir)
    layout = {}  # page -> list of ("h", top, groups) / ("i", top)
    for pm in re.finditer(r'<page number="(\d+)".*?</page>', xml, re.S):
        ev = []
        for t in re.finditer(r'<image top="(\d+)"', pm.group(0)):
            ev.append((int(t.group(1)), 1, "i", None))
        for t in re.finditer(r'<text top="(\d+)"[^>]*><b>(.*?)</b>', pm.group(0)):
            h = HEADER.search(re.sub(r"\s+", " ", t.group(2)))
            if h: ev.append((int(t.group(1)), 0, "h", h.groups()))
            elif t.group(2).strip() == "Mark schemes": ev.append((int(t.group(1)), 0, "ms", None))
        layout[int(pm.group(1))] = sorted(ev, key=lambda e: e[:2])

    # image listing: page -> [image index in extraction order]
    listing = sh("pdfimages", "-list", str(pdf)).splitlines()[2:]
    per_page = {}
    for ln in listing:
        f = ln.split(); per_page.setdefault(int(f[0]), []).append(int(f[1]))

    tmp = Path(tempfile.mkdtemp())
    try:
        # -j keeps JPEGs untouched (no re-encode); output is numbered in listing order
        subprocess.run(["pdfimages", "-j", str(pdf), str(tmp / "i")], check=True)
        files = sorted(tmp.glob("i-*"))
        order = [int(f.split()[1]) for f in listing]
        by_num = dict(zip(order, files))

        section, cur, n_new = "q", None, 0
        owned = set()  # (qid, section) first created in THIS run
        for pno in sorted(layout):
            imgs = iter(per_page.get(pno, []))
            for _, _, kind, g in layout[pno]:
                if kind == "ms": section, cur = "ms", None
                elif kind == "h":
                    ses, yr, paper, qn, marks = g
                    qid = f"{code}-{SESSION_CODE[ses]}{yr[2:]}-qp{paper}-q{qn}"
                    cur = db["questions"].setdefault(qid, {
                        "id": qid, "subject": code, "session": ses, "year": int(yr),
                        "paper": int(paper), "component": int(paper) // 10,
                        "variant": int(paper) % 10, "question": int(qn),
                        "marks": int(marks), "topics": [], "images": {"q": [], "ms": []},
                    })
                    for sec in ("q", "ms"):
                        if not cur["images"][sec]: owned.add((qid, sec))
                    if topic_id not in cur["topics"]: cur["topics"].append(topic_id)
                else:
                    num = next(imgs)
                    if cur is None or (cur["id"], section) not in owned: continue  # already have it: first ingest wins
                    src = by_num[num]
                    dst = IMG / code / f"{cur['id']}-{section}-{pno}-{num}{src.suffix}"
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(src, dst)
                    rel = str(dst.relative_to(DATA))
                    if rel not in cur["images"][section]:
                        cur["images"][section].append(rel); n_new += 1
    finally:
        shutil.rmtree(tmp)
    print(f"{pdf.name}: {code} / {topic} ingested ({n_new} new images)")

def main():
    DATA.mkdir(parents=True, exist_ok=True)
    db = json.loads(DB.read_text()) if DB.exists() else {"subjects": {}, "topics": {}, "questions": {}}
    for p in sys.argv[1:]: ingest(Path(p), db)
    db["questions"] = dict(sorted(db["questions"].items()))
    DB.write_text(json.dumps(db, indent=1, ensure_ascii=False))
    print(f"{len(db['questions'])} questions total -> {DB}")

if __name__ == "__main__": main()
