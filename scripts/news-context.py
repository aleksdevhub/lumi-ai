"""Publish bounded excerpts of listed, public Lenta.ru news as a reader fallback."""
from concurrent.futures import ThreadPoolExecutor
from html import unescape
import argparse
import datetime as dt
import email.utils
import json
from pathlib import Path
import re
import urllib.request
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

HOST = "lenta.ru"
AGENT = "LumiAssistant/1.0 (+https://github.com/aleksdevhub/lumi-ai)"
NEWS_PATH = re.compile(r"^/news/\d{4}/\d{2}/\d{2}/[a-z0-9-]+/$")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def valid_url(url):
    address = urlsplit(url)
    return (address.scheme == "https" and address.netloc == HOST and
            not address.query and not address.fragment and NEWS_PATH.fullmatch(address.path))


def fetch(url, limit, content_type):
    request = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": content_type})
    with urllib.request.build_opener(NoRedirect).open(request, timeout=7) as response:
        return response.read(limit)


def excerpt(body, url):
    for match in re.finditer(rb'<script\b[^>]*type\s*=\s*["\']application/ld\+json["\'][^>]*>(.*?)</script>', body, re.I | re.S):
        try:
            item = json.loads(match[1])
            if not isinstance(item, dict) or item.get("@type") != "NewsArticle":
                continue
            if (item.get("url") or "").split("#", 1)[0] != url:
                continue
            text = item.get("description")
            if not isinstance(text, str):
                continue
            text = " ".join(unescape(re.sub(r"<[^>]*>", "", text)).split())
            if len(text) >= 60:
                short, limit = text[:235], 235
                if len(text) > limit:
                    cut = max(short.rfind(mark) for mark in ("! ", "? ", ". "))
                    if cut >= 90:
                        short = short[:cut+1]
                    else:
                        short = short.rsplit(" ", 1)[0] + "…"
                words = short.split()
                return " ".join(words[:22]).rstrip(",;:") + "…" if len(words) > 22 else short
        except (ValueError, TypeError, AttributeError):
            continue
    return ""


def extract(row):
    try:
        text = excerpt(fetch(row["url"], 180_000, "text/html"), row["url"])
        if text:
            return dict(row, snippet=text)
    except OSError:
        pass
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument("--article", action="append", default=[])
    args = parser.parse_args()
    now = dt.datetime.now(dt.timezone.utc)
    feed = ET.fromstring(fetch("https://lenta.ru/rss/news", 1_500_000, "*/*"))
    rows = []
    for item in feed.findall(".//item"):
        url = item.findtext("link", "")
        if not valid_url(url) or args.article and url not in args.article:
            continue
        try:
            date = email.utils.parsedate_to_datetime(item.findtext("pubDate", ""))
        except (ValueError, TypeError):
            continue
        title = " ".join(item.findtext("title", "").split())[:200]
        if title and -3600 <= (now - date).total_seconds() <= 7 * 86400:
            rows.append({"url": url, "title": title, "date": date.isoformat()})
        if len(rows) >= 36:
            break

    with ThreadPoolExecutor(max_workers=7) as executor:
        fresh = [x for x in executor.map(extract, rows) if x]
    if not fresh:
        raise SystemExit("No usable publisher excerpts; keeping the previous snapshot.")
    old = json.loads(args.out.read_text()) if args.out.exists() else []
    by_url = {x["url"]: x for x in old if valid_url(x["url"]) and (now - dt.datetime.fromisoformat(x["date"])).total_seconds() < 7 * 86400}
    by_url.update((row["url"], row) for row in fresh)
    args.out.write_text(json.dumps(sorted(by_url.values(), key=lambda row: row["date"], reverse=True)[:240], ensure_ascii=False, indent=2) + "\n")
    print(f"Collected {len(fresh)} short public excerpts.")


if __name__ == "__main__":
    main()
