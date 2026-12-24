"""Vorgeschichte eigener Zähler: Monats- und Jahreswerte aus der Langzeitstatistik von Home Assistant."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

MAX_KWH_H = 50.0  # mehr je Stunde ist kein echter Verbrauch (Zähler getauscht, Ausreißer)


def auswerten(zeilen: list[list[tuple[datetime, float | None, float | None]]], jetzt: datetime) -> dict[str, Any] | None:
    """Stundenwerte (lokale Zeit, Änderung kWh, Zählerstand kWh) je Entität → Werte des laufenden Jahres.

    ab = erster vollständig erfasster Tag (bei mehreren Entitäten der späteste), monate = kWh je Monat ab diesem Tag,
    stand = Zählerstand am Ende der letzten Stunde. None, wenn nichts Brauchbares da ist.
    """
    if not zeilen or any(not z for z in zeilen):
        return None
    neujahr = date(jetzt.year, 1, 1)
    ab, stand, ende = neujahr, 0.0, None
    for z in zeilen:
        erst, letzt = z[0][0], z[-1]
        if letzt[2] is None or jetzt - letzt[0] > timedelta(days=1):
            return None  # Statistik läuft nicht mehr mit
        ab = max(ab, erst.date() if erst.hour == 0 else erst.date() + timedelta(days=1))
        stand += letzt[2]
        ende = letzt[0] if ende is None else min(ende, letzt[0])
    if ab > jetzt.date():
        return None
    monate: dict[str, float] = {}
    t = ab.replace(day=1)
    while t <= jetzt.date():  # auch Monate ohne Verbrauch (0 kWh) sind erfasst
        monate[f"{t.year}-{t.month:02d}"] = 0.0
        t = (t + timedelta(days=32)).replace(day=1)
    for z in zeilen:
        vor = None
        for ts, d, _st in z:
            h = 1.0 if vor is None else max((ts - vor).total_seconds() / 3600, 1.0)
            vor = ts
            if d is None or not 0 < d <= MAX_KWH_H * h or ts.date() < ab:
                continue
            k = f"{ts.year}-{ts.month:02d}"
            if k in monate:
                monate[k] += d
    return {"ab": ab.isoformat(), "monate": {k: round(v, 2) for k, v in monate.items()}, "stand": stand, "ende": ende}


def lesen(hass, entitaeten: list[str], jetzt: datetime) -> dict[str, Any] | None:
    """Im Recorder-Executor aufrufen."""
    from homeassistant.components.recorder.statistics import statistics_during_period
    from homeassistant.util import dt as dt_util

    # eine Woche früher beginnen: so ist klar, ob der Zähler zu Neujahr schon mitlief
    start = dt_util.as_utc(jetzt.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)) - timedelta(days=7)
    st = statistics_during_period(hass, start, None, set(entitaeten), "hour", {"energy": "kWh"}, {"change", "state"})

    def zeit(r) -> datetime:
        s = r["start"]
        return dt_util.as_local(datetime.fromtimestamp(s, dt_util.UTC) if isinstance(s, (int, float)) else s)

    return auswerten([[(zeit(r), r.get("change"), r.get("state")) for r in st.get(e, [])] for e in entitaeten], jetzt)
