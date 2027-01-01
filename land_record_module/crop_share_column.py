from pathlib import Path
import cv2

from app.preprocessing.pdf_converter import convert_pdf_to_images
from app.preprocessing.image_cleaner import clean_image_grayscale_upscale

PDF_PATH = Path("samples/khasra_sample.pdf")
OUTPUT_DIR = Path("output/share_crops")

# Coordinates from the upscaled OCR images
X_START = 1180
X_END = 1370
Y_START = 1250
Y_END = 3400


def main():
    if not PDF_PATH.exists():
        print(f"PDF not found: {PDF_PATH}")
        return

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    pages = convert_pdf_to_images(str(PDF_PATH), dpi=250)

    for page_number in [1, 2]:
        image = pages[page_number - 1]

        # Apply the same preprocessing used during OCR
        processed = clean_image_grayscale_upscale(image)

        height, width = processed.shape[:2]

        x1 = max(0, min(X_START, width))
        x2 = max(0, min(X_END, width))
        y1 = max(0, min(Y_START, height))
        y2 = max(0, min(Y_END, height))

        cropped = processed[y1:y2, x1:x2]

        output_path = OUTPUT_DIR / f"page_{page_number}_shares.png"
        cv2.imwrite(str(output_path), cropped)

        print(f"Saved: {output_path}")
        print(f"Crop dimensions: {cropped.shape[1]} x {cropped.shape[0]}")


if __name__ == "__main__":
    main()