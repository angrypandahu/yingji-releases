import hashlib
import json
import re
from io import BytesIO
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import build


def release(tag, *platforms):
    assets = []
    for platform in platforms:
        name = f"Yingji-{tag[1:]}-{build.SUFFIX[platform]}"
        data = name.encode()
        assets.append(dict(name=name, size=len(data), digest="sha256:" + hashlib.sha256(data).hexdigest()))
    return dict(tagName=tag, isDraft=False, isPrerelease=False, assets=assets)


class WebsiteReleaseTest(unittest.TestCase):
    def setUp(self):
        self.site = dict(base_url="https://oss.example", repo="owner/releases",
                         icon="icon", demos=json.loads((build.ROOT / "site.json").read_text())["demos"],
                         downloads={})
        self.missing = set()

        def request(site, name, method="GET"):
            if name in self.missing:
                raise HTTPError(name, 404, "not found", {}, None)
            response = BytesIO(name.encode())
            response.headers = {"Content-Length": str(len(name.encode()))}
            return response

        mock = patch.object(build, "oss_request", side_effect=request)
        mock.start()
        self.addCleanup(mock.stop)
        build.apply_release(self.site, release("v0.1.14", "mac"))

    def page(self):
        return build.render(self.site, (build.ROOT / "template.html").read_text(), check=True)

    def test_late_windows_and_independent_platforms(self):
        exe = "Yingji-0.1.15-Windows-x64.exe"
        pair = release("v0.1.15", "mac", "windows")
        self.missing.add(exe)
        build.apply_release(self.site, pair)
        self.assertIn("Yingji-0.1.15-macOS-arm64.dmg", self.page())
        self.assertNotIn("Windows", self.page())
        self.missing.clear()
        build.apply_release(self.site, release("v0.1.15", "windows"))
        build.apply_release(self.site, release("v0.1.16", "mac"))
        build.apply_release(self.site, release("v0.1.14", "mac", "windows"))
        page = self.page()
        self.assertIn("Yingji-0.1.16-macOS-arm64.dmg", page)
        self.assertIn('href="https://oss.example/' + exe + '"', page)
        self.assertIn('releases/tag/v0.1.15">Windows', page)
        self.missing.add("Yingji-0.1.17-Windows-x64.exe")
        build.apply_release(self.site, release("v0.1.17", "windows"))
        self.assertIn(exe, self.page())
        self.missing.add(exe)
        self.assertNotIn('id="download-windows"', self.page())

    def test_page_contains_scripts_icons_and_versioned_media(self):
        page = self.page()
        self.assertNotRegex(page, r'设计预览|<script[^>]+src=|href="style.css"|assets/icons/|\bmedia/')
        self.assertIn("data:image/svg+xml;base64,", page)
        self.assertIn("Lucide Icons and Contributors", page)
        self.assertIn('name="baidu-site-verification"', page)
        self.assertIn('id="copy-install"', page)
        self.assertEqual(page.count('preload="none"'), 2)
        self.assertEqual(page.count('class="cue"'), 3)
        self.assertIn("fetch('/events'", page)
        self.assertNotRegex(page.lower(), r"<video\b[^>]*\sautoplay\b")
        for name in self.site["demos"].values():
            self.assertIn("https://oss.example/" + name, page)
        for anchor in ("demo", "collections", "compare", "install", "faq"):
            self.assertEqual(page.count('id="' + anchor + '"'), 1)

    def test_missing_media_fails_before_deploy(self):
        self.missing.add(self.site["demos"]["source_video"])
        with self.assertRaises(HTTPError):
            self.page()

    def test_checked_in_output_matches_template(self):
        site = json.loads((build.ROOT / "site.json").read_text())
        page = (build.ROOT / "index.html").read_text()
        expected = build.render(site, (build.ROOT / "template.html").read_text())
        if "windows" in site["downloads"] and 'id="download-windows"' not in page:
            # 构建时 Windows 安装包可能暂时返回 403 或 404。
            del site["downloads"]["windows"]
            expected = build.render(site, (build.ROOT / "template.html").read_text())
        self.assertEqual(hashlib.sha256(page.encode()).digest(), hashlib.sha256(expected.encode()).digest())

    def test_search_metadata_tracks_available_platforms(self):
        build.apply_release(self.site, release("v0.1.15", "mac", "windows"))
        for windows in (True, False):
            if not windows:
                self.missing.add("Yingji-0.1.15-Windows-x64.exe")
            page = self.page()
            self.assertEqual(page.count('<link rel="canonical" href="https://jingshenkeji.cn/">'), 1)
            self.assertIn("<title>影记视频笔记", page)
            self.assertEqual(page.count('<h1>'), 1)
            self.assertNotIn("{{", page)
            scripts = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)
            self.assertEqual(len(scripts), 1)
            app = json.loads(scripts[0])
            self.assertEqual(app["@type"], "SoftwareApplication")
            self.assertEqual(app["url"], "https://jingshenkeji.cn/")
            self.assertEqual("Windows x64" in app["operatingSystem"], windows)
            self.assertEqual('id="download-windows"' in page, windows)
            self.assertIn('id="install"', page)
            self.assertIn('id="copy"', page)

    def test_reject_untrusted_release_or_mismatched_file(self):
        data = release("v0.1.15", "windows")
        for flag in ("isDraft", "isPrerelease"):
            with self.assertRaises(ValueError):
                build.apply_release(self.site, {**data, flag: True})
        data["assets"][0]["digest"] = "sha256:wrong"
        with self.assertRaises(ValueError):
            build.apply_release(self.site, data)
        self.assertNotIn("windows", self.site["downloads"])
