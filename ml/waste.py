"""Bin fill prediction and collection route (#33): when will each bin be full, which are due, and in what order to
collect them. Kept small and explainable (decisions/33-waste-routes.md).

1. Fill rate: a straight line through the readings of the current fill. A fill ends when a truck empties the bin
   (a drop of 20 points or more), and also at a gap of more than 30 minutes or a jump up of more than 5 points in
   one reading: a sensor that was off or restarted, whose readings can't be joined into one line.
2. Due: already at 90 % ("collect now" on the dashboard), or predicted to reach 90 % within the next 12 hours.
3. Route: the shortest round trip from the depot through every neighbourhood with a due bin, trying every order
   (fine up to 7 stops; nearest-next-stop beyond that). Distances are straight lines between approximate
   neighbourhood centres: real roads are longer, and real bins need their own coordinates.

  ml/.venv/bin/python ml/waste.py --png evidence/lab13/33-route.png
"""
import argparse
import math
import os
from datetime import datetime, timedelta, timezone
from itertools import permutations

FULL = 90.0  # % : "collect now" (decisions/23-chart-status-zones.md)
SHIFT_H = 12  # a bin is due if it will be full within one collection shift
EMPTIED_DROP = 20.0  # a fall of this many points between readings means a truck emptied the bin
MAX_GAP = timedelta(minutes=30)  # longer without a reading: the sensor was off, start a new fill
MAX_RISE = 5.0  # a rise of more than this in one reading is a sensor restart, not rubbish
MIN_POINTS = 10  # readings needed since emptying before we trust a rate
DEPOT = "makola"  # where the truck starts and ends: central; replace with AMA's real depot

# Approximate centres of the contract's neighbourhoods (contracts/mqtt-topics.md), read off a map. Not bin positions.
PLACES = {
    "makola": (5.5486, -0.2068),
    "jamestown": (5.5342, -0.2129),
    "nima": (5.5843, -0.1964),
    "asylum-down": (5.5689, -0.2063),
    "east-legon": (5.6353, -0.1544),
}


def breaks(prev, cur):
    """Does the fill end between two readings (emptied, sensor off, or sensor restarted)?"""
    (t0, f0), (t1, f1) = prev, cur
    return f0 - f1 >= EMPTIED_DROP or t1 - t0 > MAX_GAP or f1 - f0 > MAX_RISE


def fills(readings):
    """readings: [(ts, fill)] oldest first -> list of fills, each a list of readings that can share one line."""
    out = [[readings[0]]] if readings else []
    for prev, cur in zip(readings, readings[1:]):
        if breaks(prev, cur):
            out.append([])
        out[-1].append(cur)
    return out


def since_emptied(readings):
    """The readings of the current fill."""
    return fills(readings)[-1] if readings else []


def fill_rate(readings):
    """Least-squares line through [(ts, fill)] -> (rate in %/h, fitted fill at the last reading), or None if too few."""
    if len(readings) < MIN_POINTS:
        return None
    t0 = readings[0][0]
    xs = [(t - t0).total_seconds() / 3600 for t, _ in readings]
    ys = [f for _, f in readings]
    n, mx, my = len(xs), sum(xs) / len(xs), sum(ys) / len(ys)
    sxx = sum((x - mx) ** 2 for x in xs)
    if sxx == 0:
        return None
    rate = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
    return rate, my + rate * (xs[-1] - mx)


def hours_to_full(fill_now, rate):
    """Hours until the bin reaches FULL at this rate; 0 if already there, None if it isn't filling."""
    if fill_now >= FULL:
        return 0.0
    if rate <= 0.05:
        return None
    return (FULL - fill_now) / rate


def is_due(eta_h, shift_h=SHIFT_H):
    return eta_h is not None and eta_h <= shift_h


SILENT_AFTER = timedelta(minutes=30)  # no reading for this long: the bin is flagged silent


def assess(readings, now, shift_h=SHIFT_H):
    """One bin's state at `now` (not at its last reading, which may be hours old).

    The rate comes from the current fill; if it has too few readings yet, from the previous fill, so a bin at 89 %
    that was just reset by a sensor restart still counts. Time to full is counted from now: a silent bin keeps
    filling while we can't see it.
    -> dict(fill, rate, rate_from, silent_h, eta_h, due)
    """
    all_fills = fills(readings)
    current = all_fills[-1]
    last_ts, last_fill = current[-1]
    fit, rate_from = fill_rate(current), "current fill"
    if fit is None:
        previous = next((f for f in reversed(all_fills[:-1]) if fill_rate(f)), None)
        fit, rate_from = (fill_rate(previous), "previous fill") if previous else (None, None)
    silent_h = max(0.0, (now - last_ts).total_seconds() / 3600)
    if fit is None:
        eta = 0.0 if last_fill >= FULL else None
        return {"fill": last_fill, "rate": None, "rate_from": None, "silent_h": silent_h, "eta_h": eta,
                "due": eta == 0.0}
    rate = fit[0]
    eta_from_last = hours_to_full(last_fill, rate)
    eta = None if eta_from_last is None else max(0.0, eta_from_last - silent_h)
    return {"fill": last_fill, "rate": rate, "rate_from": rate_from, "silent_h": silent_h, "eta_h": eta,
            "due": is_due(eta, shift_h)}


def km(a, b):
    """Straight-line (great-circle) distance between two (lat, lon) points."""
    (la1, lo1), (la2, lo2) = map(lambda p: (math.radians(p[0]), math.radians(p[1])), (a, b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def tour_km(stops, places=PLACES, depot=DEPOT):
    path = [depot, *stops, depot]
    return sum(km(places[a], places[b]) for a, b in zip(path, path[1:]))


def best_route(stops, places=PLACES, depot=DEPOT):
    """Shortest round trip from the depot through every stop: every order up to 7 stops, nearest-next beyond.
    A neighbourhood with no known position is left out with a warning, so one new place can't stop the plan."""
    unknown = [s for s in dict.fromkeys(stops) if s not in places]
    for place in unknown:
        print(f"WARNING: no position for neighbourhood '{place}': its bins are left out of the route; add it to PLACES")
    stops = [s for s in dict.fromkeys(stops) if s != depot and s in places]
    if len(stops) <= 7:
        return min(permutations(stops), key=lambda order: tour_km(order, places, depot), default=())
    route, here, left = [], depot, set(stops)
    while left:
        here = min(left, key=lambda s: km(places[here], places[s]))
        route.append(here)
        left.remove(here)
    return tuple(route)


def backtest(readings):
    """Honest check on past fills: once an hour during each fill that went on to reach FULL, predict from the readings
    so far when it would, and compare with when it did. -> errors in hours (predicted minus actual)."""
    errors = []
    for fill in fills(readings):
        reached = next((t for t, f in fill if f >= FULL), None)
        if reached is None:
            continue
        next_check = fill[0][0]
        for j in range(MIN_POINTS, len(fill)):
            t, f = fill[j - 1]
            if f >= FULL:
                break
            if t < next_check:
                continue
            next_check = t + timedelta(hours=1)
            fit = fill_rate(fill[:j])
            eta = hours_to_full(f, fit[0]) if fit else None  # raw last reading, as the live path uses
            if eta is not None:
                errors.append(eta - (reached - t).total_seconds() / 3600)
    return errors


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--hours", type=int, default=168, help="history to read (default 7 days, so the backtest has past fills)")
    ap.add_argument("--shift", type=float, default=SHIFT_H, help=f"plan for this many hours ahead (default {SHIFT_H})")
    ap.add_argument("--png", help="save a route map here")
    a = ap.parse_args()

    import psycopg
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        rows = conn.execute("SELECT device_id, neighbourhood, ts, fill_pct FROM waste "
                            "WHERE ts > now() - %s * interval '1 hour' ORDER BY device_id, ts",
                            (a.hours,)).fetchall()
    if not rows:
        raise SystemExit("No bin readings: start the simulator (ingest/README.md)")
    bins = {}
    for device, place, ts, fill in rows:
        bins.setdefault(device, {"place": place, "readings": []})["readings"].append((ts, float(fill)))
    now = datetime.now(timezone.utc)

    print(f"Bins at {now:%d %b %Y %H:%M} UTC (Accra). Due = at {FULL:.0f} % now, or reaching it within {a.shift:g} h.\n")
    print(f"{'bin':18} {'fill %':>6} {'rate %/h':>8} {'full in':>9}  due  note")
    due_places, all_errors = [], []
    for device, b in sorted(bins.items()):
        all_errors += backtest(b["readings"])  # past fills, whatever the state of the current one
        st = assess(b["readings"], now, a.shift)
        eta = st["eta_h"]
        eta_txt = "full" if eta == 0 else ("never" if eta is None and st["rate"] is not None else
                                           ("?" if eta is None else f"{eta:.1f} h"))
        notes = []
        if st["silent_h"] * 60 > SILENT_AFTER.total_seconds() / 60:
            notes.append(f"SILENT {st['silent_h']:.1f} h (counted as still filling)")
        if st["rate_from"] == "previous fill":
            notes.append("rate from previous fill")
        if st["rate"] is None:
            notes.append("too few readings")
        rate_txt = "-" if st["rate"] is None else f"{st['rate']:.2f}"
        print(f"{device:18} {st['fill']:6.1f} {rate_txt:>8} {eta_txt:>9}  {'YES' if st['due'] else 'no ':3}  {'; '.join(notes)}")
        if st["due"]:
            due_places.append(b["place"])

    if all_errors:
        mae = sum(abs(e) for e in all_errors) / len(all_errors)
        print(f"\nBacktest on past fills: {len(all_errors)} hourly predictions, mean error {mae:.1f} h "
              f"(predicted vs actual time to reach {FULL:.0f} %)")
    else:
        print("\nBacktest: no completed fill in this window yet (a bin must fill and be emptied first)")

    route = best_route(due_places)
    if not route:
        print(f"\nRoute: nothing due in the next {a.shift:g} h" + (" except at the depot: no trip needed" if DEPOT in due_places else ""))
    else:
        path = [DEPOT, *route, DEPOT]
        print(f"\nRoute ({len(route)} stop{'s' if len(route) > 1 else ''}, shortest of every order): "
              + " -> ".join(p.replace("-", " ").title() for p in path))
        for x, y in zip(path, path[1:]):
            print(f"  {x:12} -> {y:12} {km(PLACES[x], PLACES[y]):5.1f} km")
        print(f"  total {tour_km(route):.1f} km straight-line (roads are longer)")
        if DEPOT in due_places:
            print(f"  The depot ({DEPOT}) has due bins too: collected at the start.")
    if a.png:
        save_map(bins, due_places, route, a.png, a.shift)
        print(f"\nMap saved to {a.png}")


def save_map(bins, due_places, route, png, shift_h):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    ink, muted, surface, blue, critical = "#2b2b29", "#6b6b66", "#fcfcfb", "#2a78d6", "#d03b3b"
    fig, ax = plt.subplots(figsize=(6.5, 6.5), facecolor=surface)
    ax.set_facecolor(surface)
    with_bins = {b["place"] for b in bins.values()}
    path = [DEPOT, *route, DEPOT] if route else []
    for x, y in zip(path, path[1:]):
        (la1, lo1), (la2, lo2) = PLACES[x], PLACES[y]
        ax.annotate("", xy=(lo2, la2), xytext=(lo1, la1),
                    arrowprops={"arrowstyle": "-|>", "color": blue, "lw": 2, "shrinkA": 9, "shrinkB": 9})
    for place, (la, lo) in PLACES.items():
        if place not in with_bins and place != DEPOT:
            continue
        due = place in due_places
        ax.scatter(lo, la, s=160 if due else 90, color=critical if due else muted, zorder=3,
                   edgecolor=surface, linewidth=2, marker="s" if place == DEPOT else "o")
        label = place.replace("-", " ").title() + (" (depot)" if place == DEPOT else "") + ("\nbin due" if due else "")
        ax.annotate(label, (lo, la), xytext=(10, 4), textcoords="offset points", fontsize=10,
                    color=critical if due else ink)
    if route:
        title = f"Collection route, next {shift_h:g} h\n" + " → ".join(p.replace("-", " ").title() for p in path)
        sub = f"{tour_km(route):.1f} km round trip, the shortest of every order."
    elif DEPOT in due_places:
        title, sub = f"Next {shift_h:g} h: no trip needed", "The only due bins are at the depot."
    else:
        title, sub = f"Next {shift_h:g} h: no bins due", ""
    fig.suptitle(title, x=0.04, ha="left", fontsize=12, fontweight="bold", color=ink)
    fig.text(0.04, 0.875 if route else 0.915, (sub + " " if sub else "") + "Red = bin due. Approximate neighbourhood centres, straight lines;"
             " real roads are longer.", fontsize=8.5, color=muted, wrap=True)
    ax.set_xticks([]), ax.set_yticks([])
    for s in ax.spines.values():
        s.set_visible(False)
    ax.margins(0.25)
    ax.set_aspect("equal")
    fig.tight_layout(rect=(0, 0, 1, 0.84 if route else 0.9))
    fig.savefig(png, dpi=160, facecolor=surface)


if __name__ == "__main__":
    main()
