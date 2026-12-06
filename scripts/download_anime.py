"""Download the pinned source snapshot. No account or third-party packages required."""
import hashlib
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
REVISION = "e30a6d9a6e754df9610a038674cdf483733e137b"
FILES = {
    "train": "2b4f597548c3db8f07f6bd8276b88ff8ea87e3244deaac2dffc738fb5246e136",
    "test": "a5394625a8e1d4f3a0cd0caf2da0b75d4b3020a1034a7a3b5d6680922c507f45",
}
out = ROOT / "data/raw"
out.mkdir(parents=True, exist_ok=True)
for split, expected in FILES.items():
    target = out / f"anime-{split}.csv"
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == expected:
        print(f"Already downloaded: {target.name}")
        continue
    url = f"https://huggingface.co/datasets/moviebrain01/anime-dataset-2025/resolve/{REVISION}/{split}%20%281%29.csv"
    with urlopen(url, timeout=120) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise RuntimeError(f"Checksum mismatch for {split}; refusing to use a different snapshot")
    target.write_bytes(data)
    print(f"Downloaded: {target.name}")
