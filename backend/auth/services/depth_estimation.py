import os
import tempfile
import threading
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

MODEL_URL = (
    "https://huggingface.co/onnx-community/depth-anything-v2-small/"
    "resolve/main/onnx/model_quantized.onnx"
)
MODEL_PATH = Path(tempfile.gettempdir()) / "depth_anything_v2_small_q.onnx"
INPUT_SIZE = 518
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

BASE_DIR = Path(__file__).resolve().parents[1]
OUTPUT_DIR = BASE_DIR / "results"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

_session = None
_lock = threading.Lock()


def _get_session():
    global _session
    with _lock:
        if _session is None:
            import onnxruntime as ort

            if not MODEL_PATH.exists() or MODEL_PATH.stat().st_size < 1_000_000:
                part = MODEL_PATH.with_suffix(".part")
                urllib.request.urlretrieve(MODEL_URL, part)
                os.replace(part, MODEL_PATH)

            opts = ort.SessionOptions()
            opts.intra_op_num_threads = 1
            opts.inter_op_num_threads = 1
            opts.enable_cpu_mem_arena = False
            opts.enable_mem_pattern = False
            _session = ort.InferenceSession(
                str(MODEL_PATH), sess_options=opts, providers=["CPUExecutionProvider"]
            )
    return _session


def generate_depth_map(image_path: str, result_id: int) -> str:
    source_path = Path(image_path)

    if not source_path.is_file():
        raise FileNotFoundError("Uploaded image does not exist.")

    with Image.open(source_path) as original:
        image = original.convert("RGB")
        image.thumbnail((800, 800), Image.Resampling.LANCZOS)
    out_w, out_h = image.size

    resized = image.resize((INPUT_SIZE, INPUT_SIZE), Image.Resampling.BICUBIC)
    x = np.asarray(resized, dtype=np.float32) / 255.0
    x = (x - MEAN) / STD
    x = x.transpose(2, 0, 1)[None].astype(np.float32)

    session = _get_session()
    raw = session.run(None, {session.get_inputs()[0].name: x})[0]
    depth = np.squeeze(raw).astype(np.float32)

    if not np.isfinite(depth).all():
        raise ValueError("The AI model produced invalid depth values.")

    depth = np.asarray(
        Image.fromarray(depth, mode="F").resize((out_w, out_h), Image.Resampling.BICUBIC),
        dtype=np.float32,
    )

    low = float(np.percentile(depth, 2))
    high = float(np.percentile(depth, 98))
    if high <= low:
        raise ValueError("The AI model could not estimate useful depth variation.")

    normalized = np.clip((depth - low) / (high - low), 0.0, 1.0)

    # Smooth the depth to remove the crumpled-paper noise (Pillow only)
    depth_img = Image.fromarray((normalized * 255).astype(np.uint8))
    depth_img = depth_img.filter(ImageFilter.MedianFilter(size=5))
    blur_radius = max(2.0, max(out_w, out_h) / 300)
    depth_img = depth_img.filter(ImageFilter.GaussianBlur(radius=blur_radius))

    output_path = OUTPUT_DIR / f"depth_{result_id}.png"
    depth_img.save(output_path)

    return str(output_path)
