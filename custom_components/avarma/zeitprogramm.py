"""Zeitprogramm (Schaltuhr): zu festen Uhrzeiten die Betriebsart setzen oder die WP ein-/ausschalten.

Jeder Eintrag: {"id", "aktiv", "zeit": "HH:MM", "tage": [0..6] (Mo = 0), "aktion": Schlüssel aus AKTIONEN}.
Geschaltet wird nach der Uhr von Home Assistant (nicht der WP-Uhr). Die Zeitsteuerung am Display der WP wird
dafür nicht gebraucht (sie blieb bei Nutzern beim Umschalten hängen).
"""

from __future__ import annotations

from datetime import datetime, timedelta
import re
import uuid

from .const import REG_MODE, REG_ON

# Schlüssel → (Register, Wert, Name)
AKTIONEN: dict[str, tuple[int, int, str]] = {
    "heizen": (REG_MODE, 2, "Heizen"),
    "heizen_ww": (REG_MODE, 3, "Heizen + Warmwasser"),
    "ww": (REG_MODE, 1, "Warmwasser"),
    "aus": (REG_ON, 0, "Wärmepumpe aus"),
    "ein": (REG_ON, 1, "Wärmepumpe ein"),
}
TAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
OHNE_WW = {"heizen", "aus"}   # danach lädt die WP den Speicher nicht mehr
MIT_WW = {"heizen_ww", "ww"}
AUFSCHUB_S = 60 * 60          # laufende WW-Ladung/Legionellenschaltung höchstens so lange abwarten
FROST_GRENZE = 0.0            # „Wärmepumpe aus“ wird darunter (Außenfühler der WP) nicht ausgeführt
MAX_EINTRAEGE = 30
NACHHOLEN_TAGE = 7  # beim Einschalten/Neustart: letzter fälliger Stand je Register aus den letzten 7 Tagen
_ZEIT = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")


def pruefen(eintraege: list) -> list[dict]:
    """Einträge prüfen und vereinheitlichen; ungültige Einträge → ValueError mit verständlicher Meldung."""
    if not isinstance(eintraege, list):
        raise ValueError("Einträge müssen eine Liste sein")
    if len(eintraege) > MAX_EINTRAEGE:
        raise ValueError(f"Höchstens {MAX_EINTRAEGE} Schaltzeiten")
    out = []
    for e in eintraege:
        if not isinstance(e, dict):
            raise ValueError("Ungültiger Eintrag")
        zeit = str(e.get("zeit", "")).strip()
        if len(zeit) == 4 and zeit[1] == ":":
            zeit = "0" + zeit
        if not _ZEIT.match(zeit):
            raise ValueError(f"Ungültige Uhrzeit „{zeit}“ (Format HH:MM)")
        aktion = e.get("aktion")
        if aktion not in AKTIONEN:
            raise ValueError(f"Unbekannte Aktion „{aktion}“")
        tage = sorted({int(t) for t in (e.get("tage") if e.get("tage") is not None else range(7)) if 0 <= int(t) <= 6})
        out.append({"id": str(e.get("id") or uuid.uuid4().hex[:8]), "aktiv": bool(e.get("aktiv", True)),
                    "zeit": zeit, "tage": tage, "aktion": aktion})
    return sorted(out, key=lambda x: x["zeit"])


def _termine(eintraege: list[dict], von: datetime, bis: datetime):
    """Alle Schaltzeitpunkte aktiver Einträge in [von, bis), chronologisch: (Zeitpunkt, Eintrag)."""
    out = []
    tag = von.replace(hour=0, minute=0, second=0, microsecond=0)
    while tag < bis:
        for e in eintraege:
            if not e["aktiv"] or tag.weekday() not in e["tage"] or e["aktion"] not in AKTIONEN:  # alte Einträge (Kühlen) überspringen
                continue
            h, m = map(int, e["zeit"].split(":"))
            t = tag.replace(hour=h, minute=m)
            if von <= t < bis:
                out.append((t, e))
        tag += timedelta(days=1)
    return sorted(out, key=lambda x: x[0])


def naechste(eintraege: list[dict], jetzt: datetime) -> tuple[datetime, dict] | None:
    t = _termine(eintraege, jetzt + timedelta(seconds=1), jetzt + timedelta(days=8))
    return t[0] if t else None


def faellig(eintraege: list[dict], von: datetime, bis: datetime) -> list[tuple[datetime, dict]]:
    return _termine(eintraege, von, bis)


def letzter_stand(eintraege: list[dict], jetzt: datetime) -> dict[int, tuple[datetime, dict]]:
    """Je Register (Betriebsart, Ein/Aus) die zuletzt fällige Schaltung der letzten Tage – zum Nachholen."""
    stand: dict[int, tuple[datetime, dict]] = {}
    for t, e in _termine(eintraege, jetzt - timedelta(days=NACHHOLEN_TAGE), jetzt + timedelta(seconds=1)):
        stand[AKTIONEN[e["aktion"]][0]] = (t, e)
    return stand


def text(e: dict) -> str:
    tage = e["tage"]
    wann = "täglich" if len(tage) == 7 else "Mo–Fr" if tage == [0, 1, 2, 3, 4] else "Sa, So" if tage == [5, 6] else ", ".join(TAGE[t] for t in tage)
    return f"{e['zeit']} ({wann}) → {AKTIONEN[e['aktion']][2]}"


def stand_zur_stunde(eintraege: list[dict], wochentag: int, stunde: int) -> str | None:
    """Welche Betriebsart laut Plan an diesem Wochentag zu dieser vollen Stunde gilt (None = Plan legt keine fest)."""
    ref = datetime(2026, 1, 5) + timedelta(days=wochentag, hours=stunde, minutes=1)  # 05.01.2026 ist ein Montag
    stand = letzter_stand(eintraege, ref)
    an = stand.get(REG_ON)
    if an and an[1]["aktion"] == "aus":
        return "aus"
    m = stand.get(REG_MODE)
    return m[1]["aktion"] if m else None


def legionellen_konflikt(eintraege: list[dict], stunde: int) -> list[int]:
    """Wochentage, an denen die Legionellen-Startstunde in eine Zeit ohne Warmwasser fällt."""
    return [d for d in range(7) if stand_zur_stunde([e for e in eintraege if e["aktiv"]], d, stunde) in OHNE_WW]
