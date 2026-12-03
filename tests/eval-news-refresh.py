"""Builtin unittest fixtures for the public snapshot generator."""
import datetime as dt
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch
from xml.sax.saxutils import escape

spec = importlib.util.spec_from_file_location("news_context", Path(__file__).resolve().parents[1] / "scripts/news-context.py")
refresh = importlib.util.module_from_spec(spec)
spec.loader.exec_module(refresh)
NOW = dt.datetime(2026, 12, 3, 10, tzinfo=dt.timezone.utc)
VALID = "Thu, 03 Dec 2026 10:00:00 GMT"


class NewsRefreshTests(unittest.TestCase):
    def test_reads_supported_public_rss_and_removes_tracking(self):
        for host, url in [
            ("lenta.ru", "https://lenta.ru/news/2026/12/03/example/"),
            ("www.rbc.ru", "https://www.rbc.ru/rbcfreenews/abc123"),
            ("www.bbc.com", "https://www.bbc.com/russian/articles/cxy987"),
            ("habr.com", "https://habr.com/ru/articles/123456/"),
        ]:
            with self.subTest(host=host):
                row = f"<item><title>Тестовая публикация</title><link>{escape(url)}?utm_source=feed</link>"
                row += f"<pubDate>{VALID}</pubDate><description><![CDATA[<p>{'пример ' * 45}</p>]]></description></item>"
                data = ("<rss><channel>" + row + "</channel></rss>").encode()
                with patch.object(refresh, "fetch", return_value=data) as fetch:
                    rows = refresh.feed_rows(host, NOW)
                self.assertEqual(fetch.call_args.args[0], refresh.SOURCES[host][0])
                self.assertEqual([x["url"] for x in rows], [url])
                self.assertLessEqual(len(rows[0]["snippet"].split()), 22)
                self.assertLessEqual(len(rows[0]["snippet"]), 235)
                self.assertNotIn("<p>", rows[0]["snippet"])

    def test_rejects_noncanonical_hosts_and_stale_rows(self):
        self.assertEqual(refresh.article_url("https://habr.com.evil.test/ru/news/123", "habr.com"), "")
        self.assertEqual(refresh.article_url("https://user@habr.com/ru/news/123", "habr.com"), "")
        self.assertEqual(refresh.article_url("https://habr.com/ru/users/123", "habr.com"), "")
        keep = {"title":"Пример", "snippet":"Сохранённый фрагмент", "date":NOW.isoformat(),
                "url":"https://habr.com/ru/articles/123/"}
        old = dict(keep, url="https://habr.com/ru/articles/124/", date=(NOW - dt.timedelta(days=7)).isoformat())
        latest = dict(keep, snippet="")
        self.assertEqual(refresh.refreshed_rows([keep, old], [latest], NOW), [keep])

    def test_one_unavailable_feed_returns_empty_without_losing_other_rows(self):
        with patch.object(refresh, "fetch", side_effect=OSError("test")):
            self.assertEqual(refresh.safe_feed_rows("lenta.ru", NOW, ()), [])


if __name__ == "__main__":
    unittest.main()
