from fastapi.testclient import TestClient
from app import app, is_youtube_url, format_duration, sanitize_filename, MAX_PLAYLIST_ITEMS

client = TestClient(app)


def test_url_and_format_helpers():
    assert is_youtube_url("https://youtube.com/playlist?list=RDg19gP0Waxc8&playnext=1")
    assert is_youtube_url("https://youtu.be/g19gP0Waxc8")
    assert is_youtube_url("https://music.youtube.com/watch?v=g19gP0Waxc8")
    assert not is_youtube_url("https://example.com/?youtube.com")
    assert not is_youtube_url("file:///etc/passwd")
    assert format_duration(274) == "4:34"
    assert format_duration(3725) == "1:02:05"
    assert sanitize_filename('A/B:C*D#E') == "A - B - C - D - E"


def test_playlist_download_validation():
    r_empty = client.post("/api/download", json={
        "url": "https://youtube.com/playlist?list=RDg19gP0Waxc8",
        "type": "audio", "quality": "128k", "format": "mp3", "items": []
    })
    assert r_empty.status_code == 400

    too_many = [f"https://www.youtube.com/watch?v=id{i}" for i in range(MAX_PLAYLIST_ITEMS + 1)]
    r_limit = client.post("/api/download", json={
        "url": "https://youtube.com/playlist?list=RDg19gP0Waxc8",
        "type": "audio", "quality": "128k", "format": "mp3", "items": too_many
    })
    assert r_limit.status_code == 400

    r_bad_item = client.post("/api/download", json={
        "url": "https://youtube.com/playlist?list=RDg19gP0Waxc8",
        "type": "audio", "quality": "128k", "format": "mp3",
        "items": ["https://evil.example/video"]
    })
    assert r_bad_item.status_code == 400
