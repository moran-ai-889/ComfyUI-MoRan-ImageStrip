# ComfyUI-MoRan-ImageStrip

横向拼接预览节点：自动扫描输出目录，支持多工作流、多 slot 分组对比。

## 功能

- **MoRanSave**：把图像按 `slot` 保存到 `ComfyUI/output/<slot>/`，文件名带时间戳 + 自定义 tag。
- **MoRanImageStrip**：横向拼接预览节点，按 `slot` 轮询读取对应子目录，新图落盘后自动刷新；点击底部标签可就地重命名。

## 安装

把整个 `0-ComfyUI-MoRan-ImageStrip` 文件夹放入 `ComfyUI/custom_nodes/`（或 `plugins_pool/`），重启 ComfyUI。

无额外 Python 依赖，仅需 ComfyUI 本体。

## 使用

1. 在工作流末尾接一个 **MoRanSave**，`slot` 填分组名（如 `横版`、`竖版`），`tag` 填模型标识（如 `1★Krea2-Image`）。
2. 接一个 **MoRanImageStrip**，`slot` 填**同名**分组名。
3. 运行后图像存入 `output/<slot>/`，预览节点自动读取并横向排开。

> 多组对比时，每组工作流的 MoRanSave 与 MoRanImageStrip 使用相同的 slot，不同组使用不同 slot，即可互不干扰。

## HTTP 接口

| 路由 | 说明 |
|---|---|
| `GET /moran/scan_by_slot?slot=<name>` | 返回指定 slot 目录下的 png 列表（预览节点使用） |
| `GET /moran/scan_latest` | 返回 mtime 最新的非 default 目录及其文件 |
| `GET /moran/scan_slot` | 兼容旧接口 |

## 目录结构

```
0-ComfyUI-MoRan-ImageStrip/
├── __init__.py          # 插件入口，注册节点与 WEB_DIRECTORY
├── nodes.py             # 节点定义 + HTTP 路由
├── server.py            # （可选）独立路由模块
├── custom_names.json    # 本地命名记录，可删
└── web/
    └── imageStrip.js    # 前端渲染 + 轮询逻辑
```

## 常见问题

- **上传后没有图**：确认 MoRanSave 与 MoRanImageStrip 的 `slot` 完全一致（含中文）。
- **预览串组**：所有节点都填了 `default`，请改成各自分组名。
- **日志一直刷**：轮询属正常行为，可把 `nodes.py` 中 `print("[MoRan] by_slot=...")` 注释掉，或把 `imageStrip.js` 的轮询间隔调大。

## License

MIT
