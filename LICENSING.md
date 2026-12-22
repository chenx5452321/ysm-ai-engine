# 许可说明

## 当前状态

本仓库现在有两层授权，都写在明面上：

| 位置 | 内容 |
| --- | --- |
| `LICENSE` | THE BEER-WARE LICENSE (Revision 42)，署名 `chenx5452321` |
| `pyproject.toml` | `license = { text = "Beerware" }` |
| `README.md` | 徽章 `License: Beerware`，并注明「历史贡献提交沿用其原有 MIT 授权」 |

贡献者三位：`chenx5452321`、`1-dcjiang`、`XIE-FMount`。

## 本 PR 新增的是什么

`LICENSE-MITNC-1.0` 是**提议文本**，不是生效许可。合并本文件不改变任何代码的授权，也不改变任何已发布版本的条件。

MITNC-1.0 是 MIT 加第 2 节的排除条款：Anthropic、其关联方，以及代表其行事的使用被排除；SPDX 标识 `LicenseRef-MITNC-1.0`，不是 OSI 认可的许可。文本取自 [the-shop/mitnc](https://github.com/the-shop/mitnc/blob/main/LICENSE)。

## 与采用 AGPL 的项目不同：这里没有「并存冲突」，但有「撤不回来」

Beerware 与 MIT 都是宽松许可，二者都不禁止下游附加条件。所以这里不存在 AGPL 第 7 条那种「加了限制就整份无效」的问题——从许可技术上说，本仓库换成 MITNC-1.0 是可行的。

真正的问题在相反方向：**已经给出的授权撤不回来。**

Beerware 的原文是「as long as you retain this notice you can do whatever you want with this stuff」；MIT 同样只要求保留声明。任何人此前按这两份许可取得副本，其权限不因本仓库日后换证而收缩。因此 MITNC-1.0 的第 2 节只能约束**此后按该许可取得副本的人**，对已经流出的代码没有追溯力。

这一点值得在采纳前想清楚：排除条款对新版本有效，对历史版本和已 fork 的副本无效。

## 如果要采用，需要四件事

1. **权利人决定。** `LICENSE` 的署名是 `chenx5452321`，采纳与否由权利人决定，本 PR 不替他决定。
2. **三位贡献者同意。** 仓库没有 CLA，`pyproject.toml` 也未声明贡献授权条款；换证需要涉及代码的每一位贡献者同意。本提案由 `1-dcjiang` 提交，若采纳可视为其本人同意，仍需 `chenx5452321` 与 `XIE-FMount` 表态。
3. **不溯及既往。** 已发布的版本继续适用当时的许可。
4. **一次性改齐。** `LICENSE`、`pyproject.toml` 的 `license` 字段、README 的徽章，以及 README 里「历史贡献提交沿用其原有 MIT 授权」那一句，需要同时改动。本 PR 刻意一处都不动：先改其中任何一处，都会出现「徽章写着 MITNC、`LICENSE` 仍是 Beerware」这种自相矛盾的状态。

采纳时还需核对 `LICENSE-MITNC-1.0` 的版权行（现写作 `chenx5452321 and the ysm-ai-engine contributors`）。

## 决定采用之后

前四件事谈定后，剩下的改动是机械的，可以一次做完。当前需要改的位置一共四处，分布在三个文件：

1. `LICENSE` 换成 MITNC-1.0 的全文，`LICENSE-MITNC-1.0` 删除：同一份文本只留一个文件。
2. `pyproject.toml` 的 `license.text` 由 `Beerware` 改为新许可的标识。
3. `README.md` 三处同步：开头的徽章（`License: Beerware`，链接指向 `LICENSE`）、目录树里 `LICENSE` 那行的注释，以及文末「本项目基于 THE BEER-WARE LICENSE 开源」一段——该段还要保留「历史贡献提交沿用其原有 MIT 授权」，因为它约束的是旧提交，不随换证失效。
4. 在改用新许可的第一个版本的发布说明里写明变更与日期，并注明已发布的版本仍为 Beerware 与 MIT。

需要的话，这份提案可以转成实现分支，按上面四步一次改完，由权利人决定合并与否。

## 一句实话

Beerware 的原意是「随便用，觉得值就请我喝杯啤酒」。要把某家公司的使用排除出去，许可证能给的是**名义依据**，不是技术强制；对已经被取得的历史副本更是谈不上约束。

如果目的是减少代码进入某家训练集的机会，许可证不是合适的位置——那类声明属于站点与抓取层面（`robots.txt`、TDM 保留声明），而本仓库目前没有站点。

## 本文件不做什么

- 不改变现有授权，不改变本仓库任何文件的许可。
- 不构成法律意见。
- 不主张本仓库已经或即将采用 MITNC-1.0。
- 不限制任何人按 Beerware 或许可当时有效的条款使用已有版本。