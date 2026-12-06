"""Standard-library CSV import: no pandas dependency. Run from repository root."""
import csv
import hashlib
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVISION = "e30a6d9a6e754df9610a038674cdf483733e137b"
DATASET = "https://huggingface.co/datasets/moviebrain01/anime-dataset-2025"
FRANCHISES = {"one piece": "One Piece", "bleach": "Bleach", "dragon ball": "Dragon Ball", "naruto": "Naruto"}

def number(value, integer=False):
    try:
        n = float(value)
        if not math.isfinite(n):
            return None
        return int(n) if integer and n.is_integer() else n
    except (ValueError, TypeError):
        return None

def names(value):
    return [s.strip() for s in (value or "").split(",") if s.strip() and s.strip().lower() != "unknown"]

def normalize(row):
    anime_id = number(row.get("mal_id"), True)
    title = row.get("title", "").strip()
    synopsis = row.get("synopsis", "").strip()
    if not isinstance(anime_id, int) or anime_id < 1 or not title or len(synopsis) < 100:
        return None
    if row.get("type") not in {"TV", "Movie", "OVA", "ONA", "Special", "TV Special"}:
        return None
    if "Rx" in row.get("rating", "") or "Hentai" in row.get("genres", ""):
        return None
    aliases = names(row.get("title_synonyms"))
    titles = " ".join([title, row.get("title_english", ""), *aliases]).lower()
    franchise = next((label for key, label in FRANCHISES.items() if key in titles), None)
    payload = {
        "title": title, "englishTitle": row.get("title_english") or None,
        "japaneseTitle": row.get("title_japanese") or None, "aliases": aliases,
        "synopsis": synopsis, "genres": names(row.get("genres")),
        "themes": names(row.get("themes")), "studios": names(row.get("studios")),
        "year": number(row.get("year"), True), "episodes": number(row.get("episodes"), True),
        "score": number(row.get("score")), "type": row.get("type"),
        "members": number(row.get("members"), True) or 0, "franchise": franchise,
        "sourceUrl": row.get("url") or f"https://myanimelist.net/anime/{anime_id}",
        "imageUrl": row.get("image_jpg_url") or None,
        "datasetUrl": DATASET, "datasetRevision": REVISION,
    }
    parts = [f"Title: {title}"]
    for label, key in [("English title", "englishTitle"), ("Japanese title", "japaneseTitle"),
                       ("Aliases", "aliases"), ("Genres", "genres"), ("Themes", "themes"),
                       ("Studios", "studios"), ("Year", "year"), ("Episodes", "episodes"),
                       ("Format", "type"), ("Synopsis", "synopsis")]:
        value = payload[key]
        if value is not None and value != [] and value != "":
            parts.append(f"{label}: {', '.join(value) if isinstance(value, list) else value}")
    payload["text"] = "\n".join(parts)
    payload["contentHash"] = hashlib.sha256(payload["text"].encode()).hexdigest()
    return {"id": anime_id, "payload": {k: v for k, v in payload.items() if v is not None}}

def main():
    records, raw_count, files = {}, 0, []
    for path in sorted((ROOT / "data/raw").glob("anime-*.csv")):
        files.append({"file": path.name, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})
        with path.open(encoding="utf-8-sig", newline="") as source:
            for row in csv.DictReader(source):
                raw_count += 1
                record = normalize(row)
                if record:
                    records.setdefault(record["id"], record)
    if not records:
        raise SystemExit("Download the source CSV files into data/raw first.")
    # Pin franchise coverage before popularity selection; stable tie-breaking by ID.
    ordered = sorted(records.values(), key=lambda r: (
        0 if r["payload"].get("franchise") else 1, -r["payload"]["members"], r["id"]))[:2000]
    required = {21, 269, 223, 20}
    if not required.issubset({r["id"] for r in ordered}):
        raise SystemExit("Missing one of the four original series; inspect source splits.")
    out = ROOT / "data/processed"
    out.mkdir(parents=True, exist_ok=True)
    (out / "anime.json").write_text(json.dumps(ordered, ensure_ascii=False, indent=2))
    manifest = {"dataset": DATASET, "revision": REVISION, "files": files,
                "rawRows": raw_count, "eligibleUniqueRows": len(records), "selected": len(ordered),
                "franchises": {name: sum(r["payload"].get("franchise") == name for r in ordered)
                               for name in FRANCHISES.values()},
                "selection": "All eligible requested franchises first, then members descending; ID tie-break.",
                "license": "Uploader declares CC-BY-4.0; underlying synopses and artwork retain upstream rights."}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(json.dumps(manifest, indent=2))

if __name__ == "__main__":
    main()
