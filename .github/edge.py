"""Build the extension and submit updates through Edge Add-ons API v1.1."""
import http.client
import json
import os
import re
import subprocess
import sys
import time
import uuid
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

PACKAGE = Path("edge.zip")
HOST = "api.addons.microsoftedge.microsoft.com"


def version(value):
    if not re.fullmatch(r"(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){0,3}", value):
        raise ValueError("Invalid manifest version")
    parts = tuple(map(int, value.split(".")))
    if max(parts) > 65535 or not any(parts):
        raise ValueError("Version out of range")
    return parts + (0,) * (4 - len(parts))


def build():
    before = os.getenv("BEFORE")
    manifest = json.loads(Path("manifest.json").read_bytes())
    current = version(manifest["version"])
    changed = True
    if before:
        if not re.fullmatch("[0-9a-f]{40}", before):
            raise ValueError("Invalid base commit")
        old = subprocess.check_output(["git", "show", before + ":manifest.json"])
        previous = version(json.loads(old)["version"])
        if current < previous:
            raise ValueError("Version decreased")
        changed = current > previous
    subprocess.run(["git", "archive", "-o", str(PACKAGE), "HEAD", "manifest.json",
                    "src", "assets"], check=True)
    with zipfile.ZipFile(PACKAGE) as z:
        if z.testzip() or json.loads(z.read("manifest.json")) != manifest:
            raise ValueError("Invalid archive or uncommitted manifest")
        paths = [manifest["background"]["service_worker"], manifest["action"]["default_popup"],
                 *manifest["icons"].values(), *manifest["action"]["default_icon"].values()]
        for entry in manifest["content_scripts"]:
            paths.extend(entry["js"])
        for entry in manifest["web_accessible_resources"]:
            paths.extend(entry["resources"])
        for path in paths:
            z.getinfo(path)
    print("Validated", manifest["version"], "eligible for submission:", changed)
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
            print("new_version=" + str(changed).lower(), file=output)


def request(path, data=None, mime=None):
    conn = http.client.HTTPSConnection(HOST, timeout=45)
    headers = {"Authorization": "ApiKey " + os.environ["EDGE_API_KEY"],
               "X-ClientID": os.environ["EDGE_CLIENT_ID"]}
    if mime:
        headers["Content-Type"] = mime
    try:
        conn.request("GET" if data is None else "POST", path, data, headers)
        response = conn.getresponse()
        body = response.read()
        if response.status != (200 if data is None else 202):
            raise RuntimeError(f"Edge HTTP {response.status}. Check credentials and Partner Center draft.")
        if data is None:
            return json.loads(body)
        location = response.getheader("Location") or ""
        op = urlsplit(location).path.rstrip("/").split("/")[-1]
        if not re.fullmatch("[a-zA-Z0-9_-]+", op):
            raise ValueError("Missing or invalid operation ID")
        return op
    finally:
        conn.close()


def submit(path, data, mime):
    operation = request(path, data, mime)
    for _ in range(50):
        time.sleep(10)
        result = request(path + "/operations/" + operation)
        status = result["status"]
        if status == "Succeeded":
            return
        if status != "InProgress":
            raise RuntimeError(f"Edge {status}: {result.get('errorCode')} {result.get('message')}")
    raise TimeoutError("Check Partner Center before retrying. Operation: " + operation)


def publish():
    for key in ("EDGE_PRODUCT_ID", "EDGE_CLIENT_ID", "EDGE_API_KEY"):
        if not os.getenv(key):
            raise ValueError("Missing secret: " + key)
    product = uuid.UUID(os.environ["EDGE_PRODUCT_ID"])
    base = f"/v1/products/{product}/submissions"
    print("Uploading package", flush=True)
    submit(base + "/draft/package", PACKAGE.read_bytes(), "application/zip")
    print("Package accepted. Submitting draft for review.", flush=True)
    notes = {"notes": "Open a public Bilibili video and expand the floating panel to test link detection."}
    submit(base, json.dumps(notes).encode(), "application/json")
    print("Submission created. Check certification separately in Partner Center.")


if __name__ == "__main__":
    {"build": build, "publish": publish}[sys.argv[1]]()
