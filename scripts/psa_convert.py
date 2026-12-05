#!/usr/bin/env python3
"""Convert a PSA source pull (data/raw/source/psa-<date>.txt) into data/raw/psa-<date>.json.

Source lines (written by Claude from Travis's logged-in Chrome, one per PSA pop row):
  #<year> Life TCG <set>                       set header
  num~name~variant text~label:count ...~total  card row; labels: 9, 9+ (half), 9Q (qualified), Auth
Variant text mapping matches the 2026-10-28 snapshot: "Kickstarter-1st Edition" moves the row to
"<set> Kickstarter"; a leading "1st Edition" is dropped; Special Edition "Rare" means no variant and
"Extended" is "Extended Art"; "Life TCG X WWF" is "WWF".

Usage: python3 scripts/psa_convert.py 2026-12-04
"""
import json
import re
import sys
from pathlib import Path

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"


def convert(date):
    rows, year, set_ = [], None, None
    for line in (RAW / "source" / f"psa-{date}.txt").read_text().splitlines():
        if not line.strip() or line.startswith("# "):
            continue
        if line.startswith("#"):
            m = re.match(r"#(\d{4}) Life TCG (.+)$", line.strip())
            year, set_ = m.group(1), m.group(2)
            continue
        num, name, vtext, grades, total = line.split("~")
        row_set, v = set_, vtext.strip()
        if v.startswith("Kickstarter-1st Edition"):
            row_set, v = f"{set_} Kickstarter", v[len("Kickstarter-1st Edition"):].strip()
        elif v.startswith("1st Edition"):
            v = v[len("1st Edition"):].strip()
        v = {"Rare": "", "Extended": "Extended Art", "Life TCG X WWF": "WWF"}.get(v, v)
        g = {}
        for tok in grades.split():
            lab, n = tok.rsplit(":", 1)
            g[lab] = int(n)
        assert sum(g.values()) == int(total), line
        g["TOTAL"] = int(total)
        rows.append({"year": year, "set": row_set, "num": num, "name": name, "variant": v or None, "grades": g})
    out = RAW / f"psa-{date}.json"
    out.write_text(json.dumps(rows, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {out.name}: {len(rows)} rows, {sum(r['grades']['TOTAL'] for r in rows)} slabs")


if __name__ == "__main__":
    convert(sys.argv[1])
