#!/usr/bin/env python3
"""Read-only FUTBIN FC27 mapping/PS price smoke test for EA resource ID 67349697."""
import json
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urlencode
from urllib.request import Request, urlopen

EA_RESOURCE_ID = 67349697
BASE = "https://www.futbin.com"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; FC27TradingRadar/1.0)",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.futbin.com/",
}


def get(url: str) -> str:
    request = Request(url, headers=HEADERS)
    with urlopen(request, timeout=25) as response:
        return response.read().decode("utf-8", errors="replace")


def resource_id(item: dict) -> int:
    try:
        image_url = item["playerImage"]["fixed"]["url"]["image1x"]
    except (KeyError, TypeError):
        return 0
    match = re.search(r"/players/(\d+)\.png", image_url)
    return int(match.group(1)) if match else 0


class PriceParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ps_depth = 0
        self.price_depth = 0
        self.price_text = ""

    def handle_starttag(self, tag, attrs):
        classes = dict(attrs).get("class", "").split()
        if self.ps_depth:
            self.ps_depth += 1
        elif tag in ("div", "section") and "price-box" in classes and "platform-ps-only" in classes:
            self.ps_depth = 1
        if self.ps_depth and any(c.startswith("lowest-price") for c in classes):
            self.price_depth = 1
        elif self.price_depth:
            self.price_depth += 1

    def handle_endtag(self, tag):
        if self.price_depth:
            self.price_depth -= 1
        if self.ps_depth:
            self.ps_depth -= 1

    def handle_data(self, data):
        if self.price_depth:
            self.price_text += data


def main():
    query = urlencode({
        "targetPage": "PLAYER_PAGE",
        "query": str(EA_RESOURCE_ID),
        "year": "27",
        "evolutions": "false",
    })
    hits = json.loads(get(f"{BASE}/players/search?{query}"))
    matches = [hit for hit in hits if resource_id(hit) == EA_RESOURCE_ID]
    if len(matches) != 1:
        print(f"FAIL: expected one exact EA resource match for {EA_RESOURCE_ID}; got {len(matches)}")
        print("Search result count:", len(hits))
        sys.exit(1)

    hit = matches[0]
    futbin_id = int(hit.get("id", 0))
    name = str(hit.get("name", ""))
    rating = hit.get("ratingSquare", {}).get("rating", "?")
    print(f"EXACT MATCH: EA ID={EA_RESOURCE_ID} | FUTBIN ID={futbin_id} | {name} | rating={rating}")

    html = get(f"{BASE}/27/player/{futbin_id}/player")
    parser = PriceParser()
    parser.feed(html)
    price_match = re.search(r"[\d,]+", parser.price_text)
    if not price_match:
        plain = re.sub(r"<[^>]+>", " ", html)
        fallback = re.search(r"current price on FUT is ([\d,]+) on PlayStation", plain, flags=re.IGNORECASE)
        if not fallback:
            print("MAPPING OK, PRICE UNAVAILABLE: no PS lowest-price value found in page HTML.")
            sys.exit(2)
        price_text = fallback.group(1)
    else:
        price_text = price_match.group(0)

    price = int(price_text.replace(",", ""))
    print(f"PS/XBOX CURRENT PRICE: {price:,} coins")
    print("RESULT: exact card mapping and current PS price extraction passed.")
    print("NOTE: this test does not retrieve historical graph points or live EA listings.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"FUTBIN TEST ERROR: {type(exc).__name__}: {exc}")
        sys.exit(1)
