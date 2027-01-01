
import json
from pathlib import Path
from collections import defaultdict

INPUT_PATH = Path("output/khasra_word_data.json")


def main():
    if not INPUT_PATH.exists():
        print("OCR JSON file not found.")
        return

    with INPUT_PATH.open("r", encoding="utf-8") as file:
        data = json.load(file)

    for page in data.get("pages", []):
        page_number = page.get("page_number")

        if page_number not in [1, 2]:
            continue

        print(f"\n========== PAGE {page_number} ==========")

        grouped = defaultdict(list)

        for word in page.get("words", []):
            if word.get("confidence", 0) < 0.20:
                continue

            # Group words whose vertical positions are close.
            y_group = round(word["top"] / 25) * 25
            grouped[y_group].append(word)

        for y in sorted(grouped):
            words = sorted(
                grouped[y],
                key=lambda item: item["left"]
            )

            line = " | ".join(
                f'{w["text"]} (x={w["left"]})'
                for w in words
            )

            print(f"Y={y}: {line}")


if __name__ == "__main__":
    main()
