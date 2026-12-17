#!/usr/bin/env python3
"""Read public cards in the source site's current-update tab."""
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import subprocess
import sys

SOURCE = "https://trumpyun1.com/"
FIELDS = re.compile(r"(email|password|time|checktime|check-time|update-time)-updated-(\d+)")
EMAIL = re.compile(r"[^\s@<>*]+@[^\s@<>*]+\.[^\s@<>*]+")


class UpdatedTab(HTMLParser):
    def __init__(self):
        super().__init__()
        self.depth = 0
        self.found = False
        self.cards = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        element_id = attrs.get("id", "")
        if tag == "div":
            if self.depth:
                self.depth += 1
            elif element_id == "updated" and "tab-pane" in attrs.get("class", "").split():
                self.depth = 1
                self.found = True
        if self.depth and (field := FIELDS.fullmatch(element_id)):
            kind, index = field.groups()
            value = attrs.get("data-original", "")
            if value:
                self.cards.setdefault(index, {})[kind] = value

    def handle_endtag(self, tag):
        if self.depth and tag == "div":
            self.depth -= 1

    def entries(self):
        if not self.found:
            raise ValueError("找不到新来源的本次更新列表")
        accounts = {}
        for card in self.cards.values():
            account = card.get("email", "").strip()
            if EMAIL.fullmatch(account):
                accounts[account] = {
                    "id": account,
                    "password": card.get("password", ""),
                    "checkTime": next((value for key, value in card.items() if key not in {"email", "password"}), ""),
                }
        return list(accounts.values())


def main():
    if len(sys.argv) != 2:
        raise SystemExit("请传入生成文件路径")
    target = Path(sys.argv[1])
    try:
        source = subprocess.run(
            ["curl", "-fsSL", "--max-time", "15", "--max-filesize", "2000000", SOURCE],
            check=True, capture_output=True, encoding="utf-8",
        ).stdout
        parser = UpdatedTab()
        parser.feed(source)
        entries = parser.entries()
        result = {"available": True, "accounts": entries}
        print(f"本次更新：{len(entries)} 个共享 ID")
    except (OSError, ValueError, subprocess.CalledProcessError):
        result = {"available": False, "accounts": []}
        print("暂时无法同步新来源的本次更新列表")
    target.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(result, ensure_ascii=True).replace("<", "\\u003c")
    temp = target.with_suffix(".tmp")
    temp.write_text("window.dispatchEvent(new CustomEvent('shared-apple-id-snapshot', { detail: " + payload + " }));\n", encoding="utf-8")
    temp.replace(target)


if __name__ == "__main__":
    main()
