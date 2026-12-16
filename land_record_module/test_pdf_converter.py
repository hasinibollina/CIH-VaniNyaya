
from pathlib import Path
import cv2

from app.preprocessing.pdf_converter import convert_pdf_to_images
from app.preprocessing.image_cleaner import clean_image

pdf_path = Path("samples/khasra_sample.pdf")
output_dir = Path("output")
output_dir.mkdir(exist_ok=True)

print("Testing Khasra PDF...")

if not pdf_path.exists():
    print("ERROR: khasra_sample.pdf not found in samples folder.")
else:
    try:
        images = convert_pdf_to_images(str(pdf_path))

        print(f"Total pages converted: {len(images)}")

        for page_number, image in enumerate(images, start=1):
            cleaned_image = clean_image(image)

            output_path = (
                output_dir / f"khasra_page_{page_number}.png"
            )

            if cv2.imwrite(str(output_path), cleaned_image):
                print(f"Page {page_number} saved: {output_path}")
            else:
                print(f"Could not save page {page_number}")

        print("\nKhasra PDF test completed!")

    except Exception as error:
        print(f"ERROR: {error}")
