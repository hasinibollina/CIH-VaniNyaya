
import numpy as np
from paddleocr import PaddleOCR


class HindiLandRecordOCR:
    """
    Hindi OCR engine for Madhya Pradesh land records.
    Uses PaddleOCR for Hindi text recognition.
    """

    def __init__(self):
        print("Loading Hindi OCR model...")

        self.engine = PaddleOCR(
            lang="hi",
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False
        )

        print("Hindi OCR model loaded successfully!")

    def extract_text(self, image: np.ndarray) -> dict:
        """
        Extract Hindi and English text from an image.

        Returns recognised text, individual confidence scores,
        and an average confidence score.
        """

        if image is None or image.size == 0:
            raise ValueError("Invalid or empty image.")

        results = self.engine.predict(input=image)

        extracted_lines = []
        confidence_scores = []

        for result in results:
            result_data = result.json

            if isinstance(result_data, dict):
                result_data = result_data.get("res", result_data)

            texts = result_data.get("rec_texts", [])
            scores = result_data.get("rec_scores", [])

            for index, text in enumerate(texts):
                if not text or not str(text).strip():
                    continue

                score = (
                    float(scores[index])
                    if index < len(scores)
                    else 0.0
                )

                extracted_lines.append({
                    "text": str(text).strip(),
                    "confidence": score
                })

                confidence_scores.append(score)

        full_text = "\n".join(
            line["text"] for line in extracted_lines
        )

        average_confidence = (
            sum(confidence_scores) / len(confidence_scores)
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
