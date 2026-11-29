from pathlib import Path

import numpy as np
import torch
from PIL import Image, ImageFilter
from transformers import AutoImageProcessor, AutoModelForDepthEstimation


MODEL_ID = "depth-anything/Depth-Anything-V2-Small-hf"

BASE_DIR = Path(__file__).resolve().parents[1]
OUTPUT_DIR = BASE_DIR / "results"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

_processor = None
_model = None
_device = torch.device("cuda" if torch.cuda.is_available() else "cpu")


def load_model():
    global _processor, _model

    if _model is None:
        _processor = AutoImageProcessor.from_pretrained(MODEL_ID)
        _model = AutoModelForDepthEstimation.from_pretrained(MODEL_ID)
        _model.to(_device)
        _model.eval()

    return _processor, _model


def generate_depth_map(image_path: str, result_id: int) -> str:
    source_path = Path(image_path)

    if not source_path.is_file():
        raise FileNotFoundError("Uploaded image does not exist.")

    with Image.open(source_path) as original:
        image = original.convert("RGB")
        original_width, original_height = image.size

        # Limit inference size to reduce CPU memory use.
        image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)

    processor, model = load_model()

    inputs = processor(images=image, return_tensors="pt")
    inputs = {
        key: value.to(_device)
        for key, value in inputs.items()
    }

    with torch.inference_mode():
        outputs = model(**inputs)
        predicted_depth = outputs.predicted_depth

        depth = torch.nn.functional.interpolate(
            predicted_depth.unsqueeze(1),
            size=(original_height, original_width),
            mode="bicubic",
            align_corners=False,
        ).squeeze().cpu().numpy()

    if not np.isfinite(depth).all():
        raise ValueError("The AI model produced invalid depth values.")

    low = float(np.percentile(depth, 2))
    high = float(np.percentile(depth, 98))

    if high <= low:
        raise ValueError("The AI model could not estimate useful depth variation.")

    normalized = np.clip((depth - low) / (high - low), 0.0, 1.0)

        # Smooth the depth to remove the crumpled-paper noise (Pillow only)
    depth_img = Image.fromarray((normalized * 255).astype(np.uint8))
    depth_img = depth_img.filter(ImageFilter.MedianFilter(size=5))
    blur_radius = max(2.0, max(original_width, original_height) / 300)
    depth_img = depth_img.filter(ImageFilter.GaussianBlur(radius=blur_radius))

    # Save a grayscale relative-depth map for the 3D viewer.
    depth_pixels = np.array(depth_img)

    output_path = OUTPUT_DIR / f"depth_{result_id}.png"
    Image.fromarray(depth_pixels).save(output_path)

    return str(output_path)