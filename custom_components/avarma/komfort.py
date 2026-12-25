"""Komfort: ein einziger „Wärmer/Kälter“-Knopf für Laien (z. B. den Partner).

Die Wärmepumpe lässt sich auf sehr unterschiedliche Arten regeln (feste Vorlauftemperatur, witterungsgeführte
Heizkurve, Raumthermostat, eigene Regelung der Integration). Ein Laie soll davon nichts wissen müssen: Er drückt
„Wärmer“ oder „Kälter“, und die Integration verstellt automatisch den passenden Wert – immer den, der bei der
aktuell genutzten Regelungsart wirkt. So vertragen sich alle Betriebsarten mit demselben Knopf.
"""

from __future__ import annotations

from typing import Any

# Schritt je Knopfdruck und erlaubter Bereich je Pfad. (Schritt, min, max, Faktor-Einheit)
PFADE = {
    # pfad:       (parameter/feld, Schritt je Druck, min, max, Einheit, Klartext)
    "regelung":  ("rg_soll", 0.1, 15.0, 26.0, "°C", "Eigene Regelung folgt der Raumtemperatur"),
    "wp_raum":   ("P05",     0.5, 18.0, 35.0, "°C", "Raumthermostat der Wärmepumpe"),
    "otc":       ("P09",     0.5, -5.0,  5.0, "K",  "Witterungsgeführte Heizkurve (OTC)"),
    "fest":      ("P02",     1.0, 25.0, 75.0, "°C", "Feste Vorlauftemperatur"),
}


def entscheide(regelung_aktiv: bool, room_now: float | None, p67: int | None,
               raum_wp: float | None, p19: int | None) -> str:
    """Welcher Pfad wirkt gerade? Reihenfolge nach „was regelt die Wärme tatsächlich“.

    - Eigene Regelung an und es gibt eine gültige Raumtemperatur → sie folgt dem Raum-Soll.
    - Sonst Raumthermostat der WP (P67) mit vorhandenem WP-Raumfühler → P05.
    - Sonst witterungsgeführte Heizkurve (P19 = 1) → Verschiebung P09.
    - Sonst feste Vorlauftemperatur → P02.
    """
    if regelung_aktiv and room_now is not None:
        return "regelung"
    if p67 and raum_wp is not None:
        return "wp_raum"
    if p19 == 1:
        return "otc"
    return "fest"


def grenze(wert: float, mn: float, mx: float) -> float:
    return max(mn, min(mx, round(wert, 2)))
