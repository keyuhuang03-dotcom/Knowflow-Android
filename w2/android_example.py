"""Exercise the Android Bearer flow on the loopback FIXTURE service only."""
import argparse
from http.client import HTTPConnection
import json
from pathlib import Path
import uuid


def run(port):
    def call(method, path, *, headers=None, body=None, status):
        connection = HTTPConnection("127.0.0.1", port, timeout=5)
        try:
            connection.request(method, path, headers=headers or {}, body=body)
            response = connection.getresponse()
            data = response.read()
            if response.status != status:
                raise RuntimeError(f"{method} {path} returned HTTP {response.status}")
            return json.loads(data) if data else None
        finally:
            connection.close()

    if call("GET", "/healthz", status=200) != dict(mode="FIXTURE", database="memory", worker=False):
        raise RuntimeError("Expected the local W2 fixture service")
    prefix = "/api/v1"
    session = call("POST", prefix + "/auth/token", headers={"Content-Type": "application/json"},
                   body=json.dumps({"username": "user-a", "password": "fixture-only"}), status=200)["data"]
    auth = {"Authorization": "Bearer " + session["accessToken"], "X-Expected-User-Id": session["user"]["id"]}
    try:
        ids = []
        for page in ("page-1.png", "page-2.png"):
            image = (Path(__file__).parent / "fixtures" / page).read_bytes()
            boundary = "w2-" + uuid.uuid4().hex
            body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{page}"\r\n'
                    'Content-Type: image/png\r\n\r\n').encode() + image + f"\r\n--{boundary}--\r\n".encode()
            headers = {**auth, "Idempotency-Key": str(uuid.uuid4()),
                       "Content-Type": "multipart/form-data; boundary=" + boundary}
            attachment = call("POST", prefix + "/attachments", headers=headers, body=body, status=201)["data"]
            if attachment["state"] != "READY" or attachment["byteSize"] != len(image):
                raise RuntimeError("Unexpected fixture attachment")
            ids.append(attachment["attachmentId"])
        headers = {**auth, "Idempotency-Key": str(uuid.uuid4()), "Content-Type": "application/json"}
        batch = call("POST", prefix + "/intake-batches", headers=headers,
                     body=json.dumps({"attachmentIds": ids}), status=202)["data"]
        if batch["executionMode"] != "FIXTURE" or batch["attachmentIds"] != ids:
            raise RuntimeError("Unexpected fixture batch")
        return batch["jobId"]
    finally:
        call("DELETE", prefix + "/auth/session", headers=auth, status=204)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=18765)
    print(run(parser.parse_args().port))
