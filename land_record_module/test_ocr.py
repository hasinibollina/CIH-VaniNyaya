
from pathlib import Path

from app.preprocessing.pdf_converter import convert_pdf_to_images
from app.preprocessing.image_cleaner import (
    clean_image,
    clean_image_grayscale_upscale
)
from app.ocr.hindi_ocr import HindiLandRecordOCR


PDF_PATH = Path("samples/khasra_sample.pdf")
OUTPUT_PATH = Path("output")


def save_result(filename, result):
    file_path = OUTPUT_PATH / filename

    file_path.write_text(
        result["text"],
        encoding="utf-8"
    )

    print(f"Saved: {file_path}")


def display_result(title, result):
    print(f"\n========== {title} ==========")
    print(result["text"])

    print(
        "\nAverage confidence:",
        result["average_confidence"]
    )


def main():

    if not PDF_PATH.exists():
        print("ERROR: Khasra PDF not found.")
        print(f"Expected: {PDF_PATH}")
        return

    OUTPUT_PATH.mkdir(exist_ok=True)

    print("Converting Khasra PDF...")

    images = convert_pdf_to_images(str(PDF_PATH))

    print(f"Pages found: {len(images)}")

    # Test page 1 only
    first_page = images[0]

    print("\nInitialising Tesseract...")

    ocr = HindiLandRecordOCR()

    # APPROACH A: Original image
    print("\nRunning Approach A: Original image...")

    original_result = ocr.extract_text(first_page)

    display_result(
        "APPROACH A - ORIGINAL",
        original_result
    )

    save_result(
        "khasra_original_ocr.txt",
        original_result
    )

    # APPROACH B: Grayscale + upscaling
    print("\nRunning Approach B: Grayscale + upscaling...")

    grayscale_image = clean_image_grayscale_upscale(
        first_page
    )

    grayscale_result = ocr.extract_text(grayscale_image)

    display_result(
        "APPROACH B - GRAYSCALE + UPSCALING",
        grayscale_result
    )

    save_result(
        "khasra_grayscale_ocr.txt",
        grayscale_result
    )

    # APPROACH C: Existing adaptive thresholding
    print("\nRunning Approach C: Adaptive thresholding...")

    threshold_image = clean_image(first_page)

    threshold_result = ocr.extract_text(threshold_image)

    display_result(
        "APPROACH C - ADAPTIVE THRESHOLDING",
        threshold_result
    )

    save_result(
        "khasra_threshold_ocr.txt",
        threshold_result
    )

    print("\n========== COMPARISON ==========")

    print(
        "Original:",
        original_result["average_confidence"]
    )

    print(
        "Grayscale + Upscaling:",
        grayscale_result["average_confidence"]
    )

    print(
        "Adaptive Thresholding:",
        threshold_result["average_confidence"]
    )

    print("\nAll three OCR tests completed!")


if __name__ == "__main__":
    main()
