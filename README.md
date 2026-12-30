# notebook (dsh-notebook)

所见即所得的deepseek harness简易文本笔记插件

- 目录树，绑定工作区，支持新建文件，新建文件夹，重命名，删除，刷新，打开资源管理器
- 编辑区，支持多文件浏览，markdown编辑预览，字体，背景设置，字数统计，自动保存
- 代码高亮，markdown围栏代码块与源码文件都按语言着色高亮；
- 编辑区，标签页打开新会话，恢复旧会话

# 预览效果

![预览效果](https://github.com/zmskco/dsh-notebook/raw/main/assets/dsh-notebook-a.png)

![预览效果](https://github.com/zmskco/dsh-notebook/raw/main/assets/dsh-notebook-b.png)

## 安装

deepseek harness 对话安装

```
安装 @zmskco/dsh-notebook 这个插件
```

插件选项里面 Github 地址安装

```
https://github.com/zmskco/dsh-notebook
```

插件选项里面 npmjs 名称安装

```
@zmskco/dsh-notebook
```

## 兼容版本

当前版本适配 DeepSeek Harness `0.4.1-alpha.1`（`engines.dsh: ^0.4.1-alpha.1`）。写入文本时按 DSH 的约定为新建文件请求 `0644` 权限（受系统 umask 约束，替换文件保留原权限）。侧栏入口与插件页图标使用 DSH 内置图标库的预览（眼睛）图标，不再携带自定义图标图片。

## 许可

MIT
