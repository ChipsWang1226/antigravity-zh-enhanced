#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Google Antigravity 2.0 一键还原官方纯净原版脚本 (restore_english.py)
调用 antigravity_patcher.restore() 从 app.asar.bak 还原并重签 /Applications/Antigravity.app。
"""

import argparse
import os
import sys

import antigravity_patcher


def restore_ide_locale():
    argv_path = os.path.expanduser("~/.antigravity-ide/argv.json")
    if not os.path.exists(argv_path):
        print("ℹ 未检测到 ~/.antigravity-ide/argv.json，跳过 Antigravity IDE。")
        return
    with open(argv_path, "r", encoding="utf-8") as f:
        lines = f.readlines()
    new_lines = ['\t"locale": "en"\n' if '"locale": "zh-cn"' in line else line for line in lines]
    with open(argv_path, "w", encoding="utf-8") as f:
        f.writelines(new_lines)
    print("✔ Antigravity IDE 已恢复为原生英文 (en)。")


def main():
    parser = argparse.ArgumentParser(description="还原 Google Antigravity 官方纯净原版（移除增强补丁）")
    parser.add_argument("--ide", action="store_true", help="同时将独立的 Antigravity IDE（~/.antigravity-ide/argv.json）的 zh-cn 语言设置切回 en")
    args = parser.parse_args()

    ok = antigravity_patcher.restore()
    if args.ide:
        restore_ide_locale()
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
