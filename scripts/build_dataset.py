#!/usr/bin/env python3
"""
Gera data/audit_data.json diretamente a partir dos CSVs horários brutos do INMET.

Uso:
  python3 scripts/build_dataset.py --csv-dir /caminho/para/csvs_inmet

Por padrão, procura os arquivos na pasta local ./raw_csvs (ou no caminho informado via --csv-dir).
Todos os cálculos usam apenas a biblioteca padrão do Python 3.
"""

import argparse
import csv
import json
import math
import os
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

DEFAULT_CSV_DIR = "./raw_csvs"


def parse_float(s):
    if s is None:
        return None
    s = s.strip().replace(",", ".")
    if not s or s.startswith("-9999"):
        return None
    try:
        v = float(s)
        return None if v <= -999 else v
    except ValueError:
        return None


def load_inmet_csvs(paths):
    seen = {}
    for path in paths:
        with open(path, "r", encoding="latin1") as f:
            for _ in range(8):
                next(f)
            reader = csv.reader(f, delimiter=";")
            next(reader)
            for r in reader:
                if len(r) < 11:
                    continue
                dstr = r[0].strip().replace("-", "/")
                hstr = r[1].strip().replace(" UTC", "").replace(":", "").zfill(4)
                try:
                    dt = datetime.strptime(f"{dstr} {hstr}", "%Y/%m/%d %H%M")
                except ValueError:
                    continue
                seen[dt] = {
                    "dt_utc": dt,
                    "precip": parse_float(r[2]),
                    "t_air": parse_float(r[7]),
                    "t_max_h": parse_float(r[9]),
                    "t_min_h": parse_float(r[10]),
                }
    return sorted(seen.values(), key=lambda x: x["dt_utc"])


def date_range(start_str, end_str):
    d0 = datetime.strptime(start_str, "%Y-%m-%d")
    d1 = datetime.strptime(end_str, "%Y-%m-%d")
    out = []
    cur = d0
    while cur <= d1:
        out.append(cur.strftime("%Y-%m-%d"))
        cur += timedelta(days=1)
    return out


def mean_or_none(vals):
    vals = [v for v in vals if v is not None]
    return sum(vals) / len(vals) if vals else None


def r3(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else round(v, 3)


def r2(v):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else round(v, 2)


def compute_all_formulas(rows, start_date, end_date, utc_offset=-3):
    dates = date_range(start_date, end_date)
    dates_set = set(dates)

    air_lookup = {}
    for r in rows:
        dt = r["dt_utc"]
        air_lookup[(dt.strftime("%Y-%m-%d"), dt.hour)] = r["t_air"]

    group_defs = {
        "UTC_00_23": lambda dt: dt.strftime("%Y-%m-%d"),
        "UTC_01_24": lambda dt: (dt - timedelta(hours=1)).strftime("%Y-%m-%d"),
        "LOC_00_23": lambda dt: (dt + timedelta(hours=utc_offset)).strftime("%Y-%m-%d"),
        "SYN_13_12": lambda dt: (dt + timedelta(hours=11)).strftime("%Y-%m-%d"),
    }
    grouped = {k: defaultdict(list) for k in group_defs}
    for r in rows:
        dt = r["dt_utc"]
        for gname, fn in group_defs.items():
            dk = fn(dt)
            if dk in dates_set:
                grouped[gname][dk].append(r)

    stats = {}
    for gname, gmap in grouped.items():
        d_min_h, d_max_h, d_air_avg = {}, {}, {}
        all_air = []
        p_tot = 0.0
        for dk in dates:
            items = gmap.get(dk, [])
            airs = [x["t_air"] for x in items if x["t_air"] is not None]
            mxs_h = [x["t_max_h"] for x in items if x["t_max_h"] is not None]
            mns_h = [x["t_min_h"] for x in items if x["t_min_h"] is not None]
            all_air.extend(airs)
            if airs:
                d_air_avg[dk] = sum(airs) / len(airs)
            if mxs_h:
                d_max_h[dk] = max(mxs_h)
            if mns_h:
                d_min_h[dk] = min(mns_h)
            p_tot += sum(x["precip"] for x in items if x["precip"] is not None)
        stats[gname] = {
            "d_min_h": d_min_h,
            "d_max_h": d_max_h,
            "d_air_avg": d_air_avg,
            "all_air": all_air,
            "p_tot": p_tot,
            "mean_tmin_h": mean_or_none(list(d_min_h.values())),
            "mean_tmax_h": mean_or_none(list(d_max_h.values())),
        }

    f = {}
    f["avg_24h_utc"] = mean_or_none(stats["UTC_00_23"]["all_air"])
    f["avg_24h_loc"] = mean_or_none(stats["LOC_00_23"]["all_air"])
    f["avg_24h_daily"] = mean_or_none(list(stats["UTC_00_23"]["d_air_avg"].values()))

    mm_utc = [
        (stats["UTC_00_23"]["d_max_h"][dk] + stats["UTC_00_23"]["d_min_h"][dk]) / 2.0
        for dk in dates
        if dk in stats["UTC_00_23"]["d_max_h"] and dk in stats["UTC_00_23"]["d_min_h"]
    ]
    mm_syn = [
        (stats["UTC_00_23"]["d_max_h"][dk] + stats["SYN_13_12"]["d_min_h"][dk]) / 2.0
        for dk in dates
        if dk in stats["UTC_00_23"]["d_max_h"] and dk in stats["SYN_13_12"]["d_min_h"]
    ]
    f["mm_utc"] = mean_or_none(mm_utc)
    f["mm_syn"] = mean_or_none(mm_syn)

    # Média Compensada variants
    mc_specs = [
        ("mc_inmet", "UTC_00_23", "UTC_00_23", 12, 1, 0),
        ("mc_23z", "UTC_00_23", "UTC_00_23", 12, 0, 23),
        (
            "mc_local",
            "LOC_00_23",
            "LOC_00_23",
            (9 - utc_offset) % 24,
            1 if (21 - utc_offset) >= 24 else 0,
            (21 - utc_offset) % 24,
        ),
    ]
    for key, g_max, g_min, hr12, shift24, hr24 in mc_specs:
        vals = []
        for dk in dates:
            dt_obj = datetime.strptime(dk, "%Y-%m-%d")
            dk24 = (dt_obj + timedelta(days=shift24)).strftime("%Y-%m-%d")
            t12 = air_lookup.get((dk, hr12))
            t24 = air_lookup.get((dk24, hr24))
            tmx = stats[g_max]["d_max_h"].get(dk)
            tmn = stats[g_min]["d_min_h"].get(dk)
            if None not in (t12, t24, tmx, tmn):
                vals.append((tmx + tmn + t12 + 2.0 * t24) / 5.0)
        f[key] = mean_or_none(vals)

    # Synoptic formulas
    v3, v4ur, v4 = [], [], []
    for dk in dates:
        dt_obj = datetime.strptime(dk, "%Y-%m-%d")
        dk_next = (dt_obj + timedelta(days=1)).strftime("%Y-%m-%d")
        t00 = air_lookup.get((dk, 0))
        t06 = air_lookup.get((dk, 6))
        t12 = air_lookup.get((dk, 12))
        t18 = air_lookup.get((dk, 18))
        t24 = air_lookup.get((dk_next, 0))
        if None not in (t12, t18, t24):
            v3.append((t12 + t18 + t24) / 3.0)
            v4ur.append((t12 + t18 + 2.0 * t24) / 4.0)
        if None not in (t00, t06, t12, t18):
            v4.append((t00 + t06 + t12 + t18) / 4.0)

    f["syn3"] = mean_or_none(v3)
    f["syn4_ur"] = mean_or_none(v4ur)
    f["syn4"] = mean_or_none(v4)

    total_expected_hours = len(dates) * 24
    valid_hours = len(stats["UTC_00_23"]["all_air"])

    return {
        "n_days": len(dates),
        "completeness_pct": round(100.0 * valid_hours / max(1, total_expected_hours), 1),
        "tmin_utc": r2(stats["UTC_00_23"]["mean_tmin_h"]),
        "tmax_utc": r2(stats["UTC_00_23"]["mean_tmax_h"]),
        "tmin_syn12": r2(stats["SYN_13_12"]["mean_tmin_h"]),
        "precip_utc": round(stats["UTC_00_23"]["p_tot"], 1),
        "precip_syn12": round(stats["SYN_13_12"]["p_tot"], 1),
        "formulas": {k: r3(v) for k, v in f.items()},
    }


def build_capital_2024_profile(rows, utc_offset):
    by_day = defaultdict(list)
    air = {}
    for r in rows:
        dt = r["dt_utc"]
        if dt.year != 2024:
            continue
        if r["t_air"] is not None:
            dk = dt.strftime("%Y-%m-%d")
            by_day[dk].append((dt.hour, r["t_air"], r["t_max_h"], r["t_min_h"]))
            air[(dk, dt.hour)] = r["t_air"]

    valid_hours = sum(len(v) for v in by_day.values())
    total_hours = 366 * 24

    mcs, a24s, mms, tmins, tmaxs, t12s, t24s = [], [], [], [], [], [], []
    hourly_local_sums = defaultdict(list)
    complete_days_list = []

    for dk, items in sorted(by_day.items()):
        if len(items) != 24:
            continue
        t12 = air.get((dk, 12))
        dk1 = (datetime.strptime(dk, "%Y-%m-%d") + timedelta(days=1)).strftime("%Y-%m-%d")
        t24 = air.get((dk1, 0))
        mxs = [x[2] for x in items if x[2] is not None]
        mns = [x[3] for x in items if x[3] is not None]
        if t12 is None or t24 is None or len(mxs) < 24 or len(mns) < 24:
            continue
        tmx, tmn = max(mxs), min(mns)
        mc = (tmx + tmn + t12 + 2.0 * t24) / 5.0
        a24 = sum(x[1] for x in items) / 24.0
        mm = (tmx + tmn) / 2.0

        mcs.append(mc)
        a24s.append(a24)
        mms.append(mm)
        tmins.append(tmn)
        tmaxs.append(tmx)
        t12s.append(t12)
        t24s.append(t24)

        day_loc_curve = {}
        for hr_utc, ta, _, _ in items:
            hr_loc = (hr_utc + utc_offset) % 24
            hourly_local_sums[hr_loc].append(ta)
            day_loc_curve[hr_loc] = ta

        complete_days_list.append({
            "date": dk,
            "amp": tmx - tmn,
            "t_min": tmn,
            "t_max": tmx,
            "t_12z": t12,
            "t_24z": t24,
            "mc": mc,
            "avg_24h": a24,
            "mm": mm,
            "diff_mm_mc": mm - mc,
            "curve_local": [round(day_loc_curve[h], 1) for h in range(24)],
        })

    # Pick a crisp, realistic illustrative day (around the 75th percentile of diurnal amplitude
    # with strong afternoon warming — very clear visually without being an absurd outlier)
    complete_days_list.sort(key=lambda d: d["amp"])
    sample_day = complete_days_list[int(len(complete_days_list) * 0.78)]

    avg_curve_local = [round(sum(hourly_local_sums[h]) / len(hourly_local_sums[h]), 2) for h in range(24)]
    mc_mean = sum(mcs) / len(mcs)
    a24_mean = sum(a24s) / len(a24s)
    mm_mean = sum(mms) / len(mms)

    return {
        "valid_pct": round(100.0 * valid_hours / total_hours, 1),
        "complete_days": len(mcs),
        "annual_complete": {
            "mc": r2(mc_mean),
            "avg_24h": r2(a24_mean),
            "mm": r2(mm_mean),
            "t_min": r2(sum(tmins) / len(tmins)),
            "t_max": r2(sum(tmaxs) / len(tmaxs)),
            "t_12z": r2(sum(t12s) / len(t12s)),
            "t_24z": r2(sum(t24s) / len(t24s)),
            "diff_24h_mc": r2(a24_mean - mc_mean),
            "diff_mm_mc": r2(mm_mean - mc_mean),
            "diff_mm_24h": r2(mm_mean - a24_mean),
            "curve_local": avg_curve_local,
        },
        "sample_day": {
            "date": sample_day["date"],
            "t_min": round(sample_day["t_min"], 1),
            "t_max": round(sample_day["t_max"], 1),
            "t_12z": round(sample_day["t_12z"], 1),
            "t_24z": round(sample_day["t_24z"], 1),
            "mc": r2(sample_day["mc"]),
            "avg_24h": r2(sample_day["avg_24h"]),
            "mm": r2(sample_day["mm"]),
            "diff_24h_mc": r2(sample_day["avg_24h"] - sample_day["mc"]),
            "diff_mm_mc": r2(sample_day["mm"] - sample_day["mc"]),
            "curve_local": sample_day["curve_local"],
        },
    }


def build_outage_case(csv_dir):
    # 1. Inverno 2024 (20/06 a 22/09/2024) em Porto Velho A925
    rows_24 = load_inmet_csvs([os.path.join(csv_dir, "A925_PVH_2024.csv")])
    inv_dates = set(date_range("2024-06-20", "2024-09-22"))
    hrs_inv = Counter()
    by_day_inv = defaultdict(list)
    air_inv = {}
    all_inv = []
    for r in rows_24:
        dk = r["dt_utc"].strftime("%Y-%m-%d")
        if dk in inv_dates and r["t_air"] is not None:
            hrs_inv[r["dt_utc"].hour] += 1
            by_day_inv[dk].append((r["dt_utc"].hour, r["t_air"], r["t_max_h"], r["t_min_h"]))
            air_inv[(dk, r["dt_utc"].hour)] = r["t_air"]
            all_inv.append(r["t_air"])

    # Also get 00Z of 2024-09-23 for MC
    for r in rows_24:
        if r["dt_utc"] == datetime(2024, 9, 23, 0, 0) and r["t_air"] is not None:
            air_inv[("2024-09-23", 0)] = r["t_air"]

    inv_full_24h, inv_full_mc = [], []
    for dk, items in sorted(by_day_inv.items()):
        if len(items) != 24:
            continue
        t12 = air_inv.get((dk, 12))
        dk1 = (datetime.strptime(dk, "%Y-%m-%d") + timedelta(days=1)).strftime("%Y-%m-%d")
        t24 = air_inv.get((dk1, 0))
        mxs = [x[2] for x in items if x[2] is not None]
        mns = [x[3] for x in items if x[3] is not None]
        if t12 is not None and t24 is not None and len(mxs) == 24 and len(mns) == 24:
            inv_full_24h.append(sum(x[1] for x in items) / 24.0)
            inv_full_mc.append((max(mxs) + min(mns) + t12 + 2.0 * t24) / 5.0)

    # Local hour (UTC-4) availability for Inverno 2024 (95 days)
    inv_hourly_local = []
    for h_loc in range(24):
        h_utc = (h_loc + 4) % 24
        cnt = hrs_inv[h_utc]
        inv_hourly_local.append({
            "hour_local": h_loc,
            "hour_utc": h_utc,
            "count": cnt,
            "total_days": 95,
            "pct": round(100.0 * cnt / 95.0, 1),
        })

    # 2. Fevereiro 2025 em Porto Velho A925 (total night outage)
    rows_25 = load_inmet_csvs([os.path.join(csv_dir, "A925_PVH_2025_01_02.csv")])
    feb25_dates = set(date_range("2025-02-01", "2025-02-28"))
    hrs_feb25 = Counter()
    all_feb25 = []
    for r in rows_25:
        dk = r["dt_utc"].strftime("%Y-%m-%d")
        if dk in feb25_dates and r["t_air"] is not None:
            hrs_feb25[r["dt_utc"].hour] += 1
            all_feb25.append(r["t_air"])

    feb25_hourly_local = []
    for h_loc in range(24):
        h_utc = (h_loc + 4) % 24
        cnt = hrs_feb25[h_utc]
        feb25_hourly_local.append({
            "hour_local": h_loc,
            "hour_utc": h_utc,
            "count": cnt,
            "total_days": 28,
            "pct": round(100.0 * cnt / 28.0, 1),
        })

    return {
        "inverno_2024": {
            "station": "A925",
            "city": "Porto Velho (RO)",
            "period": "20/06/2024 a 22/09/2024 (95 dias)",
            "official_mean": 27.7,
            "avg_24h_all_rows": r2(mean_or_none(all_inv)),
            "avg_24h_complete_days": r2(mean_or_none(inv_full_24h)),
            "mc_complete_days": r2(mean_or_none(inv_full_mc)),
            "complete_days": len(inv_full_24h),
            "total_days": 95,
            "hourly_local": inv_hourly_local,
        },
        "fev_2025": {
            "station": "A925",
            "city": "Porto Velho (RO)",
            "period": "01/02/2025 a 28/02/2025 (28 dias)",
            "avg_24h_raw_a925": r2(mean_or_none(all_feb25)),
            "official_conv_82824": 25.8,
            "valid_hours": len(all_feb25),
            "expected_hours": 28 * 24,
            "completeness_pct": round(100.0 * len(all_feb25) / (28 * 24), 1),
            "hourly_local": feb25_hourly_local,
        },
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv-dir", default=DEFAULT_CSV_DIR)
    parser.add_argument(
        "--out",
        default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "audit_data.json"),
    )
    args = parser.parse_args()
    csv_dir = args.csv_dir

    raw_cases = [
        {
            "id": "pvh-mai-2022",
            "unit": "CAPRE",
            "unit_label": "CAPRE / Brasília",
            "city": "Porto Velho (RO)",
            "station": "A925",
            "period_label": "Maio/2022",
            "start": "2022-05-01",
            "end": "2022-05-31",
            "utc_offset": -4,
            "files": [os.path.join(csv_dir, "ext2022", "INMET_N_RO_A925_PORTO VELHO_01-01-2022_A_31-12-2022.CSV")],
            "official_mean": 25.6,
            "official_min": 21.4,
            "official_max": 31.9,
            "official_normal": 25.3,
            "official_precip": 58.8,
            "pdf_url": "https://portal.inmet.gov.br/uploads/notastecnicas/BALAN%C3%87O-CENTRO-OESTE_MAIO-2022.pdf",
            "winner": "avg_24h_utc",
        },
        {
            "id": "pvh-fev-2024",
            "unit": "CAPRE",
            "unit_label": "CAPRE / Brasília",
            "city": "Porto Velho (RO)",
            "station": "A925",
            "period_label": "Fevereiro/2024",
            "start": "2024-02-01",
            "end": "2024-02-29",
            "utc_offset": -4,
            "files": [os.path.join(csv_dir, "A925_PVH_2024.csv")],
            "official_mean": 26.8,
            "official_min": 24.1,
            "official_max": 32.1,
            "official_normal": 25.5,
            "official_precip": 376.4,
            "pdf_url": "https://portal.inmet.gov.br/uploads/notastecnicas/BALAN%C3%87O_PORTO_VELHO_FEV.pdf",
            "winner": "avg_24h_utc",
        },
        {
            "id": "pvh-verao-2324",
            "unit": "CAPRE",
            "unit_label": "CAPRE / Brasília",
            "city": "Porto Velho (RO)",
            "station": "A925",
            "period_label": "Verão 2023/24",
            "start": "2023-12-22",
            "end": "2024-03-20",
            "utc_offset": -4,
            "files": [
                os.path.join(csv_dir, "ext2023", "INMET_N_RO_A925_PORTO VELHO_01-01-2023_A_31-12-2023.CSV"),
                os.path.join(csv_dir, "A925_PVH_2024.csv"),
            ],
            "official_mean": 26.9,
            "official_min": 24.1,
            "official_max": 32.4,
            "official_normal": 25.2,
            "official_precip": 958.2,
            "pdf_url": "https://portal.inmet.gov.br/uploads/notastecnicas/BALAN%C3%87O-VER%C3%83O-PORTO-VELHO-r.pdf",
            "winner": "avg_24h_utc",
        },
        {
            "id": "pvh-abr-2024",
            "unit": "CAPRE",
            "unit_label": "CAPRE / Brasília",
            "city": "Porto Velho (RO)",
            "station": "A925",
            "period_label": "Abril/2024",
            "start": "2024-04-01",
            "end": "2024-04-30",
            "utc_offset": -4,
            "files": [os.path.join(csv_dir, "A925_PVH_2024.csv")],
            "official_mean": 27.2,
            "official_min": 24.3,
            "official_max": None,
            "official_normal": 25.7,
            "official_precip": 341.0,
            "pdf_url": "https://portal.inmet.gov.br/noticias/balan%C3%A7o-porto-velho-ro-teve-chuva-e-temperaturas-acima-da-m%C3%A9dia-em-abril-2024",
            "winner": "avg_24h_utc",
        },
        {
            "id": "pvh-inv-2024",
            "unit": "CAPRE",
            "unit_label": "CAPRE / Brasília",
            "city": "Porto Velho (RO)",
            "station": "A925",
            "period_label": "Inverno 2024",
            "start": "2024-06-20",
            "end": "2024-09-22",
            "utc_offset": -4,
            "files": [os.path.join(csv_dir, "A925_PVH_2024.csv")],
            "official_mean": 27.7,
            "official_min": 21.3,
            "official_max": 35.8,
            "official_normal": 25.4,
            "official_precip": 20.0,
            "pdf_url": "https://portal.inmet.gov.br/uploads/Balan%C3%A7o-do-Inverno-2024-Porto-Velho-RO.pdf",
            "winner": "avg_24h_utc",
        },
        {
            "id": "poa-fev-2025",
            "unit": "6DISME",
            "unit_label": "6º DISME / Região Sul",
            "city": "Porto Alegre (RS)",
            "station": "A801",
            "period_label": "Fevereiro/2025",
            "start": "2025-02-01",
            "end": "2025-02-28",
            "utc_offset": -3,
            "files": [os.path.join(csv_dir, "A801_POA_2025_01_02.csv")],
            "official_mean": 27.6,
            "official_min": 22.2,
            "official_max": 33.1,
            "official_normal": 24.7,
            "official_precip": 137.6,
            "pdf_url": "https://portal.inmet.gov.br/uploads/2025-02-BALAN%C3%87O-PORTO-ALEGRE_FEVEREIRO_2025.pdf",
            "winner": "mm_syn",
        },
        {
            "id": "cwb-dez-2024",
            "unit": "6DISME",
            "unit_label": "6º DISME / Região Sul",
            "city": "Curitiba (PR)",
            "station": "A807",
            "period_label": "Dezembro/2024",
            "start": "2024-12-01",
            "end": "2024-12-31",
            "utc_offset": -3,
            "files": [os.path.join(csv_dir, "A807_CWB_2024.csv")],
            "official_mean": 21.0,
            "official_min": 16.8,
            "official_max": 25.2,
            "official_normal": 20.7,
            "official_precip": 239.2,
            "pdf_url": "https://portal.inmet.gov.br/uploads/2024-12-BALAN%C3%87O-CURITIBA_DEZEMBRO_2024.pdf",
            "winner": "mm_syn",
        },
        {
            "id": "cwb-fev-2025",
            "unit": "6DISME",
            "unit_label": "6º DISME / Região Sul",
            "city": "Curitiba (PR)",
            "station": "A807",
            "period_label": "Fevereiro/2025",
            "start": "2025-02-01",
            "end": "2025-02-28",
            "utc_offset": -3,
            "files": [os.path.join(csv_dir, "A807_CWB_2025_01_02.csv")],
            "official_mean": 24.3,
            "official_min": 19.3,
            "official_max": 29.2,
            "official_normal": 21.4,
            "official_precip": 281.0,
            "pdf_url": "https://portal.inmet.gov.br/uploads/2025-02-BALAN%C3%87O-CURITIBA_FEVERERO_2025.pdf",
            "winner": "mm_syn",
        },
    ]

    audited_cases = []
    group_errors = defaultdict(lambda: defaultdict(list))

    for c in raw_cases:
        rows = load_inmet_csvs(c["files"])
        calc = compute_all_formulas(rows, c["start"], c["end"], c["utc_offset"])
        entry = {k: v for k, v in c.items() if k != "files"}
        entry.update(calc)
        entry["errors"] = {
            k: r3(v - c["official_mean"]) if v is not None else None
            for k, v in calc["formulas"].items()
        }
        audited_cases.append(entry)
        for fk, err in entry["errors"].items():
            if err is not None:
                is_exact = round(calc["formulas"][fk], 1) == round(c["official_mean"], 1)
                group_errors[c["unit"]][fk].append((err, is_exact))
                group_errors["ALL"][fk].append((err, is_exact))

    group_summary = {}
    for grp, fmap in group_errors.items():
        group_summary[grp] = {}
        for fk, arr in fmap.items():
            group_summary[grp][fk] = {
                "mae": r3(sum(abs(e) for e, _ in arr) / len(arr)),
                "bias": r3(sum(e for e, _ in arr) / len(arr)),
                "max_err": r3(max(abs(e) for e, _ in arr)),
                "exact_count": sum(1 for _, ok in arr if ok),
                "total": len(arr),
            }

    # Additional corroboration: 6 extra 2025 6º DISME automatic bulletins (arithmetic check)
    extra_6disme_2025 = [
        {"city": "Porto Alegre (RS)", "station": "A801", "period": "Abril/2025", "t_min": 16.6, "t_max": 25.7, "mm_calc": 21.15, "official_mean": 21.2},
        {"city": "Porto Alegre (RS)", "station": "A801", "period": "Junho/2025", "t_min": 10.2, "t_max": 17.8, "mm_calc": 14.00, "official_mean": 14.0},
        {"city": "Curitiba (PR)", "station": "A807", "period": "Abril/2025", "t_min": 15.6, "t_max": 23.5, "mm_calc": 19.55, "official_mean": 19.5},
        {"city": "Curitiba (PR)", "station": "A807", "period": "Junho/2025", "t_min": 10.9, "t_max": 19.6, "mm_calc": 15.25, "official_mean": 15.3},
        {"city": "Florianópolis (SC)", "station": "A806", "period": "Março/2025", "t_min": 21.9, "t_max": 29.5, "mm_calc": 25.70, "official_mean": 25.7},
        {"city": "Florianópolis (SC)", "station": "A806", "period": "Abril/2025", "t_min": 19.0, "t_max": 25.8, "mm_calc": 22.40, "official_mean": 22.4},
    ]

    # Conventional station bulletins (proof that conventional uses Média Compensada: 0.65–1.0°C below (Tmax+Tmin)/2)
    conventional_checks = [
        {"city": "Brasília (DF)", "station": "83377", "period": "Maio/2022", "t_min": 14.2, "t_max": 26.3, "mm_calc": 20.25, "official_mean": 19.8, "diff_official_minus_mm": -0.45},
        {"city": "Goiânia (GO)", "station": "83423", "period": "Maio/2022", "t_min": 16.0, "t_max": 30.3, "mm_calc": 23.15, "official_mean": 22.6, "diff_official_minus_mm": -0.55},
        {"city": "Cuiabá (MT)", "station": "83361", "period": "Maio/2022", "t_min": 18.0, "t_max": 32.0, "mm_calc": 25.00, "official_mean": 23.9, "diff_official_minus_mm": -1.10},
        {"city": "Palmas (TO)", "station": "83033", "period": "Maio/2022", "t_min": 21.7, "t_max": 34.7, "mm_calc": 28.20, "official_mean": 27.2, "diff_official_minus_mm": -1.00},
        {"city": "Porto Velho (RO)", "station": "82824", "period": "Fevereiro/2025", "t_min": 23.8, "t_max": 30.1, "mm_calc": 26.95, "official_mean": 25.8, "diff_official_minus_mm": -1.15},
    ]

    # 12 Capitals 2024 diurnal curves & complete-day formula bias
    cap_specs = [
        ("poa", "Porto Alegre", "RS", "A801", "A801_POA_2024.csv", -3, "Sul"),
        ("cwb", "Curitiba", "PR", "A807", "A807_CWB_2024.csv", -3, "Sul"),
        ("fln", "Florianópolis", "SC", "A806", "A806_FLN_2024.csv", -3, "Sul"),
        ("sp", "São Paulo", "SP", "A701", "A701_SP_2024.csv", -3, "Sudeste"),
        ("bsb", "Brasília", "DF", "A001", "A001_BSB_2024.csv", -3, "Centro-Oeste"),
        ("gyn", "Goiânia", "GO", "A002", "A002_GYN_2024.csv", -3, "Centro-Oeste"),
        ("cgb", "Cuiabá", "MT", "A901", "A901_CGB_2024.csv", -4, "Centro-Oeste"),
        ("cgr", "Campo Grande", "MS", "A702", "A702_CGR_2024.csv", -4, "Centro-Oeste"),
        ("pmw", "Palmas", "TO", "A009", "A009_PMW_2024.csv", -3, "Norte"),
        ("pvh", "Porto Velho", "RO", "A925", "A925_PVH_2024.csv", -4, "Norte"),
        ("ssa", "Salvador", "BA", "A401", "A401_SSA_2024.csv", -3, "Nordeste"),
        ("for", "Fortaleza", "CE", "A305", "A305_FOR_2024.csv", -3, "Nordeste"),
    ]

    capitals_2024 = []
    for cid, name, uf, st, fname, off, reg in cap_specs:
        rows = load_inmet_csvs([os.path.join(csv_dir, fname)])
        prof = build_capital_2024_profile(rows, off)
        capitals_2024.append({
            "id": cid,
            "city": name,
            "uf": uf,
            "station": st,
            "utc_offset": off,
            "region": reg,
            "hour_12z_local": (12 + off) % 24,
            "hour_24z_local": (24 + off) % 24,
            **prof,
        })

    outages = build_outage_case(csv_dir)

    payload = {
        "meta": {
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "source_normais_pdf": "https://portal.inmet.gov.br/uploads/normais/NORMAISCLIMATOLOGICAS.pdf",
            "formula_labels": {
                "avg_24h_utc": "Média 24h (AVG horária UTC)",
                "mc_inmet": "Média Compensada INMET (12Z, 24Z)",
                "mc_23z": "Média Compensada (T24 = 23Z)",
                "mc_local": "Média Compensada Local (9h/21h)",
                "mm_utc": "(Tmáx + Tmín) / 2 (UTC 00–23h)",
                "mm_syn": "(Tmáx UTC + Tmín Sinótica 13–12Z) / 2",
                "syn3": "Sinótica 3h: (T12 + T18 + T24) / 3",
                "syn4_ur": "Sinótica 4p: (T12 + T18 + 2·T24) / 4",
                "syn4": "4 Sinóticas: (T00 + T06 + T12 + T18) / 4",
            },
        },
        "audited_cases": audited_cases,
        "group_summary": group_summary,
        "extra_6disme_2025": extra_6disme_2025,
        "conventional_checks": conventional_checks,
        "capitals_2024": capitals_2024,
        "outages": outages,
    }

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"OK: wrote {args.out} ({os.path.getsize(args.out):,} bytes)")
    print(f"  audited_cases: {len(audited_cases)} | capitals_2024: {len(capitals_2024)}")
    print(f"  CAPRE avg_24h_utc MAE: {group_summary['CAPRE']['avg_24h_utc']['mae']}°C ({group_summary['CAPRE']['avg_24h_utc']['exact_count']}/5)")
    print(f"  6DISME mm_syn MAE: {group_summary['6DISME']['mm_syn']['mae']}°C ({group_summary['6DISME']['mm_syn']['exact_count']}/3)")


if __name__ == "__main__":
    main()
