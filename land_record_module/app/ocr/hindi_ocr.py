
import os
import shutil

import cv2
import pytesseract
from pytesseract import Output

# Use Windows Tesseract path when running on Windows; Linux/Docker uses PATH
def configure_tesseract_cmd() -> None:
    """Configure pytesseract to use the OS-appropriate Tesseract binary."""
    win_tesseract = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
    if os.name == "nt" and os.path.exists(win_tesseract):
        pytesseract.pytesseract.tesseract_cmd = win_tesseract
    elif found_tess := shutil.which("tesseract"):
        pytesseract.pytesseract.tesseract_cmd = found_tess


configure_tesseract_cmd()


class HindiLandRecordOCR:
    """
    Hindi and English OCR for Madhya Pradesh land records.

    Returns:
    - Extracted text
    - Line-level confidence
    - Word-level confidence
    - Word bounding boxes and positions
    """

    def __init__(self):
        print("Loading Tesseract OCR...")

        try:
            version = pytesseract.get_tesseract_version()
            languages = pytesseract.get_languages(config="")

            if "hin" not in languages:
                raise RuntimeError("Hindi language data is missing.")

            if "eng" not in languages:
                raise RuntimeError("English language data is missing.")

            self.version = str(version)

        except Exception as error:
            raise RuntimeError(
                f"Could not initialise Tesseract: {error}"
            ) from error

        print(f"Tesseract version: {self.version}")
        print("Hindi and English OCR ready!")

    def extract_text(self, image):
        if image is None or image.size == 0:
            raise ValueError("Invalid or empty image.")

        if len(image.shape) == 3:
            if image.shape[2] == 3:
                image = cv2.cvtColor(
                    image, cv2.COLOR_BGR2GRAY
                )
            elif image.shape[2] == 4:
                image = cv2.cvtColor(
                    image, cv2.COLOR_BGRA2GRAY
                )
            else:
                raise ValueError("Unsupported image format.")

        elif len(image.shape) != 2:
            raise ValueError("Unsupported image dimensions.")

        config = "--oem 1 --psm 6"

        results = pytesseract.image_to_data(
            image,
            lang="hin+eng",
            config=config,
            output_type=Output.DICT
        )

        words = []
        grouped_lines = {}

        for i, raw_text in enumerate(results["text"]):

            word = str(raw_text).strip()

            try:
                confidence = float(results["conf"][i])
            except (ValueError, TypeError):
                confidence = -1

            if not word or confidence < 0:
                continue

            line_id = (
                results["page_num"][i],
                results["block_num"][i],
                results["par_num"][i],
                results["line_num"][i]
            )

            word_data = {
                "text": word,
                "confidence": round(confidence / 100, 4),
                "left": int(results["left"][i]),
                "top": int(results["top"][i]),
                "width": int(results["width"][i]),
                "height": int(results["height"][i]),
                "line_id": list(line_id)
            }

            words.append(word_data)

            if line_id not in grouped_lines:
                grouped_lines[line_id] = []

            grouped_lines[line_id].append(word_data)

        lines = []

        for line_id, line_words in grouped_lines.items():

            line_text = " ".join(
                item["text"] for item in line_words
            )

            line_confidence = sum(
                item["confidence"] for item in line_words
            ) / len(line_words)

            lines.append({
                "text": line_text,
                "confidence": round(line_confidence, 4),
                "words": line_words
            })

        full_text = "\n".join(
            line["text"] for line in lines
        )

        average_confidence = (
            sum(word["confidence"] for word in words)
            / len(words)
            if words else 0.0
        )

        return {
            "text": full_text,
            "lines": lines,
            "words": words,
            "average_confidence": round(
                average_confidence, 4
            ),
            "image_width": int(image.shape[1]),
            "image_height": int(image.shape[0])
        }
