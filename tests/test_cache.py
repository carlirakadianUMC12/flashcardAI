def test_file_statis_wajib_divalidasi_ulang(anon_client):
    for path in ("/", "/style.css", "/app.js", "/fx3d.js", "/index.js"):
        r = anon_client.get(path)
        assert r.status_code == 200
        assert r.headers["cache-control"] == "no-cache", path


def test_respons_api_juga_tidak_di_cache(anon_client):
    r = anon_client.get("/api/ai-status")
    assert r.headers["cache-control"] == "no-cache"


def test_file_statis_mendukung_revalidasi_dengan_etag(anon_client):
    first = anon_client.get("/style.css")
    etag = first.headers.get("etag")
    assert etag
    again = anon_client.get("/style.css", headers={"If-None-Match": etag})
    assert again.status_code == 304
