"""Drift report for the PM2.5 forecast (#32, Lab 13 Part E): daily error from db/drift.sql's drift_daily view,
its 7-day average, and the retrain line, as a table and a chart.

Retrain when the 7-day average error is above the best naive baseline's error in the model's test (the mean of the last
24 h, 9.62 ug/m3 for pm25-hgb-v2; `test_mae_best_naive` in ml/models/pm25-forecast.json) on 3 days in a row: the model
is then no better than the simplest guess. A single spike lifts the average for a day or two; real drift keeps it up.

  ml/.venv/bin/python ml/drift.py --version "pm25-hgb-v2 (replay)" --png evidence/lab13/32-drift.png
"""
import argparse
import json
import os
from pathlib import Path

MODEL_INFO = Path(__file__).resolve().parent / "models" / "pm25-forecast.json"
WINDOW_DAYS = 7
DAYS_IN_A_ROW = 3
RANGES = ["1-24 h", "25-48 h"]


def longest_run_above(values, line):
    """Longest number of consecutive values above the line."""
    best = run = 0
    for v in values:
        run = run + 1 if v > line else 0
        best = max(best, run)
    return best


def retrain_mae(info=MODEL_INFO):
    """The retrain line: the best naive baseline's error in the served model's test, from its JSON note."""
    return float(json.loads(Path(info).read_text())["test_mae_best_naive"])


def runs_above(series, line, min_days):
    """Spells of at least min_days in a row above the line: [(first day, last day, days, highest value)]."""
    out, start, prev, peak, n = [], None, None, 0.0, 0
    for day, v in series.items():
        if v > line:
            if start is None:
                start, peak, n = day, v, 0
            n, peak, prev = n + 1, max(peak, v), day
        else:
            if start is not None and n >= min_days:
                out.append((start, prev, n, peak))
            start = None
    if start is not None and n >= min_days:
        out.append((start, prev, n, peak))
    return out


def weekly_verdict(daily):
    """daily: pandas Series of daily MAE indexed by day -> (7-day average series, spells when the rule fired,
    True if the rule holds on the latest day, i.e. retrain now)."""
    rolling = daily.rolling(f"{WINDOW_DAYS}D", min_periods=3).mean().dropna()
    line = retrain_mae()
    fired = runs_above(rolling, line, DAYS_IN_A_ROW)
    now = len(rolling) >= DAYS_IN_A_ROW and all(v > line for v in rolling.iloc[-DAYS_IN_A_ROW:])
    return rolling, fired, now


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--station", default="aq-madina-001")
    ap.add_argument("--version", default="pm25-hgb-v2", help='model_version in predictions, e.g. "pm25-hgb-v2 (replay)"')
    ap.add_argument("--png", help="save the chart here")
    a = ap.parse_args()

    import pandas as pd
    import psycopg

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        rows = conn.execute("SELECT day, horizon_range, forecasts, mae FROM drift_daily "
                            "WHERE station = %s AND model_version = %s ORDER BY day", (a.station, a.version)).fetchall()
        # the highest hourly mean measured on each day, to label the worst day on the chart
        peaks = dict(conn.execute("SELECT target_ts::date, max(actual) FROM prediction_errors WHERE station = %s "
                                  "AND model_version = %s GROUP BY 1", (a.station, a.version)).fetchall())
    if not rows:
        raise SystemExit(f"No scored forecasts for {a.station} / {a.version} yet: they need measured hours after them")
    df = pd.DataFrame(rows, columns=["day", "range", "forecasts", "mae"]).astype({"mae": float})
    df["day"] = pd.to_datetime(df["day"])

    print(f"Drift log: {a.station}, {a.version}, {df.day.min():%d %b} to {df.day.max():%d %b %Y}")
    line = retrain_mae()
    print(f"Retrain line: {line} ug/m3 (best naive baseline in the model's test: mean of the last 24 h); retrain if the {WINDOW_DAYS}-day average is above it "
          f"{DAYS_IN_A_ROW} days in a row\n")
    curves = {}
    for r in RANGES:
        daily = df[df.range == r].set_index("day")["mae"]
        rolling, fired, retrain_now = weekly_verdict(daily)
        curves[r] = (daily, rolling, fired)
        above = int((daily > line).sum())
        print(f"{r} ahead: {len(daily)} days, mean daily error {daily.mean():.2f}, worst {daily.max():.2f} on "
              f"{daily.idxmax():%d %b}; {above} days above the line")
        for first, last, n, peak in fired:
            print(f"  rule fired: 7-day average above the line {first:%d %b} – {last:%d %b} ({n} days, up to {peak:.2f})")
        if not fired:
            print("  rule never fired")
        print(f"  now: 7-day average {rolling.iloc[-1]:.2f} -> {'RETRAIN NOW' if retrain_now else 'no retrain needed now'}")
    print("\nDaily error, ug/m3:")
    print(df.pivot(index="day", columns="range", values="mae").round(2).to_string())

    if a.png:
        save_chart(curves, a, df, peaks)
        print(f"\nChart saved to {a.png}")


def save_chart(curves, a, df, peaks):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.dates as mdates
    import matplotlib.pyplot as plt

    ink, muted, grid, surface = "#2b2b29", "#6b6b66", "#e6e5e1", "#fcfcfb"
    blue, blue_light, critical = "#2a78d6", "#86b6ef", "#d03b3b"
    plt.rcParams.update({"font.size": 10, "text.color": ink, "axes.labelcolor": muted,
                         "xtick.color": muted, "ytick.color": muted})
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2), sharey=True, facecolor=surface)
    line = retrain_mae()
    top = max(df.mae.max() * 1.08, line * 1.6)
    for ax, r in zip(axes, RANGES):
        daily, rolling, fired = curves[r]
        ax.set_facecolor(surface)
        ax.axhline(line, color=critical, lw=1.5, ls=(0, (6, 4)), label=f"Retrain line ({line})")
        ax.plot(daily.index, daily.values, color=blue_light, lw=1, marker="o", ms=4, label="Daily error")
        ax.plot(rolling.index, rolling.values, color=blue, lw=2.5, label=f"{WINDOW_DAYS}-day average")
        for first, last, _, _ in fired:  # when the rule fired: shade those days
            ax.axvspan(first, last, color=critical, alpha=0.08, lw=0,
                       label="Rule fired" if (first, last) == (fired[0][0], fired[0][1]) else None)
        worst = daily.idxmax()
        peak = peaks.get(worst.date())
        note = f"\n(highest hour that day: {float(peak):.1f})" if peak is not None else ""
        ax.annotate(f"{worst:%d %b}: {daily.max():.1f}{note}", (worst, daily.max()), xytext=(8, -2),
                    textcoords="offset points", fontsize=8.5, color=muted, va="top")
        ax.set_title(f"{r} ahead", loc="left", fontsize=11, color=ink, fontweight="bold")
        ax.set_ylim(0, top)
        ax.grid(axis="y", color=grid, lw=0.8)
        ax.xaxis.set_major_formatter(mdates.DateFormatter("%d %b"))
        ax.xaxis.set_major_locator(mdates.WeekdayLocator(byweekday=mdates.MO))
        for side in ("top", "right"):
            ax.spines[side].set_visible(False)
        for side in ("left", "bottom"):
            ax.spines[side].set_color(grid)
    axes[0].set_ylabel("Mean absolute error (µg/m³)")
    axes[0].legend(loc="upper left", frameon=False, fontsize=9)
    spells = [sp for r in RANGES for sp in curves[r][2]]
    latest = max(curves[r][1].iloc[-1] for r in RANGES)
    if not spells:
        title = "No drift: the 7-day error never stayed above the retrain line"
    else:
        first = min(sp[0] for sp in spells)
        last = max(sp[1] for sp in spells)
        longest = max(sp[2] for sp in spells)
        title = (f"The retrain rule fired {first:%d %b} – {last:%d %b} (up to {longest} days above the line); "
                 f"{'still above' if latest > line else f'back down to {latest:.1f}'} by {df.day.max():%d %b}")
    fig.suptitle(title, x=0.06, ha="left", fontsize=13, fontweight="bold", color=ink)
    fig.text(0.06, 0.865, f"PM2.5 forecast {a.version}, {a.station}, {df.day.min():%d %b} – {df.day.max():%d %b %Y}.\n"
             f"Retrain when the 7-day average is above the best naive baseline's error ({line}) {DAYS_IN_A_ROW} days in a row.",
             fontsize=9, color=muted, linespacing=1.5)
    fig.tight_layout(rect=(0, 0, 1, 0.86))
    fig.savefig(a.png, dpi=160, facecolor=surface)


if __name__ == "__main__":
    main()
