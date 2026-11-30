# bloz_fund

Server-Stand der öffentlichen Fonds-Seite bloz.org/community/fund (mailcow-VPS). Wahrheit ist der Server; hier nur Sicherung.

- `update.py`, `funds.json`, `payments.json`, `snapshot.sh`, `fund_api.py` → `/opt/bloz-fund/`
- `site/*` → `/opt/sites/blockzero/community/fund/`

Seite konsolidiert 30.10.: ein kombiniertes Diagramm, eine filterbare Transaktionsliste, Fonds-Übersicht, Regeln, FAQ. (Alt-Text zu Karten entfällt.)
Community Projects treasury (nur Karte). Überweisungen zwischen Fonds-Adressen (inkl. optionaler `internal_addresses`)
erscheinen als «Transfer to/from …» und zählen nicht als Ausgabe oder «documentation in progress».
Ein Fonds ohne Saldo und ohne Bewegung wird automatisch als «Prepared, not funded» gezeigt.
