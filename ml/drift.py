"""Drift report for the PM2.5 forecast (#32, Lab 13 Part E): daily error from db/drift.sql's drift_daily view,
its 7-day average, and the retrain line, as a table and a chart.

Retrain when the 7-day average error is above 10.8 ug/m3 (the naive baseline's error in #30's test: the model is then
no better than "same hour yesterday") on 3 days in a row. A single spike lifts the average for a day or two; real drift
keeps it up.

  ml/.venv/bin/python ml/drift.py --version "pm25-hgb-v2 (replay)" --png evidence/lab13/32-drift.png
"""
import argparse
import os

RETRAIN_MAE = 10.8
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


def weekly_verdict(daily):
    """daily: pandas Series of daily MAE indexed by day -> (7-day average series, longest run of days it was above the
    line, True if that run reached DAYS_IN_A_ROW)."""
    rolling = daily.rolling(f"{WINDOW_DAYS}D", min_periods=3).mean()
    run = longest_run_above(rolling.dropna().tolist(), RETRAIN_MAE)
    return rolling, run, run >= DAYS_IN_A_ROW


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
    if not rows:
        raise SystemExit(f"No scored forecasts for {a.station} / {a.version} yet: they need measured hours after them")
    df = pd.DataFrame(rows, columns=["day", "range", "forecasts", "mae"]).astype({"mae": float})
    df["day"] = pd.to_datetime(df["day"])

    print(f"Drift log: {a.station}, {a.version}, {df.day.min():%d %b} to {df.day.max():%d %b %Y}")
    print(f"Retrain line: {RETRAIN_MAE} ug/m3 (naive baseline in #30's test); retrain if the {WINDOW_DAYS}-day average is above it "
          f"{DAYS_IN_A_ROW} days in a row\n")
    curves = {}
    for r in RANGES:
        daily = df[df.range == r].set_index("day")["mae"]
        rolling, run, retrain = weekly_verdict(daily)
        curves[r] = (daily, rolling, run)
        above = int((daily > RETRAIN_MAE).sum())
        print(f"{r} ahead: {len(daily)} days, mean daily error {daily.mean():.2f}, worst {daily.max():.2f} on "
              f"{daily.idxmax():%d %b}; {above} days above the line; 7-day average above it at most {run} days in a row, "
              f"latest {rolling.dropna().iloc[-1]:.2f} -> {'RETRAIN' if retrain else 'no retrain'}")
    print("\nDaily error, ug/m3:")
    print(df.pivot(index="day", columns="range", values="mae").round(2).to_string())

    if a.png:
        save_chart(curves, a, df)
        print(f"\nChart saved to {a.png}")


def save_chart(curves, a, df):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.dates as mdates
    import matplotlib.pyplot as plt

    ink, muted, grid, surface = "#2b2b29", "#6b6b66", "#e6e5e1", "#fcfcfb"
    blue, blue_light, critical = "#2a78d6", "#86b6ef", "#d03b3b"
    plt.rcParams.update({"font.size": 10, "text.color": ink, "axes.labelcolor": muted,
                         "xtick.color": muted, "ytick.color": muted})
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2), sharey=True, facecolor=surface)
    top = max(df.mae.max() * 1.08, RETRAIN_MAE * 1.6)
    for ax, r in zip(axes, RANGES):
        daily, rolling, run = curves[r]
        ax.set_facecolor(surface)
        ax.axhline(RETRAIN_MAE, color=critical, lw=1.5, ls=(0, (6, 4)))
        ax.text(daily.index.max(), RETRAIN_MAE + top * 0.015, f"Retrain line {RETRAIN_MAE}", color=critical,
                fontsize=9, va="bottom", ha="right")
        ax.plot(daily.index, daily.values, color=blue_light, lw=1, marker="o", ms=4, label="Daily error")
        ax.plot(rolling.index, rolling.values, color=blue, lw=2.5, label=f"{WINDOW_DAYS}-day average")
        worst = daily.idxmax()
        ax.annotate(f"{worst:%d %b}: {daily.max():.1f}\n(one hour measured 303.7)", (worst, daily.max()), xytext=(8, -2),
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
    longest = max(curves[r][2] for r in RANGES)
    if longest >= DAYS_IN_A_ROW:
        title = f"Drift: the 7-day average error stayed above the retrain line for {longest} days"
    elif longest > 0:
        title = (f"No drift: the 7-day average error was never above the retrain line for more than "
                 f"{longest} day{'s' if longest > 1 else ''} in a row")
    else:
        title = "No drift: the 7-day average error stayed under the retrain line"
    fig.suptitle(title, x=0.06, ha="left", fontsize=13, fontweight="bold", color=ink)
    fig.text(0.06, 0.865, f"PM2.5 forecast {a.version}, {a.station}, {df.day.min():%d %b} – {df.day.max():%d %b %Y}.\n"
             f"Retrain when the 7-day average is above the naive baseline's error (10.8) {DAYS_IN_A_ROW} days in a row.",
             fontsize=9, color=muted, linespacing=1.5)
    fig.tight_layout(rect=(0, 0, 1, 0.86))
    fig.savefig(a.png, dpi=160, facecolor=surface)


if __name__ == "__main__":
    main()
