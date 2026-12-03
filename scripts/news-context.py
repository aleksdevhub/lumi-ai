"""Publish bounded metadata excerpts from an allowlist of public Russian RSS feeds."""
from concurrent.futures import ThreadPoolExecutor
from html import unescape
import argparse
import datetime as dt
import email.utils
import json
from pathlib import Path
import re
import urllib.request
from urllib.parse import urlsplit, urlunsplit
import xml.etree.ElementTree as ET

AGENT = "LumiAssistant/1.0 (+https://github.com/aleksdevhub/lumi-ai)"
SOURCES = {
    "lenta.ru": ("https://lenta.ru/rss/news", re.compile(r"/news/\d{4}/\d{2}/\d{2}/[a-z0-9-]+/?")),
    "www.rbc.ru": ("https://rssexport.rbc.ru/rbcnews/news/30/full.rss", re.compile(r"/(?:[a-z_]+/\d{2}/\d{2}/\d{4}|rbcfreenews)/[a-f0-9]+/?")),
    "www.bbc.com": ("https://feeds.bbci.co.uk/russian/rss.xml", re.compile(r"/russian/(?:articles/[a-z0-9]+|(?:news|features)-\d+)/?")),
    "habr.com": ("https://habr.com/ru/rss/news/?fl=ru", re.compile(r"/ru/(?:news|articles)/\d+/?")),
}
FEED_LIMIT = 36
MAX_ITEMS = 240


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def article_url(url, host):
    """Return a known HTTPS article address without tracking or arbitrary parameters."""
    try:
        address = urlsplit(url)
        if (len(url) > 400 or address.scheme != "https" or address.netloc != host or
                not SOURCES[host][1].fullmatch(address.path)):
            return ""
        path = address.path
        if host in {"lenta.ru", "habr.com"}:
            path = path.rstrip("/") + "/"
        else:
            path = path.rstrip("/")
        return urlunsplit(("https", host, path, "", ""))
    except (ValueError, TypeError, KeyError, AttributeError):
        return ""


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
            text = short_text(text)
            if len(text) >= 60:
                return text
        except (ValueError, TypeError, AttributeError):
            continue
    return ""


def short_text(value, char_limit=235, word_limit=22):
    value = unescape(value)
    value = " ".join(re.sub(r"<[^>]*>", "", value).split())
    words = value.split()
    short = " ".join(words[:word_limit])
    clipped = len(words) > word_limit or len(short) > char_limit
    if len(short) > char_limit:
        short = short[:char_limit - 1].rsplit(" ", 1)[0]
    return (short[:char_limit - 1].rstrip(",;:") + "…") if clipped else short


def extract(row):
    # Some Lenta feed items lack descriptions. Only these entries need a
    # publisher page request for the public JSON-LD description.
    if row["snippet"] and len(row["snippet"]) >= 60:
        return row
    if not row["url"].startswith("https://lenta.ru/"):
        return dict(row, snippet="")
    try:
        text = excerpt(fetch(row["url"], 180_000, "text/html"), row["url"])
        if text:
            return dict(row, snippet=text)
    except OSError:
        pass
    return dict(row, snippet="")


def recent(date, now):
    if date.tzinfo is None:
        return False
    return -3600 <= (now - date).total_seconds() < 7 * 86400


def feed_rows(host, now, only=()):
    feed = ET.fromstring(fetch(SOURCES[host][0], 1_500_000, "*/*"))
    if feed.tag.lower() != "rss":
        raise ValueError("Invalid RSS")
    rows = []
    for item in feed.findall(".//item"):
        url = article_url(item.findtext("link", ""), host)
        if not url or only and url not in only:
            continue
        try:
            date = email.utils.parsedate_to_datetime(item.findtext("pubDate", ""))
        except (ValueError, TypeError, OverflowError):
            continue
        title = short_text(item.findtext("title", ""), 200, 30)
        if title and recent(date, now):
            rows.append({"url": url, "title": title, "date": date.isoformat(),
                         "snippet": short_text(item.findtext("description", ""))})
        if len(rows) >= FEED_LIMIT:
            break
    return rows


def safe_feed_rows(host, now, only):
    try:
        return feed_rows(host, now, only)
    except (OSError, ValueError, ET.ParseError):
        print(f"Publisher feed temporarily unavailable: {host}")
        return []


def refreshed_rows(previous, fresh, now):
    by_url = {}
    for row in previous:
        try:
            host = urlsplit(row["url"]).netloc
            url = article_url(row["url"], host)
            date = dt.datetime.fromisoformat(row["date"])
            title = short_text(row["title"], 200, 30)
            snippet = short_text(row.get("snippet", ""))
        except (AttributeError, TypeError, ValueError, KeyError):
            continue
        if url and title and recent(date, now):
            by_url[url] = {"url": url, "date": date.isoformat(), "title": title, "snippet": snippet}
    for row in fresh:
        prior = by_url.get(row["url"])
        if prior and not row["snippet"] and prior["snippet"]:
            row = dict(row, snippet=prior["snippet"])
        by_url[row["url"]] = row
    groups = {host: 0 for host in SOURCES}
    picked = []
    for row in sorted(by_url.values(), key=lambda row: dt.datetime.fromisoformat(row["date"]), reverse=True):
        host = urlsplit(row["url"]).netloc
        if groups[host] >= MAX_ITEMS // len(SOURCES):
            continue
        groups[host] += 1
        picked.append(row)
    return picked


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument("--article", action="append", default=[])
    args = parser.parse_args()
    now = dt.datetime.now(dt.timezone.utc)
    with ThreadPoolExecutor(max_workers=7) as executor:
        found = list(executor.map(lambda source: safe_feed_rows(source, now, args.article), SOURCES))
        fresh = list(executor.map(extract, (row for group in found for row in group)))
    if not fresh:
        raise SystemExit("No usable publisher rows; keeping the previous snapshot.")
    old = json.loads(args.out.read_text()) if args.out.exists() else []
    rows = refreshed_rows(old if isinstance(old, list) else [], fresh, now)
    args.out.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n")
    print(f"Collected {len(fresh)} current publisher rows, kept {len(rows)} in the snapshot.")


if __name__ == "__main__":
    main()
