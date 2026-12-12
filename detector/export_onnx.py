"""Export the pretrained AASIST weights to ONNX for in-browser inference.

Usage: python detector/export_onnx.py  ->  public/models/aasist.onnx
Checks that ONNX Runtime reproduces the PyTorch logits on random input.
"""

import sys
from pathlib import Path

import numpy as np
import torch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from server import MODEL_CONFIG, WINDOW, _model  # noqa: E402  (loads the official weights)

OUT = HERE.parent / "public" / "models" / "aasist.onnx"


class LogitsOnly(torch.nn.Module):
    def __init__(self, model: torch.nn.Module):
        super().__init__()
        self.model = model

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.model(x)[1]


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    wrapped = LogitsOnly(_model).eval()
    dummy = torch.randn(1, WINDOW) * 0.1
    torch.onnx.export(
        wrapped, (dummy,), str(OUT), input_names=["waveform"], output_names=["logits"],
        opset_version=17, dynamo=False,
    )
    import onnxruntime as ort

    sess = ort.InferenceSession(str(OUT), providers=["CPUExecutionProvider"])
    for _ in range(3):
        x = (torch.randn(1, WINDOW) * 0.1)
        with torch.inference_mode():
            ref = wrapped(x).numpy()
        got = sess.run(None, {"waveform": x.numpy()})[0]
        print("max |diff| =", float(np.abs(ref - got).max()))
    print("wrote", OUT, OUT.stat().st_size, "bytes", MODEL_CONFIG["architecture"])


if __name__ == "__main__":
    main()
