"""Günstiger Strom (optional): vier Stufen. 1 PV-Überschuss, 2 Akku, 3 günstiger Netzstrom → mehr heizen und Warmwasser
laden; 4 nichts davon → der Raum darf bis zur Untergrenze abkühlen. Reine Rechenlogik ohne Home Assistant; Ablauf siehe
coordinator._gs_tick.
"""

from __future__ import annotations

SCHALTER = {  # Schlüssel: (Name, Symbol, Grundwert)
    "on": ("Günstiger Strom", "mdi:cash-clock", False),
    "zeit": ("Günstig: feste Zeiten", "mdi:clock-outline", False),
    "preis": ("Günstig: Preissensor", "mdi:currency-eur", False),
    "pv": ("Günstig: PV-Überschuss", "mdi:solar-power", False),
    "akku": ("Günstig: Akku-Ladung zählt als Überschuss", "mdi:home-battery", False),
    "akku_an": ("Günstig: Akku-Strom nutzen", "mdi:home-battery-outline", False),
    "akku_ww": ("Günstig: Warmwasser auch aus dem Akku", "mdi:water-boiler", False),
    "prognose": ("Günstig: PV-Prognose beachten", "mdi:weather-sunny-alert", True),
    "sparen": ("Günstig: sonst sparsam heizen", "mdi:leaf", True),
    "heizen": ("Günstig: Heizung verschieben", "mdi:radiator", True),
    "ww": ("Günstig: Warmwasser anheben", "mdi:water-boiler", False),
    "nacht_aus": ("Günstig: Nachtmodus aussetzen", "mdi:weather-night", False),
}
ZAHLEN = {  # Schlüssel: (Name, Einheit, min, max, Schritt, Grundwert)
    "raum_pv": ("PV-Überschuss: Raum wärmer", "K", 0, 3, 0.1, 1.0),
    "raum_akku": ("Akku: Raum wärmer", "K", 0, 3, 0.1, 0.5),
    "akku_soc": ("Akku: ab Ladestand", "%", 20, 100, 1, 70),
    "raum_plus": ("Günstig: Raum wärmer", "K", 0, 3, 0.1, 1.0),
    "raum_sonne": ("Günstig: Raum wärmer bei Sonnenprognose", "K", 0, 3, 0.1, 0.0),
    "sonne_kwh": ("Sonniger Tag ab Prognose", "kWh", 1, 300, 1, 30),
    "raum_minus": ("Teuer: Raum kühler", "K", 0, 3, 0.1, 0.5),
    "raum_min": ("Raum nie kühler als", "°C", 16, 24, 0.1, 20.0),
    "kurve_k": ("Günstig: Vorlauf je K Raum", "K", 0.5, 4, 0.1, 2.0),
    "rampe_hoch": ("Günstig: Anheben je 30 min", "K", 0.5, 3, 0.5, 2.0),
    "rampe_runter": ("Günstig: Absenken je 30 min", "K", 0.5, 2, 0.5, 0.5),
    "ww_soll": ("Günstig: Warmwasser-Soll", "°C", 30, 65, 1, 50),
    "preis_guenstig": ("Günstig: Preis bis", None, -100, 200, 0.001, 0.2),
    "preis_teuer": ("Teuer: Preis ab", None, -100, 200, 0.001, 0.3),
    "pv_w": ("Günstig: PV-Überschuss ab", "W", 200, 10000, 50, 1500),
    "pv_min": ("Günstig: PV-Überschuss seit", "min", 5, 60, 5, 15),
    "dauer": ("Günstig: Mindestdauer je Stufe", "min", 10, 180, 5, 30),
}
ZEITEN = {  # Beginn = Ende → Fenster aus
    "von1": ("Günstig: Zeit 1 von", "00:00"), "bis1": ("Günstig: Zeit 1 bis", "05:00"),
    "von2": ("Günstig: Zeit 2 von", "00:00"), "bis2": ("Günstig: Zeit 2 bis", "00:00"),
}
NAMEN = {"aus": "aus", "pv": "PV-Überschuss", "akku": "Akku", "netz": "günstiger Netzstrom", "normal": "normal", "teuer": "sparen"}
QUELLEN = ("pv", "akku", "netz")  # Reihenfolge = Vorrang
SOC_HALTEN = 5        # %: so weit darf der Ladestand unter die Grenze, bevor die Akku-Stufe endet
AKKU_NETZ_W = 500     # W Netzbezug im Mittel trotz Akku-Stufe: der Akku liefert nicht (Reserve, Leistungsgrenze)
AKKU_PAUSE_S = 7200
PV_HALTEN = 0.6   # bleibt an, solange der Überschuss (ohne WP gerechnet) mindestens 60 % der Schwelle hat
RAMPE_RAUM = 0.3  # K: so weit vor der Komfortgrenze läuft die Verschiebung sanft aus


def standard() -> dict:
    return {**{k: v[2] for k, v in SCHALTER.items()}, **{k: v[5] for k, v in ZAHLEN.items()},
            **{k: v[1] for k, v in ZEITEN.items()}, "stufe": "aus", "seit": 0.0, "log": []}


def minuten(t: str) -> int:
    h, m = str(t).split(":")[:2]
    return int(h) * 60 + int(m)


def im_fenster(von: str, bis: str, jetzt: int) -> bool:
    """Ende ausschließlich; über Mitternacht erlaubt; gleich = Fenster aus."""
    a, b = minuten(von), minuten(bis)
    if a == b:
        return False
    return a <= jetzt < b if a < b else (jetzt >= a or jetzt < b)


def zeit_aktiv(gs: dict, jetzt: int) -> bool:
    return im_fenster(gs["von1"], gs["bis1"], jetzt) or im_fenster(gs["von2"], gs["bis2"], jetzt)


def ueberschuss(netz: float | None, akku: float, wp: float, akku_zaehlt: bool) -> float | None:
    """PV-Überschuss in W, gerechnet als liefe die WP nicht (sonst schaltet sie sich durch den eigenen Verbrauch ab).

    netz + = Bezug, akku + = Laden. Akku-Entladung zählt immer dagegen, Laden nur auf Wunsch dazu.
    """
    if netz is None:
        return None
    return wp - netz + (akku if akku_zaehlt else min(akku, 0.0))


def pv_aktiv(bisher: bool, mittel: float | None, grenze: float) -> bool:
    return mittel is not None and mittel >= (grenze * PV_HALTEN if bisher else grenze)


def sonne_naechste(stunde: int, rest_heute: float | None, morgen: float | None, ab: int) -> float | None:
    """PV-Prognose in kWh für den nächsten Sonnenschein: bis zur Stunde `ab` der Rest von heute, danach morgen."""
    return rest_heute if stunde < ab else morgen


def akku_bereit(bisher: bool, soc: float | None, gs: dict, sonne: float | None) -> bool:
    """Ladestand hoch genug und (wenn gewünscht) laut Prognose bald wieder voll. Ohne Prognosewert lieber nicht."""
    if soc is None or soc < gs["akku_soc"] - (SOC_HALTEN if bisher else 0):
        return False
    return not gs["prognose"] or (sonne is not None and sonne >= gs["sonne_kwh"])


def stufe(gs: dict, zeit: bool, preis: float | None, pv: bool, akku: bool, sonnig: bool, daten: bool = True,
          ) -> tuple[str, str, list[str], float]:
    """(Stufe, Grund, zutreffende Quellen, Raum wärmer um K). Es gilt die erste Quelle, überheizt wird mit dem größten Wert."""
    q: list[tuple[str, str, float]] = []
    if gs["pv"] and pv:
        q.append(("pv", "Sonne übrig, die WP nutzt den PV-Überschuss", gs["raum_pv"]))
    if gs["akku_an"] and akku:
        q.append(("akku", "Akku gut geladen" + (", Sonne kommt laut Prognose nach" if gs["prognose"] else ""), gs["raum_akku"]))
    billig = ("günstige Uhrzeit" if gs["zeit"] and zeit else
              "Preis niedrig" if gs["preis"] and preis is not None and preis <= gs["preis_guenstig"] else None)
    warten = bool(billig and sonnig and gs["prognose"])
    if billig and (not warten or gs["raum_sonne"] > 0):
        q.append(("netz", f"{billig}, aber bald kommt Sonne: nur wenig überheizen" if warten else billig,
                  gs["raum_sonne"] if warten else gs["raum_plus"]))
    if q:
        return q[0][0], q[0][1], [x[0] for x in q], max(x[2] for x in q)
    if billig:
        return "normal", f"{billig}, aber bald kommt Sonne: Platz für PV-Strom lassen", [], 0.0
    if not any(gs[k] for k in ("pv", "akku_an", "zeit", "preis")):
        return "normal", "keine Stromquelle eingeschaltet", [], 0.0
    if gs["preis"] and preis is None:
        return "normal", "Preissensor liefert nichts", [], 0.0
    if not daten:
        return "normal", "Sensoren liefern nichts", [], 0.0
    if gs["preis"] and preis < gs["preis_teuer"]:
        return "normal", "Preis dazwischen", [], 0.0
    if not gs["sparen"]:
        return "normal", "kein günstiger Strom", [], 0.0
    return "teuer", "kein günstiger Strom, Raum darf bis zur Untergrenze abkühlen", [], 0.0


def untergrenze(gs: dict, soll: float) -> float:
    """So kühl darf der Raum werden: höchstens „kühler um“ unter Soll und nie unter die feste Untergrenze."""
    return min(soll, max(soll - gs["raum_minus"], gs["raum_min"]))


def baustein(st: str, gs: dict, raum: float | None, soll: float, plus: float) -> float:
    """Verschiebung der Heizkurve in K; läuft aus, wenn der Raum die erlaubte Grenze erreicht."""
    if st in QUELLEN:
        v, rest = plus * gs["kurve_k"], None if raum is None else soll + plus - raum
    elif st == "teuer":
        lo = untergrenze(gs, soll)
        v, rest = -(soll - lo) * gs["kurve_k"], None if raum is None else raum - lo
    else:
        return 0.0
    if rest is not None:
        v *= max(0.0, min(1.0, rest / RAMPE_RAUM))
    return round(v, 1) + 0.0


def band(raum: float | None, soll: float, gs: dict) -> float | None:
    """Raumwert für die Raum-Nachführung: innerhalb der gewollten Schwankung gilt der Raum als passend, außerhalb
    zählt nur, was darüber bzw. darunter liegt. So lernt sie die Verschiebung nicht wieder weg."""
    if raum is None:
        return None
    hoch = max([0.0] + [gs[w] for an, w in (("pv", "raum_pv"), ("akku_an", "raum_akku"), ("zeit", "raum_plus"), ("preis", "raum_plus"))
                        if gs[an]])
    tief = soll - untergrenze(gs, soll) if gs["sparen"] else 0.0
    if raum > soll + hoch:
        return round(raum - hoch, 2)
    if raum < soll - tief:
        return round(raum + tief, 2)
    return soll


def ww_ziel(gs: dict, p35: float | None) -> int:
    """Angehobenes Warmwasser-Soll, höchstens P35 (darüber heizt nur der Heizstab)."""
    z = int(gs["ww_soll"])
    return min(z, int(p35)) if p35 else z
