
import cv2
import numpy as np


def clean_image(image: np.ndarray) -> np.ndarray:
    """
    Preprocess a land-record image before OCR.

    Operations:
    1. Convert to grayscale.
    2. Remove image noise.
    3. Improve contrast.
    4. Apply adaptive thresholding.
    5. Correct minor image rotation.
    """

    if image is None or image.size == 0:
        raise ValueError("Invalid or empty image provided.")

    # 1. Convert to grayscale
    if len(image.shape) == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        gray = image.copy()

    # 2. Resize small images to improve OCR readability
    height, width = gray.shape

    if width < 1500:
        scale = 1500 / width
        gray = cv2.resize(
            gray,
            None,
            fx=scale,
            fy=scale,
            interpolation=cv2.INTER_CUBIC
        )

    # 3. Remove noise while preserving text edges
    denoised = cv2.fastNlMeansDenoising(
        gray,
        None,
        h=10,
        templateWindowSize=7,
        searchWindowSize=21
    )

    # 4. Improve contrast
    clahe = cv2.createCLAHE(
        clipLimit=2.0,
        tileGridSize=(8, 8)
    )

    enhanced = clahe.apply(denoised)

    # 5. Adaptive thresholding
    processed = cv2.adaptiveThreshold(
        enhanced,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        11
    )

    # 6. Correct minor rotation (deskew)
    coordinates = np.column_stack(
        np.where(processed < 255)
    )

    if len(coordinates) > 100:
        angle = cv2.minAreaRect(
            coordinates.astype(np.float32)
        )[-1]

        if angle < -45:
            angle = -(90 + angle)
        else:
            angle = -angle

        if abs(angle) < 10 and abs(angle) > 0.3:
            h, w = processed.shape
            center = (w // 2, h // 2)

            rotation_matrix = cv2.getRotationMatrix2D(
                center,
                angle,
                1.0
            )

            processed = cv2.warpAffine(
                processed,
                rotation_matrix,
                (w, h),
                flags=cv2.INTER_CUBIC,
                borderMode=cv2.BORDER_CONSTANT,
                borderValue=255
            )

    return processed
