from flask import Flask, jsonify
import datetime
import requests

app = Flask(__name__)

SOFASCORE_URL = "https://www.sofascore.com/api/v1/sport/football/scheduled-events/{date}"

@app.get("/")
def home():
    return jsonify({
        "status": "ok",
        "service": "Auction Verse Render SofaScore connectivity test",
        "test_endpoint": "/test-sofascore"
    })

@app.get("/test-sofascore")
def test_sofascore():
    today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    url = SOFASCORE_URL.format(date=today)
    headers = {
        "Accept": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
        "Referer": "https://www.sofascore.com/",
    }
    try:
        response = requests.get(url, headers=headers, timeout=20)
        body_preview = response.text[:500]
        return jsonify({
            "date": today,
            "url": url,
            "http_status": response.status_code,
            "success": response.status_code == 200,
            "body_preview": body_preview,
        }), 200
    except Exception as exc:
        return jsonify({
            "date": today,
            "url": url,
            "success": False,
            "error": str(exc),
        }), 200

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=10000)
