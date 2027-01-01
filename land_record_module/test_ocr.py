
import json
from pathlib import Path

from app.preprocessing.pdf_converter import convert_pdf_to_images
from app.preprocessing.image_cleaner import (
    clean_image_grayscale_upscale
)
from app.ocr.hindi_ocr import HindiLandRecordOCR


PDF_PATH = Path("samples/khasra_sample.pdf")
OUTPUT_PATH = Path("output")


def main():

    if not PDF_PATH.exists():
        print("ERROR: Khasra PDF not found.")
        return

    OUTPUT_PATH.mkdir(exist_ok=True)

    print("Converting PDF into images...")

    images = convert_pdf_to_images(str(PDF_PATH))

    print(f"Pages found: {len(images)}")

    ocr = HindiLandRecordOCR()

    page_results = []
    combined_text = []

    for page_number, original_image in enumerate(images, start=1):

        print(f"\nProcessing page {page_number}...")

        processed_image = clean_image_grayscale_upscale(
            original_image
        )

        result = ocr.extract_text(processed_image)

        page_results.append({
            "page_number": page_number,
            "image_width": result["image_width"],
            "image_height": result["image_height"],
            "average_confidence": result["average_confidence"],
            "text": result["text"],
            "lines": result["lines"],
            "words": result["words"]
        })

        combined_text.append(
            f"\n========== PAGE {page_number} ==========\n"
            + result["text"]
        )

        print("Words recognised:", len(result["words"]))
        print("Confidence:", result["average_confidence"])

    # Save complete OCR text
    text_path = OUTPUT_PATH / "khasra_grayscale_ocr.txt"

    text_path.write_text(
        "\n".join(combined_text),
        encoding="utf-8"
    )

    # Save word positions and confidence as JSON
    json_path = OUTPUT_PATH / "khasra_word_data.json"

    json_path.write_text(
        json.dumps(
            {"pages": page_results},
            ensure_ascii=False,
            indent=2
        ),
        encoding="utf-8"
    )

    print("\n========== COMPLETED ==========")
    print("OCR text saved:", text_path)
    print("Word coordinates saved:", json_path)


if __name__ == "__main__":
    main()
