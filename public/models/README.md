# Hold detection models

They run in the wall owner's browser when a new wall photo is added. Nobody else downloads them.

- `holds-detect.onnx` finds holds. [jwlarocque/yolov8n-freeclimbs-detect-2](https://huggingface.co/jwlarocque/yolov8n-freeclimbs-detect-2), AGPL-3.0, see `holds-detect.LICENSE.txt`. Input: a 2560 by 2560 RGB picture. Output `[1, 5, n]`: centre, size and score of each hold.
- `sam-encoder.onnx` and `sam-decoder.onnx` outline them. [Xenova/slimsam-77-uniform](https://huggingface.co/Xenova/slimsam-77-uniform), Apache-2.0, see `sam.LICENSE.txt`.
