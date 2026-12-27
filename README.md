<img src="custom_components/avarma/brand/icon@2x.png" width="96" align="right">

# Avarma R290 Wärmepumpe in Home Assistant

Komplette Einbindung einer **Avarma (Hofman Energy) R290 Monoblock-Wärmepumpe** in Home Assistant über Modbus/RS485. Es braucht kein ESPHome und keine Cloud: Ein RS485-Ethernet-Gateway hängt an der Wärmepumpe, Home Assistant liest und schreibt direkt.

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/D6C72A89GR)

### Getestete Anlage

| | |
|---|---|
| Wärmepumpe | **Avarma (Hofman Energy) R290 Monoblock, 9 kW, Version 3 (HE-AI-290-00-000V-V03)** |
| Hauptplatine, Modell (Register 4352) | 23557 (0x5C05) |
| Hauptplatine, Software (Register 4353 / 4615) | 1518 |
| Display-Software (Register 4616) | wird nicht über Modbus gemeldet (0) |
| Modbus | RTU, 9600 8N1, Slave 1, über COMM3 |
| Home Assistant | Core 2026.12 auf Raspberry Pi 5 |

> ⚠️ **Getestet nur an meiner Avarma 9 kW, Version 3 (V03).** Ältere Modelle (V01/V02) und andere Leistungsgrößen können leicht abweichen – bei den Wertebereichen einzelner Parameter (z. B. Raum-Soll, Heizkurve, Druckwerte bar statt MPa, E-Heizung, Estrichtrocknung, Heizgrenze) sind Unterschiede zur Anleitung von 2024 belegt, und höhere Parameter (ab P116) sowie Zusatzregister gibt es bei älteren Ständen eventuell nicht. **Vergleiche vor dem ersten Ändern alle Parameter mit dem Original-Display deiner Wärmepumpe** (Nummer, Bedeutung, Wert und Bereich). Stimmt etwas nicht überein, dort nichts schreiben – falsche Werte können die Wärmepumpe beschädigen.
>
> **WP-Software:** Die Integration erkennt die Software der Platine selbst (Register 4353, alle 10 s) und legt Parameter, Sensoren und Dashboard passend an. Auswählen muss man nichts. Geprüft sind **15.14, 15.16, 15.18, 15.25 und 15.26** (15.19 nutzt die 15.18-Tabelle, 15.26 die 15.25-Tabelle). Nach einem Update der WP lädt sich die Integration nach 2 Minuten selbst neu. Bei einer noch nicht geprüften Version erscheint eine Meldung in Home Assistant; Parameter, deren Bedeutung sich zwischen den Versionen geändert hat, sind dann gesperrt (bitte am Display ändern). Damit auch deine Version sauber eingebaut werden kann, schick bitte einen Diagnose-Download an **github.kahu85@gmail.com**.
>
> Andere Leistungsgrößen und Softwarestände sollten mit demselben Regler ähnlich funktionieren, sind aber **nicht getestet**. Deine Werte siehst du nach der Installation im Dashboard unter **Diagnose** („WP Software Platine“). Über Rückmeldungen mit Modell und Softwarestand freue ich mich.

> 🤖 **Komplett mit [Claude](https://claude.ai) (Anthropic) erstellt.** Registeranalyse, Home-Assistant-Integration, Dashboard, Display-Nachbau, Parameterliste und diese Anleitung sind im Dialog mit Claude entstanden. Getestet und abgeglichen an der echten Anlage.

### Neu in 1.4.3

- **Werkswerte für 15.25/15.26 jetzt je Leistungsgröße korrekt.** Bisher waren für WP-Software 15.25/15.26 nur die 9-kW-Werkswerte hinterlegt; bei anderen Größen fiel die „Werk"-Spalte teils auf die älteren 15.18-Werte zurück. Mit der offiziellen Hersteller-Parameterliste (15.25/15.26, alle Größen 6–22 kW) stimmen die angezeigten Werkswerte nun für jedes Modell – vor allem Soll-Überhitzung P92/P93/P94 (modellabhängig, meist 0,5 K) sowie P52, P105 und P136 (für alle Größen gleich). Betrifft nur die angezeigten Werkswerte zum Vergleich; es wird nichts an der Wärmepumpe geändert. Für 9 kW ändert sich nichts.

### Neu in 1.4.2

- **Neues Dashboard „Minimalistische Regelung" (laientauglich):** eine aufgeräumte Seite zum einfachen Bedienen – in der Mitte der aktuelle Ist-Wert, darunter das **Ziel** groß und zentriert, links und rechts die Knöpfe **Kälter** und **Wärmer**. Darunter drei aufklappbare Reiter **Wetter**, **Heizung & Status** und **Infos zur Regelung** (standardmäßig zugeklappt) sowie ein Außentemperatur-Verlauf, umschaltbar auf **24 h / 48 h / 7 Tage / 30 Tage**. Die Seite ist in den Optionen abwählbar.
  - **Wärmer/Kälter mit Halten:** ein kurzer Druck verstellt einen kleinen Schritt, Halten rampt zügig weiter (mit Live-Vorschau des neuen Ziels) und übernimmt den Wert beim Loslassen.
  - **Passt sich der Anlage an:** Mit Raumfühler folgt die Seite der Raumtemperatur (eigene Regelung). Ohne Raumfühler zeigt sie je nach Betriebsart die **Heizkurve** (witterungsgeführt, P19) oder den **Vorlauf** (feste Vorlauftemperatur) – die Knöpfe verstellen dann automatisch die passende Stellgröße (Verschiebung P09 bzw. P02).
- **Heiz-Boost:** ein Knopf hebt die Heizung sofort an (Taktschutz bleibt gewahrt, höchstens 3× in 15 Min). Im raumgeführten Betrieb baut die eigene Regelung den Schub selbst wieder ab; im witterungsgeführten Betrieb senkt ihn ein Timer über eine **einstellbare Dauer (1–12 h, Standard 4 h)** langsam linear zurück. Die Karte zeigt, wie lange der Boost noch wirkt und wie viele Boosts im 15-Minuten-Fenster noch frei sind.
- **WP-Software 15.26 wird unterstützt** (geprüft mit Diagnose-Download und der Hersteller-Werksparameterliste einer echten Anlage; nutzt dieselbe Parametertabelle wie 15.25). Auch **15.19** ist eingebaut – es hat laut Forum dieselben Parameter wie 15.18.
- **Seite „Regelung" heißt jetzt „Eigene Regelung".**
- **Fehlerbehebung:** Eine negative Heizkurven-Verschiebung (P09) wurde in der Anzeige falsch dargestellt (z. B. −6558,6 statt −5,0). Betraf nur die Anzeige – der an die Wärmepumpe geschriebene Wert war korrekt.

Die neue Seite „Minimalistische Regelung":

| Übersicht (Reiter zugeklappt) | Ziel groß & Heiz-Boost |
|---|---|
| ![Minimalistische Regelung – Übersicht](docs/images/board-minimalistik-uebersicht.png) | ![Ziel groß, Heiz-Boost mit Reststatus](docs/images/board-minimalistik-ziel-boost.png) |
| **Heizung & Status (mit Außen-Verlauf)** | **Infos zur Regelung (Klartext)** |
| ![Heizung & Status mit Außen-Verlauf](docs/images/board-minimalistik-heizung-status.png) | ![Infos zur Regelung im Klartext](docs/images/board-minimalistik-infos.png) |

### Neu in 1.4.1

- **WP-Software 15.25 wird unterstützt** (geprüft mit Display-Fotos und Downloads einer echten 15.25-Anlage). Die Parameter werden mit der dort gültigen Bedeutung, Einheit und Werkswert angezeigt und geschrieben, u. a.:
  - P05 Raum-Soll in 0,1 °C
  - P18 Funktion Eingang K3
  - P65/P67/P81 mit neuen Auswahlwerten
  - P139 EEV-Regeltakt, P140 EVI-Regeltakt, P141–P143 Hochdruckschwellen (bis 15.18 waren das an derselben Stelle Resonanzfrequenzen)
  - P151/P152 Smart Meter neu
  - P144, P203, P205 und P207 entfallen
  - P34/P66 (Pumpe C1) und P137/P138 (PFC) liegen auf anderen Registern und werden nur angezeigt

  Neue Sensoren ab 15.25: Leistungsaufnahme, COP und Stromverbrauch laut WP, Kompressor läuft/steht seit und Wasserdruck. Die EVI-Temperaturen gibt es dort nicht mehr. Neue Fehlercodes E30 (Durchfluss zu hoch) und E33 (Smart Meter).
- **Ältere WP-Software:** Bei 15.16 haben P74–P79 eine andere Bedeutung (EVI-Ventil, WLAN-Intervall). Sie werden passend angezeigt, P74–P78 sind dort einstellbar. Bei 15.14 und älter sind Parameter ausgeblendet oder gesperrt, die es dort nicht gibt.
- **Unbekannte oder neue WP-Software:** Meldung in Home Assistant mit der Bitte um einen Diagnose-Download. Bis die Version geprüft ist, sind alle Parameter gesperrt, deren Bedeutung sich zwischen den Versionen schon geändert hat. Meldet die Platine gar keine Version, gilt dasselbe.
- **Nach einem WP-Update** lädt sich die Integration selbst neu. Parameter und Sensoren, die es bei der neuen Version nicht gibt, werden entfernt, das Dashboard passt sich an.
- **Diagnose-Download erweitert:** oben steht, wohin und mit welchen Angaben man ihn schicken kann. Dazu kommen je Parameter Einheit, Bereich und eine eventuelle Schreibsperre sowie ein Lese-Scan der Register rund um die bekannten Bereiche, damit neue Register künftiger Versionen gleich sichtbar sind.
- **Eigene Zähler mit Vorgeschichte:** Monat, Jahr und Vormonate kommen aus der Langzeitstatistik des gewählten Zählers, was davor fehlt, von der WP. Ohne Statistik lassen sich die bisherigen kWh einmalig von Hand eintragen (Optionen → Eigene Zähler).
- **Ein/Aus** in der Karte „Bedienung“ nur noch mit Sicherheitsabfrage.

### Neu in 1.4.0

- **Neue Seite „Günstiger Strom“ (Testphase, ab Werk aus):** heizt mehr, wenn der Strom wenig kostet, und sparsam, wenn nicht. Vier Stufen: PV-Überschuss, Akku (Ladestand und PV-Prognose), günstiger Netzstrom (feste Zeiten oder Preissensor), sonst darf der Raum bis zu einer festen Untergrenze abkühlen. Auf Wunsch wird auch das Warmwasser-Soll angehoben und der Nachtmodus so lange ausgesetzt. Alles einzeln einstellbar, die Seite ist in den Optionen abwählbar. Bisher nur an einer nachgebauten WP getestet, Rückmeldungen sind willkommen. Details: [Günstiger Strom](#günstiger-strom).
- **Raumfühler live:** Die Seite Regelung zeigt je Fühler Temperatur, letzte Meldung und ob er mitzählt.
- **Raumfühler ändern ohne Neubeginn:** Kommt ein Fühler dazu oder fällt einer weg, bleibt das Gelernte der Raum-Nachführung erhalten, solange ein bisheriger dabei bleibt.
- **Zu seltene Raumfühler:** Fühler, die sich seltener als alle 4 h melden (z. B. Shelly H&T der 1. Generation mit 12 h), lassen sich nicht mehr wählen und zählen nicht mit. Andere schlafende Fühler gelten erst nach mehreren ausgelassenen Meldungen als ausgefallen.
- **Übergangszeit:** Tabelle passt jetzt auch aufs Handy, Diagramme sind neu angeordnet. Lüfterdrehzahl und P60 liegen in einem Diagramm (neuer Sensor `sensor.wp_lufter_hochstdrehzahl`).
- **Takte & Energie:** Die drei Spalten sind gleichmäßiger gefüllt, „Heute je Stunde“ nutzt die volle Breite.
- **Kältemittel-Alarm entfernt.** Laut Registertabelle von Hofman sind die Register 4617/4618 ab WP-Software 15.25 keine Kältemittelwerte mehr, sondern Laufzeitzähler des Kompressors. Daher kamen die falschen Alarme, auch 1.3.9 konnte noch einen auslösen. Die Erkennung ist ab Werk bei allen Modellen aus (P145 = 0), deshalb entfallen Alarm, Push-Nachricht, Kacheln und die vier Kältemittel-Entitäten bei allen Softwareständen. Wer sie in eigenen Automationen nutzt, bitte dort entfernen. Meldet die WP selbst E51, steht das weiter in der Fehlerliste.
- **Diagnose-Download:** Einstellungen → Geräte & Dienste → Avarma → drei Punkte → „Diagnose herunterladen“. Enthalten sind alle Register, alle Parameter mit Werkswert, Kältekreis, Füllmengen-Einschätzung, Regelung, Tageswerte, Fehlerspeicher und 48 h Verlauf je Minute. IP-Adresse, Techniker-Code, Push-Ziel und Sensornamen sind nicht enthalten. Home Assistant selbst schreibt allgemeine Angaben dazu (HA-Version, Zeitzone, Liste der installierten HACS-Integrationen).
- **Schreibsperre bei WP-Software über 15.18:** P05 und P137–P144 (Register 8327–8334) haben ab 15.25 eine andere Bedeutung oder Einheit. Die Integration schreibt sie dort nicht mehr, bitte am Display ändern. (Ab 1.4.1 ist 15.25 vollständig eingebaut.)
- **Unterkühlung:** Die Ampel nutzt jetzt denselben Richtbereich wie die Füllmengen-Einschätzung (2–10 K, vorher 1–10 K). Eine kleine Unterkühlung allein ist noch kein Kältemittelmangel.

### Neu in 1.3.9

- **Fix: falscher Kältemittel-Alarm.** Ab WP-Firmware 15.25 liefert das Konzentrations-Register bei Anlagen ohne Gassensor Rauschwerte (0,9 … 170 %). Das hat einen kritischen Alarm ausgelöst, obwohl die WP selbst nichts meldet. Alarm gibt es jetzt nur noch, wenn die WP ihn meldet (Alarm-Flag, E51) oder die Konzentration die Alarmgrenze der WP erreicht. Ohne Alarmgrenze zeigt die Konzentration „unbekannt“.
- **Gassensor-Kacheln nur noch mit Sensor:** „Kältemittel-Leck“ und „R290-Konzentration“ werden im Dashboard nur angezeigt, wenn die WP eine Alarmgrenze meldet. Die Avarma ist ein Monoblock-Außengerät, ein Gassensor ist dort meist nicht verbaut (Alarmgrenze 0, P145 = 0).

### Neu in 1.3.8

- **Reihenfolge der Reiter selbst festlegen:** neues Feld **„Reihenfolge der Reiter“** in den Optionen. Zum Verschieben eine Seite mit × entfernen und neu hinzufügen, sie kommt dann ans Ende. Arbeitsstatus bleibt immer vorn.
- **Neue Standard-Reihenfolge:** Arbeitsstatus, Takte & Energie, Regelung, Übergangszeit, PV, Einsparungen, Zeitprogramm, Warmwasser, Kältekreis, Parameter, Diagnose, Fehler. Wer schon eine eigene Reihenfolge gespeichert hat, behält sie.
- **Zeitprogramm und Warmwasser abwählbar** unter „Seiten im Dashboard“. Die Knöpfe auf der Startseite verschwinden dann mit. Wird das Zeitprogramm abgewählt, **schaltet es sich aus** (wie die Regelung) und läuft nicht unsichtbar weiter.

### Neu in 1.3.7

- **Zeitprogramm (Schaltuhr):** neuer Reiter mit Knopf auf der Startseite. Zu festen Uhrzeiten und Wochentagen schaltet Home Assistant die Betriebsart (**Heizen**, **Heizen + Warmwasser**, **Warmwasser**) oder die Wärmepumpe **aus/ein**. Das ersetzt die Zeitsteuerung am Display, die beim Umschalten hängen bleiben kann. Siehe [Zeitprogramm](#zeitprogramm).
  - Schaltzeiten lassen sich einzeln aktivieren und deaktivieren. Hinweise je Zeile zeigen doppelte Einträge, Widersprüche, „Ein“ ohne „Aus“ und „Aus“ ohne „Ein“.
  - Nach jedem Schalten liest die Integration nach, ob die WP den Wert übernommen hat. Sonst steht im Logbuch „von der WP nicht übernommen“, z. B. „Heizen + Warmwasser“ bei P63 = 0.
  - **Schutzregeln:** Eine laufende Warmwasser-Ladung oder Legionellenschaltung wird bis zu 60 min abgewartet. „Wärmepumpe aus“ wird unter 0 °C außen nicht ausgeführt. Es gibt eine Warnung, wenn die Legionellen-Startzeit (P11) in eine Zeit ohne Warmwasser fällt.
  - Neue Aktionen für eigene Automationen: `avarma.zeitprogramm_setzen`, `avarma.betriebsart_setzen` und `avarma.ein_aus`.
  - Die Warmwasser-Funktion P63 ist im Reiter einstellbar. Kühlen ist bewusst nicht dabei.
- **Warmwasser (Beta):** eigener Reiter, nur sichtbar bei **P63 = 1**. Siehe [Warmwasser](#warmwasser-beta).
  - Hydraulisches Schema: Das 3-Wege-Ventil G1 schaltet sichtbar zwischen Heizung und Speicher, der Fluss ist animiert. Die Farbe des Speichers richtet sich nach Soll und Hysterese (blau = kalt, rot = warm). Legionellenschaltung und Heizstab E1 werden angezeigt.
  - Rechts die Einstellungen P04, P07, P23 und P10–P14.
  - Darunter ein Speicher-Verlauf von 2 Tagen bis 1 Jahr, mit Zoom, und Zähler für Ladungen und Ladezeit pro Tag.
  - ⚠️ An einer Anlage mit Speicher noch **nicht getestet** (meine Anlage hat keinen). Rückmeldungen sind sehr willkommen.
- **Nachtmodus dauerhaft:** Steht der Nachtmodus rund um die Uhr (P15 = P16), zählt das als Normalbetrieb. Die eigene Regelung lernt dann normal weiter, „Nachtmodus wirksam“ zeigt „an“.
- **Zwangsabtauung per Knopf:** unter „Wärmepumpe EIN / AUS“. Der Knopf schreibt den Steuerbefehl Register 4103 = 1 (kein Technikerparameter) und zeigt den Fortschritt. Er ist gesperrt, wenn die WP aus ist oder kühlt, während einer Abtauung, 30 min nach jeder Abtauung und nach 2 Zwangsabtauungen in 3 h. Die WP kann die Abtauung trotzdem ablehnen, z. B. bei warmer Lamelle.

### Neu in 1.3.6

- **Kältemittel-Füllmenge als Hinweis, neu und für Laien lesbar:** oben groß die Einschätzung (**unauffällig**, **Tendenz** oder **Verdacht** zu viel/zu wenig) mit Skala, darunter ein Kästchen je Stunde der letzten 24 h. Bewertet werden **Unterkühlung und Überhitzung zusammen**, wie ein Kältetechniker liest: hoch/niedrig = zu viel, niedrig/hoch = zu wenig, **beide hoch = das Ventil drosselt**, keine Frage der Füllmenge. Immer sichtbar: *nur ein Hinweis aus den Fühlerwerten, keine Messung*. Siehe [Kältemittel-Füllmenge](#kältemittel-füllmenge-hinweis).
- **Kältekreis-Analyse:** TH, Ty, Td, TOut, Ts, TL, Pd, Ps, Kompressor-Hz und EEV **in einem Diagramm**, darüber lückenlos **Betrieb** (ruhiger Lauf, Frequenzwechsel, Anlauf, Abtauen, Ölrückführung, Warmwasser, aus), **Füllmenge**, **Ventil** (ruhig, Mindestöffnung, pendelt, jedes Aufreißen) und **Extras** (Nachtmodus, Heizstab). Zoom-Leiste, Doppelklick = 1 Stunde, antippen springt zu einem Abschnitt.
- **Ventil-Pendeln erkannt:** reißt das Expansionsventil regelmäßig von der Mindestöffnung auf und schließt wieder, steht das als Hinweis in Karte und Analyse – Ursache ist dann die Regelung des Ventils, nicht die Füllmenge.
- **Vorlauf-Tacho mit Regelbereich** (Hauptbild): die Farben wandern mit dem Soll, auf das die WP gerade regelt (Heizkurve, P02, P04, P03); neu in Ampel und Tagestabelle: **Vorlauf zum Soll**. Siehe [Vorlauf-Tacho](#vorlauf-tacho).
- **Dreiphasig überall mehrfach wählbar:** Stromstärke und Spannung (gemittelt), Netz- und Akkuleistung (addiert). Neues Feld **PV-Leistung**: dann teilt die Integration den WP-Strom **anteilig wie das ganze Haus** auf Netz, Akku und PV auf (statt „Netz zuerst“).
- **Heizstab E1 beim Abtauen:** Die WP meldet das Schalten der Klemmen E1 bei jeder Abtauung in einem eigenen Bit – „Heizstab 1“ zeigt das jetzt an; neu Heizstab-Strom und -Laufzeit. Siehe [Heizstab](#heizstab-e1e2).
- **Eigene Regelung robuster:** lernt nicht weiter, solange die WP aus ist, nicht heizt oder über der **Heizgrenze P135** steht (danach 2 h Anlauf); der **Grundwert wandert mit**, wenn die Raum-Nachführung tagelang an einer Seite steht; **Raumfühler-Ausfall** (auch „hängende“ Fühler) wird erkannt, gemeldet und friert die Raum-Nachführung ein. Siehe [Pausen, Fühler-Ausfall und Grundwert](#pausen-fühler-ausfall-und-grundwert).

### Neu in 1.3.5

- **Seite Kältekreis neu:** Reihenfolge Erklärung → Live-Werte → Füllmenge und Ampel → Verlauf → genaue Aufzeichnung. Kürzel vom Display mit unseren Namen in Klammern, z. B. „Ts (Sauggas) − TL (Verdampfung)“.
- **Kältekreis-Ampel als eigene Karte:** 8 Kennwerte (neu: **Heißgas-Überhitzung Td − TH** und **Expansionsventil**), je Zeile Ampelpunkt, Richtwert und ein Balken mit dem Richtbereich. Darunter steht, **wie lange der Wert heute im Bereich lag, wie oft und wie lange er daneben war**. Steht der Kompressor, zeigt sie die letzten Werte aus ruhigem Betrieb. Richtwerte überarbeitet, der Temperaturhub hängt jetzt vom Vorlauf ab. Siehe [Kältekreis](#kältekreis).
- **Kältemittel-Füllmenge (Vermutung, ab 1.3.6 „Hinweis“):** bewertet Unterkühlung, Heißgas-Überhitzung, Überhitzung gegen Soll, Kondensation über Vorlauf und die Stellung des Expansionsventils über die letzten 2 Stunden ruhigen Betrieb. Ergebnis „unauffällig“, „Tendenz“ oder „Verdacht: zu viel/zu wenig Kältemittel“. Nur ein Hinweis, keine Messung.
- **Zeit im Richtbereich je Tag** als Tabelle (14 Tage sichtbar, bis 30 Tage aufklappbar) und **genaue Aufzeichnung** von Überhitzung (Ist/Soll), Unterkühlung und Heißgas-Überhitzung.
- **Neue Option „Wärmeentzug beim Abtauen gegenrechnen“** (Eigene Zähler): Beim Abtauen holt sich die WP Wärme aus dem Heizwasser, die der Wärmezähler nicht abzieht. Mit Haken rechnen **COP und JAZ netto**, die COP-Kacheln zeigen **netto │ brutto** nebeneinander, und „Takte & Energie“ zeigt den Wärmeentzug je Tag, Woche, Monat und Jahr. Siehe [Abtauen in COP und JAZ](#abtauen-in-cop-und-jaz-optional).
- **Energie-Kacheln ab 1.000 kWh in MWh** (z. B. „3,07 MWh“ statt „3.066,60 k…“), Nachkommastellen nach Größe.
- Aufklappbare Erklärungen in Ampel, Füllmenge und Tabelle.

### Neu in 1.3.4

- **Schutz beim Umstellen des Modells:** Ändert sich der Faktor für die kWh der WP (anderes Modell gewählt oder die Phasenerkennung schlägt um), gilt er erst ab dem nächsten Tageszähler der WP (≈ 00:15). „Strom heute“ springt nicht mehr, und HA zählt keinen Rücksprung doppelt. Woche, Monat, Jahr und die PV-Aufteilung setzen beim Wechsel neu an. Die Leistung in W folgt dem Modell sofort.
- **Hauptseite:** ganz unten zwei neue Graphen über 7 Tage (Stundenmittel): **Wärmeleistung** mit Leistung elektrisch sowie **Außen und TOut** mit OTC. Gezeigt wird der eigene Außenfühler aus den Optionen, ohne eigenen Fühler der Fühler der WP.

### Neu in 1.3.3

- **3-phasige Modelle (-3T):** Die WP meldet über Modbus nur Spannung und Strom **einer** Phase. Mit einem Modell „…-3T“ in den Optionen rechnet die Integration die Leistung jetzt mit U × I × 3 (bzw. × √3, wenn die WP ≈ 400 V meldet). Ob der Stromzähler der WP nur eine Phase zählt, erkennt sie selbst und rechnet dann auch die kWh hoch – damit stimmen COP und JAZ. Siehe [3-phasige Modelle](#3-phasige-modelle--3t). ⚠️ Noch nicht mit einem echten Zähler an einer 3T-Anlage bestätigt – Rückmeldungen willkommen.
- **Eigener Stromzähler mit mehreren Entitäten:** z. B. die drei Phasen eines **Shelly 3EM** – sie werden addiert.
- **Spannung wählbar:** intern von der WP, eigener Sensor oder fester Wert – für Anlagen, deren WP zu wenig Spannung meldet.
- **Abgleich am eigenen Zähler:** Ohne Leistungssensor wird U × I am eigenen Stromzähler abgeglichen und Durchfluss × Spreizung am Wärmemengenzähler.
- **Karte „Leistung jetzt“** zeigt Spannung, Quelle und Abgleich passend zu den gewählten Zählern; neue Attribute zum Nachprüfen, siehe [Leistung jetzt](#leistung-jetzt-w-und-cop-jetzt).
- **Kältekreis-Ampel:** Die Überhitzung wird gegen den **in der WP eingestellten Sollwert** (P92–P96) bewertet statt fest 2–8 K – viele 3T-Modelle sind werkseitig auf 0,5 K eingestellt und standen bisher immer auf Rot. Siehe [Kältekreis-Ampel](#kältekreis-ampel) und [Unterschiede zwischen den Modellen](#unterschiede-zwischen-den-modellen).

### Neu in 1.3.2

- **Eigene Zähler:** In den Optionen (Abschnitt „Eigene Zähler“) wählst du, womit gerechnet wird: mit den Werten der WP oder mit einem eigenen **Stromzähler** (Shelly EM, geeichter Zähler über Modbus oder Lesekopf) bzw. **Wärmemengenzähler**. Alle Werte, COP, JAZ, PV-Anteil und Einsparungen rechnen dann damit, beim Umstellen ohne Sprung. Wahlweise erscheinen die WP-Werte zum Vergleich in den Graphen. Siehe [Optionen](#43-optionen-gerät--️-konfigurieren). ⚠️ Mit echten externen Zählern noch wenig getestet, Rückmeldungen willkommen.
- **Nachtmodus der WP wird erkannt:** Die eigene Regelung lernt nachts nicht und hebt nicht sinnlos an. Neuer Schalter **„Nachtabsenkung ausgleichen“** (+2 K auf P09 im Nachtfenster). Siehe [Nachtmodus](#nachtmodus-der-wärmepumpe-ab-132).

### Neu in 1.3.1

- **Modell wählbar:** In den Optionen das Modell der Wärmepumpe wählen (6, 9, 12, 16, 19 kW, jeweils auch 3T, sowie 22 kW-3T). Die Spalte **„Werk (Modell)“** auf den Parameterseiten zeigt die Werkseinstellungen dieses Modells. Die Übergangszeit schreibt P45 höchstens bis zum Werkswert des Modells (z. B. 19 kW: 75 Hz). Standard ist 9 kW, bestehende Installationen ändern sich nicht.
- **Fehlercodes nach Betriebsanleitung V06:** Bezeichnung und Bemerkung (mögliche Ursache, was prüfen) zu jedem Fehler – auf der Seite „Fehler“ und in der Benachrichtigung. Dazu aufklappbare Tabellen aller Codes E01–E99 und der Treiberfehler E20-x.
- **Display-Nachbau näher am Original:** „4-Wege-Ventil“ statt „Abtauventil“ (es hat im Heizbetrieb Strom und ist beim Abtauen stromlos), Verbindung Abscheider → Kompressor ergänzt, Werte wie am Display über dem Strich mit der Einheit darunter (Ps:MPa, Ts:°C …), EEV und Sammler wie am Original. Danke an Ralf für den Hinweis ([#3](../../issues/3)).
- **Parameterseiten ohne Lücken:** Die Gruppen werden auf drei gleich hohe Spalten verteilt.

### Neu in 1.3.0

- **Eigene Regelung verbessert:** Raum-Nachführung reagiert schneller, wenn es deutlich zu kalt ist, und gedämpft, wenn es zu warm ist (kurze Fremdwärme von Ofen/Kochen zählt nicht, kein Aufschaukeln mehr). Raum-Soll in 0,1-K-Schritten. **Gebäude / Heizsystem** (Heizkörper, Fußbodenheizung, Benutzerdefiniert) mit **Feineinstellung**.
- **Prognose-Baustein:** reagiert vorab auf die Stundenprognose der Wetter-Entität; stündliche Vorhersage und 24-h-Temperaturkurve auf der Seite „Regelung“. Wetter-Entität wird in den Optionen vorgeschlagen.
- **Heizkurve P08:** Ändert sich P08, gleicht die Regelung das aus (kein doppeltes Korrigieren). Optional: **Heizkurve lernen** passt P08 einmal am Tag langsam an.
- **Wärmste Stunden** *(experimentell)*: heizt bevorzugt in den wärmeren Stunden des Tages, mit Tagesauswertung.
- **Übergangszeit** *(Technikerzugang, auf eigene Gefahr)*: begrenzt bei milder Außentemperatur Lüfter (P60), Höchstfrequenz (P45) und Frequenzreduktion (P114) gegen Takten. Dazu optional **Kompressor-Stufen**: P45 nach Außentemperatur, für einen gleichmäßigeren Kompressor.
- **Abtauungen** im Dashboard (heute, 24 h, je Tag) und **Zähler der Schreibvorgänge** in die WP (je Parameter und Herkunft).
- **Parameter** nach der Hofman-Werksliste 9 kW benannt und beschrieben; auf den Parameterseiten eine Spalte **„Werk (9 kW)“** mit dem Werkswert.
- **Sicherheit:** Seite „Regelung“/„Übergangszeit“ in den Optionen abgewählt → die Regelung schaltet sich sauber aus und schreibt die Grundwerte zurück; ohne Raumfühler geht P09 auf den Grundwert; nie zwei Schreibvorgänge gleichzeitig.
- **Dashboard:** Namen ohne „WP“ davor (HA 2026.10), Einstellungen rechts, Erklärtexte aufklappbar.

Alle neuen Regelungen sind nach dem Update **aus** und müssen bewusst eingeschaltet werden. Entity-IDs sind unverändert, bestehende Automationen laufen weiter.

![Dashboard: Arbeitsstatus](docs/images/ha-arbeitsstatus.jpg)

| Smartphone | Original-Display „Arbeitsstatus“ |
|---|---|
| <img src="docs/images/dashboard-smartphone.jpg" width="300"> | <img src="docs/images/display-arbeitsstatus.jpg" width="450"> |

### Dashboard nach deinen Wünschen
Welche Seiten das Dashboard zeigt, entscheidest du selbst – **jederzeit**, nicht nur bei der Installation:
**Einstellungen → Geräte & Dienste → Avarma Wärmepumpe → ⚙️ Konfigurieren → „Seiten im Dashboard“**. Häkchen setzen oder entfernen, **OK** – fertig (danach die Seite neu laden). Die Reihenfolge der Reiter stellst du im Feld **„Reihenfolge der Reiter“** darunter ein.
**PV**, **Einsparungen**, **Regelung**, **Übergangszeit**, **Kältekreis** und **Diagnose** sind wählbar; Arbeitsstatus, Takte & Energie, Fehler und Parameter sind immer dabei. Abgewählte Seiten verschwinden nur aus dem Dashboard, die Funktionen dahinter laufen weiter.

| Seiten wählen | PV (optional) | Einsparungen (optional) |
|---|---|---|
| <img src="docs/images/ha-optionen-seiten.jpg" width="320" alt="Seiten im Dashboard wählen"> | <img src="docs/images/ha-pv.jpg" width="320" alt="Seite PV"> | <img src="docs/images/ha-einsparungen.jpg" width="320" alt="Seite Einsparungen"> |

---

## Was du bekommst

- **Nachgebautes Display „Arbeitsstatus“**: Kältekreis mit allen Live-Werten (Ps/Pd, Ts/Td/Tc, TOut/TIn, Q, Ty, Kompressor A/Hz, EEV, Lüfter) und den Ausgängen C1–C3, G1/G2, E1/E2, 4-Wege-Ventil und Öl-Heizung (Verdichter-Heizband).
- **Hauptbild** mit TOut und dem wirksamen Soll (Heizkurve, P02, Warmwasser) als Tacho, dessen Farben mit dem Soll mitwandern, **EIN/AUS-Knopf** mit Sicherheitsabfrage, **Betriebsart** (Heizen / WW / Kühlen …) und **Nachtmodus** samt Uhrzeiten.
- **Takt-Zählung**: Kompressor-Starts heute, Woche, Monat, Jahr und gesamt (aus dem internen Zähler der WP), dazu Laufzeit, Ø Laufzeit pro Start, Balkendiagramme und eine Aufzeichnung jedes Starts und Stopps.
- **Kältekreis**: Ampel mit 9 Kennwerten (Überhitzung gegen den in der WP eingestellten Sollwert, Unterkühlung, Heißgas-Überhitzung Td − TH, Expansionsventil, Temperaturhub, Abstände Luft/Wasser, Spreizung, Vorlauf zum Soll), Zeit im Richtbereich je Tag, **Hinweis zur Kältemittel-Füllmenge** (mit 24-h-Übersicht je Stunde), **Kältekreis-Analyse** mit allen Werten übereinander und genaue Aufzeichnung – mit aufklappbaren Erklärungen.
- **Energie** aus den Zählern der Wärmepumpe (wie am Display): Wärme, Strom, erneuerbar, COP heute, JAZ – optional netto mit abgezogenem Wärmeentzug beim Abtauen.
- **Leistung jetzt**: elektrische Leistung in Watt (aus Spannung × Strom der WP, laufend am Stromzähler abgeglichen; 3-phasige Modelle, eigene Zähler und eigene Spannung werden berücksichtigt), Wärmeleistung und **COP jetzt**.
- **Seite „Einsparungen“**: Heizkosten der WP im Vergleich zu **Heizöl, Gas, Pellets und Stückholz** – eigene Preise, Grundgebühren und Wartung eintragbar, Ersparnis und CO₂ je Monat und Jahr als Balkendiagramm. Mit PV zusätzlich **Heizkosten der WP mit und ohne PV** und die **Ersparnis durch die PV**.
- **Heizwärmebedarf**: **Heizlast** in kW bei Norm-Außentemperatur und hochgerechneter **Jahres-Heizwärmebedarf** in kWh und kWh/m²·Jahr – berechnet aus der Tageswärme der WP und der Außentemperatur.
- **Seite „PV“ (optional)**: wie viel Strom der WP aus **PV, Akku und Netz** kommt – jetzt, heute, Woche, Monat, Jahr, je Tag und je Monat. Braucht einen Sensor für die Netzleistung des Hauses (siehe 4.3).
- **Eigene Regelung (optional)**: verschiebt die eingebaute Heizkurve der WP sanft nach deiner **Raumtemperatur** (eigene Raumfühler), gleicht einen **in der Sonne zu warm messenden Außenfühler** aus (eigener Außenfühler) und **lädt vor Frost vor** (Wetterprognose) – mit Schutz gegen Takten. Ein-/ausschaltbar, ausfallsicher.
- **Seiten wählbar**: PV, Einsparungen, Regelung, Kältekreis und Diagnose lassen sich in den Optionen jederzeit ein- und ausblenden.
- **Fehler**:
  - aktive Fehler im Klartext mit Bemerkung aus der Betriebsanleitung (E01–E99, Treiberfehler)
  - Fehlerspeicher der WP
  - Fehler quittieren per Knopf
  - Benachrichtigung bei Störung in Home Assistant und als Push aufs Handy (mit Fehlertext)
- **Alle Parameter P00–P150 und P201–P208 lesen UND ändern**:
  - aufgeteilt in **Benutzer-Parameter** (blau am Display, Benutzer-Code) und **Techniker-Parameter** (weiß am Display, Techniker-Code)
  - jeweils mit deutscher Erklärung und erlaubtem Bereich
  - Änderungen landen im Logbuch
  - Werksreset, RS485-Adresse und Kompressormodell sind gesperrt
- **Uhr der Wärmepumpe** wird täglich geprüft (und gestellt, wo die Steuerung das zulässt). Geht sie falsch, kommt ein Hinweis, die Uhr am Display zu stellen – bei der getesteten Anlage gibt das Original-Display die Uhrzeit vor.


### Screenshots

| Arbeitsstatus | Energie pro Tag & Takte |
|---|---|
| ![Arbeitsstatus](docs/images/ha-arbeitsstatus.jpg) | ![Energie pro Tag und Takte](docs/images/ha-energie-takte.jpg) |
| **Takte & Energie** (mit Leistung jetzt) | **Takte & Energie (Verläufe)** |
| ![Takte & Energie](docs/images/ha-takte-energie.jpg) | ![Takte & Energie, Verläufe](docs/images/ha-takte-energie-2.jpg) |
| **PV: Woher kommt der Strom der WP?** | **Einsparungen: Jahresübersicht und Preise** |
| ![PV](docs/images/ha-pv.jpg) | ![Einsparungen](docs/images/ha-einsparungen.jpg) |
| **Einsparungen: Heizkosten und Ersparnis je Monat** | **Einsparungen: CO₂ und Ersparnis je Jahr** |
| ![Einsparungen je Monat](docs/images/ha-einsparungen-2.jpg) | ![Einsparungen CO₂ und Jahr](docs/images/ha-einsparungen-3.jpg) |
| **Drücke, Temperaturen & Status** | **Kältekreis** |
| ![Verläufe und Status](docs/images/ha-verlaeufe-status.jpg) | ![Kältekreis](docs/images/ha-kaeltekreis.jpg) |
| **Fehler** | **Parameter** |
| ![Fehler](docs/images/ha-fehler.jpg) | ![Parameter](docs/images/ha-parameter.jpg) |
| **Benutzer-Parameter** | **Diagnose** |
| ![Benutzer-Parameter](docs/images/ha-benutzer-parameter.jpg) | ![Diagnose](docs/images/ha-diagnose.jpg) |

#### Am Smartphone

| | | | |
|---|---|---|---|
| <img src="docs/images/dashboard-smartphone.jpg" width="200" alt="Display"> | <img src="docs/images/phone-hauptbild.jpg" width="200" alt="Hauptbild"> | <img src="docs/images/phone-takte.jpg" width="200" alt="Takte"> | <img src="docs/images/phone-kompressor.jpg" width="200" alt="Kompressor 24 h"> |
| <img src="docs/images/phone-verlaeufe.jpg" width="200" alt="Drücke und Temperaturen"> | <img src="docs/images/phone-starts.jpg" width="200" alt="Kompressor-Starts"> | <img src="docs/images/phone-energie.jpg" width="200" alt="Energie"> | |

---

## 1. Hardware

| Teil | Hinweis |
|---|---|
| Avarma / Hofman R290 Monoblock | getestet: 9 kW |
| **RS485 ↔ Ethernet-Gateway** | getestet: **USR-TCP232-304**. Möglich sind auch Elfin EW11/EW11A (WLAN) oder Waveshare RS485 TO ETH |
| 2-adrige Leitung (verdrillt) | A/B, optional GND |

> **USB-RS485-Stick:** Die Integration spricht nur über das Netzwerk (Modbus TCP / RTU over TCP). Ein USB-Stick geht nur mit einem Umweg wie `ser2net`, deshalb ist ein Gateway die einfachere Lösung.
> ⚠️ **Nicht** geeignet: USB-RS232-Adapter mit passivem RS232→RS485-Wandler (z. B. „STM485S“) und reine USB-TTL-Adapter. Die liefern kein Signal.

## 2. Anschluss an der Wärmepumpe

> ⚠️ **Wärmepumpe vorher allpolig stromlos schalten.** Im Gerät liegen 230 V an, und es enthält R290 (Propan).

### 2.1 Klemmleiste: Klemmen 11 (A) und 12 (B)
Die RS485-Leitung zum Gateway kommt an die Kundenklemmen **11 = A** und **12 = B** („RS485 – User wiring“).

![Klemmleiste mit RS485 an 11/12](docs/images/klemmleiste-11-12.jpg)

### 2.2 Hauptplatine: grünen Stecker von COMM2 auf COMM3 umstecken
**Ab Werk geht von 11/12 noch keine Kommunikation aus.** Intern führen die Klemmen 11/12 über einen grünen 4-poligen Stecker (`+12V G A B`) auf **COMM2**, und COMM2 ist für Modbus nicht aktiv.

**Lösung:** Die beiden grünen Stecker auf der Hauptplatine **tauschen**. Der Stecker mit der Leitung von 11/12 kommt auf **COMM3** (`+12V G A3 B3`), der andere auf COMM2. An der Klemmleiste ändert sich nichts.

![Hauptplatine: Leitung von 11/12 jetzt auf COMM3](docs/images/platine-comm3.jpg)

| Anschluss | Funktion |
|---|---|
| COMM1 (`+5V G A1 B1`) | **Original-Display**, nicht anfassen |
| COMM2 (grün) | ab Werk mit 11/12 verbunden, für Modbus inaktiv |
| **COMM3 (grün, `A3 B3`)** | **Modbus für Home Assistant** ✅ (Slave 1) |
| COMM4 (`+12V G A4 B4`) | ab Werk belegt, nicht anfassen |

### 2.3 Gateway anschließen
<img src="docs/images/gateway-usr-tcp232-304.jpg" width="260" align="right">

Am USR-TCP232-304:
- **A** ← Klemme 11
- **B** ← Klemme 12
- **G** optional an Masse
- Versorgung **5 V DC**, Netzwerk an den Switch bzw. Router.

Kommt keine Antwort, tausch A und B einmal (manche Hersteller beschriften verkehrt herum). Laufen Display und Home Assistant gleichzeitig, ist das kein Problem, weil sie an getrennten Ports hängen (Display an COMM1, Home Assistant an COMM3).

<br clear="right">

## 3. Gateway einrichten (USR-TCP232-304)

In der Weboberfläche des Gateways (Zugangsdaten laut Handbuch; **ändere das Standard-Passwort**):

| Einstellung | Wert |
|---|---|
| Baudrate | **9600** |
| Data / Parity / Stop | **8 / None / 1** |
| Work Mode | **TCP Server** |
| Local Port | **502** |
| Modbus-TCP-Umwandlung | **aus** (transparent) |

Gib dem Gateway im Router eine **feste IP** (DHCP-Reservierung).

## 4. Home Assistant einrichten

Voraussetzungen: Home Assistant ab 2025.1 und [HACS](https://hacs.xyz/docs/use/).

### 4.1 Integration über HACS installieren

[![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=KaHu85&repository=HA-Hofman-Energy-Dashboard-avarma-heatpump&category=integration)

1. Auf den Button klicken, die eigene Home-Assistant-Instanz bestätigen und in HACS **Herunterladen** wählen.
   Ohne Button: HACS → ⋮ → *Benutzerdefinierte Repositories* → `https://github.com/KaHu85/HA-Hofman-Energy-Dashboard-avarma-heatpump`, Typ *Integration* → hinzufügen, dann „Avarma Wärmepumpe“ suchen und herunterladen.
2. Home Assistant **neu starten**.

<details><summary>Manuell ohne HACS</summary>

Den Ordner `custom_components/avarma` aus diesem Repository nach `<config>/custom_components/avarma` kopieren (z. B. per Samba- oder File-Editor-Add-on) und Home Assistant neu starten. Updates kommen dann nicht automatisch.
</details>

### 4.2 Wärmepumpe hinzufügen

[![Integration hinzufügen](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=avarma)

1. Auf den Button klicken oder: Einstellungen → Geräte & Dienste → **Integration hinzufügen** → „Avarma Wärmepumpe“.
2. Eintragen:
   - **IP-Adresse** des Gateways
   - **Port:** `502`
   - **Slave-ID:** `1`
   - **Protokoll:** *RTU over TCP* (Gateway transparent, wie in Abschnitt 3) bzw. *Modbus TCP*, wenn dein Gateway selbst umsetzt
3. Beim Speichern wird die Verbindung geprüft. Klappt das nicht: Protokoll, A/B-Verdrahtung und 9600 8N1 am Gateway kontrollieren.

> Es darf **nur ein** System gleichzeitig die Wärmepumpe über das Gateway abfragen. Zwei Abfragen auf demselben Bus stören sich gegenseitig.

> **IP oder Port später ändern:** Einstellungen → Geräte & Dienste → Avarma Wärmepumpe → beim Eintrag ⋮ → **Neu konfigurieren**. Die aktuellen Werte sind vorausgefüllt und lassen sich anpassen. Optionen, Zähler und Verläufe bleiben erhalten.

| ⋮ → Neu konfigurieren | Verbindung ändern |
|---|---|
| <img src="docs/images/ha-integration-menue.jpg" width="420"> | <img src="docs/images/ha-neu-konfigurieren.jpg" width="380"> |

### 4.3 Optionen (Gerät → ⚙️ **Konfigurieren**)

| Option | Bedeutung |
|---|---|
| **Modell der Wärmepumpe** | Leistungsgröße deiner Anlage (Standard 9 kW). Bestimmt die Werkseinstellungen in der Spalte „Werk“ der Parameterseiten und die höchste Frequenz, die die Übergangszeit für P45 schreiben darf (Werkswert des Modells). Es wird dabei nichts in die WP geschrieben. |
| **Techniker-Code** | Derselbe Code wie am Display deiner Anlage (vom Installateur bzw. Hersteller). Er wird nur lokal in Home Assistant gespeichert. Leer = Techniker-Parameter bleiben gesperrt. Solange die **Übergangszeit** eingeschaltet ist (oder ihre Normalwerte noch nicht zurückgeschrieben hat), lässt sich der Code nicht löschen – ohne Code könnte sie die Normalwerte nicht mehr zurückschreiben. |
| **Techniker-Freigabe per Schalter erlauben** | Aus = Techniker-Parameter nur nach Eintippen des Codes. Ein = der gespeicherte Code genügt, der Schalter „Techniker-Freigabe“ gibt die Parameter für 15 Minuten frei. Nur einschalten, wenn niemand Unbefugtes Zugriff auf dein Home Assistant hat. |
| **Push-Benachrichtigung an** | z. B. `notify.mobile_app_mein_iphone` für Störungen und den R290-Alarm. Den Namen findest du unter Entwicklerwerkzeuge → Aktionen → „notify.“. |
| **Uhr täglich stellen** | stellt bzw. prüft die Uhr der Wärmepumpe täglich um 03:17 und beim Start (Hinweis, falls sie am Display gestellt werden muss) |
| **Dashboard bereitstellen** | legt das Dashboard „Wärmepumpe“ an (Standard: ein), siehe 4.4 |
| **Seiten im Dashboard** | Regelung, Übergangszeit, PV, Einsparungen, Zeitprogramm, Warmwasser (nur mit P63 = 1), Kältekreis, Diagnose einzeln an/aus (Standard: alle; später neu hinzugekommene Seiten sind zuerst eingeschaltet). Arbeitsstatus, Takte & Energie, Fehler und Parameter sind immer dabei. Jederzeit änderbar; nach **OK** lädt die Integration neu, dann die Seite neu laden. **Wichtig:** Wird „Regelung“ bzw. „Übergangszeit“ abgewählt, **schaltet sich die jeweilige Regelung aus** (P09 zurück auf den Grundwert bzw. P60/P45/P114 auf die Normalwerte); wird „Zeitprogramm“ abgewählt, schaltet sich das Zeitprogramm aus. Nichts läuft unsichtbar weiter. |
| **Reihenfolge der Reiter** | Reihenfolge der Seiten im Dashboard (Arbeitsstatus bleibt vorn). Zum Verschieben eine Seite mit × entfernen und neu hinzufügen, sie kommt dann ans Ende. Nicht genannte Seiten stehen hinter ihrem Vorgänger aus der Standard-Reihenfolge. |
| **Abfrageintervall** | Standard 10 s (Parameter alle 15 min, Energiezähler alle 5 min) |
| **Netzleistung des Hauses** | *Optional, für die Seite „PV“.* Ein Sensor in **W** (oder kW) mit dem Netzbezug des ganzen Hauses: **+ = Bezug** aus dem Netz, − = Einspeisung. Typisch: Smart Meter (z. B. über P1-/IR-Lesekopf), Shelly 3EM/Pro 3EM („Total Power“), Netz-Sensor des Wechselrichters bzw. Energiezählers (Fronius, SMA, Victron „Grid“ …). Zählt dein Sensor umgekehrt (+ = Einspeisung), vorher einen Template-Sensor mit umgekehrtem Vorzeichen anlegen. **Mehrere wählbar** (z. B. die drei Phasen eines Zählers, werden addiert). Leer = keine PV-Auswertung. |
| **Akkuleistung** | *Optional, nur mit Hausakku.* Sensor in **W** mit der Lade-/Entladeleistung des Akkus: Standard **+ = Laden, − = Entladen** (wie Victron „Battery power“). Ohne Akku-Sensor wird PV und Akku gemeinsam als „PV“ gezählt. Mehrere wählbar (addiert). |
| **PV-Leistung** | *Optional, ab 1.3.6.* Erzeugung der PV-Anlage in W (mehrere Wechselrichter/Strings werden addiert). Ist sie eingetragen, bekommt die WP Netz, Akku und PV **anteilig wie das ganze Haus** (siehe [PV](#pv-woher-kommt-der-strom-der-wärmepumpe-optional)); leer = „Netz zuerst“. |
| **Eigener Außenfühler** | *Optional.* Temperatursensor im Schatten (z. B. Shelly, Wetterstation). Wird für die **eigene Regelung** (Sonnenkorrektur), die **Übergangszeit** (wählbar) und den **Heizwärmebedarf** statt des WP-Fühlers verwendet – der sitzt oft in der Sonne und misst dann deutlich zu warm. |
| **Raumfühler für die eigene Regelung** | *Optional.* Ein oder mehrere Raumthermometer, gerechnet wird mit dem **Mittelwert**. Am besten Räume, die typisch für das Haus sind (z. B. Wohnzimmer, Gang) – nicht Bad, Sauna oder einen Raum mit Ofen. |
| **Wetter mit Stundenprognose** | *Optional.* Wetter-Entität für den **Prognose-Baustein** der eigenen Regelung, das **Vorladen vor Frost** und die Vorhersage auf der Seite „Regelung“. Vorgeschlagen wird **Open-Meteo**, falls vorhanden (für Österreich/Deutschland empfohlen), sonst **Met.no** (`weather.forecast_home`, richtet Home Assistant meist bei der Ersteinrichtung ein). Siehe [Wetterprognose einrichten](#wetterprognose-einrichten). |
| **Akku-Sensor zählt umgekehrt** | Einschalten, wenn dein Akku-Sensor beim **Entladen positiv** ist (bei manchen Hybrid-Wechselrichtern so). Prüfen: abends ohne Sonne, wenn der Akku das Haus versorgt, muss der Sensor ohne Schalter **negativ** sein. |

**Abschnitt „Eigene Zähler (Strom, Wärmemenge)“ unten in den Optionen (aufklappen, ab 1.3.2):** Wähle, womit gerechnet wird: mit den **Werten der Wärmepumpe** (Standard) oder mit einem **eigenen Zähler**.

| Option | Bedeutung |
|---|---|
| **Strom: rechnen mit** | „Werte der Wärmepumpe“ = Stromzähler der WP, Leistung aus U × I. „Eigener Zähler“ = z. B. **Shelly EM / Pro EM**, ein **geeichter Zähler** über Modbus oder ein Infrarot-Lesekopf (SML/D0). |
| **Strom: eigener Zähler** | Zählerstand in kWh oder Wh (Gerätetyp *Energie*, steigt immer weiter, z. B. „Total energy“). Pflicht bei „eigener Zähler“. **Mehrere wählbar** (ab 1.3.3): z. B. beim **Shelly 3EM** die drei Phasen A, B, C – sie werden addiert. Hat der Zähler eine Summe aller Phasen (Shelly Pro 3EM „Total energy“), nur diese wählen. |
| **Strom: eigene Leistung** | *Optional.* Leistung in W oder kW, ebenfalls mehrere wählbar (werden addiert). Ersetzt „Leistung elektrisch“ und damit auch den COP jetzt. Leer = weiterhin U × I der WP. |
| **Strom: eigene Stromstärke** | *Optional.* Strom in A. Ersetzt „Kompressor Strom“ im Dashboard. Ab 1.3.6 mehrere wählbar (z. B. drei Phasen) – sie werden **gemittelt** (Sensor `sensor.wp_strom_eigener_zahler`, Einzelwerte als Attribut). |
| **Wärme: rechnen mit / Wärmemengenzähler** | Wie beim Strom, für einen **Wärmemengenzähler** (kWh, Wh oder MWh). Optional dazu die **Wärmeleistung** (W/kW) statt Durchfluss × Spreizung der WP. Ohne Wärmeleistung wird Durchfluss × Spreizung laufend am Wärmemengenzähler abgeglichen (ab 2 kWh, Faktor 0,5–1,5), damit kW und kWh zusammenpassen. |
| **Spannung für U × I** | *Ab 1.3.3.* „Intern von der WP“ (Standard), „eigener Sensor“ (Spannung in V, z. B. vom Shelly oder Zähler; bei 3-phasig die Phasenspannung ≈ 230 V, ab 1.3.6 mehrere Phasen wählbar und gemittelt; fällt er aus, gilt wieder die WP) oder „fester Wert“ (z. B. 230 V). Die Leistung rechnet sofort mit der gewählten Spannung. Weil der Abgleich sonst am WP-Zähler alles wieder zurückrechnen würde, werden auch die **kWh der WP** im selben Verhältnis korrigiert (Annahme: die WP zählt mit ihrer eigenen Spannung). Diese Korrektur gilt je Tag fest (Mittel des Vortags bei laufendem Kompressor, 0,8–1,25) und erst ab dem Tag nach dem Umstellen – so springt „Strom heute“ nie zurück. Mit eigenem Stromzähler zählen dessen kWh, die Spannung wirkt dann nur auf die Leistung. |
| **Wärme: Wärmeentzug beim Abtauen gegenrechnen** | *Ab 1.3.5, Standard aus.* Zieht die Wärme, die die WP beim Abtauen aus dem Heizwasser holt, von der Wärme für **COP und JAZ** ab und blendet die Anzeige dazu ein. Siehe [Abtauen in COP und JAZ](#abtauen-in-cop-und-jaz-optional). |
| *Hinweis* | Bei einer **einphasigen WP** in den Strom- und Spannungsfeldern nur die Phase der WP wählen. Netz, Akku und PV dürfen auch dann mehrere Phasen haben. |
| **WP-Werte in den Graphen zusätzlich zeigen** | Nur in den Graphen **Energie pro Tag** und **Kompressor 24 h** (Strom in A, Leistung in W) erscheinen dann zum Vergleich auch die Werte der WP. Alle anderen Seiten und Kacheln zeigen nur den gewählten Zähler. |

Mit eigenem Zähler rechnen **alle** Werte damit: Strom/Wärme heute, Woche, Monat, Jahr, COP, JAZ, PV-Anteil, Einsparungen, Tagesstatistik und Heizwärmebedarf. Beim Umstellen übernimmt der Zähler die bisherigen Werte von **heute, Monat und Jahr** der WP und zählt ab dann selbst weiter. Es gibt also keinen Sprung in den Statistiken. Der Tag wechselt zur selben Zeit wie bei der WP (≈ 00:15), damit Wärme und Strom immer zum selben Tag gehören. Für den Vergleich legt die Integration die Sensoren `sensor.wp_strom_heute_wp`, `sensor.wp_leistung_elektrisch_wp` bzw. `sensor.wp_warme_heute_wp`, `sensor.wp_thermische_leistung_wp` an.

| Optionen (Teil 1: Code, Push, Uhr, Dashboard, Seiten) | Optionen (Teil 2: Netz, Akku, Fühler, Wetter) |
|---|---|
| <img src="docs/images/ha-optionen.jpg" width="380" alt="Optionen der Integration"> | <img src="docs/images/ha-optionen-regelung.jpg" width="380" alt="Optionen: Fühler und Wetter"> |

#### 3-phasige Modelle (`-3T`)

Die WP meldet über Modbus nur **eine** Spannung (Register 4381 „AC power voltage“) und **einen** Strom (4379 „Compressor input current“), auch bei den 3-phasigen Modellen – ein eigenes Leistungsregister gibt es laut Hofman-Modbus-Protokoll (TDB 24.11.2025) nicht. U × I wäre dort nur etwa ein Drittel der echten Leistung. Ist in den Optionen ein Modell mit **„-3T“** gewählt, rechnet die Integration:

- **Leistung:** U × I × 3 (meldet die WP ≈ 230 V Phasenspannung) bzw. × √3 (meldet sie ≈ 400 V Leiterspannung), dann wie bisher × Abgleichfaktor.
- **Stromzähler der WP (kWh, damit COP/JAZ):** Die Integration vergleicht laufend, was der WP-Zähler zählt, mit U × I einer Phase. Liegt das Verhältnis bei ≈ 1, zählt die WP nur eine Phase → ihre kWh werden ebenfalls × 3 (bzw. × √3) gerechnet. Liegt es bei ≈ 3, zählt sie schon alle Phasen → die kWh bleiben, wie sie sind. Solange noch keine 2 kWh verglichen sind, gilt × 3. Ein Wechsel dieses Faktors (z. B. Modell umgestellt) wirkt auf die kWh erst ab dem nächsten Tageszähler der WP (ab 1.3.4), damit „Strom heute“ nicht springt.
- Am Sensor **„Leistung elektrisch“** stehen als Attribute `phasen`, `phasenfaktor`, `wp_stromzaehler_faktor` und `zaehler_verhaeltnis` – damit lässt sich prüfen, was gerechnet wird.

Wer einen eigenen 3-phasigen Zähler hat (Shelly 3EM, Pro 3EM, geeichter Zähler), sollte ihn oben wählen – dann zählt dessen Messung, egal was die WP meldet. Alle anderen Modelle rechnen wie bisher einphasig.

| Optionen (Teil 1: Code, Push, Uhr, Dashboard, Seiten) | Optionen (Teil 2: Netz, Akku, Fühler, Wetter) |
|---|---|
| <img src="docs/images/ha-optionen.jpg" width="380" alt="Optionen der Integration"> | <img src="docs/images/ha-optionen-regelung.jpg" width="380" alt="Optionen: Fühler und Wetter"> |

### 4.4 Dashboard
Das Dashboard **„Wärmepumpe“** legt die Integration selbst an. Es erscheint nach dem Einrichten automatisch in der Seitenleiste, mit allen Unterseiten und dem Display-Nachbau. **card-mod oder andere Zusatzkarten sind nicht nötig** – auch die Diagramme der Seiten „PV“ und „Einsparungen“ bringt die Integration selbst mit. Mit jedem Update der Integration wird auch das Dashboard aktualisiert. Nach einem Update die Seite einmal neu laden (Cmd/Strg + Shift + R, in der App: Frontend-Cache zurücksetzen), sonst zeigen neue Karten „Konfigurationsfehler“.

<details><summary>Eigenes, veränderbares Dashboard statt des mitgelieferten</summary>

Das mitgelieferte Dashboard lässt sich in der Oberfläche nicht bearbeiten, dafür bleibt es immer aktuell. Wer es selbst anpassen will:
1. In den Optionen der Integration „Dashboard bereitstellen“ ausschalten.
2. Einstellungen → Dashboards → **Dashboard hinzufügen** → „Neues Dashboard von Grund auf“ → URL z. B. `waermepumpe`.
3. Dashboard öffnen → ✏️ → ⋮ → **Raw-Konfigurationseditor** → Inhalt von [`homeassistant/dashboards/waermepumpe.yaml`](homeassistant/dashboards/waermepumpe.yaml) einfügen → Speichern.
</details>

### 4.5 Umstieg vom früheren YAML-Paket
Wer die ältere Version mit `packages/avarma.yaml` nutzt (Stand: Branch [`yaml-paket`](https://github.com/KaHu85/HA-Hofman-Energy-Dashboard-avarma-heatpump/tree/yaml-paket)):
1. `packages/avarma.yaml` löschen (und `www/avarma/schema.svg`, wird nicht mehr gebraucht). Wird die Datei in der `configuration.yaml` einzeln eingebunden (z. B. `avarma: !include packages/avarma.yaml`), diese Zeile ebenfalls entfernen, sonst startet Home Assistant im Wiederherstellungsmodus. Dann neu starten.
2. Integration installieren und einrichten wie oben. Solange das alte Paket noch aktiv ist, startet die Integration absichtlich nicht.
3. Die Entitäten heißen wie vorher (z. B. `sensor.wp_vorlauf_tout`), dadurch laufen **Verläufe und Statistiken weiter**. Die Zähler (Starts, Wärme/Strom Woche/Monat/Jahr, Laufzeit) werden beim ersten Start aus der Historie übernommen.
4. Ein früher angelegtes Dashboard mit der URL `waermepumpe` löschen. Die Integration stellt ihres dann selbst bereit (Abschnitt 4.4). Geändert haben sich nur Code-Feld und Freigaben: `text.wp_code_eingeben`, `switch.wp_benutzer_freigabe`, `switch.wp_techniker_freigabe`.

---

## 5. Bedienung

| Reiter | Inhalt |
|---|---|
| **Arbeitsstatus** | Display-Nachbau, Hauptbild, EIN/AUS, Betriebsart, Nachtmodus, **Leistung jetzt** (W, kW, COP jetzt), Takte, Status, Verläufe, ganz unten **Wärmeleistung** und **Außen/TOut** der letzten 7 Tage (Stundenmittel) |
| **Takte & Energie** | Leistung jetzt, Starts Tag/Woche/Monat/Jahr/gesamt, Ø Laufzeit, Start/Stopp-Aufzeichnung, Energie, COP, JAZ |
| **PV** | *optional*: Woher kommt der Strom der WP – PV, Akku, Netz; jetzt, Heute/Woche/Monat/Jahr, je Tag und je Monat (ohne Netz-Sensor nur ein Einrichtungshinweis) |
| **Einsparungen** | Heizkosten der WP (mit PV: mit/ohne PV und Ersparnis durch PV) und Ersparnis gegenüber Heizöl, Gas, Pellets, Stückholz; Jahresübersicht, **Heizwärmebedarf**, Diagramme je Monat und Jahr, CO₂; Preise und Angaben zum Haus eintragen |
| **Regelung** | *optional*: eigene Regelung ein/aus, Raum-Soll, max. Verschiebung, was die Regelung gerade macht, Verlauf 48 h mit den gewählten Fühlern; roter Hinweis, wenn ein Raumfühler ausfällt |
| **Kältekreis** | Live-Werte, Ampel mit 9 Kennwerten und Zeit im Bereich, Kältemittel-Füllmenge (Hinweis), Füllmenge 24 h, Kältekreis-Analyse (alle Werte übereinander), Verlauf und genaue Aufzeichnung, aufklappbare Erklärungen |
| **Fehler** | aktive Fehler im Klartext, Fehlerspeicher, **Fehler quittieren**, Protokoll |
| **Parameter** | → **Benutzer-Parameter** / **Techniker-Parameter**, Nachtmodus, Freigabe |
| **Diagnose** | alle Rohwerte und Bits |

<img src="docs/images/display-parameter.jpg" width="420" align="right">

### Parameter ändern
1. **Benutzer-Freigabe** einschalten (oder im Feld **Code** `99` eingeben und Enter drücken). Techniker-Parameter: Techniker-Code eingeben bzw. – falls in den Optionen erlaubt – den Schalter **Techniker-Freigabe** umlegen. Die Freigabe gilt **15 Minuten**.
2. Wert ändern. Er wird sofort per Modbus in die Wärmepumpe geschrieben, zurückgelesen und im **Logbuch** vermerkt.
3. Ohne Freigabe wird **nichts** geschrieben, und Home Assistant zeigt einen Hinweis.

> ℹ️ **Änderungen am Display oder in der Smart-Life-App erscheinen in Home Assistant erst nach bis zu 15 Minuten.** Die Integration liest die Parameterliste (P06–P150, P201–P208) nur alle 15 Minuten, um den Modbus zu schonen. Nur P02–P05 (Vorlauf-, Kühl-, Warmwasser- und Raum-Soll) und Ein/Aus/Betriebsart kommen alle 10 Sekunden. Steht ein in der App geänderter Wert (z. B. R2 = P148) noch auf dem alten Stand, ist das kein Fehler: einfach etwas warten. Was du in Home Assistant änderst, wird sofort zurückgelesen.

> ⚠️ **Techniker-Parameter sind gefährlich!** Sie steuern Kältekreis, Verdichter, Expansionsventil, Schutz- und Abtaufunktionen. Falsche Werte können die Wärmepumpe in Dauerstörung bringen, den Verdichter beschädigen oder Schutzabschaltungen aushebeln, und eventuell geht die Garantie verloren. **Ändere dort nur etwas, wenn du genau weißt, was der Parameter bewirkt.** Notiere vorher den alten Wert und frag im Zweifel den Hersteller oder Fachbetrieb.

Neben jedem Eingabefeld steht in der Spalte **„Werk (Modell)“** der Werkswert des in den Optionen gewählten Modells (Standard 9 kW) laut Werkseinstellungstabelle AVARMA R290 (PCB V15.18, Controller V2.18).

Die komplette Liste mit Adressen, Bereichen und Erklärungen steht in **[docs/parameter.md](docs/parameter.md)**, alle Register in **[docs/register.md](docs/register.md)**.

<br clear="right">

### Zeitprogramm

Im Reiter **Zeitprogramm** legst du Schaltzeiten an: Uhrzeit, Wochentage und Aktion (Heizen, Heizen + Warmwasser, Warmwasser, Wärmepumpe aus, Wärmepumpe ein). Geschaltet wird nach der Uhr von Home Assistant. Die Zeitsteuerung am Display brauchst du dafür nicht.

- **Beim Start nachholen:** Nach einem Neustart oder dem Einschalten des Programms setzt die Integration den Stand, der gerade gelten sollte.
- **„Aus“ und „Ein“ gehören zusammen:** „Wärmepumpe ein“ ist nur sinnvoll nach einem „Aus“. Sonst schaltet es die WP auch nach einem manuellen Ausschalten wieder ein, die Zeile wird dann markiert.
- **Warmwasser:** „Heizen“ und „Aus“ sperren das Laden des Speichers. Lädt der Speicher gerade oder läuft die Legionellenschaltung, wartet das Programm bis zu 60 min.
- **Frost:** „Wärmepumpe aus“ wird unter 0 °C außen (Außenfühler der WP) nicht ausgeführt.
- Jede Schaltung steht im Logbuch und im Schreibzähler (Herkunft „Zeitprogramm“).

### Warmwasser (Beta)

Der Reiter erscheint nur, wenn die Warmwasser-Funktion aktiv ist (**P63 = 1**). Ändert sich P63, baut die Integration das Dashboard innerhalb einer Minute neu.

- **Oben** steht der Zustand: lädt, warm, wartet, gesperrt (laut Zeitprogramm) oder Legionellenschaltung.
- **Schema:** zeigt, wohin das 3-Wege-Ventil G1 gerade schaltet, Vorlauf und Rücklauf, die Pumpe und den Heizstab E1. Die Farbe des Speichers: ab dem Einschaltpunkt (P04 − P07) hellrot, am Soll rot, darüber dunkelrot; 5 K unter dem Einschaltpunkt hellblau, 10 K darunter blau, sehr kalt dunkelblau.
- **Rechts** die Einstellungen: Soll P04, Hysterese P07, E-Heizung P23, Legionellen P10–P14.
- **Verlauf:** bis 7 Tage genau (Speicher, Soll, Ventil, Legionellen), darüber aus der Langzeitstatistik von Home Assistant (Mittel mit Min/Max, Ladezeit pro Tag).

> ⚠️ Dieser Teil ist noch an keiner Anlage mit Speicher getestet. Ob Laden, Legionellenschaltung und Heizstab richtig erkannt werden, ist noch offen, bitte melden.

### Zwangsabtauung

Der Knopf **Zwangsabtauung** unter „Wärmepumpe EIN / AUS“ startet eine Abtauung (Register 4103 = 1). An der getesteten Anlage beginnt sie nach etwa 10 s. Der Knopf zeigt „gestartet“, „läuft“ (mit Fortschritt nach der üblichen Abtaudauer) und „beendet“. Gesperrt ist er, wenn die WP aus ist oder kühlt, während einer Abtauung, 30 min nach jeder Abtauung und nach 2 Zwangsabtauungen in 3 h.

### Vorlauf-Tacho

*Ab 1.3.6.* Im **Hauptbild** zeigt der rechte Tacho das Soll, auf das die WP gerade regelt – „Soll (Heizkurve)“ (OTC, bei P19 = 1), „Soll (fest, P02)“, „Soll Warmwasser (P04)“ oder „Soll Kühlen (P03)“. Der linke Tacho zeigt TOut mit Farben, die mit diesem Soll mitwandern:

| Farbe | Bereich | heißt |
|---|---|---|
| blau | unter Soll − P06 | unter dem Einschaltpunkt |
| gelb | bis Soll − 3 K | WP heizt auf (nach Start oder Abtauen) |
| grün | Soll − 3 … + 1 K | im Regelbereich |
| rot | über Soll + 1 K | über Soll |

Beim Kühlen spiegelbildlich, bei Warmwasser ohne Bewertung. Die Grenzen −3/+1 K stammen aus 14 Tagen einer 9 kW mit Heizkörpern. Sensor: `sensor.wp_vorlauf_soll_wirksam` (Attribute: Ist, Abweichung, Lage, Zonen).

### Takte (Kompressor-Starts)
Grundlage ist der **interne Startzähler der Wärmepumpe** (Register 4608). Er zählt also auch Starts, bevor Home Assistant lief. Viele Starts mit kurzer Ø-Laufzeit heißt: Die Anlage taktet. Stellschrauben dafür sind z. B. **P06** (Hysterese), **P46** (Mindestfrequenz) und **P114** (Frequenzreduktion) – oder die Regelung [Übergangszeit](#übergangszeit-optional-technikerzugang-auf-eigene-gefahr).

**Abtauungen:** Grundlage ist der Abtau-Zähler der WP (Register 4613). Angezeigt werden *Abtauungen heute*, *Abtauungen 24 h* und *Abtauungen pro Tag (30 Tage)*; im Start/Stopp-Verlauf sind die Abtauphasen markiert. **Abtauen ist kein Start:** Beim Abtauen meldet der Binärsensor „Kompressor läuft“ kurz aus und wieder ein – für Starts deshalb immer den Startzähler (*Kompressor-Starts heute*) nehmen, nicht den Binärsensor. Beim ersten Start holt die Integration die Ausgangswerte aus dem HA-Verlauf von `sensor.wp_abtauvorgange`.

### Energie
<img src="docs/images/display-energie.jpg" width="380" align="right">

Die Werte kommen direkt aus den Energiezählern der Wärmepumpe (dieselben wie am Display unter „Tägliche/Monatliche Energie“). Mit eigenem Strom- oder Wärmemengenzähler (Optionen → Abschnitt „Eigene Zähler“) kommen sie von dort. Die Zähler für Woche, Monat und Jahr können auch im **Energie-Dashboard** verwendet werden.

Die Energie-Kacheln (Wärme, Strom, Erneuerbar) zeigen ab 1.000 kWh **MWh** (z. B. „3,07 MWh“), darunter kWh mit 2 bzw. ab 100 kWh mit 1 Nachkommastelle. Umgerechnet wird nur für die Anzeige; Sensoren und Statistik bleiben in kWh, die genauen Werte zeigt ein Tippen auf die Kachel.

<br clear="right">

#### Abtauen in COP und JAZ (optional)

Beim Abtauen läuft der Kältekreis rückwärts: Die WP holt sich Wärme aus dem **Heizwasser** (der Vorlauf wird kälter als der Rücklauf), um den Verdampfer abzutauen, und muss sie danach wieder nachheizen. Der **Wärmezähler der WP zählt nur vorwärts** – das Nachheizen zählt als Wärme, der Entzug wird nicht abgezogen. Die meisten Wärmemengenzähler machen es genauso. COP und JAZ sind dadurch etwas zu gut. Der Strom fürs Abtauen ist im Stromzähler dagegen enthalten.

Gemessen an einer 9 kW bei Außentemperaturen um 0 °C und feuchter Luft: **18–22 Abtauungen am Tag, je ~0,35 kWh, zusammen 6–8 kWh am Tag**; der Tages-COP liegt netto um **0,1–0,3 niedriger** (4–7 %). Bei trockener Kälte und über ~+7 °C wird deutlich weniger abgetaut.

Die Integration zählt diesen Entzug ab 1.3.5 **immer** im Hintergrund mit: Durchfluss × Spreizung, solange die Spreizung negativ ist, je Tag, Woche, Monat und Jahr. Mit der Option **„Wärme: Wärmeentzug beim Abtauen gegenrechnen“** (Optionen → Eigene Zähler):

- **COP heute, Woche, Monat und JAZ** rechnen mit der Wärme **netto** (Wärme − Entzug). Die COP-Kacheln zeigen dann beides nebeneinander: **„3,76 netto │ 4,08 brutto“**. Brutto ist der Wert wie Zähler/Display.
- Die Attribute der COP-Sensoren enthalten `ohne_abtau_abzug`, `waerme_brutto_kwh`, `waerme_netto_kwh`, `abtau_waerme_kwh`, `abtau_anteil_prozent` und `abtau_erfasst_seit`.
- Auf **„Takte & Energie“** erscheinen die Zeile **„Wärmeentzug durch Abtauen“** (Heute, Woche, Monat, Jahr) und der Graph **„Wärmeentzug durch Abtauen pro Tag“** unter „Abtauungen pro Tag“.
- Neue Sensoren: `sensor.wp_abtau_warme_heute`, `_woche`, `_monat`, `_jahr` (kWh).

Ohne Haken bleibt alles wie bisher. Die Zählung beginnt mit dem Update auf 1.3.5 – Monat und JAZ netto werden deshalb erst mit der Zeit genau. Die Wärme-Sensoren selbst (Wärme heute usw.) bleiben unverändert brutto.

### Heizstab E1/E2

*Ab 1.3.6.* Die WP schaltet die Klemmen **E1** (25/26) bei jeder **Abtauung** – gemeldet wird das in einem eigenen Bit (Register 4355, Bit 12; an einer 9 kW über rund 190 Abtauungen sekundengenau nachgeprüft), nicht im Bit „E-Heizung E1“ des Protokolls. „Ausgang E-Heizung E1“ (Kachel „Heizstab 1“) ist deshalb an, wenn eines der beiden gesetzt ist; `binary_sensor.wp_ausgang_e_heizung_e1_beim_abtauen` zeigt nur das Abtauen.

**Heizstab Strom heute/Monat/Jahr** = Laufzeit × P118 (E1) bzw. P119 (E2), nur wenn **P116 = 1** – genau dann rechnet die WP den Heizstab selbst in ihren Stromzähler ein. Die Integration addiert deshalb nichts doppelt; sie nimmt die Heizstab-Energie nur aus dem Abgleich U × I heraus (sie läuft nicht über den Verdichter). **Ist dein Heizstab abgeklemmt oder abgedreht, P118 auf 0 lassen**, sonst rechnet die WP Strom ein, der nicht fließt. Dazu `sensor.wp_heizstab_e1_laufzeit_heute`. ⚠️ Ob die WP mit P116 = 1 wirklich so einrechnet, ist noch nicht nachgemessen.

### Leistung jetzt (W) und COP jetzt
Ein eigenes Register für die Leistung hat die Wärmepumpe nicht. Die Integration rechnet **Netzspannung × Strom** (Register 4381 und 4379) – das ist die Scheinleistung und liegt typisch 10–20 % über dem tatsächlichen Verbrauch. Deshalb wird sie **laufend mit dem Stromzähler der WP abgeglichen** (Faktor als Attribut `faktor` von `sensor.wp_leistung_elektrisch`, bei der getesteten Anlage ≈ 0,88). Der Abgleich startet nach rund 2 kWh Heizbetrieb, bis dahin wird die ungekürzte Scheinleistung angezeigt. **COP jetzt** = Wärmeleistung ÷ elektrische Leistung, nur bei laufendem Kompressor.

**Was in die Leistung eingeht (ab 1.3.3):**

| Einstellung | elektrische Leistung | abgeglichen mit |
|---|---|---|
| nur WP (Standard) | U × I × Faktor | Stromzähler der WP |
| Modell **„-3T“** | U × I × **3** (bzw. × √3, wenn die WP ≈ 400 V meldet) × Faktor | Stromzähler der WP (wird automatisch geprüft, siehe [3-phasige Modelle](#3-phasige-modelle--3t)) |
| eigener Stromzähler **mit** Leistungssensor | Leistungssensor (mehrere werden addiert) | – |
| eigener Stromzähler **ohne** Leistungssensor | U × I × Faktor | **eigener Zähler** (ab 2 kWh, bis dahin WP-Zähler) |
| **Spannung** „eigener Sensor“ / „fester Wert“ | U ist dann dieser Wert statt Register 4381 | wie oben; die kWh der WP werden ab dem Folgetag im selben Verhältnis korrigiert |

Wärmeleistung: Leistung des Wärmemengenzählers, sonst Durchfluss × Spreizung (Register 4368, 4366, 4365) – mit Wärmemengenzähler ohne Leistung am Zähler abgeglichen (ab 2 kWh, Faktor 0,5–1,5).

Die Karte **„Leistung jetzt“** zeigt je nach Einstellung die passenden Zeilen: Spannung mit Quelle, Scheinleistung und „Abgleich mit WP-Zähler“ bzw. „… eigener Zähler“ – oder bei eigenem Leistungssensor nur „Quelle: eigener Zähler“. Darunter steht, woher die Wärmeleistung kommt.

Zum Nachprüfen stehen am Sensor `sensor.wp_leistung_elektrisch` (Entwicklerwerkzeuge → Zustände) diese Attribute:

| Attribut | Bedeutung |
|---|---|
| `quelle` / `quelle_waerme` | woher elektrische und thermische Leistung kommen |
| `spannung_v`, `spannung_quelle`, `spannung_wp_v` | verwendete Spannung, Quelle (`wp`/`sensor`/`fest`) und der Wert der WP |
| `spannung_kwh_faktor` | Korrektur der WP-kWh wegen eigener Spannung (gilt je Tag fest) |
| `scheinleistung_va`, `faktor`, `abgleich_mit`, `abgleich_kwh` | U × I, Abgleichfaktor, womit abgeglichen wird, wie viele kWh schon verglichen sind |
| `phasen`, `phasenfaktor` | 1 oder 3; 1, 3 oder √3 |
| `wp_stromzaehler_faktor` | womit die kWh der WP multipliziert werden (3-phasig) |
| `zaehler_verhaeltnis` | Stromzähler der WP ÷ (U × I einer Phase): ≈ 0,9 → WP zählt eine Phase, ≈ 2,7 → alle drei |

### PV: Woher kommt der Strom der Wärmepumpe? (optional)
Voraussetzung: in den Optionen (4.3) die **Netzleistung des Hauses** eintragen, bei einem Hausakku zusätzlich die **Akkuleistung**. Ohne diese Angaben zeigt die Seite „PV“ nur einen Hinweis, was einzutragen ist.

So wird gerechnet: Die WP zählt ihren Strom in 0,1-kWh-Schritten. Jeder Schritt wird mit dem gleichzeitig gemessenen Netzbezug und der Akku-Entladung verglichen.

**Mit PV-Leistung (ab 1.3.6):** Die WP bekommt Netz, Akku und PV **im selben Verhältnis wie das ganze Haus** (Hausverbrauch = Netz + PV − Akku-Laden). Beispiel: WP 7 kW, Netzbezug 6,9 kW, PV 2,2 kW → etwa 1,7 kW PV und 5,4 kW Netz. Die Karte „Leistung jetzt“ sagt dazu, nach welcher Regel geteilt wird.

**Ohne PV-Leistung:** **Netz zuerst** (so viel, wie das Haus in der Zeit bezogen hat), **dann Akku** (so viel, wie der Akku abgegeben hat), **der Rest ist PV**. Laufen gleichzeitig andere Verbraucher, wird der Netzanteil der WP dadurch eher zu hoch angesetzt – die PV-Ersparnis ist also eher vorsichtig gerechnet. Akkuladung aus dem Netz wird nicht erkannt. Beim ersten Eintragen rechnet die Integration rückwirkend ab Jahresbeginn nach, soweit Home Assistant Statistiken der Sensoren hat.

![Seite PV](docs/images/ha-pv.jpg)

Die Seite zeigt die Leistung jetzt sowie Heute, Woche, Monat und Jahr als Anteilsbalken, dazu Balkendiagramme je Tag (letzte 30 Tage) und je Monat. Zusätzlich gibt es die Sensoren `sensor.wp_strom_aus_netz_…`, `…_akku_…`, `…_pv_…` (heute/woche/monat/jahr) und `sensor.wp_netzanteil_strom_…`.

### Einsparungen: Was spart die Wärmepumpe?
![Seite Einsparungen](docs/images/ha-einsparungen.jpg)

Auf der Seite **„Einsparungen“** rechts die eigenen Preise eintragen (Felder mit Beispielwerten vorbelegt):

| Bereich | Felder | Hinweise |
|---|---|---|
| **Strom (Wärmepumpe)** | Arbeitspreis und Netzkosten in **€/kWh**, Grundgebühr WP in **€/Jahr**, PV-Einspeisevergütung in **€/kWh**, Wartung WP in **€/Jahr** | Grundgebühr nur eintragen, wenn die WP einen eigenen Zähler/Tarif hat. Die Einspeisevergütung zählt nur mit PV (Seite „PV“): Strom aus PV/Akku kostet so viel, wie man beim Einspeisen bekommen hätte. |
| **Heizöl** | Preis in **€/Liter**, Wartung in **€/Jahr** | Wartung inkl. Rauchfangkehrer/Kaminkehrer. |
| **Gas** | Preis in **€/kWh oder €/m³** (einer genügt, der andere wird umgerechnet), Umrechnung kWh/m³ **laut Gasrechnung**, Grundgebühr/Zähler und Wartung in **€/Jahr** | |
| **Pellets** | Preis in **€/kg oder €/Tonne** (einer genügt), Wartung in **€/Jahr** | |
| **Stückholz** | Preis in **€/Raummeter**, Wartung in **€/Jahr** | Hartholz, 1.900 kWh/Raummeter. |
| **Haus (für HWB)** | beheizte Wohnfläche in **m²**, Norm-Außentemperatur in **°C**, Heizgradtage pro Jahr (20/12) in **Kd** | Für den Heizwärmebedarf (siehe unten). Vorbelegt mit Werten für Bregenz (−10 °C, 3.456 Kd, 130 m²) – **bitte an den eigenen Standort anpassen**. |

**Mit PV** (Netz-Sensor in den Optionen eingetragen) zeigt die Seite zusätzlich die **Heizkosten der WP ohne PV** – also wenn der gesamte WP-Strom zum Netzpreis gekauft worden wäre – und die **Ersparnis durch die PV** (Kacheln, eigene Zeilen in der Jahresübersicht und ein eigener Balken im Diagramm). Ohne PV entfällt das automatisch.

Grundlage ist die **Wärme laut Zähler der Wärmepumpe**, je Monat. Für jede Alternative wird gerechnet, was dieselbe Wärme gekostet hätte: Brennstoff = Wärme ÷ Nutzungsgrad (Öl 92 %, Gas 95 %, Pellets 90 %, Holz 75 %; Heizwerte Öl 10 kWh/l, Pellets 4,9 kWh/kg) plus Grundgebühr und Wartung je 1/12 pro Monat. Die WP kostet Netzstrom × (Arbeitspreis + Netzkosten) + PV/Akku-Strom × Einspeisevergütung + Grundgebühr/Wartung. **Ersparnis = Kosten der Alternative − Kosten der WP.** CO₂ nach Klimabilanz (Öl 0,310 · Gas 0,247 · Pellets 0,036 · Holz 0,020 kg je kWh Brennstoff, Netzstrom 0,227 kg/kWh, Österreich).

Gerechnet wird immer mit den **aktuell eingetragenen Preisen**, auch für vergangene Monate. Die Monate beginnen mit dem ersten Monat, in dem die WP Wärme geliefert hat; die WP selbst kennt nur das laufende Jahr, die Integration hebt die Monate für die Vorjahre auf. Ohne Netz-Sensor zählt der gesamte WP-Strom als Netzstrom.

### Heizwärmebedarf
Die Integration merkt sich je Tag die **Wärme der WP** (Tageszähler) und die **mittlere Außentemperatur** (eigener Außenfühler, falls eingetragen, sonst Fühler der WP); vorhandene Tage werden beim ersten Start aus den Home-Assistant-Statistiken übernommen. Daraus berechnet die Seite „Einsparungen“:

| Kennwert | Rechenweg |
|---|---|
| **Heizlast** (kW) | Gerade durch die Tageswärme über der mittleren Außentemperatur (Heiztage unter 15 °C), abgelesen bei der **Norm-Außentemperatur** ÷ 24 h |
| **Heizwärmebedarf pro Jahr** (kWh) | gemessene Wärme ÷ gemessene **Heizgradtage (20/12)** × Heizgradtage eines normalen Jahres am Standort |
| **je m²** (kWh/m²·Jahr) | Jahresbedarf ÷ beheizte Wohnfläche – vergleichbar mit dem Energieausweis |
| Heizgrenze, Wärme je Heizgradtag, Datenbasis, R² | zur Einordnung, wie gut die Werte schon sind |

Werte erscheinen ab 7 Heiztagen; je mehr kalte Tage, desto genauer.

#### Wo finde ich Heizgradtage (Kd) und Norm-Außentemperatur für meinen Standort?

**Was die Werte bedeuten:**
- **Heizgradtage HGT 20/12** (Einheit Kd = Kelvin·Tage): Für jeden Tag mit einer mittleren Außentemperatur **unter 12 °C** wird der Abstand zu **20 °C** Raumtemperatur gezählt und über ein ganzes, durchschnittliches Jahr aufsummiert. Beispiel: Ein Tag mit 2 °C Tagesmittel zählt 20 − 2 = 18 Kd, ein Tag mit 13 °C zählt gar nicht. Je kälter und länger der Winter am Standort, desto höher der Wert.
- **Norm-Außentemperatur** (°C): die tiefe Außentemperatur, für die eine Heizung am Standort ausgelegt wird (Heizlastberechnung). Sie hängt von Region und Seehöhe ab.

**Wo nachschauen (in dieser Reihenfolge):**
1. **Eigener Energieausweis** (Österreich): Im Anhang bzw. auf der Seite **„Klimadaten“ / „Standortklima“** stehen *Heizgradtage (12/20) in Kd*, *Heiztage* und *Norm-Außentemperatur* – nach ÖNORM B 8110-5 genau für Ort und Seehöhe des Hauses gerechnet. Das ist die beste Quelle.
2. **Kein eigener Energieausweis?** Energieausweise anderer Gebäude **im selben Ort** (z. B. in Immobilienanzeigen als PDF) nennen dieselben Klimadaten für den Ort. So stammen die vorbelegten Werte für Bregenz (3.456 Kd, −10 °C).
3. **Heizlastberechnung** des Installateurs (ÖNORM EN 12831): Dort steht immer die **Norm-Außentemperatur**.
4. **Österreich, Wetterdaten:** [GeoSphere Austria (Data Hub)](https://data.hub.geosphere.at/) liefert Tagesmitteltemperaturen der nächsten Messstation – daraus lassen sich die Heizgradtage selbst rechnen (siehe unten). Für Niederösterreich gibt es fertige Tabellen der [Energie- und Umweltagentur NÖ](https://www.energie-noe.at/download/NOE_HGT_Heizsaisonsummen_2012-2024_Kunze.pdf).
5. **Deutschland:** Das Tool [„Gradtagzahlen-Deutschland.xlsx“ des IWU](https://www.iwu.de/fileadmin/publikationen/energie/mobasy/2020_IWU_LogaGrossklosLandgraf_MOBASYTeilberichtKlimadatenRealbilanzierung.pdf) (Daten des DWD, nach Postleitzahl). ⚠️ In Deutschland sind oft andere Bezugswerte üblich (z. B. Gradtagzahl 20/15 oder Heizgrenze 15 °C) – für diese Integration den Wert **20/12** verwenden oder selbst rechnen.
6. **Schweiz:** Heizgradtage nach SIA (ebenfalls **20/12**) von MeteoSchweiz, z. B. über [opendata.swiss](https://ckan.opendata.swiss/en/perma/ogd105%40bundesamt-fur-energie-bfe).

**Selbst rechnen:** Tagesmittel der Außentemperatur für mehrere ganze Jahre besorgen (Wetterstation in der Nähe), je Jahr `Summe über alle Tage mit Tmittel < 12 °C von (20 − Tmittel)` bilden und den **Mittelwert über mehrere Jahre** nehmen – ein einzelnes Jahr kann deutlich wärmer oder kälter sein.

**Faustwerte zur Kontrolle:** Tallagen in Österreich liegen meist bei rund **3.000–3.700 Kd** und einer Norm-Außentemperatur um **−10 bis −14 °C**; höher gelegene Orte haben deutlich mehr Heizgradtage und tiefere Norm-Außentemperaturen. Weicht dein Wert stark davon ab, lieber nochmals prüfen.

> ⚠️ Gerechnet wird **nur mit der Wärme laut Zähler der WP**. Heizen Ofen, Solarthermie oder eine andere Heizung mit, ist der echte Bedarf des Hauses höher. Bereitet die WP auch Warmwasser, ist es in der Wärme enthalten. Der Außenfühler der WP kann in der Sonne zu hoch messen.

### Eigene Regelung (optional)
Idee nach [holle74/avarma-eigenbau-regelung](https://github.com/holle74/avarma-eigenbau-regelung) – aber bewusst **sanft und ausfallsicher**: Die **eingebaute Heizkurve der WP bleibt aktiv**, die Integration verschiebt sie nur über **P09 (Heizkurven-Verschiebung)**. Fällt Home Assistant aus, heizt die WP mit ihrer Kurve und der zuletzt gesetzten Verschiebung einfach weiter. Es wird **nichts anderes** geschrieben (kein Vorlauf-Soll, keine Kompressor- oder Lüftervorgaben).

**Einrichten:** In den Optionen (4.3) Raumfühler wählen, optional eigenen Außenfühler und Wetter. Dann auf der Seite **„Regelung“** (Einstellungen rechts) das **Raum-Soll** (Standard 22 °C, in 0,1-K-Schritten) und die **max. Verschiebung** (Standard 5 K, 2–10 K) einstellen, unter **„Gebäude / Heizsystem“** Heizkörper oder Fußbodenheizung wählen und mit dem Schalter **„Eigene Regelung“** einschalten. Die Tabelle „Was die Regelung gerade macht“ zeigt auch bei ausgeschalteter Regelung, was sie tun *würde* – erst ein paar Stunden zuschauen, dann einschalten.

| Baustein | Was er tut |
|---|---|
| **Raum-Nachführung** | Raumfühler gegen das Raum-Soll (lernend, Grenze = max. Verschiebung), Verhalten einstellbar über **Gebäude / Heizsystem** (Heizkörper, Fußbodenheizung, Benutzerdefiniert) und die **Feineinstellung** (Werte für Heizkörper): mehr als 0,5 K zu kalt (Mittel 1 h) → je K 1 K hoch (0,5–1,5 K), höchstens alle 90 min; sonst mehr als 0,3 K zu kalt (Mittel 3 h) → +0,5 K, höchstens alle 3 h; seit ≥ 50 min durchgehend mehr als 0,3 K zu warm → je K 1 K zurück (0,5–1 K), höchstens jede Stunde (kurze Fremdwärme von Ofen/Kochen zählt nicht). Fußbodenheizung: vorsichtiger und mit längeren Abständen. Lernt nur so weit, wie der Baustein zusammen mit den anderen unter der Grenze noch wirkt (kein Aufschaukeln). Andere Raumfühler gewählt → beginnt neu bei 0 K |
| **Prognose** | Stundenprognose der Wetter-Entität (z. B. Open-Meteo): mittlere Temperatur der nächsten *Vorausschau* h (Heizkörper 3 h, FBH 8 h) gegen die Prognose für jetzt. Kälter angesagt → Kurve vorab hoch, wärmer → runter (Steigung der Heizkurve × Differenz × Gewichtung 50 % / 70 %, höchstens ± 3 K; Gewichtung 0 % = aus). Da beides aus derselben Prognose kommt, stört ein Versatz zum eigenen Fühler nicht |
| **Sonnenkorrektur** | nur mit eigenem Außenfühler: misst der WP-Fühler wärmer als dein Fühler, rechnet die WP zu wenig Vorlauf – ausgeglichen mit der gemessenen Steigung ihrer Heizkurve, über 60 min gemittelt |
| **Vorladen vor Frost** | nur mit Wetter: Minimum der nächsten 24 h unter 3 °C → tagsüber (7–22 Uhr) bis +2 K |
| **Wärmste Stunden** *(experimentell, eigener Schalter)* | nur mit Wetter: ist es jetzt wärmer als im Mittel der nächsten 24 h, etwas hoch, ist es kälter, etwas runter (siehe unten) |

#### Feineinstellung (jedes Haus reagiert anders)

Die Karte **„Feineinstellung“** auf der Seite „Regelung“ (rechts) legt fest, wie schnell die Raum-Nachführung reagiert. Oben steht **„Gebäude / Heizsystem“**:

- **Heizkörper** – reagiert schneller (Startwerte unten, Spalte HK)
- **Fußbodenheizung** – träger und vorsichtiger, längere Abstände (Spalte FBH, *Startwerte geschätzt, noch nicht erprobt*)
- **Benutzerdefiniert** – entsteht automatisch, sobald ein Wert von Hand geändert wird

Ein Profil wählen setzt alle Werte auf dessen Startwerte. Jede Änderung steht im Logbuch. Im Namen jedes Werts stehen die Startwerte beider Profile und der erlaubte Bereich; der Wert selbst wird rechts eingetippt.

| Wert | HK | FBH | erlaubt | Bedeutung |
|---|---|---|---|---|
| Deutlich zu kalt ab | 0,5 K | 0,7 K | 0,3–2 K | ab dieser Abweichung (Mittel 1 h) schneller Schritt nach oben |
| Hoch je K zu kalt | 1,0 K | 0,7 K | 0,2–3 K | so viel K Verschiebung je K zu kalt |
| Hoch höchstens je Schritt | 1,5 K | 1,0 K | 0,3–3 K | Obergrenze eines schnellen Schritts |
| Hoch frühestens alle | 90 min | 180 min | 30–360 min | Abstand zwischen zwei Schritten nach oben |
| Totband | 0,3 K | 0,3 K | 0,1–1 K | darunter keine Reaktion |
| Kleine Abweichung: Schritt | 0,5 K | 0,3 K | 0,1–1 K | Schritt bei kleiner Abweichung (Mittel 3 h), zugleich kleinster Schritt |
| Kleine Abweichung: alle | 180 min | 360 min | 60–720 min | Abstand bei kleiner Abweichung |
| Zu warm mindestens | 50 min | 120 min | 10–180 min | so lange muss es **durchgehend** zu warm sein (kurze Fremdwärme von Ofen/Kochen zählt nicht) |
| Runter je K zu warm | 1,0 K | 0,7 K | 0,2–3 K | so viel K zurück je K zu warm |
| Runter höchstens je Schritt | 1,0 K | 1,0 K | 0,3–3 K | Obergrenze eines Schritts nach unten |
| Runter frühestens alle | 60 min | 180 min | 30–360 min | Abstand zwischen zwei Schritten nach unten |
| Prognose: Vorausschau | 3 h | 8 h | 0–12 h | so weit schaut der Prognose-Baustein voraus (0 = aus) |
| Prognose: Gewichtung | 50 % | 70 % | 0–100 % | Stärke des Prognose-Bausteins (0 % = aus) |

Entitäten: `select.wp_regelung_profil`, `number.wp_rg_*` (z. B. `number.wp_rg_kalt_abstand`), `number.wp_regelung_raum_soll`, `number.wp_regelung_max_verschiebung`, `switch.wp_heizkurve_lernen_p08`, `switch.wp_warmste_stunden_nutzen`.

#### Heizkurve P08: Ausgleich und Lernen

Die Regelung kennt die Form der eingebauten Heizkurve (aus Messwerten abgeleitet: 25 °C Vorlauf ab 17 °C außen, P08 bei −3 °C außen, dazwischen eine Gerade).

- **Ausgleich (immer):** Ändert sich P08 – von Hand, am Display oder gelernt –, verschiebt die Regelung ihre Raum-Nachführung um genau die Wirkung bei der aktuellen Außentemperatur. Es wird also nicht doppelt korrigiert.
- **Heizkurve lernen** (Schalter `switch.wp_heizkurve_lernen_p08`, Standard aus): Einmal am Tag ab 14 Uhr wertet die Regelung die letzten 3 Tage aus. Zieht sie umso mehr ab, je kälter es ist, ist die Kurve zu steil → P08 runter; umgekehrt rauf. Höchstens 1 °C am Tag, Bereich 40–55 °C, nur mit ≥ 24 h Daten, ≥ 3 K Temperaturspanne und klarem Zusammenhang. Ergebnis im Logbuch und auf der Seite „Regelung“.

P08 regelt so vor allem die **Steigung**; ob es insgesamt wärmer oder kühler sein soll, stellst du über das Raum-Soll ein.

#### Wärmste Stunden (experimentell)

Eine Wärmepumpe arbeitet effizienter, je wärmer die Außenluft ist (grob 2–3 % COP je K). Mit dem Schalter `switch.wp_warmste_stunden_nutzen` (Standard aus) hebt die Regelung die Kurve etwas an, wenn es laut Stundenprognose jetzt wärmer ist als im Mittel der nächsten 24 h, und senkt sie ab, wenn es kälter ist. Stärke und Grenze stehen in der Feineinstellung (Heizkörper 50 % / ± 1,5 K, FBH 70 % / ± 2 K).

- **Komfort:** angehoben wird nur bis Raum = Soll + 0,5 K, abgesenkt nur bis Soll − 0,5 K.
- **Schutz:** Solange er an ist, sind Totband und „deutlich zu kalt“ der Raum-Nachführung 0,3 K weiter; Stunden mit mehr als ± 1 K zählen nicht für das Heizkurven-Lernen.
- **Auswertung:** Die Karte „Wärmste Stunden – Auswertung je Tag“ zeigt Außen Ø, Außen je erzeugter kWh („Vorteil“), Starts, Laufzeit, Wärme, Strom und COP – auch mit Schalter aus, damit man Tage vergleichen kann.

> ℹ️ **Erwartung realistisch halten:** Läuft die WP fast durchgehend und ist der Unterschied zwischen Tag und Nacht klein, lässt sich kaum etwas verschieben – erwartet sind dann eher 0–1 %. Mehr bringt es an Tagen mit großem Tag/Nacht-Unterschied (Frühjahr, Herbst). Gemessen ist der Nutzen noch nicht.

#### Wetterprognose einrichten

Für den Prognose-Baustein, das Vorladen und die Vorhersage auf der Seite braucht es eine **Wetter-Entität mit Stundenprognose**. Installiert wird dafür nichts extra:

1. **Open-Meteo** (empfohlen für Österreich/Deutschland, rechnet mit dem DWD-Modell ICON-D2, kein Konto, kein API-Schlüssel): **Einstellungen → Geräte & Dienste → Integration hinzufügen → „Open-Meteo“**. Alternativ **Met.no** („Forecast Home“, `weather.forecast_home`) – das richtet Home Assistant meist schon bei der Ersteinrichtung ein.
2. In den Optionen der Avarma-Integration **„Wetter mit Stundenprognose“** wählen – vorgeschlagen ist Open-Meteo, sonst Met.no – und speichern.
3. Bei Met.no unter **Einstellungen → System → Allgemein** die richtige **Höhe** eintragen. Mit 0 m rechnet Met.no die Temperatur auf Meereshöhe um und sagt sie zu warm vorher.

Ohne Wetter-Entität läuft die Regelung trotzdem; Prognose und Vorladen bleiben dann bei 0, und auf der Seite „Regelung“ erscheint statt der Vorhersage ein Hinweis zum Einrichten.

#### Was die Seite „Regelung“ zeigt

Links: **„Was die Regelung gerade macht“** (alle Bausteine mit Wert, Ziel-P09, Status; die ausführliche Erklärung ist unter „So rechnet die Regelung“ aufklappbar), **Verlauf 48 h** (Raum, Raum-Soll, P09, Außen), die **stündliche Wettervorhersage** und die **Temperaturprognose 24 h als Kurve** (schattiert: das Fenster, das die Regelung als Vorausschau nutzt). Rechts: Schalter, Raum-Soll, max. Verschiebung und die Feineinstellung. Die Seite bleibt sichtbar, solange die Regelung eingeschaltet ist – auch wenn ein Raumfühler kurz ausfällt.

**Grenzen und Schutz gegen Takten:**
- gesamt höchstens ± max. Verschiebung um den Wert, den P09 beim Einschalten hatte; P09-Bereich −10…+10 K
- geschrieben wird erst ab 0,5 K Änderung, **höchstens alle 30 min**, je Schritt höchstens +2 K / −1 K
- **Absenkbremse:** bei laufendem Kompressor wird erst abgesenkt, wenn der Vorlauf schon unter dem neuen Soll liegt (sonst stoppt die WP) – höchstens 60 min warten
- **Takt-Schutz:** nach 3 Kompressorstarts in 2 h werden 2 h lang keine Änderungen gemacht
- pausiert, wenn die Heizkurve der WP aus ist (P19 = 0), die WP aus ist oder nicht heizt
- jede Änderung steht im **Logbuch**; **Ausschalten** stellt den ursprünglichen P09 wieder her
- **Seite „Regelung“ in den Optionen abgewählt** → Regelung schaltet sich aus, P09 zurück auf den Grundwert
- **keine Raumfühler mehr gewählt** → P09 zurück auf den Grundwert, Regelung pausiert
- Takt und Einstellungsänderung laufen nie gleichzeitig (kein doppeltes Schreiben)

Im Verlauf erscheinen die gewählten Fühler mit ihrem Namen. Den Namen legst du in Home Assistant an der Entität fest (⚙️ → **Name**) – die **Entitäts-ID nicht ändern**, sonst müssen die Fühler in den Optionen neu gewählt werden.

#### Pausen, Fühler-Ausfall und Grundwert

*Ab 1.3.6.* Die Raum-Nachführung lernt nur, solange die WP wirklich heizt:

- **Pause:** WP ausgeschaltet (Ein/Aus), nicht im Heizbetrieb, nicht erreichbar (z. B. stromlos) oder Außentemperatur am WP-Fühler über der **Heizgrenze P135** (Sommerabschaltung – die WP bleibt dann „Ein/Heizen“, heizt aber nicht; die Pause endet, sobald der Kompressor wieder heizt oder es 2 K kälter ist). In der Pause bleibt das Gelernte stehen, P09 wird nicht geschrieben.
- **Kein Pause-Grund** ist der normale Stillstand zwischen zwei Läufen (Hysterese, voller Puffer) – die Regelung arbeitet dann normal weiter.
- **Anlauf:** War die WP mindestens 30 min in Pause, lernt die Raum-Nachführung erst 2 h nach dem Wiedereinschalten wieder (der ausgekühlte Raum soll nicht als „deutlich zu kalt“ zählen). Auch das Heizkurven-Lernen (P08) sammelt in Pause und Anlauf keine Punkte.
- **Raumfühler-Ausfall:** Ein Fühler gilt als ausgefallen, wenn er keinen Zahlenwert liefert oder **4 h** nichts gemeldet hat (auch „hängende“ Fühler, z. B. mit leerer Batterie). Er zählt dann nicht mehr; liefert keiner mehr, friert die Raum-Nachführung ein (P09 bleibt beim Gelernten, Sonne/Prognose/Vorladen arbeiten weiter). Anzeige: roter Hinweis oben auf der Seite „Regelung“, Statuszeile, `binary_sensor.wp_raumfuhler_ausgefallen` und ab 15 min eine HA-Benachrichtigung (bzw. Push, falls eingetragen); Entwarnung, sobald er wieder sendet.
- **Grundwert wandert mit:** Steht die Raum-Nachführung **3 ganze Tage** im Mittel über +3 K bzw. unter −3 K, wird der Grundwert um diesen Betrag verschoben und die Nachführung zurückgenommen – P09 selbst ändert sich nicht, die Regelung hat aber wieder Spielraum in beide Richtungen (Logbuch-Eintrag, Seite „Regelung“ zeigt „mitgewandert von …“). Ausschalten der Regelung schreibt den mitgewanderten Grundwert zurück.
- Gespeichert ist alles in Home Assistant (`.storage/avarma.<Eintrags-ID>`), nicht in der WP – stromlos schalten oder eine Sommerpause verlieren nichts. Nur Löschen und neu Hinzufügen der Integration beginnt von vorn.

#### Nachtmodus der Wärmepumpe (ab 1.3.2)

Ist am Display der **Nachtmodus** eingeschaltet (P17), läuft die WP im Fenster P15–P16 (nach der Uhr der WP) leiser. An der getesteten Anlage gemessen: Heizkurven-Soll (OTC) **fest 2 K tiefer**, Kompressor fest bei etwa **46 Hz**, Lüfter etwa 480 statt 630 U/min. Die Integration erkennt das (`binary_sensor.wp_nachtmodus_wirksam`) und regelt nachts nicht dagegen:

- **Heizkurve lernen** sammelt nachts keine Punkte, weil die gedrosselte WP die Kurve verfälschen würde.
- Die **Raum-Nachführung** hebt nicht weiter an, solange der Vorlauf sein Soll ohnehin verfehlt (im Mittel 1,5 K über 60 min). Mehr Soll bringt dann nichts, weil die WP gedrosselt ist.
- Die **Übergangszeit** wechselt nachts nur zu mehr Leistung, nie zu weniger.

**Schalter „Nachtabsenkung ausgleichen“** (Seite „Regelung“, Standard aus): Die eigene Regelung hebt P09 im Nachtfenster um **+2 K** an und gleicht so die Absenkung der WP aus. Sie schreibt den Wert sofort bei Beginn und Ende des Fensters, ohne die 30-min-Sperre, und pausiert so lange die Raum-Nachführung. Wirkt nur bei eingeschalteter eigener Regelung. Die Leistung bleibt nachts trotzdem auf etwa 46 Hz begrenzt; bei Kälte kann es daher etwas abkühlen.

### Übergangszeit (optional, Technikerzugang, auf eigene Gefahr)

> ⚠️ **Achtung – auf eigene Gefahr!** Diese Regelung schreibt mit dem Technikerzugang selbstständig **Techniker-Parameter** in die Wärmepumpe. Falsche Werte können zu Störungen, Vereisung, zu wenig Leistung oder Schäden führen; eventuell geht die Garantie verloren.

**Wozu:** In der Übergangszeit braucht das Haus wenig Wärme. Die WP läuft mit voller Leistung an, erreicht das Soll schnell und schaltet ab – sie **taktet**. Mit weniger Lüfter, niedrigerer Höchstfrequenz und mehr Frequenzreduktion moduliert sie weiter herunter und läuft länger durch.

**Voraussetzungen:** Techniker-Code in den Optionen (4.3) hinterlegt – eine Code-Eingabe oder 15-min-Freigabe ist dafür **nicht** nötig. Auf der Seite **„Übergangszeit“** den Warnhinweis mit **„Ich bestätige“** quittieren (blendet ihn aus, „wieder anzeigen“ holt ihn zurück). Ohne beides lässt sie sich nicht einschalten und nicht einstellen. **Ausschalten geht immer** und schreibt sofort die Normalwerte zurück.

**Wann:** Übergangszeit, sobald die Außentemperatur (Mittel 30 min) **≥ „ab“** ist; zurück zu den Normalwerten erst **unter „ab − Hysterese“**. Umgeschaltet wird **höchstens einmal pro Stunde**. Beispiel 13 °C / 2 K: ab 13,0 °C Übergangszeit, unter 11,0 °C wieder normal, dazwischen bleibt der aktuelle Zustand.

**Außenfühler (wählbar):**

| Auswahl | Verwendet | Fehlt er … |
|---|---|---|
| Eigener Außenfühler (Standard) | Fühler aus den Optionen; ist keiner eingetragen, der Fühler der WP | … wird der andere genommen |
| Außenfühler der WP | interner Fühler der WP (misst in der Sonne oft viel zu warm) | … wird der eigene genommen |
| Kleinerer Wert von beiden | der kühlere der beiden (am vorsichtigsten) | … wird der vorhandene genommen |

Welcher Fühler gerade zählt, steht im Status.

| Einstellung | Grundwert | erlaubt |
|---|---|---|
| Ab Außentemperatur | 13 °C | 5–20 °C |
| Hysterese | 2 K | 0,5–4 K |
| **P60** Lüfter max. in der Übergangszeit | 400 U/min | 400–1500 U/min |
| **P45** Kompressor max. in der Übergangszeit | 50 Hz | 50 Hz bis Werkswert des Modells (9 kW: 85 Hz) |
| **P114** Frequenzreduktion in der Übergangszeit | 15 % | 0–60 % |
| Normalwerte P60 / P45 / P114 | aus der WP übernommen | wie oben |

**Normalwerte:** Solange die Übergangszeit nicht gilt, übernimmt die Regelung, was in der WP steht (am Display oder auf der Parameterseite geändert → neuer Normalwert, steht im Verlauf). Normalwerte lassen sich auch direkt auf der Seite ändern und werden dann sofort geschrieben. **Während** der Übergangszeit setzt die Regelung ihre Werte – Änderungen dann auf ihrer Seite machen.

**Nachverfolgung:** Jeder Wert wird nach dem Schreiben **zurückgelesen**; nimmt die WP ihn nicht an, steht „nicht übernommen“ im Verlauf und es wird erst nach 1 h erneut versucht. Alles steht in der scrollbaren Liste **„Verlauf der Änderungen“** (100 Einträge), im **Logbuch** (30 Tage) und im Verlauf von Außentemperatur, P60, P45, P114 und Starts (7 Tage). Mehrere Klicks auf eine Einstellung ergeben **einen** Eintrag (20 s nach dem letzten Klick). Takt und Einstellungsänderung laufen nie gleichzeitig, jeder Schreibvorgang steht also genau einmal im Verlauf. Die Tabelle „Was die Übergangszeit gerade macht“ zeigt je Parameter: jetzt in der WP, Übergangszeit, Normalwert, dazu beide Außenfühler.

**Seite „Übergangszeit“** (3 Spalten, am Handy untereinander): oben Schalter und Status · wann gilt sie · Werte in der Übergangszeit; darunter der **Verlauf der Änderungen** (so hoch wie die Reihe, sonst 10 Einträge, Rest scrollen) · was sie gerade macht (Erklärung aufklappbar) · Normalwerte; dann je drei Graphen (7 Tage): Außentemperatur, Kompressor-Starts, Vorlauf/Heizkurven-Soll, Lüfter P60 und Drehzahl, Kompressor P45 und Frequenz, P114; unten das Logbuch.

**Abschalten über die Optionen:** Seite „Übergangszeit“ abgewählt → die Übergangszeit schaltet sich aus und schreibt die Normalwerte zurück (wird sie trotzdem wieder eingeschaltet, schaltet die Integration sie beim nächsten Durchlauf erneut aus). Den Techniker-Code kann man erst löschen, wenn sie aus ist und alle Normalwerte zurückgeschrieben sind.

**Kompressor-Stufen** (Schalter `switch.wp_uz_kompressor_stufen`, Standard aus, Technikerzugang): Auch **unterhalb** der Übergangszeit begrenzt die Regelung dann P45 nach der Außentemperatur (Mittel 30 min). Zweck: Nach dem Abtauen fährt die WP sonst auf die volle Höchstfrequenz hoch und regelt danach wieder herunter – mit Stufen läuft der Kompressor gleichmäßiger.

| Stufe | Grundwert ab | Grundwert P45 | erlaubt |
|---|---|---|---|
| Stufe 1 | 5 °C | 52 Hz | −15…15 °C / 40–85 Hz |
| Stufe 2 | 0 °C | 56 Hz | wie oben |
| Stufe 3 | −5 °C | 60 Hz | wie oben |
| Stufe 4 | −10 °C | 72 Hz | wie oben |
| Darunter | – | Werkswert P45 (9 kW: 85 Hz, volle Leistung) | 40 Hz bis Werkswert |

- In eine **kältere** Stufe geht es, sobald es 1 K unter der Grenze der aktuellen Stufe ist; in eine **wärmere** höchstens einmal pro Stunde.
- Solange Stufen gelten, wird P45 nicht als Normalwert übernommen; der Normalwert gilt nur bei ausgeschalteten Stufen.
- Jeder Wechsel steht im Verlauf und im Logbuch.
- Erfahrung an der 9-kW-Anlage bei ~0 °C (Stufe 2): Frequenz deutlich gleichmäßiger, keine Spitzen über 60 Hz, kein messbarer Unterschied beim COP, Raum unverändert. Nach dem Abtauen braucht der Vorlauf etwas länger, bis er wieder oben ist. **Die Grundwerte gelten für 9 kW** – bei kleineren Anlagen vorher prüfen, ob die Leistung bei Frost reicht.

**Bewusst nicht dabei:** Pumpe (P58/P59/P20) – mehr Durchfluss hilft nur wenig, weniger Durchfluss schadet eher; **P46** (Mindestfrequenz) – Hofman nennt 35 Hz, darunter steigt das Risiko für Ölrückführung und Schmierung.

Entitäten: `switch.wp_ubergangszeit`, `switch.wp_uz_hinweis_bestatigt`, `select.wp_uz_aussenfuehler`, `number.wp_uz_ab`, `number.wp_uz_hyst`, `number.wp_uz_p60|p45|p114`, `number.wp_uz_normal_p60|p45|p114`, `switch.wp_uz_kompressor_stufen`, `number.wp_uz_s1_ab…s4_ab`, `number.wp_uz_s1_hz…s4_hz`, `number.wp_uz_kalt_hz`, `sensor.wp_ubergangszeit_status` (Attribute: Außentemperatur, Quelle, Ist-/Übergangs-/Normalwerte, `verlauf` – nicht im Recorder gespeichert).

### Uhr der Wärmepumpe – nur am Display stellbar
Die Uhr der Wärmepumpe lässt sich **nur direkt am Display** stellen. Über Modbus bestätigt die Steuerung zwar das Schreiben der Uhrzeit (Register 4106/4107), übernimmt sie aber nicht. Getestet an Platine 23557 / Software 1518 mit Funktion 0x06 und 0x10.

- Nach jeder **Zeitumstellung** (Ende März und Ende Oktober) die Uhr am Display neu stellen und dabei auch das **Datum** prüfen.
- Am Tag der Zeitumstellung erinnert die Integration um 09:00 mit einer Meldung in Home Assistant und, falls eingerichtet, mit einer Push-Nachricht.
- Weicht die Uhr mehr als 10 Minuten ab, erscheint zusätzlich der Hinweis „Wärmepumpe: Uhr am Display stellen“. Geprüft wird beim Start und täglich um 03:17.
- Warum das wichtig ist: Die Wärmepumpe beginnt „heute“ nach ihrer eigenen Uhr. Geht sie falsch, stimmen Wärme, Strom und COP heute nicht, und die Tageswerte werden dem falschen Tag zugeordnet.

### Kältekreis

Die Seite **Kältekreis** zeigt von oben nach unten: aufklappbare **Erklärung** (Zusammenhänge, typische Muster, Namen, Füllmenge), die **Live-Werte** in einer Reihe, **Kältemittel-Füllmenge** und **Kältekreis-Ampel** nebeneinander, darunter die **Füllmenge der letzten 24 h**, den **Verlauf 24 h** mit der **Kältekreis-Analyse** und ganz unten die **genaue Aufzeichnung**.

**Namen:** Die Kürzel stammen vom Display der WP und aus dem Modbus-Protokoll von Hofman; in HA heißen die Sensoren beschreibend. Auf der Seite steht deshalb beides, z. B. „Ts (Sauggas) − TL (Verdampfung)“.

| Display | bei uns | | Display | bei uns |
|---|---|---|---|---|
| Ps | Niederdruck | | Pd | Hochdruck |
| Ts | Sauggas | | Td | Heißgas |
| TL | Verdampfungstemperatur (aus Ps) | | TH | Kondensationstemperatur (aus Pd) |
| Tc | Verdampfer (Lamelle) | | Ty | Kältemittel flüssig |
| TIn | Rücklauf | | TOut | Vorlauf |

#### Kältekreis-Ampel

Je Kennwert: Name, Formel, aktueller Wert, **Ampelpunkt** (🟢 im Richtbereich, 🟡 knapp daneben, 🔴 deutlich daneben), Richtwert und ein **Balken** mit dem ganzen Bereich (Strich = aktueller Wert).

| Kennwert | Formel | Richtbereich (grün) | daneben heißt meist |
|---|---|---|---|
| **Überhitzung** | Ts − TL | **Soll −1 … +3 K** (Soll aus der WP, siehe unten) | darunter: Ventil zu weit offen / zu viel Kältemittel · darüber: zu wenig Kältemittel, oft auch bei sehr wenig Leistung |
| **Unterkühlung** | TH − Ty | 1 … 10 K | darüber: eher zu viel Kältemittel · darunter: eher zu wenig |
| **Heißgas-Überhitzung** | Td − TH | 6 … 35 K | darunter: Gas kommt fast nass zum Verdichter · darüber: Verdichter läuft heiß |
| **Expansionsventil** | EEV-Schritte | über P64 (Mindestöffnung), unter 420 von 480 | am Anschlag zu bzw. fast ganz offen – das Ventil hat keinen Spielraum mehr |
| **Temperaturhub** | TH − TL | bis (TOut − Außen) + 15 K | darüber: Wärme kommt schlecht von der Luft ins Kältemittel oder vom Kältemittel ins Wasser |
| **Luft → Verdampfung** | Außen − TL | 3 … 10 K | darüber: Verdampfer vereist oder Lüfter fördert zu wenig |
| **Kondensation → Vorlauf** | TH − TOut | 0 … 6 K | darüber: zu wenig Durchfluss oder verschmutzter Plattenwärmetauscher |
| **Spreizung Heizwasser** | TOut − TIn | 3 … 7 K | darüber: zu wenig Durchfluss (Filter, Ventile, Luft) |
| **Vorlauf zum Soll** *(ab 1.3.6)* | TOut − Soll (Heizkurve bzw. P02) | Soll − 3 … + 1 K | darunter: die WP erreicht ihr Soll nicht (Heizkurve zu hoch für die Leistung, viel Abtauen) · darüber: sie schießt über und taktet eher. Warmwasser zählt nicht |

Unter jedem Balken steht, **wie lange der Wert heute im Bereich lag** und wie oft und wie lange er daneben war, z. B. *„Heute 94 % im Bereich (von 14 h 20 min) · unter Soll 22 min (8×, längstens 3 min)“*. Gezählt wird nur im **ruhigen Betrieb** (Kompressor ≥ 15 min an, 10 min nach dem Abtauen, keine Ölrückführung, nicht Kühlen) und am **gleitenden 5-Minuten-Mittel** – das normale Pendeln des Ventils um sein Soll zählt so nicht. Eine Abweichung zählt erst ab 1 Minute als „einmal daneben“.

**Steht der Kompressor**, gleichen sich Hoch- und Niederdruck an und die Werte sagen nichts mehr. Die Ampel zeigt dann die **letzten Werte aus ruhigem Betrieb** mit Uhrzeit.

**Überhitzungs-Soll:** Das Expansionsventil regelt die Sauggas-Überhitzung auf einen **Sollwert, den Hofman je Modell verschieden einstellt**. Die Ampel bewertet die **Abweichung vom eingestellten Soll**, der live aus der WP gelesen wird (Sensor `sensor.wp_uberhitzung_soll`, Attribut `parameter`). Ein selbst geänderter Sollwert zählt also auch.

| Außentemperatur | Parameter |
|---|---|
| ≤ −5 °C | P92 |
| −5 … 5 °C | P93 |
| 5 … 25 °C | P94 |
| ≥ 25 °C | P96 |
| Kühlen | P95 |

Werkswerte (Soll-Überhitzung Heizen P92 / P93 / P94):

| Modell | P92 | P93 | P94 |
|---|---|---|---|
| 6 kW | 3 | 3 | 2,5 |
| 9 kW | 2,5 | 2,5 | 2,0 |
| 12 kW, 12 kW-3T | 2 | 2 | 2 |
| 16 kW | 1,5 | 1 | 0,5 |
| 19 kW, 19 kW-3T | 1 | 1 | 2 |
| **9 kW-3T, 16 kW-3T, 22 kW-3T** | **0,5** | **0,5** | **0,5** |

Die übrigen Richtwerte hängen an keinem Modellparameter. Sie sind Erfahrungswerte für Luft/Wasser-Wärmepumpen mit R290 (keine Herstellerangaben) und wurden mit 1.3.5 an 10 Tagen Messdaten einer 9 kW überprüft: Unterkühlung bis 10 K, Heißgas-Überhitzung ab 6 K, Kondensation → Vorlauf ab 0 K, und der Temperaturhub hängt vom Abstand Vorlauf – Außen ab (ein fester Wert ≤ 40 K ist bei Frost und 40 °C Vorlauf physikalisch nicht erreichbar).

#### Heißgas-Überhitzung (Td − TH)

In den Foren oft als „Abstand Td zu TH“ diskutiert: Td ist die Temperatur des Heißgases direkt nach dem Verdichter, TH die Kondensationstemperatur aus dem Hochdruck. Die Differenz sagt, wie weit das Gas nach dem Verdichten über seinem Kondensationspunkt liegt. **Zu klein (unter ~6 K, dauerhaft im ruhigen Betrieb):** Das Gas kommt fast „nass“ beim Verdichter an – flüssiges Kältemittel verdünnt das Öl und schadet dem Verdichter auf Dauer; Ursache meist zu weit offenes Ventil oder zu viel Kältemittel. **Zu groß (über ~35 K):** Der Verdichter läuft heiß – Hinweis auf zu wenig Kältemittel oder ein zu weit geschlossenes Ventil. Gemessen an einer 9 kW: im ruhigen Betrieb meist 10–15 K. Kurze Spitzen direkt nach dem Abtauen und beim Anlauf sind normal (der Hochdruck ist dann noch niedrig). Sensor: `sensor.wp_heissgas_uberhitzung`.

#### Kältemittel-Füllmenge (Hinweis)

> ⚠️ **Nur ein Hinweis, keine Diagnose.** Gerechnet wird ausschließlich mit den Fühlern der Wärmepumpe. Ist einer defekt oder misst falsch, stimmt auch die Einschätzung nicht. Die Grenzen sind Erfahrungswerte, bisher vor allem an einer 9 kW geprüft. **Nie nur wegen dieser Anzeige Kältemittel ablassen oder nachfüllen** – sicher sagt es nur ein Fachbetrieb mit Manometer und Waage, und am Kältekreis (R290, brennbar!) arbeiten darf nur er.

Die Füllmenge lässt sich ohne Waage nicht messen, zeigt sich aber im **Zusammenspiel von Unterkühlung und Überhitzung** – so liest es auch ein Kältetechniker:

| Unterkühlung (TH − Ty) | Überhitzung (Ts − TL zum Soll) | Hinweis |
|---|---|---|
| **hoch** | normal oder niedrig | **zu viel** Kältemittel – Flüssigkeit staut sich im Verflüssiger |
| **niedrig** | **hoch** (Ventil nicht am Anschlag) | **zu wenig** Kältemittel |
| **hoch** | **hoch**, Ventil auf der Mindestöffnung | **Ventil drosselt** – das Kältemittel staut sich vor dem Ventil (Ventil, Filter, Engstelle), **keine** Frage der Füllmenge |

Einschätzung (Sensor `sensor.wp_kaltemittel_fullmenge_vermutung`): **unauffällig**, **Tendenz: eher zu viel / eher zu wenig**, **Verdacht: zu viel / zu wenig Kältemittel** oder **zu wenig Daten**. Gerechnet wird mit dem **Median** im ruhigen Betrieb (Kompressor ≥ 15 min an, 10 min nach Abtauen/Ölrückführung, Frequenz seit 10 min höchstens ± 4 Hz). Die Karte zeigt darunter die **Einzelzeichen** zum Nachvollziehen:

| Zeichen für **zu viel** | Zeichen für **zu wenig** |
|---|---|
| Unterkühlung > 10 K *(nur bei Überhitzung ≤ Soll + 1 K)* | Unterkühlung < 2 K |
| Heißgas-Überhitzung < 6 K *(dto.)* | Heißgas-Überhitzung > 35 K |
| Überhitzung mehr als 1,5 K unter Soll | Überhitzung mehr als 4 K über Soll, Ventil nicht am Anschlag |
| Kondensation über Vorlauf > 6 K bei Spreizung ≤ 7 K *(dto.)* | Expansionsventil > 50 % der Zeit fast ganz offen |
| Expansionsventil > 50 % am Anschlag zu (P64), Überhitzung nicht über Soll | |

Mit **TH** markiert sind die drei Werte, die aus TH (aus dem Hochdruck Pd) gerechnet werden – sie bewegen sich immer gemeinsam. Ventil-Proben der 30 min vor einem Abtauen zählen nicht (der Verdampfer ist dann vereist, das Ventil fährt oft von selbst zu).

**Füllmenge 24 h** (Karte darunter): groß die Einschätzung der letzten ~2 h mit Skala, darunter **ein Kästchen je Stunde** (grün ✓ unauffällig, gelb/rot ↑ Tendenz/Verdacht zu viel, blau ↓ zu wenig, grau = in dieser Stunde nicht bewertbar, mit Grund). Gerechnet wird je Stunde mit dem Median der letzten 30 min, damit das Pendeln des Ventils nicht mitzählt. Stunde antippen → **Details** mit den Einzelwerten, Zoom und den Gründen für nicht bewertete Zeiten.

**Ventil pendelt / drosselt:** Reißt das Expansionsventil in 75 min mindestens 4× um ≥ 30 Schritte auf (im Median alle 6–30 min, jeweils von der Mindestöffnung aus), steht „Ventil pendelt“ als Hinweis in Karte und Analyse: Unterkühlung und Überhitzung schwanken dann im selben Takt, ohne dass es an der Füllmenge liegt. Ursache ist die Regelung des Ventils (Sauggas-Überhitzung P89/P90) oder ein träger Sauggas-Fühler. An der getesteten 9 kW: alle ~14 min zwischen 90 (P64) und ~140 Schritten, ausgelöst vor allem durch Frequenzwechsel. **Regelparameter nur mit Bedacht und einzeln ändern** (Technikerzugang).

#### Kältekreis-Analyse

*Ab 1.3.6.* Alle Rohwerte in **einem** Diagramm: TH, Ty, Td, TOut, Ts, TL (°C, linke Achse) und Pd, Ps, Kompressor-Hz, EEV (% vom Maximum, rechte Achse, gestrichelt). Darüber vier lückenlose Zeilen:

| Zeile | Zustände |
|---|---|
| **Betrieb** | ruhiger Lauf · Frequenzwechsel · Anlauf (15 min) · Abtauen · nach Abtauen (10 min) · Ölrückführung · Warmwasser · Kühlen · WP aus |
| **Füllmenge** | unauffällig · Tendenz/Verdacht zu viel/zu wenig · leer = nicht bewertet |
| **Ventil** | regelt ruhig · auf Mindestöffnung · pendelt; jeder weiße Strich = Aufreißen um ≥ 30 Schritte |
| **Extras** | Nachtmodus wirksam · Heizstab E1 an |

Bedienung: 6/12/24 h, **Zoom-Leiste** (ziehen = verschieben, Griffe = Bereich), **Doppelklick = 1 Stunde** (nochmal = alles), Abschnitt antippen = dorthin zoomen, Linien antippen = ein-/ausblenden. Das Kästchen beim Darüberfahren zeigt alle Zustände und Werte zur Uhrzeit, darunter steht die Summe je Zustand.

#### Genaue Aufzeichnung

Ganz unten auf der Seite:

- **Zeit im Richtbereich je Tag:** Tabelle mit dem Anteil im Richtbereich je Kennwert (🟢 ≥ 90 %, 🟡 ≥ 70 %, 🔴 darunter), heute und 13 Tage sichtbar, ältere bis 30 Tage aufklappbar. Auffällig ist nicht ein einzelner gelber Tag, sondern ein Kennwert, der **über mehrere Tage** gelb/rot bleibt oder **langsam schlechter** wird (z. B. schleichender Kältemittelverlust, verschmutzter Filter). Sensor `sensor.wp_uberhitzung_im_richtbereich_heute` (Zustand: Überhitzung in %; Attribute `heute`, `verlauf`, `zuletzt` mit allen Kennwerten, Minuten darunter/darüber, Anzahl und längster Abweichung).
- **Überhitzung und Unterkühlung 48 h** mit jedem Messwert, dazu Überhitzungs-Soll und Heißgas-Überhitzung.
- **Tageswerte 30 Tage** (min/Mittel/max) für Überhitzung und Unterkühlung – das Minimum enthält Abtauen und Anlauf, aussagekräftig sind Mittel und Maximum.
- **Stundenmittel 7 Tage** und der **Verlauf der Füllmengen-Einschätzung** über 30 Tage.

### Unterschiede zwischen den Modellen

Werkseitig unterscheiden sich die Modelle nur in wenigen Parametern (Hofman-Werksliste). Die Integration berücksichtigt das Modell aus den Optionen bei der Spalte „Werk“ der Parameterseiten, bei der Höchstfrequenz der Übergangszeit (P45), bei der Leistung der 3-phasigen Modelle und – über die live gelesenen P92–P96 – bei der Überhitzungs-Ampel.

| Parameter | 6 | 9 | 9-3T | 12 | 12-3T | 16 | 16-3T | 19 | 19-3T | 22-3T |
|---|---|---|---|---|---|---|---|---|---|---|
| P26 Durchflussmesser-Modell | 2 | 2 | 2 | 2 | 2 | 3 | 3 | 3 | 3 | 3 |
| P39 Kompressormodell | 358 | 59 | 21 | 60 | 73 | 79 | 69 | 81 | 78 | 206 |
| P42 / P43 / P44 Strom: Begrenzung / Absenkung / Abschaltung (A) | 11/13/15 | 14/16/18 | 5/7/8 | 16/17,5/19 | 6/8/9 | 30/32/35 | 9/11/13 | 30/32/35 | 11/13/15 | 20/22/24 |
| P45 Kompressor max. (Hz) | 90 | 85 | 85 | 90 | 85 | 85 | 85 | 75 | 75 | 85 |
| P61 Mindestdurchfluss (L/min) | 6 | 8 | 8 | 11 | 11 | 14 | 14 | 22 | 22 | 22 |
| P92–P94 Soll-Überhitzung (K) | siehe oben | | | | | | | | | |

Die Stromgrenzen P42–P44 liegen bei den 3T-Modellen bei etwa einem Drittel der 1-phasigen. Das passt dazu, dass Register 4379 dort den Strom **einer** Phase liefert.

### Günstiger Strom

> **Testphase:** neu in 1.4.0 und bisher nur an einer nachgebauten WP getestet. Bitte die ersten Tage Raumtemperatur und Kompressorstarts beobachten.

Seite **Günstiger Strom**, ab Werk ausgeschaltet. Wer sie nicht braucht, wählt sie in den Optionen unter „Seiten im Dashboard“ ab. Es gilt die erste Stufe, die zutrifft; jede hat eigene Schalter und Werte:

1. **PV-Überschuss** (braucht den Netzsensor): Gerechnet wird, als liefe die WP nicht – sie schaltet sich also nicht durch ihren eigenen Verbrauch ab. Standard +1 K.
2. **Akku** (braucht den Ladestand): ab z. B. 70 % und nur, wenn laut PV-Prognose bald genug Sonne kommt. Standard +0,5 K. Bezieht das Haus trotzdem im Mittel mehr als 500 W aus dem Netz, pausiert die Stufe 2 h.
3. **Günstiger Netzstrom:** zwei feste Zeitfenster oder ein Preissensor. Standard +1 K; kommt laut Prognose bald Sonne, wird nicht überheizt (einstellbar).
4. **Nichts davon:** Der Raum darf abkühlen (Standard 0,5 K), aber nie unter die feste Untergrenze (Standard 20 °C). Dann wird normal geheizt, egal was der Strom kostet. Abschaltbar.

Treffen mehrere Quellen zu, gilt der größte Wert für „Raum wärmer“. Fehlen Messwerte, wird normal geheizt.

- **Optionen:** Ladestand, PV-Prognose für „heute noch“ und „morgen“ (z. B. Victron-Portal, Forecast.Solar, Solcast) und Strompreis. „Sonniger Tag ab“ legt fest, ab wie viel kWh mit Überschuss zu rechnen ist – Faustregel: Tagesverbrauch plus das, was in den Akku passt.
- **Heizung:** läuft über die eigene Regelung (P09), die dafür eingeschaltet sein muss. Anheben und Absenken geschieht in einstellbaren Schritten je 30 min. Beim Absenken wartet die Regelung bis zu 60 min, bis der Vorlauf unter dem neuen Soll liegt, damit der Kompressor möglichst durchläuft.
- **Nachtmodus aussetzen:** Der Nachtmodus (P17) drosselt die WP sonst genau in der billigen Nachtzeit. Er wird nur in den Stufen 1 bis 3 ausgeschaltet. Die WP ist dann lauter.
- **Warmwasser:** Soll P04 anheben (höchstens bis P35) und danach zurückstellen, aus dem Akku nur auf Wunsch. Hat SG-Ready ein eigenes Warmwasser-Soll, bleibt P04 unberührt.
- Änderungen von Hand bleiben. Fällt Home Assistant in der günstigen Zeit aus, bleiben Nachtmodus aus und Warmwasser-Soll oben, bis es wieder läuft. Vor dem Entfernen der Integration die Funktion ausschalten.

### Kein Kältemittel-Alarm (R290)
Die Integration überwacht **kein** Kältemittel-Leck. Die Erkennung ist laut Werksliste bei allen Modellen aus (P145 = 0), und die Register 4617/4618 sind ab WP-Software 15.25 nur noch Laufzeitzähler des Kompressors. Die frühere Auswertung hat deshalb falschen Alarm ausgelöst und ist entfernt.
Meldet die WP selbst den Fehler **E51**, erscheint er wie jeder andere Fehler in der Fehlerliste.
> **Home Assistant ersetzt keinen Gaswarnmelder.**

---

## 6. Für Bastler

| Datei | Zweck |
|---|---|
| `custom_components/avarma/params.py` | Parameterliste: Display-Nummer → Adresse, Skalierung, Bereich, Ebene, Erklärung |
| `custom_components/avarma/` | die Integration (eigener schlanker Modbus-Client, keine Zusatzpakete) |
| `custom_components/avarma/einsparung.py` | Preise, Brennstoffe, Rechenweg der Seite „Einsparungen“ |
| `custom_components/avarma/regelung.py` | Rechenregeln der eigenen Regelung (Bausteine, Grenzen, Absenkbremse, Takt-Schutz) |
| `custom_components/avarma/uebergang.py` | Übergangszeit: Werte mit Grundwert und Grenzen, Fühlerwahl, Umschaltregel mit Hysterese |
| `custom_components/avarma/www/avarma-cards.js` | eigene Karten: `avarma-schema-card` (Display-Nachbau), `avarma-bar-card` (Balken je Monat/Tag/Jahr, gruppiert oder gestapelt), `avarma-source-card` (Herkunft PV/Akku/Netz), `avarma-history-card` (Verlauf mit den in den Optionen gewählten Fühlern), `avarma-list-card` (Liste aus einem Attribut, scrollbar) |
| `tools/dash2.py` | erzeugt das Dashboard (`homeassistant/dashboards/waermepumpe.yaml`) |
| `tools/entity_map.json` | Zuordnung Schlüssel → Entity-ID für den Dashboard-Generator |

Ereignis für eigene Automationen: `avarma_stoerung` (Daten: `fehler` = neue Fehler, `alle` = alle aktiven).

Für eigene Auswertungen: `sensor.wp_heizkosten_wp_jahr` trägt die Monats- und Jahrestabellen als Attribute `monate` und `jahre` (Wärme, Strom, Herkunft, Kosten inkl. `wp_ohne_pv`, Ersparnis inkl. `pv`, CO₂), dazu `preise` und `tage` (Herkunft je Tag). `sensor.wp_heizwaermebedarf_jahr` trägt alle Kennwerte des Heizwärmebedarfs als Attribute, `sensor.wp_heizlast` die Heizlast. Die Tabellen-Attribute werden nicht im Verlauf gespeichert.

## 7. Hinweise und offene Punkte

- **3-phasige Modelle (Stand 1.3.3, unbestätigt):** Dass U × I × 3 die echte Leistung ergibt, stützen eine Forenmeldung (2866 W angezeigt, ≈ 8000 W gemessen) und die Stromgrenzen P42–P44 – bestätigt mit einem echten Zähler ist es noch nicht. Ob die WP ihre kWh über eine oder alle Phasen zählt, prüft die Integration selbst (`zaehler_verhaeltnis`).
- **Spannung der WP:** Manche Anlagen melden in 4381 deutlich zu wenig Spannung. Mit „Spannung: eigener Sensor / fester Wert“ korrigiert die Integration Leistung und kWh. Annahme dabei: Die WP zählt ihre kWh mit der eigenen Spannung – unbestätigt.
- **Durchfluss ab 16 kW:** Werkseitig ist dort ein anderes Durchflussmesser-Modell eingestellt (P26 = 3). Ob sich damit die Einheit von Register 4368 ändert (und die Wärmeleistung aus Durchfluss × Spreizung), ist unbekannt. Prüfen: Durchfluss in HA mit dem Display vergleichen.
- **Kältekreis-Richtwerte und Füllmengen-Hinweis (ab 1.3.5, überarbeitet 1.3.6):** Erfahrungswerte, an einer 9 kW geprüft und an einem bestätigten Fall von Überfüllung (Forum: Kältemittel abgelassen, danach unauffällig); „zu wenig“ ist noch an keiner echten Anlage bestätigt, andere Modelle (besonders 3T mit 0,5 K Überhitzungs-Soll) ebenfalls nicht. Rückmeldungen mit vom Fachbetrieb gemessener Füllmenge helfen sehr.
- **Heizstab E1 beim Abtauen (Bit 12) und Heizstab-Strom (ab 1.3.6):** an einer 9 kW nachgeprüft; ob die WP mit P116 = 1 die Heizstab-Energie wirklich in ihren Stromzähler einrechnet, ist nicht nachgemessen.
- **Abtau-Entzug:** gerechnet aus Durchfluss × Spreizung der WP (wie die Wärmeleistung). Bei Modellen mit anderem Durchflussmesser (ab 16 kW, P26 = 3) gilt dieselbe Unsicherheit wie beim Durchfluss.
- **Adress-Falle:** Die Hofman-Liste hat zwei Spalten. Immer **„Decimal“** verwenden, nicht „Decimal+1“.
- Parameter-Register **nicht im Dauertakt schreiben**. Ob jeder Schreibvorgang ins EEPROM geht, ist unbekannt. Die Integration zählt deshalb jeden Schreibvorgang (`sensor.wp_schreibvorgange_heute` / `_gesamt`, Aufteilung je Parameter und Herkunft: Regelung, Übergangszeit, Hand, Uhr; Karte auf der Seite „Diagnose“). Mit eigener Regelung sind es typisch 10–25 am Tag, fast nur P09.
- Die Integration liest Parameter nur alle 15 Minuten (und direkt nach dem Schreiben), Live-Werte und P02–P05 alle 10 Sekunden. In der App oder am Display geänderte Parameter erscheinen deshalb mit bis zu 15 Minuten Verzögerung.
- Bekannte Abweichungen Display ↔ Register: **P34** (Display 0 / Register 400), **P116** (0 / 1).
- Unklar ist noch die Bedeutung von **P137–P147, P149 und P150**. Beobachtung zu **P144** (unsicher): nach dem Start auf 60 Hz senkte P144 = 3 die Frequenz um 3 Hz auf 57 Hz; ob er dauerhaft die Höchstfrequenz mindert, ist offen. **P148** ist in der Smart-Life-App „R2_setting“ (vermutlich Raum-Soll Kühlen), **P05** ist „R1_setting“.
- **Raumfühler** (Klemmen 13/14) und **Warmwasserfühler** werden nur ausgewertet, wenn die zugehörige Funktion aktiv ist (P67 bzw. P63). Sonst zeigen die Register fest 27,0 °C bzw. 70,0 °C – auch mit angeschlossenem Fühler.

## 8. Dashboard oder Integration entfernen

### Nur das Dashboard entfernen (Integration bleibt)
1. **Einstellungen → Geräte & Dienste → Avarma Wärmepumpe → ⚙️ Konfigurieren**
2. Haken bei **„Dashboard ‚Wärmepumpe‘ bereitstellen“** entfernen → **OK**.

Das Dashboard `/waermepumpe` verschwindet sofort aus der Seitenleiste; Sensoren, Zähler und Verläufe bleiben. Eine **eigene Kopie** des Dashboards (siehe 4.4) separat unter **Einstellungen → Dashboards** → Dashboard anklicken → **Löschen** entfernen.

### Alles komplett entfernen (Integration, Dashboard, Diagramm-Karten)
1. **Integration löschen:** Einstellungen → Geräte & Dienste → **Avarma Wärmepumpe** → ⋮ → **Löschen**. Damit sind Gerät, alle Entitäten, das Dashboard und die Lovelace-Ressource der Karten (`/avarma_static/avarma-cards.js`) weg.
2. **Dateien entfernen:**
   - mit HACS: HACS → „Avarma Wärmepumpe“ → ⋮ → **Entfernen** (löscht `custom_components/avarma`)
   - ohne HACS: Ordner `<config>/custom_components/avarma` von Hand löschen (z. B. Samba- oder File-Editor-Add-on)
3. **Home Assistant neu starten.**
4. **Browser bzw. App neu laden** (Cmd/Strg + Shift + R, in der App: Frontend-Cache zurücksetzen), sonst hängen die alten Karten noch im Zwischenspeicher.

<details><summary>Optional aufräumen, falls etwas übrig bleibt</summary>

- **Ressource:** Einstellungen → Dashboards → ⋮ → **Ressourcen** – ein Eintrag `/avarma_static/avarma-cards.js` sollte weg sein, sonst von Hand löschen.
- **Gespeicherte Zähler und Preise:** Die Datei `<config>/.storage/avarma.<Eintrag-ID>` bleibt liegen. Bei gestopptem Home Assistant löschen, wenn bei einer späteren Neueinrichtung sauber von vorn begonnen werden soll.
- **Alte Statistiken:** Entwicklerwerkzeuge → **Statistiken** → verwaiste `sensor.wp_…`-Einträge über „Beheben“ bzw. „Entfernen“ löschen. Der normale Verlauf läuft nach der eingestellten Aufbewahrungszeit von selbst ab.
- **Eigene Verweise:** Automationen auf das Ereignis `avarma_stoerung`, Einträge im **Energie-Dashboard** mit den WP-Zählern, eigene Karten mit `sensor.wp_…`.
</details>

## 9. Haftung

Alles auf eigene Gefahr. Falsche Parameter können die Wärmepumpe in Störung bringen oder beschädigen, und Garantiefragen klärt jeder selbst. Arbeiten im Gerät nur stromlos. Es enthält brennbares Kältemittel (R290).

## Danke

- [holle74/avarma-eigenbau-regelung](https://github.com/holle74/avarma-eigenbau-regelung): ESPHome-Konfiguration, viel Vorarbeit zu den Registern und die Idee zur eigenen Regelung (Raum-Nachführung, Absenkbremse)
- Hinweise aus der Community, z. B. zur Zuordnung R1/R2 der Smart-Life-App
- [Akkudoktor-Forum: Wiki Avarma R290](https://akkudoktor.net/t/wiki-avarma-290-waermepumpe-monoblock/41521) und [Thread AVARMA WP Monoblock](https://akkudoktor.net/t/avarma-wp-monoblock-r290/16194): u. a. der Hinweis auf RS485-3 / COMM3
- Erstellt mit [Claude](https://claude.ai) von Anthropic
- Hofman Energy: Modbus-Protokoll *HE-AI-290-00-000V-V03 TDB* (nicht enthalten, beim Hersteller bzw. Händler erhältlich)

## Unterstützen

Wenn dir das Projekt hilft, freue ich mich über einen Uhudler:

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/D6C72A89GR)

## Lizenz

[![CC BY-NC-SA 4.0](https://img.shields.io/badge/Lizenz-CC%20BY--NC--SA%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.de)

**CC BY-NC-SA 4.0**: Frei für private, nicht kommerzielle Nutzung mit Namensnennung. Bearbeitungen müssen unter derselben Lizenz weitergegeben werden. Kommerzielle Nutzung nur mit Erlaubnis. Details siehe [LICENSE](LICENSE).
