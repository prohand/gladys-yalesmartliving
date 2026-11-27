# Yale Smart Living

Diese Integration verbindet Gladys mit einer **Yale-Smart-Living**-Alarmanlage
(Zentralen Sync Smart Home Alarm und Smart Home Alarm, verwaltet mit der App
_Yale Smart Living_): scharf oder unscharf schalten, die Türkontakte verfolgen
und die mit der Zentrale gekoppelten Yale-Smart-Locks verriegeln oder
entriegeln.

Erfordert **Gladys 5.3 oder neuer**.

## Was du brauchst

- Die Alarmzentrale, installiert und online: Die Integration liest sie über die
  Yale-Cloud, genau wie die App. Es gibt keine lokale Verbindung.
- E-Mail-Adresse und Passwort eines Yale-Smart-Living-Kontos.
- Zum Entriegeln eines Schlosses aus Gladys: einen PIN-Code dieses Schlosses.

> **Tipp:** Lade in der Yale-App einen zweiten Benutzer nur für Gladys ein.
> Dein eigenes Passwort muss dann nie in Gladys eingegeben werden, und du
> kannst diesen Zugang jederzeit in der App entfernen.

## Einrichtung

1. Installiere die Integration aus dem Gladys-Store.
2. Fülle im Tab **Konfiguration** aus:
   - **E-Mail des Yale-Kontos** und **Passwort des Yale-Kontos**;
   - **Alarmbereich**: lass `1` stehen, es sei denn, deine Zentrale hat mehrere Bereiche;
   - **PIN-Code der Schlösser**: nur, wenn du Türen aus Gladys _entriegeln_ willst;
   - **Aktualisierungsintervall**: wie oft die Cloud gelesen wird, standardmäßig 60 s.
3. Klicke auf **Verbindung testen**: Die Antwort nennt den aktuellen
   Alarmmodus und wie viele Geräte gefunden wurden.
4. Öffne den Tab **Erkennung** und füge die gewünschten Geräte hinzu.

## Die Geräte

| Gerät in Gladys | Funktionen                                                              |
| --------------- | ----------------------------------------------------------------------- |
| Yale alarm      | Alarmmodus (Auswahlliste), Batterie der Zentrale schwach, Sabotage      |
| Türkontakt      | Öffnungssensor (offen / geschlossen)                                    |
| Smart Lock      | Schloss (verriegelt / entriegelt, steuerbar), Tür (offen / geschlossen) |
| Temperatur      | Temperatur (°C), für Zubehör, das sie meldet                            |

Bewegungsmelder, Tastenfelder, Sirenen und Schlüsselanhänger werden nicht
veröffentlicht: Die Cloud meldet für sie keinen nutzbaren Zustand, solange die
Anlage unscharf ist.

### Der Alarmmodus

Die Funktion **Alarm mode** hat drei Werte:

| Wert     | Bedeutung                        |
| -------- | -------------------------------- |
| `disarm` | Unscharf                         |
| `home`   | Intern scharf (teilweise, Nacht) |
| `arm`    | Extern scharf (vollständig)      |

Ändere ihn über das Gerät, eine Szene oder das Widget. Gladys zeigt den neuen
Modus sofort an und liest die Cloud zehn Sekunden später erneut, um ihn zu
bestätigen.

### Smart Locks

- **Verriegeln** braucht nichts weiter: Die Tür muss geschlossen sein.
- **Entriegeln** braucht den **PIN-Code der Schlösser** aus der Konfiguration.
  Ohne ihn verweigert Gladys das Entriegeln und fragt die Cloud nie an.
- Bei offener Tür kann das Schloss seinen Riegel nicht melden: Nur die
  Funktion **Tür** wird aktualisiert.

## Szenen (Gladys 5.1+)

### Auslöser

| Auslöser                                         | Filter                          | Variablen                         |
| ------------------------------------------------ | ------------------------------- | --------------------------------- |
| Der Modus der Yale-Alarmanlage ändert sich       | neuer Modus, geändert über      | `mode`, `previous_mode`, `origin` |
| Eine Yale-Tür öffnet oder schließt sich          | Tür, Zustand                    | `device_name`, `state`            |
| Ein Yale-Schloss wird verriegelt oder entriegelt | Schloss, Zustand, geändert über | `device_name`, `state`, `origin`  |
| Die Yale-Zentrale meldet eine Störung            | Störung                         | `fault`                           |

Der Filter **geändert über** unterscheidet einen Befehl von Gladys (`gladys`)
von allem anderen (`yale`: die App, ein Tastenfeld, ein Schlüsselanhänger, ein
Schlüssel). Eine Szene, die als Antwort auf eine Änderung einen Befehl gibt,
sollte auf `yale` filtern: Sie kann sich dann nie selbst auslösen.

Eine Änderung wird beim nächsten Lesen der Cloud erkannt, also bis zu einem
Aktualisierungsintervall später.

### Aktionen

| Aktion                            | Ausgaben                               |
| --------------------------------- | -------------------------------------- |
| Modus der Yale-Alarmanlage setzen | `done`, `mode`                         |
| Ein Yale-Schloss verriegeln       | `done`                                 |
| Ein Yale-Schloss entriegeln       | `done`                                 |
| Yale-Alarmanlage jetzt lesen      | `mode`, `open_doors`, `unlocked_locks` |

Eine von der Zentrale abgelehnte Aktion hält die Szene nicht an: Ihre Ausgabe
`done` ist `false`. Füge eine Bedingung darauf hinzu, wenn der Rest der Szene
davon abhängt.

Beispiel: _Wenn die letzte Person geht, die Anlage scharf schalten, außer eine
Tür ist offen_: Füge **Yale-Alarmanlage jetzt lesen** hinzu, eine Bedingung
`open_doors` gleich `0`, dann **Modus der Yale-Alarmanlage setzen** auf
_Extern scharf_.

## Dashboard-Widget

Das Widget **Yale-Alarm** zeigt den Alarmmodus, die Cloud-Verbindung, den
Zustand der Zentrale und bis zu sieben Türen und Schlösser.

Es kann auch die Tasten **Extern scharf**, **Intern scharf** und **Unscharf**
zeigen. Sie sind **standardmäßig aus**: Jeder, der das Dashboard sieht, könnte
den Alarm unscharf schalten. Schalte sie in den Widget-Einstellungen nur für ein
vertrauenswürdiges Dashboard ein. Jede Taste verlangt eine Bestätigung.

## Fehlerbehebung

| Meldung oder Symptom                                      | Was tun                                                                                                                                             |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| „Yale hat die E-Mail-Adresse oder das Passwort abgelehnt“ | Prüfe sie durch Anmelden in der Yale-Smart-Living-App. Nach einer Ablehnung wartet Gladys 5 Minuten, damit das Konto nicht gesperrt wird.           |
| „Die Yale-Cloud ist nicht erreichbar“                     | Die Zentrale oder die Yale-Cloud ist offline. Gladys versucht es bei jedem Intervall erneut.                                                        |
| Kein Alarmmodus                                           | Prüfe die Nummer des **Alarmbereichs**.                                                                                                             |
| Ein Gerät fehlt                                           | Nur Türkontakte, Schlösser und Temperatursensoren werden veröffentlicht. Klicke auf **Verbindung testen**, um zu sehen, was die Zentrale auflistet. |
| Entriegeln schlägt fehl                                   | Trage den **PIN-Code der Schlösser** ein und prüfe ihn am Schloss.                                                                                  |

## Datenschutz und Sicherheit

- Passwort und PIN-Code werden von Gladys als Geheimnisse gespeichert. Sie
  werden nie in die Protokolle geschrieben.
- Die Integration spricht nur mit der Yale-Cloud (`mob.yalehomesystem.co.uk`),
  über HTTPS.
- Diese Integration wird weder von Yale noch von ASSA ABLOY erstellt oder
  unterstützt. Sie nutzt denselben Cloud-Dienst wie die App Yale Smart Living.
