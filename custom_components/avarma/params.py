# Avarma / Hofman Parameterliste – Display-Nummerierung, Display-Skalierung (abgeglichen mit Fotos 19.10.2026)
# Namen, Bedeutung, Bereiche und Werkswerte nach der Hofman-Werksliste 9 kW (PCB V15.18, Controller V2.18), Stand 24.11.2026
# (P, scale, unit, min, max, level U=Benutzer(Code 99, blau)/T=Techniker(weiß)/X=gesperrt, group, name, Erklärung)
# WP-Software ab 15.25 (Hofman-Tabelle V15.25, abgeglichen mit Display und Download einer 15.25-Anlage, 23.12.2026):
# P34/P66 = C1-Pumpe Handbetrieb/-drehzahl, P137/P138 = PFC, P139–P143 = Ventiltakte/Hochdruckschwellen auf 8327–8331
ADDR_1525 = {34: 6667, 66: 6668, 137: 6673, 138: 6674, 139: 8327, 140: 8328, 141: 8329, 142: 8330, 143: 8331}
SW_1525 = 3  # Wert von coordinator.alt / ist_alt() für WP-Software ab 15.19 (Tabelle 15.25)


def addr(p, alt: int = 0):
    if alt == SW_1525 and p in ADDR_1525: return ADDR_1525[p]
    if p in (0, 1): return 8192 + p
    if 2 <= p <= 5: return 4096 + p          # Steuerblock: P02..P05 = 4098..4101
    if 6 <= p <= 104: return 8190 + p
    if p in (105, 106): return 8194 + (p - 105)
    if 107 <= p <= 120: return 8188 + p
    if 121 <= p <= 152: return 8190 + p
    if 201 <= p <= 208: return 4864 + (p - 201)   # SG-Ready PSG1..8
    raise ValueError(p)

G_HEIZ = "Heizen & Heizkurve"; G_WW = "Warmwasser & Legionellen"; G_NACHT = "Nachtmodus"; G_PUMPE = "Pumpen & Durchfluss"
G_EHZ = "E-Heizung & 2. Wärmeerzeuger"; G_ESTR = "Estrichtrocknung"; G_SYS = "System & Funktionen"; G_ABT = "Abtauung"
G_KOMP = "Kompressor"; G_LUEF = "Lüfter"; G_EEV = "Expansionsventil / EVI / Überhitzung"; G_SCHUTZ = "Schutzfunktionen"; G_SONST = "Sonstige"

P = [
 (0, 1, None, 0, 10, 'X', G_SYS, 'Ein/Aus (Parameterspiegel)', 'Spiegel von Ein/Aus (0 = aus, 1 = ein). Schalten über den EIN/AUS-Knopf.'),
 (1, 1, None, 0, 10, 'X', G_SYS, 'Betriebsart (Parameterspiegel)', '0 Aus, 1 Warmwasser, 2 Heizen, 3 Heizen+WW, 4 Kühlen, 5 Kühlen+WW. Umschalten über „Betriebsart“.'),
 (2, 1, '°C', 25, 75, 'U', G_HEIZ, 'Vorlauf-Soll Heizen', 'Ziel-Vorlauftemperatur im Heizbetrieb (ohne Heizkurve). Nach einem Neustart der WP evtl. wieder 45 °C.'),
 (3, 1, '°C', 7, 25, 'U', G_HEIZ, 'Soll Kühlen', 'Ziel-Vorlauftemperatur im Kühlbetrieb.'),
 (4, 1, '°C', 25, 70, 'U', G_WW, 'Warmwasser-Soll', 'Zieltemperatur des Warmwasserspeichers. Der Kompressor heizt höchstens bis P35, darüber nur die E-Heizung.'),
 (5, 1, '°C', 18, 35, 'U', G_HEIZ, 'Raum-Soll', 'Raum-Solltemperatur, in der Smart-Life-App „R1_setting“ (steht dort bei Nachtmodus Ein/Aus, hat aber nichts mit dem Nachtmodus zu tun). Nur mit Raumfühler/Thermostat (P67) wirksam.'),
 (6, 0.1, 'K', 1, 15, 'U', G_HEIZ, 'Hysterese Heizen/Kühlen', 'Um so viel muss der Vorlauf unter den Sollwert fallen, bis die WP wieder startet. Größer = weniger Takte, aber größere Schwankung.'),
 (7, 0.1, 'K', 1, 15, 'U', G_WW, 'Hysterese Warmwasser', 'Einschalt-Differenz für die Warmwasserbereitung.'),
 (8, 0.1, '°C', 15, 70, 'U', G_HEIZ, 'Heizkurve: max. Vorlauf', 'Höchster Vorlauf der Heizkurve (AU) am kalten Ende, bestimmt damit die Steigung. Untergrenze der Kurve ist P146.'),
 (9, 0.1, 'K', -10, 10, 'U', G_HEIZ, 'Heizkurve: Verschiebung', 'Parallelverschiebung der Heizkurve (+ = wärmer, − = kühler).'),
 (10, 1, 'd', 1, 99, 'U', G_WW, 'Legionellen: Intervall', 'Alle wie viele Tage die Legionellenschaltung läuft.'),
 (11, 1, 'h', 0, 23, 'U', G_WW, 'Legionellen: Startzeit', 'Uhrzeit (Stunde) des Legionellenprogramms.'),
 (12, 1, 'min', 5, 99, 'U', G_WW, 'Legionellen: Dauer', 'Haltezeit auf Legionellentemperatur.'),
 (13, 0.1, '°C', 50, 70, 'U', G_WW, 'Legionellen: Temperatur', 'Zieltemperatur der Legionellenschaltung.'),
 (14, 1, None, 0, 2, 'U', G_WW, 'Legionellen: Modus', '0 = automatisch, 1 = manuell, 2 = ungültig (aus).'),
 (15, 1, 'h', 0, 23, 'U', G_NACHT, 'Nachtmodus Start', 'Stunde, ab der der leise Nachtmodus gilt.'),
 (16, 1, 'h', 0, 23, 'U', G_NACHT, 'Nachtmodus Ende', 'Stunde, bis zu der der Nachtmodus gilt.'),
 (17, 1, None, 0, 1, 'U', G_NACHT, 'Nachtmodus aktiv', '0 = aus, 1 = ein. Im Nachtmodus reduziert die WP Kompressor- und Lüfterleistung (leiser).'),
 (18, 1, None, 0, 1, 'U', G_WW, 'Reserve', 'Laut Werksliste Reserve ohne Funktion (0 = ungültig, 1 = gültig). ⚠️ Modbus-Protokoll (TDB 24.11.2025) nennt hier „DHW AU function“ (Warmwasser nach Heizkurve); beim Nutzer steht 1.'),
 (19, 1, None, 0, 1, 'U', G_HEIZ, 'Heizkurve (AU) aktiv', '1 = Vorlauf wird nach Außentemperatur geführt (Heizkurve), 0 = fester Vorlauf-Soll P02.'),
 (20, 1, None, 0, 2, 'U', G_PUMPE, 'Umwälzpumpe Betriebsart', '0 = Pumpe läuft durch, 1 = Pumpe stoppt bei erreichter Temperatur, 2 = 15 min aus / 1 min an.'),
 (21, 1, 'min', 5, 50, 'U', G_PUMPE, 'Pumpe Frostschutz-Intervall', 'Intervall, in dem die Pumpe bei Stillstand zum Frostschutz läuft.'),
 (22, 0.1, '°C', -30, 20, 'U', G_EHZ, 'E-Heizung Heizen: Start unter', 'Unter dieser Außentemperatur darf die Zusatzheizung (E2) beim Heizen zuschalten.'),
 (23, 0.1, '°C', -30, 20, 'U', G_EHZ, 'E-Heizung WW: Start unter', 'Unter dieser Außentemperatur darf die Zusatzheizung (E1) beim Warmwasser zuschalten.'),
 (24, 0.1, 'K', 1, 15, 'U', G_EHZ, 'E-Heizung: Zuschalt-Offset', 'Temperatur-Offset, ab dem der Heizstab zugeschaltet wird (Werksliste: „Electrical heater active temp offset value“).'),
 (25, 0.1, '°C', -15, 5, 'T', G_SCHUTZ, 'Frostschutz-Temperatur', 'Frostschutz-Temperatur für Heizen/Kühlen: darunter startet der Frostschutz.'),
 (26, 1, None, 0, 5, 'T', G_PUMPE, 'Durchflussmesser-Modell', 'Typ des eingebauten Durchflussmessers (Werksliste: „Water Flow Meter Model“). Nicht ändern. ⚠️ Modbus-Protokoll (TDB 24.11.2025) nennt hier „Defrost Interval Multiplier“ (0 = keine Abtauung, 1–4 = Intervall ×4). Welche Bedeutung für diese Firmware gilt, ist offen – nicht ändern.'),
 (27, 1, 'min', 15, 99, 'T', G_ABT, 'Abtau: erstes Intervall', 'Werksliste: „First Defrost Interval“ – Zeit bis zur ersten Abtauung. Beobachtet: wirkt wohl auch als Mindestabstand zwischen weiteren Abtauungen. Modbus-Protokoll (TDB 24.11.2025): „defrost cycle“, 15–99 min.'),
 (28, 1, None, 0, 1, 'T', G_ABT, 'Abtaumodus', '0 = automatisch. 1 = Abtauung manuell auslösen (springt danach auf 0).'),
 (29, 0.1, '°C', -8, 5, 'T', G_ABT, 'Abtau-Start Lamellentemp.', 'Lamelle (Tc) muss unter diesen Wert fallen, damit abgetaut wird.'),
 (30, 0.1, '°C', 5, 30, 'T', G_ABT, 'Abtau-Ende Lamellentemp.', 'Abtauung endet, wenn die Lamelle diese Temperatur erreicht.'),
 (31, 1, 'min', 2, 20, 'T', G_ABT, 'Abtau: max. Dauer', 'Abtauung wird spätestens nach dieser Zeit beendet.'),
 (32, 1, None, 0, 4, 'T', G_EEV, 'EEV Regelart', '0 keine, 1 Prüfung (Check), 2 manuell, 3 Sauggas-Überhitzung, 4 Heißgas-Überhitzung.'),
 (33, 1, 'P', 50, 480, 'T', G_EEV, 'EEV manuell Heizen', 'Feste Ventilöffnung im manuellen Modus (Heizen).'),
 (34, 1, 'P', 50, 480, 'T', G_EEV, 'EEV manuell Kühlen', 'Feste Ventilöffnung im manuellen Modus (Kühlen). Achtung: Display zeigt 0, Register liest 400.'),
 (35, 0.1, '°C', 0, 70, 'T', G_WW, 'WW: Kompressor-Obergrenze', 'Im Warmwasserbetrieb höchste Wassertemperatur, bis zu der der Kompressor läuft; darüber nur E-Heizung.'),
 (36, 1, 'min', 0, 999, 'T', G_EHZ, 'Verzögerung Kompressor → E1', 'Wartezeit zwischen Kompressorstart und Heizstab E1 (laut Werksliste reserviert).'),
 (37, 0.1, 'K', 2, 15, 'T', G_LUEF, 'Lüfter: Temperaturdifferenz Heizen', 'Temperaturdifferenz für die Drehzahlregelung des DC-Lüfters im Heizbetrieb.'),
 (38, 0.1, 'K', 3, 18, 'T', G_LUEF, 'Lüfter: Temperaturdifferenz Kühlen', 'Temperaturdifferenz für die Drehzahlregelung des DC-Lüfters im Kühlbetrieb.'),
 (39, 1, None, 0, 999, 'X', G_KOMP, 'Kompressormodell', 'Kompressormodell (Werksliste: Reserve). NICHT ändern.'),
 (40, 1, None, 0, 1, 'T', G_KOMP, 'Kompressorfrequenz: Automatik', '0 = manuell (feste Frequenz P97), 1 = automatisch.'),
 (41, 1, 'Hz', 10, 100, 'T', G_KOMP, 'Ölrückführung Frequenz', 'Frequenz für die periodische Ölrückführung.'),
 (42, 0.1, 'A', 1, 50, 'T', G_SCHUTZ, 'Strom: Frequenzbegrenzung ab', 'Ab diesem Kompressorstrom wird die Frequenz begrenzt (nicht weiter erhöht).'),
 (43, 0.1, 'A', 1, 50, 'T', G_SCHUTZ, 'Strom: Frequenzabsenkung ab', 'Ab diesem Strom wird die Frequenz reduziert.'),
 (44, 0.1, 'A', 1, 50, 'T', G_SCHUTZ, 'Strom: Abschaltung ab', 'Ab diesem Strom schaltet der Kompressor ab.'),
 (45, 1, 'Hz', 50, 120, 'T', G_KOMP, 'Kompressor max. Frequenz', 'Höchste Kompressorfrequenz (Leistungsgrenze, auch beim Abtauen wirksam).'),
 (46, 1, 'Hz', 0, 90, 'T', G_KOMP, 'Kompressor min. Frequenz', 'Niedrigste Frequenz. Kleiner = weiter herunter modulieren = weniger Takten.'),
 (47, 1, 'Hz', 30, 90, 'T', G_ABT, 'Abtau-Frequenz', 'Kompressorfrequenz während der Abtauung.'),
 (48, 1, '%', 2, 10, 'T', G_KOMP, 'Warmwasser max. Frequenz', 'Höchste Frequenz im Warmwasserbetrieb (Werksliste: „DHW maximum frequency“, 2–10, Einheit dort Hz – Bedeutung als Stufe/Faktor unklar). Modbus-Protokoll (TDB 24.11.2025): 2–10 = Prozentsatz der höchsten eingestellten Frequenz.'),
 (49, 1, None, 0, 10, 'T', G_EEV, 'Heißgas-Überhitzung P-Faktor', 'Proportional-Koeffizient der Heißgas-Überhitzungsregelung.'),
 (50, 1, None, 0, 20, 'T', G_EEV, 'Heißgas-Überhitzung D-Faktor', 'Differential-Koeffizient der Heißgas-Überhitzungsregelung.'),
 (51, 0.1, 'bar', 20, 45, 'T', G_SCHUTZ, 'Hochdruck: keine Frequenzerhöhung ab', 'Ab diesem Hochdruck keine Frequenzerhöhung mehr.'),
 (52, 0.1, 'bar', 20, 45, 'T', G_SCHUTZ, 'Hochdruck: Sperre aufheben ab', 'Unter diesem Hochdruck darf die Frequenz wieder steigen.'),
 (53, 0.1, 'bar', 20, 45, 'T', G_SCHUTZ, 'Hochdruck-Abschaltung', 'Schutzabschaltung bei zu hohem Druck.'),
 (54, 0.1, 'bar', 0.1, 1.0, 'T', G_SCHUTZ, 'Niederdruck-Abschaltung', 'Schutzabschaltung bei zu niedrigem Druck.'),
 (55, 0.1, 'bar', 1, 10, 'T', G_SCHUTZ, 'Hochdruck-Schutz Hysterese', 'Rückschaltdifferenz Hochdruckschutz.'),
 (56, 0.01, 'bar', 0.1, 5, 'T', G_SCHUTZ, 'Niederdruck-Schutz Hysterese', 'Rückschaltdifferenz Niederdruckschutz.'),
 (57, 1, '°C', 100, 125, 'T', G_SCHUTZ, 'Heißgas-Schutztemperatur', 'Abschaltung bei zu hoher Druckgastemperatur (Td).'),
 (58, 0.1, 'K', 3, 8, 'T', G_PUMPE, 'Pumpe Regel-Spreizung', 'Auf diese Spreizung VL–RL regelt die drehzahlgeregelte Pumpe C1.'),
 (59, 1, '×10 %', 2, 8, 'T', G_PUMPE, 'Pumpe Mindestdrehzahl', 'Untere Drehzahl der PWM-Pumpe, 2–8 (8 = 80 %).'),
 (60, 1, '×10 U/min', 40, 150, 'T', G_LUEF, 'Lüfter max. Drehzahl', 'Höchste Drehzahl des DC-Lüfters in 10 U/min (63 = 630 U/min, Bereich 400–1500).'),
 (61, 1, 'L/min', 3, 80, 'T', G_PUMPE, 'Mindestdurchfluss', 'Unter diesem Durchfluss → Fehler E15. Nicht ohne Grund absenken.'),
 (62, 1, None, 0, 2, 'U', G_SYS, 'Heizen/Kühlen-Auswahl', '0 = Heizen und Kühlen, 1 = nur Kühlen, 2 = nur Heizen.'),
 (63, 1, None, 0, 1, 'U', G_WW, 'Warmwasserfunktion', '0 = kein Warmwasserspeicher, 1 = WW-Bereitung aktiv.'),
 (64, 1, 'P', 0, 480, 'T', G_EEV, 'EEV Mindestöffnung', 'Kleinste Öffnung des Expansionsventils.'),
 (65, 1, None, 0, 1, 'U', G_PUMPE, 'Pumpe C2 Funktion', '0 = Zusatzpumpe, 1 = Heizkreis-Umwälzpumpe.'),
 (66, 1, None, 0, 1, 'T', G_SYS, 'Wärmequelle (Auswahl)', 'Werksliste: „Selected heat source“, 0–1. Modbus-Protokoll (TDB 24.11.2025): „Water source air cooling option“.'),
 (67, 1, None, 0, 1, 'U', G_SYS, 'Raumthermostat', '0 = kein Raumthermostat, 1 = Thermostat-Eingang aktiv.'),
 (68, 1, None, 0, 5, 'T', G_PUMPE, 'Durchflussschalter-Auswahl', 'Werksliste: „Flow switch selection“, 0–5. Nur mit Hersteller-Freigabe ändern.'),
 (69, 1, None, 0, 3, 'T', G_LUEF, 'Lüftertyp', '0 = AC, 1 = erster DC, 2 = zweiter DC, 3 = zwei DC-Lüfter.'),
 (70, 1, None, 0, 1, 'T', G_SYS, 'Wiederanlauf nach Stromausfall', '0 = aus, 1 = WP läuft nach Stromausfall im letzten Zustand weiter.'),
 (71, 1, None, 0, 1, 'T', G_LUEF, 'Lüftersteuerung', '1 = automatisch, 0 = manuell mit P72 (Vereisungsgefahr!).'),
 (72, 1, '×10 U/min', 40, 150, 'T', G_LUEF, 'Lüfter manuelle Drehzahl', 'Nur bei P71 = 0. Feste Lüfterdrehzahl in 10 U/min (40 = 400 U/min).'),
 (73, 1, None, 0, 1, 'T', G_SCHUTZ, 'Drucksensor/Druckschalter', '0 = Drucksensor, 1 = Druckschalter.'),
 (74, 0.1, '°C', 50, 125, 'T', G_EEV, 'EVI: zuschalten ab Heißgastemperatur', 'Ab dieser Heißgas-(Druckgas-)Temperatur wird die Zwischeneinspritzung (EVI) aktiv. ⚠️ Modbus-Protokoll (TDB 24.11.2025) nennt hier „Enthalpy injection valve control mode“ (0–3); der Wert 55 passt nur zur Werksliste.'),
 (75, 1, None, 0, 1, 'T', G_EEV, 'Unterkühlungs-EEV Heizen aktiv', 'Regelung des Unterkühlungs-Expansionsventils im Heizbetrieb: 0 = aus, 1 = ein. ⚠️ Modbus-Protokoll (TDB 24.11.2025): „EVI valve initial opening heating“ (40–480).'),
 (76, 0.1, None, 12, 50, 'T', G_EEV, 'Heißgas-Überhitzung Soll', 'Ziel-Überhitzung des Heißgases (Werksliste: „Discharge superheat“). ⚠️ Modbus-Protokoll (TDB 24.11.2025): „EVI valve initial opening cooling“ (40–480); der Wert 17 passt nur zur Werksliste.'),
 (77, 1, 'P', 60, 480, 'T', G_EEV, 'Unterkühlung max. Öffnung (Heißgas > 100 °C)', 'Größte Öffnung des Unterkühlungsventils, wenn die Heißgastemperatur über 100 °C liegt. ⚠️ Modbus-Protokoll (TDB 24.11.2025): „Spray enthalpy valve superheat (heating)“ (−5…10 °C); der Wert 200 passt nur zur Werksliste.'),
 (78, 1, 'P', 60, 480, 'T', G_EEV, 'Unterkühlung max. Öffnung (Heißgas 90–100 °C)', 'Größte Öffnung des Unterkühlungsventils bei Heißgastemperatur über 90 bis 100 °C. ⚠️ Modbus-Protokoll (TDB 24.11.2025): „Spray enthalpy valve superheat (cooling)“; der Wert 180 passt nur zur Werksliste.'),
 (79, 1, 'P', 60, 480, 'T', G_EEV, 'Unterkühlung max. Öffnung (Heißgas ≤ 90 °C)', 'Größte Öffnung des Unterkühlungsventils bei Heißgastemperatur bis 90 °C. Früher hier fälschlich als WLAN-Upload-Intervall gedeutet. ⚠️ Modbus-Protokoll (TDB 24.11.2025): „WIFI data upload cycle“ (s); der Wert 150 = Werkswert der Werksliste.'),
 (80, 0.1, None, 0, 10, 'T', G_KOMP, 'Mindestfrequenz-Berechnung', 'Koeffizient zur Berechnung der niedrigsten Kompressorfrequenz (Werksliste: Reserve).'),
 (81, 1, None, 0, 3, 'T', G_EHZ, 'E1/E2 Funktion', '0 = E-Zusatzheizung, 1 = zweiter Wärmeerzeuger, 2 = mit E-Heizer, 3 = mit Kessel.'),
 (82, 0.1, '°C', -30, 20, 'T', G_EHZ, '2. Wärmeerzeuger (Hilfsmodus): Start unter', 'Unter dieser Außentemperatur wird im Hilfsmodus die Zusatzquelle (E2, E1) freigegeben.'),
 (83, 1, None, 0, 3, 'T', G_WW, 'WW-Zirkulationspumpe Betrieb', '0 = nein, 1 = Zeit, 2 = Temperaturdifferenz, 3 = Zeit + Temperaturdifferenz (nur bei P88 = 1).'),
 (84, 0.1, 'K', 4, 20, 'T', G_WW, 'WW-Zirkulation Differenz', 'Einschaltdifferenz der Zirkulationspumpe.'),
 (85, 0.1, '°C', 0, 20, 'T', G_ABT, 'Abtau: Außentemperatur-Grenze', 'Werksliste: „Defrost ambient temperature“. Über dieser Außentemperatur taut die WP nicht selbst ab (Community-Tipp: 15 °C).'),
 (86, 0.1, 'K', 0, 20, 'T', G_ABT, 'Abtau ΔT Außen–Lamelle (≥ −7 °C)', 'Geforderte Differenz Außenluft–Lamelle (ΔT1) für den Abtaustart bei Außentemperatur ≥ −7 °C.'),
 (87, 1, None, 0, 0, 'X', G_SYS, 'Werksreset', 'Gesperrt – nur am Display auslösen.'),
 (88, 1, None, 0, 1, 'U', G_PUMPE, 'Pumpe C3 Funktion', '0 = WW-Zusatzpumpe, 1 = WW-Zirkulationspumpe.'),
 (89, 1, None, 0, 20, 'T', G_EEV, 'Sauggas-Überhitzung P-Faktor', 'Proportional-Koeffizient der Sauggas-Überhitzungsregelung.'),
 (90, 1, None, 0, 20, 'T', G_EEV, 'Sauggas-Überhitzung D-Faktor', 'Differential-Koeffizient der Sauggas-Überhitzungsregelung.'),
 (91, 0.1, 'K', 0, 20, 'T', G_ABT, 'Abtau ΔT Außen–Lamelle (< −7 °C)', 'Geforderte Differenz Außenluft–Lamelle (ΔT2) für den Abtaustart bei Außentemperatur < −7 °C.'),
 (92, 0.1, 'K', -5, 10, 'T', G_EEV, 'Soll-Überhitzung Heizen (Außen ≤ −5 °C)', 'Ziel-Überhitzung Sauggas (Außentemperatur-Bereich 1).'),
 (93, 0.1, 'K', -5, 10, 'T', G_EEV, 'Soll-Überhitzung Heizen (−5…5 °C)', 'Ziel-Überhitzung Sauggas (Bereich 2).'),
 (94, 0.1, 'K', -5, 10, 'T', G_EEV, 'Soll-Überhitzung Heizen (5…25 °C)', 'Ziel-Überhitzung Sauggas bei Außentemperatur +5 bis +25 °C.'),
 (95, 0.1, 'K', -5, 10, 'T', G_EEV, 'Soll-Überhitzung Kühlen', 'Ziel-Überhitzung im Kühlbetrieb.'),
 (96, 0.1, 'K', -5, 10, 'T', G_EEV, 'Soll-Überhitzung Heizen (Außen ≥ 25 °C)', 'Ziel-Überhitzung Sauggas bei Außentemperatur ab 25 °C.'),
 (97, 1, 'Hz', 10, 100, 'T', G_SONST, 'Festfrequenz (bei P40 = 0)', 'Kompressorfrequenz, wenn P40 = 0 (manuell).'),
 (98, 1, None, 0, 1, 'U', G_SYS, 'Ventil G1 invertieren', 'Schaltsignal des Ventils G1 umkehren.'),
 (99, 1, None, 0, 1, 'U', G_SYS, 'Ventil G2 invertieren', 'Schaltsignal des Ventils G2 umkehren.'),
 (100, 1, None, 0, 1, 'U', G_SYS, 'Ventil G3 invertieren', 'Schaltsignal des Ventils G3 umkehren.'),
 (101, 1, 'P', 0, 480, 'T', G_ABT, 'EEV-Schritte beim Abtauen', 'Ventilöffnung während der Abtauung.'),
 (102, 0.1, 'K', 8, 20, 'T', G_SCHUTZ, 'Schutzgrenze Spreizung VL/RL', 'Maximal zulässige Spreizung, sonst Schutz.'),
 (103, 1, 's', 0, 300, 'T', G_EEV, 'EEV Anfangsöffnung Haltezeit', 'So lange bleibt das EEV nach dem Start auf Anfangsöffnung.'),
 (104, 1, 'Hz', 20, 60, 'T', G_KOMP, 'Frequenz für Leistungsberechnung', 'Anfangsfrequenz des Kompressors für die Berechnung der Heiz-/Kühlleistung.'),
 (105, 1, 'Hz', 20, 60, 'T', G_KOMP, 'Startfrequenz A', 'Startfrequenz des Kompressors (Anlaufplateau A).'),
 (106, 1, 's', 0, 300, 'T', G_KOMP, 'Startfrequenz A Dauer', 'So lange läuft der Kompressor nach dem Start auf Startfrequenz A.'),
 (107, 1, None, 1, 100, 'T', G_SONST, 'PRT-Berechnungswert', 'Hersteller-Parameter (Werksliste: „PRT calculation value“).'),
 (108, 1, None, 1, 1, 'X', G_SYS, 'RS485-Adresse', 'RS485-Adresse (1–16). Gesperrt – eine Änderung würde die HA-Verbindung trennen.'),
 (109, 1, '°C', 80, 125, 'T', G_SCHUTZ, 'Heißgas-Grenze 1', 'Frequenzbegrenzung ab dieser Druckgastemperatur (Stufe 1).'),
 (110, 1, '°C', 80, 125, 'T', G_SCHUTZ, 'Heißgas-Grenze 2', 'Stufe 2.'),
 (111, 1, '°C', 80, 125, 'T', G_SCHUTZ, 'Heißgas-Grenze 3', 'Stufe 3.'),
 (112, 1, '°C', 80, 125, 'T', G_EEV, 'EEV-Korrektur ab Heißgas', 'Ab dieser Heißgastemperatur passt das EEV die Öffnung an.'),
 (113, 1, 's', 1, 120, 'T', G_EEV, 'EEV-Korrektur Intervall', 'Zeitintervall der EEV-Anpassung bei zu hoher Heißgastemperatur.'),
 (114, 1, '%', 0, 60, 'T', G_KOMP, 'Frequenzreduktion bei VL-Soll', 'Wie weit der Kompressor nach erreichtem Soll die Frequenz absenkt. Größer = weniger Takten (Community: 3 % → 15 % bei Takten).'),
 (115, 1, '°C', 70, 90, 'T', G_SCHUTZ, 'Vorlauf-Übertemperaturschutz', 'Schutzabschaltung bei zu hohem Vorlauf.'),
 (116, 1, None, 0, 1, 'U', G_EHZ, 'E-Heizung Leistungsberechnung', 'Heizstab-Leistung in die Energieberechnung einrechnen (0/1).'),
 (117, 0.1, 'kW', 0, 20, 'U', G_EHZ, 'E0 Leistung', 'Leistung Heizstab E0 (für die Energiebilanz).'),
 (118, 0.1, 'kW', 0, 20, 'U', G_EHZ, 'E1 Leistung', 'Leistung Heizstab E1.'),
 (119, 0.1, 'kW', 0, 20, 'U', G_EHZ, 'E2 Leistung', 'Leistung Heizstab E2.'),
 (121, 1, None, 0, 1, 'U', G_SYS, 'PV-Aktivierung', 'PV-Funktion aktivieren (0/1).'),
 (122, 1, None, 0, 1, 'U', G_ESTR, 'Estrichtrocknung aktiv', 'Startet das Estrich-Aufheizprogramm (Perioden P123–P134).'),
 (123, 1, 'd', 1, 15, 'U', G_ESTR, 'Periode 1 Dauer', 'Dauer Periode 1.'),
 (124, 0.1, '°C', 10, 60, 'U', G_ESTR, 'Periode 1 Start', 'Vorlauf zu Beginn von Periode 1.'),
 (125, 0.1, '°C', 10, 60, 'U', G_ESTR, 'Periode 1 Ende', 'Vorlauf am Ende von Periode 1.'),
 (126, 1, 'd', 1, 15, 'U', G_ESTR, 'Periode 2 Dauer', 'Dauer Periode 2.'),
 (127, 0.1, '°C', 10, 60, 'U', G_ESTR, 'Periode 2 Start', ''),
 (128, 0.1, '°C', 10, 60, 'U', G_ESTR, 'Periode 2 Ende', ''),
 (129, 1, 'd', 1, 15, 'U', G_ESTR, 'Periode 3 Dauer', ''),
 (130, 0.1, '°C', 10, 60, 'U', G_ESTR, 'Periode 3 Start', ''),
 (131, 0.1, '°C', 10, 60, 'U', G_ESTR, 'Periode 3 Ende', ''),
 (132, 1, 'd', 1, 15, 'U', G_ESTR, 'Periode 4 Dauer', ''),
 (133, 0.1, '°C', 10, 60, 'U', G_ESTR, 'Periode 4 Start', ''),
 (134, 0.1, '°C', 10, 60, 'U', G_ESTR, 'Periode 4 Ende', ''),
 (135, 0.1, '°C', 15, 25, 'U', G_HEIZ, 'Heizgrenze (Heizkurve)', 'Werksliste: „AU heating limiting temperature“. Über dieser Außentemperatur heizt die WP nach Heizkurve nicht (Sommerabschaltung).'),
 (136, 0.1, '°C', 3, 13, 'U', G_HEIZ, 'Heizkurve: Wiedereinschalten', 'Werksliste: „AU heating recovery temperature“, 3–13 °C. ⚠️ Ungeklärt, ob absolute Außentemperatur oder Abstand zu P135.'),
 (137, 1, 'Hz', 0, 120, 'T', G_KOMP, 'Resonanzfrequenz 1', 'Frequenz, die der Kompressor überspringt, um Resonanzen (Brummen, Vibrationen) zu vermeiden. 0 = keine.'),
 (138, 1, 'Hz', 0, 120, 'T', G_KOMP, 'Resonanzfrequenz 2', 'Frequenz, die der Kompressor überspringt, um Resonanzen (Brummen, Vibrationen) zu vermeiden. 0 = keine.'),
 (139, 1, 'Hz', 0, 120, 'T', G_KOMP, 'Resonanzfrequenz 3', 'Frequenz, die der Kompressor überspringt, um Resonanzen (Brummen, Vibrationen) zu vermeiden. 0 = keine.'),
 (140, 1, 'Hz', 0, 120, 'T', G_KOMP, 'Resonanzfrequenz 4', 'Frequenz, die der Kompressor überspringt, um Resonanzen (Brummen, Vibrationen) zu vermeiden. 0 = keine.'),
 (141, 1, 'Hz', 0, 120, 'T', G_KOMP, 'Resonanzfrequenz 5', 'Frequenz, die der Kompressor überspringt, um Resonanzen (Brummen, Vibrationen) zu vermeiden. 0 = keine.'),
 (142, 1, 'Hz', 0, 120, 'T', G_KOMP, 'Resonanzfrequenz 6', 'Frequenz, die der Kompressor überspringt, um Resonanzen (Brummen, Vibrationen) zu vermeiden. 0 = keine.'),
 (143, 1, 'Hz', 0, 120, 'T', G_KOMP, 'Resonanzfrequenz 7', 'Frequenz, die der Kompressor überspringt, um Resonanzen (Brummen, Vibrationen) zu vermeiden. 0 = keine.'),
 (144, 1, 'Hz', 0, 120, 'T', G_KOMP, 'Resonanzfrequenz 8', 'Frequenz, die der Kompressor überspringt, um Resonanzen (Brummen, Vibrationen) zu vermeiden. 0 = keine.'),
 (145, 1, None, 0, 1, 'T', G_SCHUTZ, 'Kältemittel-Konzentrationserkennung', 'Erkennung der Kältemittelkonzentration: 0 = aus, 1 = ein.'),
 (146, 0.1, '°C', 10, 25, 'U', G_HEIZ, 'Heizkurve: Mindest-Vorlauf', 'Untergrenze der Heizkurve (OTC-Minimum), wirkt bei P08 ≤ 50 (Werksliste: „OTC minimum setting value“).'),
 (147, 1, None, 0, 1, 'U', G_KOMP, 'Hochfrequenz bei tiefer Außentemperatur', 'Werksliste: „Low temperature high frequency switch“, 0 = aus, 1 = ein.'),
 (148, 0.1, '°C', 18, 35, 'U', G_HEIZ, 'Zweite Temperaturzone: Soll', 'Werksliste: „Dual temperature zone setting temperature“. In der Smart-Life-App „R2_setting“.'),
 (149, 1, 'min', 1, 60, 'U', G_PUMPE, 'Pumpe C2: Taktverzögerung', 'Werksliste: „C2 pump jog delay time“.'),
 (150, 1, 's', 0, 100, 'U', G_SYS, 'Vierwegeventil: Startverzögerung', 'Werksliste: „Four-way valve delayed start time“.'),
 (151, 1, None, 0, 1, 'T', G_SYS, 'Smart Meter aktiv', 'Erst ab WP-Software 15.25: Auswertung eines an die WP angeschlossenen Smart Meters (Werksliste: „Smart meter enable“), 0 = aus, 1 = ein.'),
 (152, 1, '%', 30, 60, 'T', G_SYS, 'Smart Meter: Skalierungsfaktor', 'Erst ab WP-Software 15.25 (Werksliste: „Scaling Factor“, 30–60 %). Bedeutung im Detail nicht bekannt.'),
 (201, 1, None, 0, 1, 'U', G_SYS, 'SG-Ready aktiv', '0 = aus, 1 = ein.'),
 (202, 1, '°C', 0, 75, 'U', G_SYS, 'SG-Ready Heizen: Soll bei Einschaltempfehlung', 'Heiz-Soll bei SG-Ready-Einschaltempfehlung, 25–75 °C (0 = aus).'),
 (203, 1, '°C', 0, 75, 'U', G_SYS, 'SG-Ready Heizen: Soll bei Einschaltbefehl', 'Heiz-Soll bei SG-Ready-Einschaltbefehl, 25–75 °C (0 = aus).'),
 (204, 1, '°C', 0, 25, 'U', G_SYS, 'SG-Ready Kühlen: Soll bei Einschaltempfehlung', 'Kühl-Soll bei Einschaltempfehlung, 7–25 °C (0 = aus).'),
 (205, 1, '°C', 0, 25, 'U', G_SYS, 'SG-Ready Kühlen: Soll bei Einschaltbefehl', 'Kühl-Soll bei Einschaltbefehl, 7–25 °C (0 = aus).'),
 (206, 1, '°C', 0, 70, 'U', G_SYS, 'SG-Ready Warmwasser: Soll bei Einschaltempfehlung', 'WW-Soll bei Einschaltempfehlung, 25–70 °C (0 = aus).'),
 (207, 1, '°C', 0, 70, 'U', G_SYS, 'SG-Ready Warmwasser: Soll bei Einschaltbefehl', 'WW-Soll bei Einschaltbefehl, 25–70 °C (0 = aus).'),
 (208, 1, None, 0, 2, 'U', G_SYS, 'SG-Ready Wärmeerzeuger', 'Wärmeerzeuger für Heizen/WW bei SG-Ready: 0 = WP + E1/E2, 1 = nur E1/E2, 2 = nur WP.'),
]

# Werkseinstellungen 9 kW laut Hofman-Werksliste (PCB V15.18, Controller V2.18); None = „OFF“ (im Dashboard hinter dem Namen)
WERK = {0: 0, 1: 2, 2: 45, 3: 12, 4: 45, 5: 21, 6: 5.0, 7: 5.0, 8: 45.0, 9: 0, 10: 7, 11: 23, 12: 10, 13: 70, 14: 2, 15: 22, 16: 6,
        17: 0, 18: 0, 19: 0, 20: 0, 21: 30, 22: 0, 23: 0, 24: 5.0, 25: 3.0, 26: 2, 27: 50, 28: 0, 29: -3.0, 30: 20.0, 31: 12, 32: 3,
        33: 400, 34: 400, 35: 70.0, 36: 5, 37: 6.0, 38: 8.0, 39: 59, 40: 1, 41: 50, 42: 14.0, 43: 16.0, 44: 18.0, 45: 85, 46: 35,
        47: 65, 48: 10, 49: 2, 50: 1, 51: 29.5, 52: 26.0, 53: 32.0, 54: 0.3, 55: 5.0, 56: 0.15, 57: 105, 58: 5.0, 59: 8, 60: 63,
        61: 8, 62: 0, 63: 1, 64: 90, 65: 0, 66: 0, 67: 0, 68: 1, 69: 1, 70: 1, 71: 1, 72: 40, 73: 0, 74: 55, 75: 0, 76: 17, 77: 200,
        78: 180, 79: 150, 80: 1.0, 81: 0, 82: -25.0, 83: 3, 84: 5.0, 85: 8.0, 86: 8.0, 87: 0, 88: 0, 89: 3, 90: 1, 91: 8.0, 92: 2.5,
        93: 2.5, 94: 2.0, 95: 3.0, 96: 0.5, 97: 50, 98: 0, 99: 0, 100: 0, 101: 480, 102: 12.0, 103: 60, 104: 50, 105: 30, 106: 60,
        107: 3, 108: 1, 109: 100, 110: 97, 111: 95, 112: 100, 113: 30, 114: 2, 115: 83, 116: 0, 117: 0, 118: 0, 119: 0, 121: 0,
        122: 0, 123: 10, 124: 20.0, 125: 20.0, 126: 5, 127: 20.0, 128: 50.0, 129: 10, 130: 50.0, 131: 50.0, 132: 5, 133: 50.0,
        134: 20.0, 135: 17.0, 136: 5.0, **{p: 0 for p in range(137, 146)}, 146: 25.0, 147: 0, 148: 25.0, 149: 15, 150: 0, 151: 0, 152: 40,
        201: 0, **{p: None for p in range(202, 208)}, 208: 0}

# Entity-IDs bleiben bei den früheren Namen (sonst brechen Dashboard, Verlauf und Automationen): P -> Name für die ID
ID_NAME = {18: 'Warmwasser nach Heizkurve', 34: 'EEV manuell Kühlen', 24: 'E-Heizung E1/E2: Stopp-Hysterese', 26: 'Abtau: Intervall-Faktor', 27: 'Abtau: Zyklus', 37: 'Lüfter-Kennlinie Heizen', 38: 'Lüfter-Kennlinie Kühlen', 40: 'Festfrequenz-Funktion', 42: 'Strom: keine Frequenzerhöhung ab', 49: 'Heißgas-Überhitzung P', 50: 'Heißgas-Überhitzung D', 66: 'Wasser-/Luftkühlung Option', 68: 'Durchflusssensor-Typ', 74: 'EVI-Ventil Regelart', 75: 'EVI Anfangsöffnung', 76: 'EVI Parameter 76', 77: 'EVI Überhitzung Heizen', 78: 'EVI Überhitzung Kühlen', 79: 'WLAN Upload-Intervall', 82: '2. Wärmeerzeuger: Start unter', 85: 'Abtau: max. Außentemperatur', 89: 'Sauggas-Überhitzung P', 90: 'Sauggas-Überhitzung D', 96: 'Soll-Überhitzung Heizen (25…45 °C)', 97: 'Parameter 97 (Frequenz)', 104: 'Kompressor Startfrequenz', 105: 'Startplateau Frequenz', 106: 'Startplateau Dauer', 107: 'PRt Berechnung', 136: 'Heizkurve: Wiedereinschalten unter', 137: 'Parameter 137', 138: 'Parameter 138', 139: 'Parameter 139', 140: 'Parameter 140', 141: 'Parameter 141', 142: 'Parameter 142', 143: 'Parameter 143', 144: 'Parameter 144', 145: 'Parameter 145', 146: 'Parameter 146', 147: 'Parameter 147', 148: 'Parameter 148', 149: 'Parameter 149', 150: 'Parameter 150', 151: 'Parameter 151', 152: 'Parameter 152', 201: 'SG-Ready PSG1', 202: 'SG-Ready PSG2', 203: 'SG-Ready PSG3', 204: 'SG-Ready PSG4', 205: 'SG-Ready PSG5', 206: 'SG-Ready PSG6', 207: 'SG-Ready PSG7', 208: 'SG-Ready PSG8'}


def id_name(p: int, name: str) -> str:
    return ID_NAME.get(p, name)


# Werkseinstellungen aller Modelle laut Tabelle „AVARMA R290 · Werkseinstellungen“ (PCB V15.18, Controller V2.18, 27.11.2026).
# Gemeinsame Werte in WERK_ALLE, je Modell nur die Abweichungen. None = „OFF“ (wie in der 9-kW-Liste bei P202–P207).
MODELLE = ['6 kW', '9 kW', '9 kW-3T', '12 kW', '12 kW-3T', '16 kW', '16 kW-3T', '19 kW', '19 kW-3T', '22 kW-3T']
MODELL_STANDARD = "9 kW"
WERK_ALLE = WERK  # 9-kW-Spalte als Grundlage
_ABW = {
    '6 kW': {39: 358, 42: 11, 43: 13, 44: 15, 45: 90, 60: 60, 61: 6, 92: 3, 93: 3, 94: 2.5},
    '9 kW-3T': {39: 21, 42: 5, 43: 7, 44: 8, 92: 0.5, 93: 0.5, 94: 0.5},
    '12 kW': {39: 60, 42: 16, 43: 17.5, 44: 19, 45: 90, 60: 60, 61: 11, 64: 85, 92: 2, 93: 2, 95: 4},
    '12 kW-3T': {39: 73, 42: 6, 43: 8, 44: 9, 60: 60, 61: 11, 64: 85, 92: 2, 93: 2, 95: 4},
    '16 kW': {26: 3, 39: 79, 42: 30, 43: 32, 44: 35, 61: 14, 69: 3, 86: 5, 92: 1.5, 93: 1, 94: 0.5},
    '16 kW-3T': {26: 3, 39: 69, 42: 9, 43: 11, 44: 13, 61: 14, 69: 3, 86: 5, 92: 0.5, 93: 0.5, 94: 0.5},
    '19 kW': {26: 3, 38: 4, 39: 81, 42: 30, 43: 32, 44: 35, 45: 75, 61: 22, 69: 3, 92: 1, 93: 1, 96: 0.9, 136: 10},
    '19 kW-3T': {26: 3, 38: 4, 39: 78, 42: 11, 43: 13, 44: 15, 45: 75, 61: 22, 69: 3, 92: 1, 93: 1, 96: 0.9, 136: 10},
    '22 kW-3T': {26: 3, 39: 206, 42: 20, 43: 22, 44: 24, 61: 22, 69: 3, 92: 0.5, 93: 0.5, 94: 0.5, 136: 10},
}
WERK_MODELLE = {n: {**WERK_ALLE, **_ABW.get(n, {})} for n in MODELLE}


def werk(modell, p):
    """Werkseinstellung von Parameter p für das Modell (unbekanntes Modell → 9 kW)."""
    return WERK_MODELLE.get(modell or MODELL_STANDARD, WERK_MODELLE[MODELL_STANDARD]).get(p)


# WP-Software bis 15.16: P74–P79 haben dort eine andere Bedeutung. Namen, Bereiche und Einheiten nach dem
# Modbus-Protokoll HE-AI-290-00-000V-V03_TDB vom 24.11.2025, bestätigt durch die Werte von zwei Anlagen mit 15.16 (20.12.2026).
# Werkswerte sind dafür nicht bekannt. P149/P150 gibt es dort nicht (Display endet bei P148).
P_ALT = {r[0]: r for r in [
    (72, 1, '×10 U/min', 0, 150, 'T', G_LUEF, 'Lüfter manuelle Drehzahl', 'Nur bei P71 = 0. Feste Lüfterdrehzahl in 10 U/min (40 = 400 U/min). Achtung: 0 bedeutet Stillstand. Gilt für WP-Software 15.16.'),
    (74, 1, None, 0, 3, 'T', G_EEV, 'EVI-Ventil: Regelart', '0 = keine, 1 = Tabelle, 2 = manuell, 3 = automatisch. Gilt für WP-Software 15.16.'),
    (75, 1, 'P', 40, 480, 'T', G_EEV, 'EVI-Ventil: Anfangsöffnung Heizen', 'Öffnung in Schritten beim Start im Heizbetrieb. Gilt für WP-Software 15.16.'),
    (76, 1, 'P', 40, 480, 'T', G_EEV, 'EVI-Ventil: Anfangsöffnung Kühlen', 'Öffnung in Schritten beim Start im Kühlbetrieb. Gilt für WP-Software 15.16.'),
    (77, 0.1, 'K', -5, 10, 'T', G_EEV, 'EVI-Ventil: Überhitzung Heizen', 'Überhitzung der Zwischeneinspritzung im Heizbetrieb. Gilt für WP-Software 15.16.'),
    (78, 0.1, 'K', -5, 10, 'T', G_EEV, 'EVI-Ventil: Überhitzung Kühlen', 'Überhitzung der Zwischeneinspritzung im Kühlbetrieb. Gilt für WP-Software 15.16.'),
    (79, 1, 's', 0, 9999, 'T', G_SYS, 'WLAN: Sende-Intervall', 'Wie oft das WLAN-Modul Daten hochlädt. Nur Anzeige, der erlaubte Bereich ist nicht bekannt. Gilt für WP-Software 15.16.'),
]}
FEHLT_ALT = (149, 150, 151, 152)
# Vor 15.16 (Werte einer Anlage mit 15.14, 20.12.2026): Bedeutung nicht bekannt, nur Anzeige des Rohwerts
P_1514 = {r[0]: r for r in [
    (116, 1, None, 0, 65535, 'U', G_EHZ, 'Bedeutung unbekannt', 'Bei dieser älteren WP-Software ist die Bedeutung nicht bekannt. Nur Anzeige des Rohwerts.'),
    (147, 1, None, 0, 65535, 'U', G_SYS, 'Bedeutung unbekannt', 'Bei dieser älteren WP-Software ist die Bedeutung nicht bekannt. Nur Anzeige des Rohwerts.'),
]}
FEHLT_1514 = (148, 149, 150, 151, 152)

# WP-Software ab 15.25: Bedeutungen nach der Hofman-Tabelle V15.25, geprüft an Display-Fotos und Download einer 15.25-Anlage
# (23.12.2026). P34/P66/P137/P138 liegen dort auf anderen Registern (ADDR_1525) und werden nur angezeigt.
_N25 = " Gilt für WP-Software 15.25."
P_1525 = {r[0]: r for r in [
    (5, 0.1, '°C', 18, 35, 'U', G_HEIZ, 'Raum-Soll', 'Raum-Solltemperatur in 0,1 °C (ab 15.25, vorher ganze Grad). Nur mit Raumfühler/Thermostat (P67) wirksam.' + _N25),
    (18, 1, None, 0, 1, 'U', G_SYS, 'Reserve', 'Laut 15.26-Werksliste Reserve ohne Funktion (0/1). ⚠️ Modbus-Protokoll nennt hier „DHW AU function“, ältere Handbücher „Eingang K3“ (Fern-Ein/Aus bzw. Raumthermostat); beim Nutzer steht 1.' + _N25),
    (34, 1, None, 0, 1, 'X', G_PUMPE, 'Pumpe C1: Handbetrieb', '0 = aus, 1 = feste Drehzahl aus P66. Nur Anzeige (Testfunktion am Display).' + _N25),
    (65, 1, None, 0, 4, 'U', G_PUMPE, 'Pumpe C2 Funktion', '0 = Zusatzpumpe, 1 = Heizkreispumpe, 2 = läuft immer, 3 = stoppt mit der WP, 4 = 15 min aus / 1 min an.' + _N25),
    (66, 1, '%', 0, 100, 'X', G_PUMPE, 'Pumpe C1: Handdrehzahl', 'Drehzahl der Pumpe C1 im Handbetrieb (P34). Nur Anzeige.' + _N25),
    (67, 1, None, 0, 2, 'U', G_SYS, 'Raumthermostat', '0 = aus, 1 = eine Zone, 2 = zwei Zonen.' + _N25),
    (81, 1, None, 0, 4, 'U', G_EHZ, 'E1/E2 Funktion', '0 = Zusatzheizung, 1 = zweite Wärmequelle, 2 = WP + E-Heizung, 3 = WP + Kessel, 4 = dreistufige E-Heizung.' + _N25),
    (137, 1, None, 0, 1, 'X', G_KOMP, 'PFC-Schalter freigeben', 'Leistungsfaktorkorrektur (PFC) des Verdichterantriebs, 0/1. Nur Anzeige.' + _N25),
    (138, 1, None, 0, 1, 'X', G_KOMP, 'PFC-Schalter', 'Leistungsfaktorkorrektur (PFC) ein/aus, 0/1. Nur Anzeige.' + _N25),
    (139, 1, 's', 0, 600, 'T', G_EEV, 'EEV: Regeltakt', 'Abstand der Regelschritte des Expansionsventils (Werksliste: „EEV valve adjustment time“).' + _N25),
    (140, 1, 's', 0, 600, 'T', G_EEV, 'EVI-Ventil: Regeltakt', 'Abstand der Regelschritte des EVI-Ventils (Werksliste: „EVI valve adjustment time“).' + _N25),
    (141, 0.1, 'bar', 20, 45, 'T', G_EEV, 'EEV: nicht schließen über Hochdruck', 'Über diesem Hochdruck schließt das Expansionsventil nicht weiter (Werksliste: „High-pressure protection against valve closure“).' + _N25),
    (142, 0.1, 'bar', 20, 45, 'T', G_EEV, 'Ventilanpassung: Hochdruckschwelle 1', 'Werksliste: „Valve adjustment high-pressure threshold 1“.' + _N25),
    (143, 0.1, 'bar', 20, 45, 'T', G_EEV, 'Ventilanpassung: Hochdruckschwelle 2', 'Werksliste: „Valve adjustment high-pressure threshold 2“.' + _N25),
    (202, 1, '°C', 0, 75, 'U', G_SYS, 'SG-Ready Heizen: Soll', 'Heiz-Soll bei SG-Ready, 25–75 °C (0 = aus). Ab 15.25 nur noch ein Wert statt Empfehlung/Befehl.' + _N25),
    (204, 1, '°C', 0, 25, 'U', G_SYS, 'SG-Ready Kühlen: Soll', 'Kühl-Soll bei SG-Ready, 7–25 °C (0 = aus).' + _N25),
    (206, 1, '°C', 0, 70, 'U', G_SYS, 'SG-Ready Warmwasser: Soll', 'WW-Soll bei SG-Ready, 25–70 °C (0 = aus).' + _N25),
]}
FEHLT_1525 = (144, 203, 205, 207)  # P144 laut Tabelle Reserve, P203/P205/P207 entfallen
# 9-kW-Werkswerte, die sich ab 15.25 gegenüber 15.18 ändern. Bestätigt durch die offiziellen
# Hofman-P-Listen 15.25/15.26 (27.12.2026); P139 = 30 s ist ab Werk richtig (drei Anlagen + Liste).
# Dieser (sparse) Satz dient weiter als „kennen wir für 15.25?“-Menge in coordinator/dashboard.
WERK_1525 = {52: 26.8, 92: 0, 93: 0, 94: 0.5, 105: 50, 136: 10.0, 18: 0, 34: 0, 66: 0, 137: 0, 138: 0,
             139: 30, 140: 60, 141: 27.5, 142: 29.0, 143: 29.5}

# Vollständige 15.25/15.26-Werkstabelle je Modell (offizielle Hofman-P-Listen, 27.12.2026).
# Basis = 15.18-9-kW (WERK) mit den obigen 15.25-Änderungen; je Modell nur die Abweichungen davon.
# Modellabhängig sind in 15.25 noch P26/P38/P39/P42–P45/P60/P61/P64/P69/P86/P92/P93/P94/P96
# (P95 und P136 sind ab 15.25 für alle Modelle gleich: 3,0 bzw. 10).
_BASIS_1525 = {**WERK, **WERK_1525}
_ABW_1525 = {
    '6 kW':     {39: 358, 42: 11, 43: 13, 44: 15, 45: 90, 60: 60, 61: 6, 92: 0.5, 93: 0.5},
    '12 kW':    {39: 60, 42: 16, 43: 17.5, 44: 19, 45: 90, 60: 60, 61: 11, 64: 85, 92: 0.5, 93: 0.5},
    '12 kW-3T': {39: 73, 42: 6, 43: 8, 44: 9, 60: 60, 61: 11, 64: 85, 92: 0.5, 93: 0.5},
    '16 kW':    {26: 3, 39: 79, 42: 30, 43: 32, 44: 35, 61: 14, 69: 3, 86: 5, 92: 0.5, 93: 0.5},
    '16 kW-3T': {26: 3, 39: 69, 42: 9, 43: 11, 44: 13, 61: 14, 69: 3, 86: 5, 92: 0.5, 93: 0.5},
    # P96 steht in der 15.25-Liste für 19 kW-3T als „9“ – außerhalb des sinnvollen Bereichs,
    # als 0,9 gelesen (= 15.18-Wert); P94 = 2 wie 15.18.
    '19 kW-3T': {26: 3, 38: 4, 39: 78, 42: 11, 43: 13, 44: 15, 45: 75, 61: 22, 69: 3, 92: 1, 93: 1, 94: 2, 96: 0.9},
    '22 kW-3T': {26: 3, 39: 78, 42: 20, 43: 22, 44: 24, 61: 22, 69: 3, 92: 0.5, 93: 0.5},
    # 9 kW-3T und 19 kW gibt es in der 15.25-Liste nicht mehr → 15.18-Abweichungen als Näherung.
    '9 kW-3T':  _ABW['9 kW-3T'],
    '19 kW':    _ABW['19 kW'],
}
WERK_1525_MODELLE = {n: {**_BASIS_1525, **_ABW_1525.get(n, {})} for n in MODELLE}


def ersatz(alt: int) -> dict[int, tuple]:
    """Abweichende Parameter: alt = 0 ab 15.17, 1 = 15.16, 2 = vor 15.16, 3 = ab 15.25 (SW_1525)."""
    if not alt:
        return {}
    if alt == SW_1525:
        return P_1525
    if alt < 2:
        return P_ALT
    return {p: (*r[:8], r[8].replace("Gilt für WP-Software 15.16.", "Bestätigt nur für WP-Software 15.16."))
            for p, r in P_ALT.items()} | P_1514


def fehlt(alt: int) -> tuple[int, ...]:
    """Parameter, die es bei dieser WP-Software nicht gibt."""
    if alt == SW_1525:
        return FEHLT_1525
    return (151, 152) if not alt else FEHLT_ALT if alt < 2 else FEHLT_1514


def nur_anzeige(alt: int) -> set[int]:
    """Parameter, die bei dieser WP-Software nur angezeigt werden (keine Eingabe)."""
    return {p for p, r in ersatz(alt).items() if r[5] == 'X'}


def werk_sw(modell, p, alt: int):
    """Werkseinstellung passend zur WP-Software; None = nicht bekannt bzw. „aus“."""
    if alt == SW_1525:
        t = WERK_1525_MODELLE.get(modell or MODELL_STANDARD, WERK_1525_MODELLE[MODELL_STANDARD])
        return t.get(p)
    return werk(modell, p)


def tabelle(alt: int) -> list[tuple]:
    """Parameterliste passend zur WP-Software (ohne Parameter, die es dort nicht gibt)."""
    e, weg = ersatz(alt), set(fehlt(alt))
    return [e.get(r[0], r) for r in P if r[0] not in weg]
