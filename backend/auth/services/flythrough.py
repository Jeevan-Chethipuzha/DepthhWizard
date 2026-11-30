import os

import cv2
import numpy as np

RESULT_DIR = "results"
os.makedirs(RESULT_DIR, exist_ok=True)

MAX_SIDE = 640
FRAMES = 60


def generate_flythrough(
    image_path: str,
    depth_path: str,
    result_id: int,
) -> str:
    """Depth-based parallax fly-through video, kept small to fit free-tier memory."""
    image = cv2.imread(image_path)
    depth = cv2.imread(depth_path, cv2.IMREAD_GRAYSCALE)

    if image is None:
        raise ValueError("Input image could not be loaded.")
    if depth is None:
        raise ValueError("Depth map could not be loaded.")

    height, width = image.shape[:2]
    scale = min(1.0, MAX_SIDE / max(height, width))
    width = max(2, int(width * scale) // 2 * 2)
    height = max(2, int(height * scale) // 2 * 2)

    image = cv2.resize(image, (width, height), interpolation=cv2.INTER_AREA)
    depth = cv2.resize(depth, (width, height), interpolation=cv2.INTER_AREA)

    output_path = os.path.join(RESULT_DIR, f"flythrough_{result_id}.mp4")
    video = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*"mp4v"), 20.0, (width, height))

    if not video.isOpened():
        raise ValueError("Could not create video. Check OpenCV/codec installation.")

    map_x_base, map_y = np.meshgrid(
        np.arange(width, dtype=np.float32),
        np.arange(height, dtype=np.float32),
    )
    depth_normalized = depth.astype(np.float32) / 255.0

    try:
        for frame_number in range(FRAMES):
            progress = frame_number / (FRAMES - 1.0)
            camera_shift = (progress - 0.5) * 24.0
            map_x = map_x_base + depth_normalized * camera_shift
            frame = cv2.remap(image, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
            video.write(frame)
    finally:
        video.release()

    return output_path
