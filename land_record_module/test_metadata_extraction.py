
import json
from pathlib import Path

from app.extraction.field_extractor import extract_metadata


INPUT_PATH = Path("output/khasra_word_data.json")
OUTPUT_PATH = Path("output/khasra_metadata.json")


def main():

    if not INPUT_PATH.exists():
        print("ERROR: OCR JSON file not found.")
        return

    with INPUT_PATH.open("r", encoding="utf-8") as file:
        ocr_data = json.load(file)

    result = extract_metadata(ocr_data)

    print("\n========== EXTRACTED METADATA ==========\n")

    for field in [
        "village",
        "patwari_halka",
        "tehsil",
        "district",
        "record_year"
    ]:
        print(f"{field}: {result[field]}")

    print("\n========== FIELD CONFIDENCE ==========\n")

    for field, score in result["field_confidence"].items():
        print(f"{field}: {score}")

    print("\n========== REVIEW REQUIRED ==========\n")

    if result["review_required"]:
        for field in result["review_required"]:
            print(field)
    else:
        print("No fields require review.")

    OUTPUT_PATH.write_text(
        json.dumps(
            result,
            ensure_ascii=False,
            indent=4
        ),
        encoding="utf-8"
    )

    print(f"\nSaved extracted metadata to: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
