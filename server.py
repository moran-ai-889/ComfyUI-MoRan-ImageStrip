import os
import json
import traceback
from aiohttp import web
from server import PromptServer
import folder_paths

routes = PromptServer.instance.routes


def get_output_dir():
    return folder_paths.get_output_directory()


@routes.get("/moran/scan_slot")
async def scan_slot(request):
    try:
        slot = request.query.get("slot", "default")
        out_dir = os.path.join(get_output_dir(), slot)
        files = []
        if os.path.isdir(out_dir):
            for f in sorted(os.listdir(out_dir)):
                if f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
                    files.append(f)
        return web.json_response({"files": files, "slot": slot})
    except Exception as e:
        traceback.print_exc()
        return web.json_response({"files": [], "error": str(e)})