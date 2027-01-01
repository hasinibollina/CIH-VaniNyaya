
import json
from pathlib import Path

from app.extraction.table_extractor import extract_khasra_owners


INPUT_PATH = Path("output/khasra_word_data.json")
OUTPUT_PATH = Path("output/khasra_owners.json")


def main():
    if not INPUT_PATH.exists():
        print("ERROR: OCR JSON file not found.")
        return

    with INPUT_PATH.open("r", encoding="utf-8") as file:
        ocr_data = json.load(file)
        print("OCR data type:", type(ocr_data))
        print("OCR data keys:", ocr_data.keys() if isinstance(ocr_data, dict) else "Not a dictionary")

    result = extract_khasra_owners(ocr_data)

    print("\n========== LANDHOLDER EXTRACTION ==========\n")

    for owner in result["owners"]:
        print(f'Page: {owner["page_number"]}')
        print(f'Entry: {owner["entry_number"]}')
        print(f'Name: {owner["owner_name_candidate"]}')
        print(f'Share: {owner["ownership_share"]}')
        print(f'Review required: {owner["review_required"]}')
        print("-" * 40)

    print(f'\nTotal entries: {result["total_entries"]}')
    print(f'Requiring review: {result["review_required_count"]}')

    OUTPUT_PATH.write_text(
        json.dumps(result, ensure_ascii=False, indent=4),
        encoding="utf-8"
    )

    print(f"\nSaved results to: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
