# 抖音（Douyin）平台适配

## 前置依赖

```bash
pip install playwright curl_cffi
playwright install chromium  # 约 150MB，或复用本机 Chrome (channel='chrome')
```

## 问题

抖音有严格的反爬机制：
- API 请求需要 `a_bogus` 签名参数（由 JS 生成）
- API 请求需要 `msToken`（从浏览器 localStorage 获取）
- 普通 httpx/curl 请求会被拦截返回空响应
- yt-dlp 的 Douyin extractor 依赖 cookies，但 Chrome 的 App Bound Encryption 阻止了第三方工具读取 cookies

## 解决方案

使用 Playwright 启动浏览器，拦截 API 获取视频数据。可复用本机 Chrome（`channel='chrome'`），无需下载 Chromium。

### 获取视频数据

```python
from playwright.sync_api import sync_playwright
import json

def get_douyin_video(video_id: str) -> dict:
    """通过 Playwright 拦截抖音 API 获取视频数据"""
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel='chrome')
        ctx = browser.new_context()
        page = ctx.new_page()

        video_data = {}
        def on_response(response):
            if '/aweme/v1/web/aweme/detail/' in response.url and response.status == 200:
                try:
                    body = response.json()
                    if body.get('aweme_detail'):
                        video_data['detail'] = body['aweme_detail']
                except:
                    pass

        page.on('response', on_response)
        page.goto(f'https://www.douyin.com/video/{video_id}',
                  wait_until='domcontentloaded', timeout=60000)
        page.wait_for_timeout(10000)
        browser.close()
        return video_data.get('detail', {})
```

### 下载视频

拿到 API 返回的 `video.play_addr.url_list[0]` 后，需要带 Referer 头下载：

```python
import curl_cffi.requests as requests

video_url = detail['video']['play_addr']['url_list'][0]
r = requests.get(video_url, impersonate='chrome',
                 headers={'Referer': 'https://www.douyin.com/'})
with open('video.mp4', 'wb') as f:
    f.write(r.content)
```

### 解析短链接

```python
import curl_cffi.requests as requests

def resolve_douyin_short_url(short_url: str) -> str:
    """解析抖音短链接，返回视频 ID"""
    r = requests.get(short_url, impersonate='chrome', allow_redirects=True)
    # 重定向后 URL 包含 /video/{aweme_id}
    import re
    m = re.search(r'/video/(\d+)', r.url)
    return m.group(1) if m else ''
```

## 已知限制

- 首次使用需要 Playwright 能访问抖音（不需要登录，但需要能加载页面）
- 抖音页面加载较慢，`wait_for_timeout` 建议 8-10 秒
- 部分视频可能需要登录才能访问（付费/会员内容）
- 大批量抓取可能触发风控

## 相关项目

- [MediaCrawler](https://github.com/NanmiCoder/MediaCrawler) — 完整的抖音/B站/小红书等平台爬虫，支持登录、评论、批量抓取。如果需要大规模数据采集，建议直接使用该项目。
