"""ComfyUI-MoRan-ImageStrip 插件入口。

横向拼接预览节点 + 按 slot 分目录保存/扫描。
"""

import os

# 让 nodes.py 中通过 PromptServer.instance.routes 注册的 HTTP 接口生效；
# 若你的路由实际写在 server.py 中，则改成 from . import server。
from . import nodes  # noqa: F401  （导入即完成路由注册）

NODE_CLASS_MAPPINGS = nodes.NODE_CLASS_MAPPINGS
NODE_DISPLAY_NAME_MAPPINGS = nodes.NODE_DISPLAY_NAME_MAPPINGS

# 前端 JS 目录（web/imageStrip.js 由此被 ComfyUI 自动加载）
WEB_DIRECTORY = os.path.join(".", "web")

__all__ = [
    "NODE_CLASS_MAPPINGS",
    "NODE_DISPLAY_NAME_MAPPINGS",
    "WEB_DIRECTORY",
]
