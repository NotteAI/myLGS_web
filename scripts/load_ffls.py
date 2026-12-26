#!/usr/bin/env python3
"""Load ATF's monthly FFL list (types 01 and 07) into the Supabase `ffls` table.

    python3 scripts/load_ffls.py ~/Downloads/1226-ffl-list.csv --dry-run
    python3 scripts/load_ffls.py ~/Downloads/1226-ffl-list.csv

Run it each month with the new file. It upserts every licensee in the file,
geocodes new or changed addresses with the free US Census geocoder, and then
deletes licensees that are no longer listed. If it is interrupted, run it again:
finished geocoding is kept, and nothing is deleted until everything is loaded.

Needs sql/create_ffls.sql applied, and NEXT_PUBLIC_SUPABASE_URL,
SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_SCHEMA in .env.local
(or another file passed with --env-file). Standard library only.
"""

import argparse
import csv
import io
import json
import re
import ssl
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

LICENSE_TYPES = {"01", "07"}
MONTH_CODES = "ABCDEFGHJKLM"  # ATF skips "I"
MAX_REMOVED_SHARE = 0.20
UPSERT_BATCH = 1000
GEOCODE_BATCH = 1000  # the Census limit is 10,000; smaller saves progress more often
GEOCODER_URL = "https://geocoding.geo.census.gov/geocoder/locations/addressbatch"

COLUMNS = [
    "LIC_REGN", "LIC_DIST", "LIC_CNTY", "LIC_TYPE", "LIC_XPRDTE", "LIC_SEQN",
    "LICENSE_NAME", "BUSINESS_NAME",
    "PREMISE_STREET", "PREMISE_CITY", "PREMISE_STATE", "PREMISE_ZIP_CODE",
    "MAIL_STREET", "MAIL_CITY", "MAIL_STATE", "MAIL_ZIP_CODE", "VOICE_PHONE",
]


# --- Reading the ATF file ----------------------------------------------------

def list_month_from_filename(path):
    """'1226-ffl-list.csv' -> 2026-12-01"""
    match = re.match(r"(0[1-9]|1[0-2])(\d{2})-", path.name)
    if not match:
        sys.exit(f"Can't tell the month from '{path.name}'. Pass --list-month YYYY-MM.")
    return date(2000 + int(match[2]), int(match[1]), 1)


def parse_month(value):
    try:
        return date.fromisoformat(f"{value}-01")
    except ValueError:
        raise argparse.ArgumentTypeError("use YYYY-MM") from None


def expiration_month(code, list_month):
    """'7F' -> 2027-06-01. The code has only the last digit of the year, so take
    the year ending in that digit from 3 years before the list to 6 after."""
    first_year = list_month.year - 3
    year = first_year + (int(code[0]) - first_year) % 10
    return date(year, MONTH_CODES.index(code[1]) + 1, 1)


def read_ffls(path, list_month):
    rows = {}
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = set(COLUMNS) - set(reader.fieldnames or [])
        if missing:
            sys.exit(f"The file is missing expected columns: {', '.join(sorted(missing))}")
        for raw in reader:
            r = {c: " ".join((raw[c] or "").split()) for c in COLUMNS}
            if r["LIC_TYPE"] not in LICENSE_TYPES:
                continue
            key = f"{r['LIC_REGN']}-{r['LIC_DIST']}-{r['LIC_SEQN']}"
            if key in rows:
                sys.exit(f"License {key} appears twice (line {reader.line_num}).")
            try:
                expires = expiration_month(r["LIC_XPRDTE"], list_month)
            except (ValueError, IndexError):
                sys.exit(f"Bad expiration '{r['LIC_XPRDTE']}' on line {reader.line_num}.")
            phone = r["VOICE_PHONE"]
            rows[key] = {
                "ffl_key": key,
                "license_number": "-".join(r[c] for c in COLUMNS[:6]),
                "license_type": r["LIC_TYPE"],
                "expiration_month": expires.isoformat(),
                "license_name": r["LICENSE_NAME"],
                "business_name": r["BUSINESS_NAME"] or None,
                "street": r["PREMISE_STREET"],
                "city": r["PREMISE_CITY"],
                "state": r["PREMISE_STATE"],
                "zip": r["PREMISE_ZIP_CODE"],
                "mail_street": r["MAIL_STREET"] or None,
                "mail_city": r["MAIL_CITY"] or None,
                "mail_state": r["MAIL_STATE"] or None,
                "mail_zip": r["MAIL_ZIP_CODE"] or None,
                "phone": phone if re.fullmatch(r"\d{10}", phone) else None,
                "latitude": None,
                "longitude": None,
                "location_precision": None,
                "list_month": list_month.isoformat(),
            }
    if not rows:
        sys.exit("No type 01 or 07 licensees found in the file.")
    return rows


# --- HTTP --------------------------------------------------------------------

def ssl_context():
    """Verify certificates, using the system bundle if Python has none of its own
    (as with python.org installs on macOS)."""
    context = ssl.create_default_context()
    system_bundle = Path("/etc/ssl/cert.pem")
    if not context.cert_store_stats()["x509_ca"] and system_bundle.exists():
        context.load_verify_locations(system_bundle)
    return context


SSL_CONTEXT = ssl_context()


def http(method, url, headers, body=None, timeout=60):
    """Send a request, retrying network errors, 429s and 5xx responses."""
    for attempt in range(4):
        try:
            request = urllib.request.Request(url, data=body, headers=headers, method=method)
            with urllib.request.urlopen(request, timeout=timeout,
                                        context=SSL_CONTEXT) as response:
                return response.read()
        except urllib.error.HTTPError as e:
            error = f"HTTP {e.code}: {e.read().decode(errors='replace')[:500]}"
            retry = e.code == 429 or e.code >= 500
        except OSError as e:  # URLError, timeouts, dropped connections
            error = str(e)
            retry = not isinstance(getattr(e, "reason", e), ssl.SSLCertVerificationError)
        if not retry or attempt == 3:
            sys.exit(f"{method} {url.split('?')[0]} failed. {error}")
        time.sleep(5 * 2 ** attempt)


class FflTable:
    def __init__(self, env):
        self.url = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/") + "/rest/v1/ffls"
        key = env["SUPABASE_SERVICE_ROLE_KEY"]
        schema = env["NEXT_PUBLIC_SUPABASE_SCHEMA"]
        self.headers = {
            "apikey": key,
            "Accept-Profile": schema,
            "Content-Profile": schema,
            "Content-Type": "application/json",
        }
        if key.startswith("eyJ"):  # legacy JWT keys; sb_secret_ keys use apikey only
            self.headers["Authorization"] = f"Bearer {key}"

    def fetch_all(self):
        rows, last_key = {}, ""
        while True:
            query = urllib.parse.urlencode({
                "select": "ffl_key,street,city,state,zip,latitude,longitude,"
                          "location_precision,list_month",
                "ffl_key": f"gt.{last_key}",
                "order": "ffl_key",
                "limit": 1000,
            })
            page = json.loads(http("GET", f"{self.url}?{query}", self.headers))
            if not page:
                return rows
            rows.update((r["ffl_key"], r) for r in page)
            last_key = page[-1]["ffl_key"]

    def upsert(self, rows):
        headers = {**self.headers, "Prefer": "resolution=merge-duplicates,return=minimal"}
        for batch in batches(rows, UPSERT_BATCH):
            http("POST", f"{self.url}?on_conflict=ffl_key", headers, json.dumps(batch).encode())

    def delete_not_in(self, list_month):
        http("DELETE", f"{self.url}?list_month=neq.{list_month.isoformat()}",
             {**self.headers, "Prefer": "return=minimal"})


# --- Locations ---------------------------------------------------------------

def address(row):
    return row["street"], row["city"], row["state"], row["zip"][:5]


def set_location(row, latitude, longitude, precision):
    row.update(latitude=latitude, longitude=longitude, location_precision=precision)


def geocode(rows):
    """Fill in coordinates for the rows the Census geocoder can match."""
    addresses = io.StringIO()
    csv.writer(addresses).writerows([i, *address(r)] for i, r in enumerate(rows))
    boundary = uuid.uuid4().hex
    body = (
        f"--{boundary}\r\n"
        'Content-Disposition: form-data; name="benchmark"\r\n\r\n'
        "Public_AR_Current\r\n"
        f"--{boundary}\r\n"
        'Content-Disposition: form-data; name="addressFile"; filename="addresses.csv"\r\n'
        "Content-Type: text/csv\r\n\r\n"
        f"{addresses.getvalue()}\r\n"
        f"--{boundary}--\r\n"
    ).encode()
    headers = {"Content-Type": f"multipart/form-data; boundary={boundary}"}
    text = http("POST", GEOCODER_URL, headers, body, timeout=600).decode("utf-8", "replace")

    # Result columns: id, input address, Match/No_Match/Tie, match type,
    # matched address, "longitude,latitude", ...
    results = [r for r in csv.reader(io.StringIO(text)) if r]
    if len(results) != len(rows):
        sys.exit(f"Census geocoder answered for {len(results)} of {len(rows)} addresses. "
                 "Run the script again to resume.")
    for r in results:
        if r[2] == "Match":
            longitude, latitude = map(float, r[5].split(","))
            set_location(rows[int(r[0])], latitude, longitude, "address")


def fill_from_zip(rows):
    """Approximate unmatched addresses from geocoded FFLs in the same ZIP."""
    by_zip = defaultdict(list)
    for r in rows:
        if r["location_precision"] == "address":
            by_zip[r["zip"][:5]].append((r["latitude"], r["longitude"]))
    filled = []
    for r in rows:
        points = by_zip.get(r["zip"][:5])
        if r["location_precision"] is None and points:
            latitudes, longitudes = zip(*points)
            set_location(r, statistics.median(latitudes), statistics.median(longitudes), "zip")
            filled.append(r)
    return filled


# --- Main --------------------------------------------------------------------

def batches(items, size):
    for i in range(0, len(items), size):
        yield items[i:i + size]


def read_env(path):
    if not path.exists():
        sys.exit(f"{path} not found.")
    env = {}
    for line in path.read_text().splitlines():
        name, separator, value = line.strip().partition("=")
        if separator and not name.startswith("#"):
            env[name.strip()] = value.strip().strip("\"'")
    for name in ("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY",
                 "NEXT_PUBLIC_SUPABASE_SCHEMA"):
        if not env.get(name):
            sys.exit(f"{name} is not set in {path}.")
    return env


def main():
    parser = argparse.ArgumentParser(description="Load ATF's monthly FFL list into Supabase.")
    parser.add_argument("csv_file", type=Path)
    parser.add_argument("--list-month", type=parse_month, metavar="YYYY-MM",
                        help="default: taken from the MMYY at the start of the filename")
    parser.add_argument("--env-file", type=Path,
                        default=Path(__file__).resolve().parent.parent / ".env.local")
    parser.add_argument("--dry-run", action="store_true",
                        help="check the file only; no network or database access")
    parser.add_argument("--force", action="store_true",
                        help="allow an older list, or one that removes over 20%% of licensees")
    args = parser.parse_args()

    list_month = args.list_month or list_month_from_filename(args.csv_file)
    ffls = read_ffls(args.csv_file, list_month)
    rows = list(ffls.values())
    counts = Counter(r["license_type"] for r in rows)
    print(f"{list_month:%B %Y} list: {len(rows):,} licensees "
          f"({counts['01']:,} type 01, {counts['07']:,} type 07)")
    if args.dry_run:
        print(json.dumps(rows[0], indent=2))
        return

    env = read_env(args.env_file)
    table = FflTable(env)
    print(f"Loading into {env['NEXT_PUBLIC_SUPABASE_SCHEMA']}.ffls")

    existing = table.fetch_all()
    removed = existing.keys() - ffls.keys()
    if existing and not args.force:
        newest = max(r["list_month"] for r in existing.values())
        if newest > list_month.isoformat():
            sys.exit(f"The table already has a newer list ({newest[:7]}). Use --force to override.")
        if len(removed) > MAX_REMOVED_SHARE * len(existing):
            sys.exit(f"This would remove {len(removed):,} of {len(existing):,} licensees. "
                     "Check the file is complete, or use --force.")

    # Reuse known locations; only new, moved or never-located licensees need geocoding.
    located, to_geocode = [], []
    for key, row in ffls.items():
        old = existing.get(key)
        if old and old["location_precision"] and address(old) == address(row):
            set_location(row, old["latitude"], old["longitude"], old["location_precision"])
            located.append(row)
        else:
            to_geocode.append(row)

    table.upsert(located)
    done = 0
    for batch in batches(to_geocode, GEOCODE_BATCH):
        geocode(batch)
        table.upsert(batch)
        done += len(batch)
        print(f"  geocoded {done:,} of {len(to_geocode):,}", flush=True)
    table.upsert(fill_from_zip(rows))
    table.delete_not_in(list_month)

    precision = Counter(r["location_precision"] for r in rows)
    print(f"Done: {len(ffls.keys() - existing.keys()):,} added, {len(removed):,} removed, "
          f"{len(rows):,} total.")
    print(f"Locations: {precision['address']:,} by address, {precision['zip']:,} by ZIP, "
          f"{precision[None]:,} without one.")


if __name__ == "__main__":
    main()
