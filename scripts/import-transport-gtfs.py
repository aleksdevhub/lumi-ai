#!/usr/bin/env python3
"""Stage a bounded, reviewed GTFS Schedule region. No download or publishing here."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from io import TextIOWrapper
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from zipfile import ZipFile
from zoneinfo import ZoneInfo

DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
FILES = {"agency.txt", "calendar.txt", "calendar_dates.txt", "routes.txt", "trips.txt",
         "stops.txt", "stop_times.txt", "frequencies.txt"}
SIZE_LIMIT = 800_000_000


def short(value, length=180):
    return " ".join((value or "").split())[:length]


def key(value):
    return sha256(value.encode()).hexdigest()[:20]


def valid_url(value):
    try:
        p = urlsplit(value)
        return p.scheme == "https" and p.netloc == p.hostname and "." in p.hostname and len(value) <= 700
    except (ValueError,TypeError):
        return False


def rows(z, filename):
    if filename not in z.namelist():
        return
    with z.open(filename) as data, TextIOWrapper(data, encoding="utf-8-sig", newline="") as text:
        yield from csv.DictReader(text)


def days(z, wanted):
    wanted = {d.strftime("%Y%m%d"): d for d in wanted}
    services = defaultdict(set)
    for row in rows(z, "calendar.txt"):
        for compact, day in wanted.items():
            if row["start_date"] <= compact <= row["end_date"] and row[DAYS[day.weekday()]] == "1":
                services[row["service_id"]].add(day)
    for row in rows(z, "calendar_dates.txt"):
        if (day := wanted.get(row["date"])):
            service = services[row["service_id"]]
            if row["exception_type"] == "1":
                service.add(day)
            elif row["exception_type"] == "2":
                service.discard(day)
    return services


def seconds(value):
    if not value or not re.fullmatch(r"[0-5]?\d:[0-5]\d:[0-5]\d", value):
        return None
    h, m, s = map(int,value.split(":"))
    return h * 3600 + m * 60 + s if h < 48 else None


def write_json(path, data, limit):
    encoded = json.dumps(data, ensure_ascii=False, separators=(",",":")).encode()
    if len(encoded) > limit:
        raise ValueError(f"{path.name} exceeds {limit} bytes; use a smaller approved bundle or shard the source")
    path.write_bytes(encoded)


def compile_bundle(z, metadata, enabled_day, staging):
    entries = [e for e in z.infolist() if e.filename in FILES]
    names = {e.filename for e in entries}
    if (len(entries) != len(names) or sum(e.file_size for e in entries) > SIZE_LIMIT or
        not {"agency.txt","routes.txt","trips.txt","stops.txt","stop_times.txt"}.issubset(names) or
        not ({"calendar.txt","calendar_dates.txt"} & names)):
        raise ValueError("Invalid archive or exceeded size limit")
    zones = {r.get("agency_timezone") for r in rows(z,"agency.txt")}
    if zones != {metadata["timezone"]}:
        raise ValueError("Agency timezone mismatch; provide a single-region feed")
    end = enabled_day + timedelta(days=3)
    services = days(z, [enabled_day + timedelta(days=d) for d in range(-1,4)])
    routes = {
        row["route_id"]: {"id": metadata["id"] + ":" + key(row["route_id"]),
                          "number": short(row["route_short_name"],24), "name":short(row.get("route_long_name"))}
        for row in rows(z,"routes.txt")
        if row.get("route_type") in {"3", "700", "701", "702", "704", "705", "707", "708", "709", "710", "711", "712", "713", "714", "715", "716"} and short(row.get("route_short_name"))
    }
    if len(routes) > 2000:
        raise ValueError("Archive exceeds the city-region route limit")
    # Approximate frequency windows are not exact departure times. Do not
    # export placeholder trips from frequencies.txt, even if exact_times=1,
    # until that part of GTFS is expanded and independently tested.
    frequency = {r["trip_id"] for r in rows(z,"frequencies.txt")}
    trips = {r["trip_id"]:r for r in rows(z,"trips.txt")
             if r["route_id"] in routes and services[r["service_id"]] and r["trip_id"] not in frequency}
    names = {r["stop_id"]:short(r.get("stop_name")) for r in rows(z,"stops.txt")}
    if len(trips) > 400000 or len(names) > 100000:
        raise ValueError("Archive exceeds the city-region trip/stop limit")
    # Stops can be out of file order, so find each trip's terminal by sequence.
    terminals = {}
    for r in rows(z,"stop_times.txt"):
        trip_id = r["trip_id"]
        if trip_id not in trips:
            continue
        sequence = int(r["stop_sequence"])
        if trip_id not in terminals or terminals[trip_id][0] < sequence:
            terminals[trip_id] = (sequence,r["stop_id"])
    grouped = defaultdict(lambda: defaultdict(lambda: defaultdict(set)))
    direction_names = {}
    day_counts = Counter()
    for r in rows(z,"stop_times.txt"):
        trip_id, stop = r["trip_id"], r["stop_id"]
        trip = trips.get(trip_id)
        if not trip or r.get("pickup_type") not in {"0","",None} or not names.get(stop):
            continue
        n = seconds(r.get("departure_time"))
        if n is None:
            continue
        route = trip["route_id"]
        terminal = terminals[trip_id][1]
        if stop == terminal and int(r["stop_sequence"]) == terminals[trip_id][0]:
            continue  # terminal arrival, not a boarding departure
        headsign = short(r.get("stop_headsign")) or short(trip.get("trip_headsign")) or names.get(terminal)
        if not headsign:
            continue
        direction = key((trip.get("direction_id") or "")+"\0"+headsign)
        direction_names[direction] = headsign
        offset, clock = divmod(n,86400)
        hh, mm, ss = clock//3600, clock//60%60, clock%60
        for service_date in services[trip["service_id"]]:
            day = service_date + timedelta(days=offset)
            if enabled_day <= day <= end:
                grouped[route][stop][direction].add(f"{day.isoformat()}T{hh:02}:{mm:02}:{ss:02}")
                day_counts[day] += 1
    # Don't publish historical-only data or an apparent gap immediately after
    # the current date. Refuse rather than filling gaps with invented trips.
    thru = enabled_day
    if day_counts[enabled_day] == 0:
        raise ValueError("No current dated bus departures in the source")
    while thru < end and day_counts[thru + timedelta(days=1)] > 0:
        thru += timedelta(days=1)
    if thru == enabled_day:
        raise ValueError("No next-day schedule; feed may be expiring")
    limit_day = thru.isoformat()
    listed = []
    for route_id, stops in grouped.items():
        route = routes[route_id]
        result = []
        if len(stops) > 400:
            raise ValueError("Route exceeds the supported stop limit")
        for stop_id, variants in stops.items():
            directions = []
            for direction, times in variants.items():
                usable = sorted(t for t in times if t[:10] <= limit_day)
                if usable:
                    directions.append({"id":direction,"name":direction_names[direction],"times":usable})
            if directions:
                result.append({"id":key(stop_id),"name":names[stop_id],"directions":directions})
        if result:
            write_json(staging/(key(route_id)+".json"), {"route":route,"stops":result}, 2097152)
            listed.append(route)
    write_json(staging/"routes.json", sorted(listed,key=lambda r:r["number"]), 524288)
    return dict(metadata, **{"from":enabled_day.isoformat(),"through":limit_day}),len(listed)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("out",type=Path)
    parser.add_argument("--region",required=True)
    parser.add_argument("--name",required=True)
    parser.add_argument("--timezone",required=True)
    parser.add_argument("--source-url",required=True)
    parser.add_argument("--license-url",required=True)
    parser.add_argument("--source-updated",required=True,help="Publisher release timestamp with timezone, ISO-8601")
    parser.add_argument("--reviewed",action="store_true",help="You have verified source, freshness and redistribution rights")
    args = parser.parse_args()
    zone = ZoneInfo(args.timezone)
    now = datetime.now(timezone.utc)
    updated = datetime.fromisoformat(args.source_updated)
    age = (now - updated).total_seconds() if updated.tzinfo else -1e20
    if (not args.reviewed or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,47}",args.region)
        or not 1<=len(args.name)<=180 or not valid_url(args.source_url) or not valid_url(args.license_url)
        or not -3600<=age<14*86400 or args.archive.stat().st_size>100_000_000):
        raise SystemExit("Require current publisher release, verified redistribution license and valid region")
    metadata = {"id":args.region,"name":args.name,"timezone":args.timezone,"sourceUrl":args.source_url,
                "licenseUrl":args.license_url,"sourceUpdated":updated.isoformat()}
    args.out.mkdir(parents=True,exist_ok=True)
    region = args.out / args.region
    if region.exists():
        raise SystemExit("Region directory already exists. Use a fresh staging directory, then review and replace atomically.")
    manifest_path = args.out / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {"version":1,"regions":[]}
    if manifest["version"] != 1 or len(manifest["regions"])>=100 or args.region in {r["id"] for r in manifest["regions"]}:
        raise SystemExit("Unknown or full manifest, or region already listed")
    with TemporaryDirectory(dir=args.out) as temp, ZipFile(args.archive) as z:
        staging = Path(temp)/"region"
        staging.mkdir()
        entry,count = compile_bundle(z,metadata,now.astimezone(zone).date(),staging)
        manifest["regions"].append(entry)
        local_manifest = Path(temp)/"manifest.json"
        write_json(local_manifest,manifest,65536)
        staging.rename(region)
        local_manifest.replace(manifest_path)
    print(f"Staged {count} routes for {args.region} through {entry['through']}; no publication.")


if __name__ == "__main__":
    main()
