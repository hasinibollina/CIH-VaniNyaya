import json
from pathlib import Path

from app.extraction.b1_extractor import extract_b1_document


PDF_PATH = Path("samples/b1_sample.pdf")
OUTPUT_PATH = Path("output/b1_records.json")


def main():
    if not PDF_PATH.exists():
        print(f"ERROR: Sample B-1 PDF not found: {PDF_PATH}")
        return

    result = extract_b1_document(str(PDF_PATH))
    metadata = result["metadata"]

    print("\n========== B-1 METADATA ==========\n")
    for field in [
        "district",
        "tehsil",
        "village",
        "patwari_halka",
        "khata_number",
        "record_year",
    ]:
        conf = metadata.get("field_confidence", {}).get(field)
        conf_str = f" (confidence: {conf})" if conf is not None else ""
        print(f"{field}: {metadata.get(field)}{conf_str}")

    if metadata.get("review_required"):
        print("Metadata review required:", ", ".join(metadata["review_required"]))
    else:
        print("Metadata review required: None")

    print("\n========== B-1 LANDHOLDER RECORDS ==========\n")
    for idx, rec in enumerate(result["records"], start=1):
        fc = rec.get("field_confidence", {})
        print(f"Record #{idx} (Page {rec['page_number']})")
        print(f"  Khata Number:          {rec['khata_number']} (confidence: {fc.get('khata_number')})")
        print(f"  Landholder Name:       {rec['landholder_name']} (confidence: {fc.get('landholder_name')})")
        print(f"  Father/Husband Name:   {rec['father_or_husband_name']} (confidence: {fc.get('father_or_husband_name')})")
        print(f"  Address:               {rec['address']} (confidence: {fc.get('address')})")
        print(f"  Ownership Share:       {rec['land_share']} (confidence: {fc.get('land_share')})")
        print(f"  Khasra/Survey Number:  {rec['khasra_number']} (confidence: {fc.get('khasra_number')})")
        print(f"  Total Area:            {rec['total_area']} {rec['area_unit']} (area: {fc.get('total_area')}, unit: {fc.get('area_unit')})")
        print(f"  Land Type/Use:         {rec['land_type']} (confidence: {fc.get('land_type')})")
        print(f"  Land Revenue:          {rec['land_revenue']} (confidence: {fc.get('land_revenue')})")
        print(f"  Extraction Confidence: {rec['extraction_confidence']}")
        print(f"  Review Required:       {rec['review_required']}")
        if rec["review_fields"]:
            print(f"  Review Fields:         {', '.join(rec['review_fields'])}")
        print("-" * 50)

    print(f"\nTotal records: {result['total_records']}")
    print(f"Records requiring review: {result['review_required_count']}")

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(result, ensure_ascii=False, indent=4),
        encoding="utf-8",
    )
    print(f"\nSaved B-1 extraction results to: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
