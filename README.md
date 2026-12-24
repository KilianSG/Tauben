# Taubenhaus · Hof & Pflege

Mobile-first Webanwendung für Schichtplanung, Aufgaben, Pflegefälle und Übergaben.

## Einzelner Server mit PostgreSQL

Docker Compose startet die Next.js-App und PostgreSQL gemeinsam auf einem Server. PostgreSQL bleibt im internen Compose-Netz; die Daten liegen in einem benannten Docker-Volume.

1. Docker Engine mit Docker Compose auf dem Server installieren.
2. `.env.example` nach `.env` kopieren und `POSTGRES_PASSWORD`, `NEXTAUTH_SECRET` sowie Bootstrap-Admin-Name und -Passwort setzen. Der Name wird als Benutzername verwendet; die E-Mail ist optional. Für das Postgres-Passwort einen langen zufälligen Hex-Wert verwenden.
3. `NEXTAUTH_URL` auf die öffentliche HTTPS-Adresse setzen, wenn ein Reverse Proxy/TLS eingerichtet ist.
4. Im Projektordner ausführen:

   ```powershell
   Copy-Item .env.example .env
   # .env lokal bearbeiten und Geheimnisse setzen
   docker compose up -d --build
   docker compose --profile setup run --rm bootstrap-admin
   ```

Der Admin-Bootstrap legt Standard-Schichtarten und Aufgaben-Vorlagen sowie die nächsten 30 Tage an. Beim Aufruf des angemeldeten Arbeitsbereichs wird der Planungshorizont automatisch auf mindestens 60 Tage erweitert. Die App ist standardmäßig auf Port 3000 erreichbar. Für einen öffentlichen Server sollte sie hinter Caddy oder Nginx mit TLS laufen. PostgreSQL-Port 5432 wird nicht auf dem Host veröffentlicht.

`docker compose down` stoppt die Dienste, erhält aber die Daten. `docker compose down -v` löscht auch das Datenbank-Volume und damit sämtliche Daten. Backups regelmäßig außerhalb des Servers speichern.

## Automatisches Deployment mit GitHub Actions

Jeder Push auf `main` führt zuerst Lint, Tests und den Produktions-Build aus. Erst
wenn alle Prüfungen erfolgreich sind, stellt GitHub Actions die Anwendung per SSH
auf dem Server unter `/opt/tauben` bereit. Der Docker-Stack wird neu gebaut und
anschließend über `http://127.0.0.1:3100` geprüft.

Im GitHub-Environment `production` werden diese Secrets benötigt:

- `DEPLOY_HOST`: Hostname oder öffentliche IP des Servers
- `DEPLOY_USER`: SSH-Benutzer für die Bereitstellung
- `DEPLOY_SSH_KEY`: privater SSH-Schlüssel eines eigenen Deploy-Keys
- `DEPLOY_KNOWN_HOSTS`: verifizierte Host-Key-Zeile des Servers

Die Host-Key-Zeile muss auf einem vertrauenswürdigen Rechner geprüft und in GitHub
als vollständige einzeilige `known_hosts`-Angabe hinterlegt werden. Der private
Schlüssel darf nicht ins Repository oder in `.env` geschrieben werden.

## Entwicklungsmodus

```bash
npm install
npm run dev
```

Ohne `DATABASE_URL` zeigt die Startseite den lokalen Vorschau-Modus mit Speicherung in diesem Browserprofil. Ist `DATABASE_URL` gesetzt, verlangt die Startseite eine Anmeldung und lädt Schichten, Aufgaben, Mitarbeitende, Pflegefälle, Tauben, Schichtarten, Vorlagen, Übergaben und (für Admins) die Änderungshistorie aus PostgreSQL. Schichteintragungen, Admin-Besetzungen, Aufgabennotizen/-abschlüsse, Sonderaufgaben, Übergaben und Pflegefotos werden serverseitig autorisiert gespeichert. Pflege- und Übergabefotos werden im Browser komprimiert, auf maximal 600 KB begrenzt und in PostgreSQL gespeichert.

Für lokale PostgreSQL-Entwicklung Schema und Prisma Client vorbereiten: `npm run db:generate`, danach `npm run db:push`; den ersten Admin anschließend über `npm run db:bootstrap-admin` anlegen. Das Bootstrap-Skript braucht `DATABASE_URL`, `BOOTSTRAP_ADMIN_NAME` und ein Passwort mit mindestens 4 Zeichen. `BOOTSTRAP_ADMIN_EMAIL` ist optional.

## Enthalten

- Dashboard und responsiver 15-Tage-Schichtplan mit Besetzungsstatus
- Admin-Bearbeitung von Schichtbesetzungen und automatisch rollierender 60-Tage-Schicht-/Aufgabenhorizont
- Aufgabenabschluss mit dauerhaft gespeicherter Notiz, Sonderaufgaben, begründetem Schließen und Carry-over derselben Aufgabeninstanz
- Übergaben mit optionalen Fotos, Pflegefälle mit Erkennungsfoto und wiederkehrenden Pflegeaufgaben
- Mitarbeiter-/Rollenverwaltung, Schichtarten, Vorlagen und Tauben-Administration
- Auth.js-Credentials-Login, gehashte Passwörter, serverseitige RBAC-Prüfung und Audit-Logs
- Prisma/PostgreSQL, idempotente Schicht-/Aufgaben-Generierung, Admin-Audit-Historie und Vitest-Fachtests

## Verifikation

```bash
npm run lint
npm run test
npm run build
```

Projektregeln stehen in `.github/copilot-instructions.md`.
