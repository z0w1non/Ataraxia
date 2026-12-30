"""Ataraxia の固定 YOLOv8 顔検出重みから補正マスクを生成する ComfyUI ノード。"""
import os
import re
import torch
import torch.nn.functional as F
import folder_paths
from safetensors.torch import load_file


def detect_faces(image, weights, confidence):
    def conv(x, name, stride=1, activate=True):
        w = weights[name + ".weight"].float()
        b = weights[name + ".bias"].float()
        x = F.conv2d(x, w, b, stride=stride, padding=(w.shape[2] // 2, w.shape[3] // 2))
        return F.silu(x) if activate else x

    def block(x, index, shortcut):
        name = "model." + str(index)
        a, b = conv(x, name + ".cv1.conv").chunk(2, 1)
        parts = [a, b]
        i = 0
        while name + ".m." + str(i) + ".cv1.conv.weight" in weights:
            prefix = name + ".m." + str(i)
            y = conv(conv(parts[-1], prefix + ".cv1.conv"), prefix + ".cv2.conv")
            parts.append(parts[-1] + y if shortcut else y)
            i += 1
        return conv(torch.cat(parts, 1), name + ".cv2.conv")

    def c(x, i, stride=1):
        return conv(x, "model." + str(i) + ".conv", stride)

    x = c(c(image, 0, 2), 1, 2)
    x = c(block(x, 2, True), 3, 2)
    p3 = block(x, 4, True)
    p4 = block(c(p3, 5, 2), 6, True)
    x = block(c(p4, 7, 2), 8, True)
    x = conv(x, "model.9.cv1.conv")
    a = F.max_pool2d(x, 5, 1, 2)
    b = F.max_pool2d(a, 5, 1, 2)
    d = F.max_pool2d(b, 5, 1, 2)
    p5 = conv(torch.cat([x, a, b, d], 1), "model.9.cv2.conv")
    x = block(torch.cat([F.interpolate(p5, scale_factor=2), p4], 1), 12, False)
    small = block(torch.cat([F.interpolate(x, scale_factor=2), p3], 1), 15, False)
    medium = block(torch.cat([c(small, 16, 2), x], 1), 18, False)
    large = block(torch.cat([c(medium, 19, 2), p5], 1), 21, False)
    boxes, scores = [], []
    for i, (feature, stride) in enumerate(zip([small, medium, large], [8, 16, 32])):
        def head(value, branch):
            prefix = "model.22." + branch + "." + str(i)
            return conv(conv(conv(value, prefix + ".0.conv"), prefix + ".1.conv"), prefix + ".2", activate=False)
        reg = head(feature, "cv2")
        _, _, h, w = reg.shape
        distance = (reg.reshape(1, 4, 16, h, w).softmax(2)
                    * torch.arange(16, dtype=reg.dtype).reshape(1, 1, 16, 1, 1)).sum(2)[0]
        yy, xx = torch.meshgrid(torch.arange(h), torch.arange(w), indexing="ij")
        cx, cy = (xx + 0.5) * stride, (yy + 0.5) * stride
        boxes.append(torch.stack([cx - distance[0] * stride, cy - distance[1] * stride,
                                  cx + distance[2] * stride, cy + distance[3] * stride], -1).reshape(-1, 4))
        scores.append(head(feature, "cv3").sigmoid().reshape(-1))
    boxes, scores = torch.cat(boxes), torch.cat(scores)
    selected = scores >= confidence
    boxes, scores = boxes[selected], scores[selected]
    order = scores.argsort(descending=True)[:300]
    kept = []
    while order.numel():
        index = order[0]
        kept.append(boxes[index])
        if len(kept) >= 32:
            break
        rest = order[1:]
        other, current = boxes[rest], boxes[index]
        overlap = (torch.minimum(other[:, 2:], current[2:]) - torch.maximum(other[:, :2], current[:2])).clamp(min=0).prod(1)
        area = (other[:, 2:] - other[:, :2]).clamp(min=0).prod(1)
        own = (current[2:] - current[:2]).clamp(min=0).prod()
        order = rest[overlap / (area + own - overlap).clamp(min=1e-6) <= 0.45]
    return kept


class AtaraxiaFaceMask:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"image": ("IMAGE",), "model_sha256": ("STRING",),
                             "confidence": ("FLOAT", {"default": 0.35, "min": 0.1, "max": 1.0})}}

    RETURN_TYPES = ("MASK",)
    FUNCTION = "mask"
    CATEGORY = "Ataraxia"

    @torch.inference_mode()
    def mask(self, image, model_sha256, confidence):
        if not re.fullmatch(r"[a-f0-9]{64}", model_sha256):
            raise ValueError("Invalid detector identity")
        filename = os.path.join(folder_paths.models_dir, "ataraxia_detectors", model_sha256 + ".safetensors")
        weights = load_file(filename, device="cpu")
        result = []
        for frame in image.cpu():
            h, w = frame.shape[:2]
            x = frame[:, :, :3].permute(2, 0, 1).unsqueeze(0).float()
            scale = min(640 / w, 640 / h)
            nh, nw = max(1, round(h * scale)), max(1, round(w * scale))
            x = F.interpolate(x, size=(nh, nw), mode="bilinear", align_corners=False)
            x = F.pad(x, (0, 640 - nw, 0, 640 - nh), value=114 / 255)
            boxes = detect_faces(x, weights, confidence)
            mask = torch.zeros((h, w), dtype=torch.float32)
            for box in boxes:
                x1, y1, x2, y2 = (box / scale).tolist()
                pad = max(x2 - x1, y2 - y1) * 0.12
                x1, y1 = max(0, int(x1 - pad)), max(0, int(y1 - pad))
                x2, y2 = min(w, int(x2 + pad + 1)), min(h, int(y2 + pad + 1))
                if x2 > x1 and y2 > y1:
                    mask[y1:y2, x1:x2] = 1
            result.append(mask)
        return (torch.stack(result),)


NODE_CLASS_MAPPINGS = {"AtaraxiaFaceMask": AtaraxiaFaceMask}
