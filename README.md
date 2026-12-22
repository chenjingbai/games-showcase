# 陈一的游戏 · Games Showcase

两款打开就能玩的浏览器小游戏，纯静态、零依赖、无需安装。源码 MIT 开源。

**▶ 在线演示：[https://jnl83joz-hugo-games-showcase.apps-2.websson.cloud](https://jnl83joz-hugo-games-showcase.apps-2.websson.cloud)**（[截图页](https://jnl83joz-hugo-games-showcase.apps-2.websson.cloud/screenshots.html)）

---

## 玉脉 · VEINCUT（卡牌 · 赌玉 · 债务生存）

夜市摊上盲选灰扑扑的原石，用鉴玉牌看透成色，一刀一刀切向 +5 神玉——
切涨了卖给六位各有喜好的买家，切垮了碎玉也能回收。每一刀的大涨 / 小涨 /
保本 / 切伤 / 切毁五种结果概率全明牌，赌的是你敢不敢。三十夜，高利贷从
200 两涨到 100,000 两，还不上就收摊；顾清晏每晚敲门，帮你，也坑你。

- **31 张卡 · 4 个流派**（鉴 / 稳 / 工 / 口），连携有额外收益
- **6 位买家**各有明牌喜好，喜好对上了出价更高
- **11 种玉色、17 刀**切满 +5，瑕疵（斑点 / 裂纹）狠狠压价
- 切完还能**加工**：边角料做成镯子、牌子，一点不浪费
- 中英双语、自动存档、键盘鼠标都能玩

**玩法**：每晚从 5 块原石里挑 2 块 → 出牌鉴玉 → 决定切不切、切多深 →
加工 → 卖给买家 → 还债收摊。升级摊位解锁更漂亮的玉种。

截图见[演示站截图页](https://jnl83joz-hugo-games-showcase.apps-2.websson.cloud/screenshots.html)（标题 / 牌桌 / 加工 / 顾清晏，图片内嵌于仓库 `screenshots.html`）。

入口：[`veincut/`](veincut/)

## NEON RECON（飞行 · 侦察 · 躲避）

驾驶侦察机潜入霓虹敌城：穿扫描门、躲探照灯与防空炮，在暴露值爆表前
完成五关侦察并撤离。雨、雪、雾、极夜四种天气轮换，驾驶舱仪表全是真的。

- **5 关递进**：扫描门、防空炮、地空导弹、敌机、探照灯、EMP、无人机群
- **真驾驶舱**：HUD 玻璃、三块 MFD、油门杆与侧杆、战术小地图
- **飞行优先**：顺滑操控，射击只是锦上添花；**H 键**一键隐藏全部 HUD
- 标题菜单、关卡选择、胜负结算齐全

**操作**：方向键 / WASD 操控，Shift 加速，空格射击，H 隐藏 HUD
（游戏内菜单有完整说明）。

截图见[演示站截图页](https://jnl83joz-hugo-games-showcase.apps-2.websson.cloud/screenshots.html)（标题菜单 / 驾驶舱 / 极夜 / 雨天撤离）。

入口：[`neon-recon/`](neon-recon/)

## 本地运行

任意静态服务器即可，例如：

```bash
python3 -m http.server 8000
# 打开 http://localhost:8000
```

也可以直接用浏览器打开各游戏目录下的 `index.html`（模块脚本在个别浏览器
需要走 http，推荐上面的方式）。

## 说明

- 两款游戏均为原创，虚构货币与情节，不涉及真钱。
- 玉脉美术为生成图内嵌（data URI），克隆下来即可离线运行。
- License：MIT，见 [LICENSE](LICENSE)。
