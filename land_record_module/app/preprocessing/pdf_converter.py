
import fitz  # PyMuPDF
import numpy as np
import cv2


def convert_pdf_to_images(
    pdf_path: str,
    dpi: int = 250
) -> list[np.ndarray]:
    """
    Convert every page of a PDF into an OpenCV-compatible image.

    Args:
        pdf_path: Path to the uploaded PDF.
        dpi: Resolution used for rendering PDF pages.

    Returns:
        A list of images in BGR format.
    """

    if dpi < 100 or dpi > 600:
        raise ValueError("DPI must be between 100 and 600.")

    images = []

    try:
        document = fitz.open(pdf_path)

        if document.is_encrypted:
            raise ValueError("Password-protected PDFs are not supported.")

        if len(document) == 0:
            raise ValueError("The PDF contains no pages.")

        zoom = dpi / 72
        matrix = fitz.Matrix(zoom, zoom)

        for page_number, page in enumerate(document):
            pixmap = page.get_pixmap(
                matrix=matrix,
                colorspace=fitz.csRGB,
                alpha=False
            )

            image = np.frombuffer(
                pixmap.samples,
                dtype=np.uint8
            )

            image = image.reshape(
                pixmap.height,
                pixmap.width,
                3
            )

            # Convert RGB to BGR for OpenCV
            image = cv2.cvtColor(
                image,
                cv2.COLOR_RGB2BGR
            )

            images.append(image)

        document.close()

        return images

    except fitz.FileDataError as error:
        raise ValueError("The uploaded file is not a valid PDF.") from error
