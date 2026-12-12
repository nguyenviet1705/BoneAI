import logging
import os
from typing import Any, Dict, List, Optional
import cv2
import numpy as np
from PIL import Image
from app.inference.interfaces.base_adapter import BaseInferenceAdapter
from app.inference.adapters.yolo_adapter import to_cv_bgr
from app.schemas.inference import BoundingBox, DetectionResult

logger = logging.getLogger(__name__)


class TorchvisionFasterRCNNAdapter(BaseInferenceAdapter):
    """
    Adapter for PyTorch Torchvision Faster R-CNN detection models (.pt / .pth).
    Supports:
      - Checkpoint dicts containing 'model', 'model_state_dict', or 'state_dict'
      - Raw state_dict OrderedDict
      - Pickled full nn.Module objects
    """

    is_mock: bool = False

    def __init__(
        self,
        model_key: str,
        artifact_path: str,
        confidence_threshold: float = 0.15,
        iou_threshold: float = 0.45,
        class_mapping: Optional[Dict[str, str]] = None,
    ):
        self.model_key = model_key
        self.artifact_path = artifact_path
        self.confidence_threshold = confidence_threshold
        self.iou_threshold = iou_threshold
        self.class_mapping = class_mapping or {"1": "fracture"}
        self.sha256: Optional[str] = None
        self._model = None
        self._device = None
        self._is_loaded = False

    def load(self) -> None:
        if not os.path.exists(self.artifact_path):
            raise FileNotFoundError(f"PyTorch model weights not found at: {self.artifact_path}")

        try:
            import hashlib
            with open(self.artifact_path, "rb") as f:
                self.sha256 = hashlib.sha256(f.read()).hexdigest()

            import torch
            from torchvision.models.detection import fasterrcnn_resnet50_fpn
            from torchvision.models.detection.faster_rcnn import FastRCNNPredictor

            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            self._device = device

            logger.info(
                f"Loading Torchvision Faster R-CNN '{self.model_key}' from {self.artifact_path} on {device}..."
            )
            checkpoint = torch.load(self.artifact_path, map_location=device, weights_only=False)

            if isinstance(checkpoint, dict):
                if "model" in checkpoint and isinstance(checkpoint["model"], dict):
                    state_dict = checkpoint["model"]
                elif "model_state_dict" in checkpoint and isinstance(checkpoint["model_state_dict"], dict):
                    state_dict = checkpoint["model_state_dict"]
                elif "state_dict" in checkpoint and isinstance(checkpoint["state_dict"], dict):
                    state_dict = checkpoint["state_dict"]
                else:
                    state_dict = checkpoint

                # Infer number of classes from classifier head weight shape
                cls_weight = state_dict.get("roi_heads.box_predictor.cls_score.weight")
                num_classes = int(cls_weight.shape[0]) if cls_weight is not None else (len(self.class_mapping) + 1)

                model = fasterrcnn_resnet50_fpn(
                    weights=None,
                    weights_backbone=None,
                    box_nms_thresh=self.iou_threshold,
                    box_score_thresh=min(self.confidence_threshold, 0.05),
                )
                in_features = model.roi_heads.box_predictor.cls_score.in_features
                model.roi_heads.box_predictor = FastRCNNPredictor(in_features, num_classes)
                model.load_state_dict(state_dict, strict=True)
                self._model = model.to(device)
            else:
                self._model = checkpoint.to(device) if hasattr(checkpoint, "to") else checkpoint

            if hasattr(self._model, "eval"):
                self._model.eval()

            self._is_loaded = True
            logger.info(f"[OK] Loaded Torchvision Faster R-CNN '{self.model_key}' successfully on {device}.")
        except Exception as e:
            self._is_loaded = False
            raise RuntimeError(f"Failed to load Torchvision weights '{self.artifact_path}': {e}") from e

    def is_loaded(self) -> bool:
        return self._is_loaded and self._model is not None

    def unload(self) -> None:
        self._model = None
        self._is_loaded = False

    def get_runtime_info(self) -> Dict[str, Any]:
        info: Dict[str, Any] = {
            "artifactFileName": os.path.basename(self.artifact_path),
            "format": "PyTorch (.pth)",
            "confidenceThreshold": self.confidence_threshold,
            "iouThreshold": self.iou_threshold,
            "task": "object-detection",
            "classNames": self.class_mapping,
        }
        if os.path.isfile(self.artifact_path):
            info["artifactSizeMb"] = round(os.path.getsize(self.artifact_path) / (1024 * 1024), 2)
        if self.sha256:
            info["sha256"] = self.sha256

        if self._model is not None:
            info["architecture"] = f"{type(self._model).__name__} (ResNet50-FPN)"
            try:
                params = list(self._model.parameters())
                if params:
                    info["device"] = str(self._device or params[0].device)
                    info["dtype"] = str(params[0].dtype).replace("torch.", "")
                    info["totalParameters"] = int(sum(p.numel() for p in params))
                    info["trainableParameters"] = int(sum(p.numel() for p in params if p.requires_grad))
                info["numLayers"] = len(list(self._model.modules()))
            except Exception as ex:
                logger.debug(f"Could not inspect Torchvision parameters for '{self.model_key}': {ex}")

        return info

    def predict(self, image: Any, run_id: str) -> List[DetectionResult]:
        if not self.is_loaded():
            raise RuntimeError(f"Model '{self.model_key}' is not loaded.")

        import torch
        import torchvision.transforms.functional as F
        from torchvision.ops import nms

        # Normalize to 8-bit 3-channel BGR then RGB PIL for Torchvision
        cv_bgr = to_cv_bgr(image)
        orig_h, orig_w = cv_bgr.shape[:2]
        rgb_arr = cv2.cvtColor(cv_bgr, cv2.COLOR_BGR2RGB)
        pil_img = Image.fromarray(rgb_arr)

        device = self._device or (
            next(self._model.parameters()).device if hasattr(self._model, "parameters") else torch.device("cpu")
        )
        tensor_img = F.to_tensor(pil_img).to(device)

        with torch.no_grad():
            outputs = self._model([tensor_img])

        detections: List[DetectionResult] = []
        if isinstance(outputs, list) and len(outputs) > 0:
            pred = outputs[0]
            boxes = pred.get("boxes")
            labels = pred.get("labels")
            scores = pred.get("scores")

            if boxes is None or scores is None or len(scores) == 0:
                return detections

            # Filter by confidence threshold and apply NMS
            keep_mask = scores >= self.confidence_threshold
            boxes = boxes[keep_mask]
            labels = labels[keep_mask]
            scores = scores[keep_mask]

            if len(scores) == 0:
                return detections

            keep_indices = nms(boxes, scores, self.iou_threshold)

            for idx in keep_indices.tolist():
                score = float(scores[idx].item())
                x1, y1, x2, y2 = boxes[idx].tolist()

                # Strict boundary clipping within original image dimensions
                x1 = max(0.0, min(float(orig_w), float(x1)))
                y1 = max(0.0, min(float(orig_h), float(y1)))
                x2 = max(0.0, min(float(orig_w), float(x2)))
                y2 = max(0.0, min(float(orig_h), float(y2)))

                width = max(0.0, x2 - x1)
                height = max(0.0, y2 - y1)
                if width <= 0.0 or height <= 0.0:
                    continue

                label_id = str(int(labels[idx].item()))
                class_name = self.class_mapping.get(label_id, "fracture")

                detections.append(
                    DetectionResult(
                        className=class_name,
                        confidence=round(score, 4),
                        boundingBox=BoundingBox(
                            x=round(x1, 2),
                            y=round(y1, 2),
                            width=round(width, 2),
                            height=round(height, 2),
                        ),
                    )
                )

        return detections
