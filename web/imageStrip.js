import { app } from "../../scripts/app.js";

const CLASS = "MoRanImageStrip";
const NAME_COL_W = 130;
const LABEL_H = 30;

app.registerExtension({
    name: "MoRan.ImageStrip",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== CLASS) return;

        // ══ 初始化 ══════════════════════════════
        nodeType.prototype.onNodeCreated = function () {
            this.size = [900, 520];
            this._imgs = {};
            this._files = [];
            this._names = [];
            this._labels = ["", "", "", "", "", "", "", ""];
            this._editIdx = -1;
            this._editBox = null;
            this._nameRects = [];
            this._slot = "default";

            // 隐藏 widget，负责持久化
            const w = this.addWidget("text", "_data", "", () => {});
            w.type = "hidden";
            w.computeSize = () => [0, 0];
            w.draw = () => {};
            this._dataWidget = w;

            // 启动轮询：自动扫描最新输出目录
            this._pollTimer = setInterval(() => this._pollFiles(), 5000);
        };

        // ══ 持久化 ══════════════════════════════
        nodeType.prototype._saveData = function () {
            if (this._dataWidget) {
                this._dataWidget.value = JSON.stringify({
                    labels: this._labels,
                    files: this._files,
                    names: this._names,
                    slot: this._slot,
                });
            }
        };

        nodeType.prototype.onConfigure = function () {
            try {
                const raw = this._dataWidget?.value;
                if (raw) {
                    const d = JSON.parse(raw);
                    this._labels = d.labels || this._labels;
                    this._files = d.files || [];
                    this._names = d.names || [];
                    this._slot = d.slot || "default";
                    this._imgs = {};
                    let tries = 0;
                    const tick = () => {
                        this.setDirtyCanvas(true, true);
                        if (++tries < 10) setTimeout(tick, 300);
                    };
                    setTimeout(tick, 100);
                }
            } catch (e) {
                console.warn("[MoRan] 恢复失败", e);
            }
        };

        // ══ 后端回传 ════════════════════════════
        nodeType.prototype.onExecuted = function (output) {
            const data = output?.moran_imagestrip?.[0];
            if (!data) return;
            this._slot = data.slot || "default";
            this._files = data.files || [];
            this._names = data.names || [];
            this._imgs = {};
            this._saveData();
            this.setDirtyCanvas(true, true);
        };

        // ══ 内容区顶部 ══════════════════════════
        nodeType.prototype._contentTop = function () {
            let maxSlotY = 0;
            if (this.inputs) {
                for (const inp of this.inputs) {
                    if (typeof inp?.pos?.[1] === "number") {
                        maxSlotY = Math.max(maxSlotY, inp.pos[1]);
                    }
                }
            }
            return Math.max(40, maxSlotY + 24);
        };


        // ══ 决定排列方向 ════════════════════════
        nodeType.prototype._layoutMode = function (W, H) {
            if (H > W * 1.3) return "vertical";
            if (W > H * 1.3) return "horizontal";
            let sumRatio = 0, cnt = 0;
            for (const url in this._imgs) {
                const im = this._imgs[url];
                if (im?.complete && im.naturalWidth) {
                    sumRatio += im.naturalWidth / im.naturalHeight;
                    cnt++;
                }
            }
            if (cnt === 0) return "horizontal";
            return (sumRatio / cnt) > 1.2 ? "horizontal" : "vertical";
        };

        // ══ 取名称 ══════════════════════════════
        nodeType.prototype._nameAt = function (i) {
            const custom = (this._labels[i] || "").trim();
            if (custom) return custom;
            return this._names[i] || `image_${i + 1}`;
        };

        // ══ 绘制 ════════════════════════════════
        nodeType.prototype.onDrawForeground = function (ctx) {
            const W = this.size[0];
            const H = this.size[1];
            const PAD = 10;
            const TOP = this._contentTop();
            const areaH = H - TOP - PAD;
            if (areaH < 80) return;

            ctx.save();
            ctx.fillStyle = "#1e2a3a";
            ctx.strokeStyle = "#3a5a7a";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(PAD, TOP, W - PAD * 2, areaH, 6);
            ctx.fill();
            ctx.stroke();

            const gap = 8;
            const imgX = PAD + gap + NAME_COL_W + gap;
            const imgW = W - imgX - PAD - gap;

            if (!this._files?.length) {
                ctx.fillStyle = "#5a7a9a";
                ctx.font = "14px sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText("等待生图…", W / 2, TOP + areaH / 2);
                ctx.restore();
                this._nameRects = [];
                return;
            }

            const n = this._files.length;

            // 预加载
            let loaded = 0, sumRatio = 0;
            const imgs = [];
            for (let i = 0; i < n; i++) {
                const url = `/view?filename=${encodeURIComponent(this._files[i])}`
                          + `&subfolder=${encodeURIComponent(this._slot)}&type=output`;
                if (!this._imgs[url]) {
                    const im = new Image();
                    im.onload = () => this.setDirtyCanvas(true, true);
                    im.onerror = () => { this._imgs[url] = null; };
                    im.src = url;
                    this._imgs[url] = im;
                }
                const im = this._imgs[url];
                imgs.push(im);
                if (im && im.complete && im.naturalWidth) {
                    loaded++;
                    sumRatio += im.naturalWidth / im.naturalHeight;
                }
            }
            if (loaded === 0) { ctx.restore(); this._nameRects = []; return; }

            const mode = this._layoutMode(W, H);
            const verticalStack = (mode === "vertical");

            // 计算格子
            const cells = [];
            if (verticalStack) {
                const rowH = (areaH - gap * (n + 1) - LABEL_H * n) / n;
                for (let i = 0; i < n; i++) {
                    const y = TOP + gap + i * (rowH + gap + LABEL_H);
                    const im = imgs[i];
                    let dw = 0, dh = 0, dx = imgX, dy = y;
                    if (im?.complete && im.naturalWidth) {
                        const s = Math.min(imgW / im.naturalWidth, rowH / im.naturalHeight);
                        dw = im.naturalWidth * s;
                        dh = im.naturalHeight * s;
                        dx = imgX + (imgW - dw) / 2;
                        dy = y + (rowH - dh) / 2;
                    }
                    cells.push({ x: dx, y: dy, w: dw, h: dh, nameY: y + rowH + 6 });
                }
            } else {
                const cellH = areaH - gap * 2 - LABEL_H;
                let totalRatio = 0;
                const ratios = [];
                for (let i = 0; i < n; i++) {
                    const im = imgs[i];
                    const r = (im?.complete && im.naturalWidth)
                        ? im.naturalWidth / im.naturalHeight : 0.75;
                    ratios.push(r);
                    totalRatio += r;
                }
                const availW = imgW - gap * (n - 1);
                let cx = imgX;
                for (let i = 0; i < n; i++) {
                    const cellW = availW * (ratios[i] / totalRatio);
                    const im = imgs[i];
                    let dw = 0, dh = 0, dx = cx, dy = TOP + gap;
                    if (im?.complete && im.naturalWidth) {
                        const s = Math.min(cellW / im.naturalWidth, cellH / im.naturalHeight);
                        dw = im.naturalWidth * s;
                        dh = im.naturalHeight * s;
                        dx = cx + (cellW - dw) / 2;
                        dy = TOP + gap + (cellH - dh) / 2;
                    }
                    cells.push({ x: dx, y: dy, w: dw, h: dh, nameY: TOP + gap + cellH + 6 });
                    cx += cellW + gap;
                }
            }

            // 画图片 + 底部标签
            for (let i = 0; i < n; i++) {
                const im = imgs[i];
                const c = cells[i];
                if (im?.complete && im.naturalWidth && c.w > 0) {
                    ctx.drawImage(im, c.x, c.y, c.w, c.h);
                    ctx.strokeStyle = "#4a6a8a";
                    ctx.lineWidth = 1;
                    ctx.strokeRect(c.x, c.y, c.w, c.h);

                    const fontSize = Math.max(11, Math.min(30, Math.round(c.h * 0.05)));
                    ctx.font = `${fontSize}px sans-serif`;
                    ctx.textAlign = "center";
                    ctx.textBaseline = "top";
                    ctx.fillStyle = "#8cf";
                    ctx.fillText(this._nameAt(i), c.x + c.w / 2, c.nameY, c.w + 30);
                }
            }

            // 左侧名称列
            const colX = PAD + gap;
            const colH = areaH - gap * 2;
            const itemH = (colH - gap * (n - 1)) / n;
            this._nameRects = [];

            for (let i = 0; i < n; i++) {
                const y = TOP + gap + i * (itemH + gap);
                const active = this._editIdx === i;

                ctx.fillStyle = active ? "rgba(255,212,121,0.18)" : "rgba(255,255,255,0.06)";
                ctx.beginPath();
                ctx.roundRect(colX, y, NAME_COL_W, itemH, 4);
                ctx.fill();
                ctx.strokeStyle = active ? "#ffd479" : "#3a5a7a";
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.fillStyle = "#5a7a9a";
                ctx.font = "10px sans-serif";
                ctx.textAlign = "left";
                ctx.textBaseline = "top";
                ctx.fillText(`#${i + 1}`, colX + 6, y + 4);

                const fontSize = Math.max(11, Math.min(16, Math.round(itemH * 0.3)));
                ctx.font = `${fontSize}px sans-serif`;
                ctx.fillStyle = active ? "#ffd479" : "#cfe6ff";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(this._nameAt(i), colX + NAME_COL_W / 2, y + itemH / 2 + 5, NAME_COL_W - 12);

                this._nameRects[i] = { x: colX, y, w: NAME_COL_W, h: itemH };
            }

            ctx.restore();
        };

        nodeType.prototype._pollFiles = async function () {
            const w = this.widgets?.find(x => x.name === "slot");
            const slot = (w?.value || "default").trim() || "default";
            try {
                const r = await fetch(`/moran/scan_by_slot?slot=${encodeURIComponent(slot)}`);
                const d = await r.json();
                const files = d.files || [];
                const changed =
                    files.length !== (this._files?.length || 0) ||
                    slot !== this._slot;
                if (changed) {
                    this._files = files;
                    this._slot = slot;
                    this._names = files.map(f =>
                        f.replace(/^\d+_/, "").replace(/\.png$/i, "")
                    );
                    this._imgs = {};
                    this._saveData();
                    this.setDirtyCanvas(true, true);
                }
            } catch (e) {}
        };

        // ══ 点击编辑 ════════════════════════════
        nodeType.prototype.onMouseDown = function (e, localPos) {
            if (!this._nameRects?.length) return false;
            const [mx, my] = localPos;

            for (let i = 0; i < this._nameRects.length; i++) {
                const r = this._nameRects[i];
                if (!r) continue;
                if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) {
                    e.preventDefault?.();
                    e.stopPropagation?.();
                    this._openEditor(i, e);
                    return true;
                }
            }
            return false;
        };

        nodeType.prototype._openEditor = function (idx, e) {
            this._closeEditor();
            this._editIdx = idx;

            const input = document.createElement("input");
            input.type = "text";
            input.value = this._labels[idx] || "";
            input.placeholder = `image_${idx + 1}`;

            const px = e?.clientX ?? 200;
            const py = e?.clientY ?? 200;

            input.style.cssText = `
                position:fixed;
                left:${px - 65}px;
                top:${py - 14}px;
                width:130px;
                height:28px;
                background:#0d1520;
                color:#ffd479;
                border:1px solid #ffd479;
                border-radius:4px;
                font-size:14px;
                text-align:center;
                padding:0 6px;
                z-index:999999;
                outline:none;
            `;

            let done = false;
            const commit = () => {
                if (done) return;
                done = true;
                this._labels[idx] = input.value.trim();
                this._closeEditor();
                this._saveData();
                this.setDirtyCanvas(true, true);
            };

            input.addEventListener("keydown", (ev) => {
                ev.stopPropagation();
                if (ev.key === "Enter") commit();
                else if (ev.key === "Escape") {
                    done = true;
                    this._closeEditor();
                    this.setDirtyCanvas(true, true);
                }
            });
            input.addEventListener("blur", commit);

            document.body.appendChild(input);
            setTimeout(() => { input.focus(); input.select(); }, 0);

            this._editBox = input;
            this.setDirtyCanvas(true, true);
        };

        nodeType.prototype._closeEditor = function () {
            if (this._editBox) {
                this._editBox.remove();
                this._editBox = null;
            }
            this._editIdx = -1;
        };
    },
});