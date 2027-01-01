
import json
import re
from pathlib import Path

INPUT_PATH = Path("output/khasra_word_data.json")


def main():
    data = json.loads(INPUT_PATH.read_text(encoding="utf-8"))

    for page in data.get("pages", []):
        page_number = page.get("page_number")

        if page_number not in [1, 2]:
            continue

        print(f"\n========== PAGE {page_number} ==========")

        for word in page.get("words", []):
            x = word["left"]
            y = word["top"]
            value = word["text"].strip()

            # Inspect the area around the owner and share columns.
            if 1100 <= x <= 1450 and y >= 1200:
                if re.search(r"\d|[/\\]", value):
                    print(
                        f'Text: {value:<15} '
                        f'X: {x:<5} '
                        f'Y: {y:<5} '
                        f'Confidence: {word["confidence"]}'
                    )


if __name__ == "__main__":
    main()
