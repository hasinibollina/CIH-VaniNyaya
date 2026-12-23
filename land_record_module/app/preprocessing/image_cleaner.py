
import cv2
import numpy as np


def clean_image_grayscale_upscale(
    image: np.ndarray
) -> np.ndarray:
    """
    Approach B:
    Grayscale + gentle upscaling + mild contrast enhancement.

    Avoids aggressive thresholding and denoising to preserve
    small Devanagari characters and vowel marks.
    """

    if image is None or image.size == 0:
        raise ValueError("Invalid or empty image.")

    # Convert to grayscale
    if len(image.shape) == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        gray = image.copy()

    # Enlarge small images
    height, width = gray.shape

    if width < 2500:
        scale = 2500 / width

        gray = cv2.resize(
            gray,
            None,
            fx=scale,
            fy=scale,
            interpolation=cv2.INTER_CUBIC
        )

    # Mild contrast enhancement
    clahe = cv2.createCLAHE(
        clipLimit=1.5,
        tileGridSize=(8, 8)
    )

    enhanced = clahe.apply(gray)

    return enhanced


def clean_image(image: np.ndarray) -> np.ndarray:
    """
    Approach C:
    Existing preprocessing with denoising,
    contrast enhancement and adaptive thresholding.
    """

    if image is None or image.size == 0:
        raise ValueError("Invalid or empty image.")

    if len(image.shape) == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        gray = image.copy()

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

    # Denoising
    denoised = cv2.fastNlMeansDenoising(
        gray,
        None,
        h=10,
        templateWindowSize=7,
        searchWindowSize=21
    )

    # Contrast enhancement
    clahe = cv2.createCLAHE(
        clipLimit=2.0,
        tileGridSize=(8, 8)
    )

    enhanced = clahe.apply(denoised)

    # Adaptive thresholding
    processed = cv2.adaptiveThreshold(
        enhanced,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        11
    )

    return processed
