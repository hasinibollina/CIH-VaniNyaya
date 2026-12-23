
import cv2
import numpy as np
import pytesseract


# Tesseract installation path on Windows
pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)


class HindiLandRecordOCR:
    """
    Hindi and English OCR for Madhya Pradesh land records
    using the Tesseract OCR engine.
    """

    def __init__(self):
        print("Loading Tesseract OCR...")

        try:
            version = pytesseract.get_tesseract_version()
            languages = pytesseract.get_languages(config="")

            if "hin" not in languages:
                raise RuntimeError(
                    "Hindi language data (hin) is not installed."
                )

            if "eng" not in languages:
                raise RuntimeError(
                    "English language data (eng) is not installed."
                )

            self.version = str(version)

        except Exception as error:
            raise RuntimeError(
                f"Could not initialise Tesseract OCR: {error}"
            ) from error

        print(f"Tesseract version: {self.version}")
        print("Hindi and English OCR ready!")

    def extract_text(self, image: np.ndarray) -> dict:
        """
        Extract Hindi and English text from an image.

        Returns:
            {
                "text": extracted text,
                "lines": list of text and confidence scores,
                "average_confidence": average confidence from 0 to 1
            }
        """

        if image is None or image.size == 0:
            raise ValueError("Invalid or empty image.")

        # Convert OpenCV image to grayscale
        if len(image.shape) == 3:
            if image.shape[2] == 3:
                gray = cv2.cvtColor(
                    image,
                    cv2.COLOR_BGR2GRAY
                )
            elif image.shape[2] == 4:
                gray = cv2.cvtColor(
                    image,
                    cv2.COLOR_BGRA2GRAY
                )
            else:
                raise ValueError("Unsupported image format.")

        elif len(image.shape) == 2:
            gray = image.copy()

        else:
            raise ValueError("Unsupported image dimensions.")

        # Tesseract configuration
        config = "--oem 1 --psm 6"

        results = pytesseract.image_to_data(
            gray,
            lang="hin+eng",
            config=config,
            output_type=pytesseract.Output.DICT
        )

        extracted_lines = []
        confidence_scores = []

        current_line = []
        previous_line_number = None

        for index, word in enumerate(results["text"]):

            word = str(word).strip()

            try:
                confidence = float(results["conf"][index])
            except (ValueError, TypeError):
                confidence = -1

            # Ignore empty words and invalid confidence values
            if not word or confidence < 0:
                continue

            line_number = (
                results["block_num"][index],
                results["par_num"][index],
                results["line_num"][index]
            )

            # Start a new line when the OCR line changes
            if (
                previous_line_number is not None
                and line_number != previous_line_number
            ):
                if current_line:
                    extracted_lines.append({
                        "text": " ".join(current_line),
                        "confidence": round(
                            sum(confidence_scores[-len(current_line):])
                            / len(current_line) / 100,
                            4
                        )
                    })

                current_line = []

            current_line.append(word)
            confidence_scores.append(confidence)
            previous_line_number = line_number

        # Save the final line
        if current_line:
            extracted_lines.append({
                "text": " ".join(current_line),
                "confidence": round(
                    sum(confidence_scores[-len(current_line):])
                    / len(current_line) / 100,
                    4
                )
            })

        full_text = "\n".join(
            line["text"] for line in extracted_lines
        )

        average_confidence = (
            sum(confidence_scores) / len(confidence_scores) / 100
            if confidence_scores
            else 0.0
        )

        return {
            "text": full_text,
            "lines": extracted_lines,
            "average_confidence": round(
                average_confidence, 4
            )
        }
