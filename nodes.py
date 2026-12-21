import os
import time
import numpy as np
import torch
from PIL import Image
import folder_paths
from server import PromptServer
from aiohttp import web
from urllib.parse import unquote
@PromptServer.instance.routes.get("/moran/scan_slot")
async def scan_slot(request):
    slot = request.query.get("slot", "default")
    try:
        slot = unquote(slot, encoding="utf-8")
    except Exception:
        pass
    slot = (slot or "").strip() or "default"

    out_dir = os.path.join(folder_paths.get_output_directory(), slot)
    files = []
    if os.path.isdir(out_dir):
        files = sorted([
            f for f in os.listdir(out_dir)
            if f.lower().endswith(".png")
        ])
    print(f"[MoRan] scan slot={slot} dir={out_dir} exists={os.path.isdir(out_dir)} count={len(files)}")
    return web.json_response({"files": files, "slot": slot})

@PromptServer.instance.routes.get("/moran/scan_latest")
async def scan_latest(request):
    base = folder_paths.get_output_directory()
    dirs = []
    try:
        names = os.listdir(base)
    except Exception:
        names = []
    for d in names:
        full = os.path.join(base, d)
        if not os.path.isdir(full) or d.startswith(".") or d == "default":
            continue
        try:
            files = sorted([
                f for f in os.listdir(full) if f.lower().endswith(".png")
            ])
        except Exception:
            continue
        if files:
            dirs.append({
                "slot": d,
                "mtime": os.path.getmtime(full),
                "files": files,
            })
    dirs.sort(key=lambda x: x["mtime"], reverse=True)
    latest = dirs[0] if dirs else None
    print(f"[MoRan] latest slot={latest['slot'] if latest else None} count={len(latest['files']) if latest else 0}")
    return web.json_response({
        "files": latest["files"] if latest else [],
        "slot": latest["slot"] if latest else "",
    })


@PromptServer.instance.routes.get("/moran/scan_by_slot")
async def scan_by_slot(request):
    slot = request.query.get("slot", "default")
    try:
        slot = unquote(slot, encoding="utf-8")
    except Exception:
        pass
    slot = (slot or "").strip() or "default"
    out_dir = os.path.join(folder_paths.get_output_directory(), slot)
    files = []
    if os.path.isdir(out_dir):
        files = sorted([
            f for f in os.listdir(out_dir)
            if f.lower().endswith(".png")
        ])
    # print(f"[MoRan] by_slot={slot} count={len(files)}")
    return web.json_response({"files": files, "slot": slot})

# ════════════════════════════════
# 预览节点
# ══════════════════════════════════════

class MoRanImageStrip:
    CATEGORY = "墨染星河"
    DESCRIPTION = "横向拼排预览"

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "slot": ("STRING", {"default": "default"}),
            },
            "optional": {
                "image_1": ("IMAGE",),
                "image_2": ("IMAGE",),
                "image_3": ("IMAGE",),
                "image_4": ("IMAGE",),
                "image_5": ("IMAGE",),
                "image_6": ("IMAGE",),
            }
        }

    RETURN_TYPES = ()
    RETURN_NAMES = ()
    FUNCTION = "main"
    OUTPUT_NODE = True

    def main(self, slot="default", **kwargs):
        slot = (slot or "default").strip() or "default"

        all_images = []
        img_tags = []

        for i in range(1, 9):
            img = kwargs.get(f"image_{i}")
            if img is None or not isinstance(img, torch.Tensor):
                continue

            base = f"image_{i}"
            if img.dim() == 4:
                for j in range(img.shape[0]):
                    all_images.append(img[j])
                    img_tags.append(base if img.shape[0] == 1 else f"{base}-{j + 1}")
            else:
                all_images.append(img)
                img_tags.append(base)

        if not all_images:
            return {"ui": {"moran_imagestrip": [{
                "slot": slot, "label": slot, "files": [], "names": []
            }]}}

        out_dir = os.path.join(folder_paths.get_output_directory(), slot)
        os.makedirs(out_dir, exist_ok=True)

        for f in os.listdir(out_dir):
            try:
                os.remove(os.path.join(out_dir, f))
            except Exception:
                pass

        saved, saved_names = [], []
        ts = time.strftime("%Y%m%d_%H%M%S")

        for i, t in enumerate(all_images):
            arr = (t.cpu().numpy() * 255).clip(0, 255).astype(np.uint8)
            fname = f"{ts}_{i:03d}.png"
            Image.fromarray(arr).save(os.path.join(out_dir, fname))
            saved.append(fname)
            saved_names.append(img_tags[i])

        print(f"[MoRan] 落盘 {len(saved)} 张 → {out_dir}")

        return {"ui": {"moran_imagestrip": [{
            "slot": slot,
            "label": slot,
            "files": saved,
            "names": saved_names,
            "subfolder": slot
        }]}}
# ══════════════════════════════════════
# 落盘节点（新增，插在这里）
# ══════════════════════════════════════
class MoRanSave:
    CATEGORY = "墨染星河"
    DESCRIPTION = "落盘到指定子目录"

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "images": ("IMAGE",),
                "slot": ("STRING", {"default": "default"}),
                "tag": ("STRING", {"default": ""}),
            }
        }

    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("images",)
    FUNCTION = "main"
    OUTPUT_NODE = True

    def main(self, images, slot="default", tag=""):
        slot = (slot or "default").strip() or "default"
        tag = (tag or "").strip()

        out_dir = os.path.join(folder_paths.get_output_directory(), slot)
        os.makedirs(out_dir, exist_ok=True)

        ts = time.strftime("%Y%m%d_%H%M%S")
        arr = (images[0].cpu().numpy() * 255).clip(0, 255).astype(np.uint8)
        fname = f"{ts}_{tag or 'img'}.png"
        Image.fromarray(arr).save(os.path.join(out_dir, fname))

        print(f"[MoRanSave] {fname} → {out_dir}")
        return (images,)


# ══════════════════════════════════════
# 注册（改这里，两个节点都要注册）
# ══════════════════════════════════════
NODE_CLASS_MAPPINGS = {
    "MoRanImageStrip": MoRanImageStrip,
    "MoRanSave": MoRanSave,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "MoRanImageStrip": "墨染星河 · 横向拼排预览",
    "MoRanSave": "墨染星河 · 落盘",
}