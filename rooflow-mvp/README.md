# RooFlow

Inspectie-app voor dakwerken (React + Vite + Tailwind). Data en inloggen lopen via Supabase.

## Supabase instellen

1. Maak een project aan op [supabase.com](https://supabase.com) en maak onder **Authentication → Users** de gebruikers aan.
2. Open **SQL Editor → New query**, plak de inhoud van [`supabase/schema.sql`](supabase/schema.sql) en klik **Run**.
   Dit maakt de tabellen (`projects`, `roof_sections`, `defects`, `appointments`, `lists`), de beveiliging (RLS: alleen ingelogde gebruikers),
   de private storage bucket `defect-photos` en realtime aan. Het script mag je opnieuw uitvoeren.

## Omgevingsvariabelen

| Variabele | Waar te vinden |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → `anon` `public` key |

Lokaal: kopieer `.env.example` naar `.env` en vul de twee waarden in. Op Vercel: zet ze onder Project Settings → Environment Variables en deploy opnieuw (Vite leest ze bij het builden).

## Ontwikkelen

```bash
pnpm install
pnpm dev                 # ontwikkelserver
pnpm build               # productiebuild
npm run test:recognize   # test van merk- en materiaalherkenning
npm run test:api         # test van de Baudex-API
```

## Gegevens

- Alles wordt op de server opgeslagen en live gedeeld tussen ingelogde gebruikers. Foto's staan in de bucket `defect-photos` (`projectId/defectId.jpg`).
- Zonder verbinding toont de app de laatste gegevens uit een lokale cache en zet wijzigingen in een wachtrij; die worden bij verbinding verstuurd.
- Rollen: `app_metadata.role` = `kantoor` of `dakdekker` (geen rol = dakdekker). `app_metadata` kan een gebruiker niet zelf wijzigen. Voer na `schema.sql` ook `supabase/roles.sql` uit (alleen kantoor mag de lijsten wijzigen) en zet rollen met `supabase/set-role.sql`. Een rol werkt pas na opnieuw inloggen. De naam komt uit `user_metadata.name`.
- Had je eerder lokale gegevens (localStorage)? Dan verschijnt op het startscherm de knop **Lokale gegevens uploaden naar server**.

## API voor Baudex (Vercel)

Read-only API in `api/v1/` (Vercel serverless functie), beschreven in [`docs/baudex-api.md`](docs/baudex-api.md) en [`openapi.yaml`](openapi.yaml).
Voer eerst `supabase/api.sql` uit (inspecteur per project en de view `inspection_overview`), en wel **vóór** je de app deployt die de inspecteur opslaat.
Voer daarna `supabase/baudex-v2.sql` uit (RGS+-nummer, vaste codes, optioneel aantal, `bijgewerkt_op`-trigger en herbouw van de view), ook **vóór** de deploy van de app die deze velden opslaat. Daarna `supabase/baudex-v3.sql` (soft delete: `deleted_at` op projecten, dakvlakken en gebreken, en de view zonder verwijderde gebreken), vóór de deploy van de app en de API die dit gebruiken. Voor het spraaklogboek (ruwe transcripts per toestel, alleen leesbaar voor kantoor): `supabase/speech-logs.sql`.

Extra omgevingsvariabelen in Vercel (Project Settings → Environment Variables, alleen voor de server, **zonder** `VITE_`-prefix):

| Variabele | Waarde |
| --- | --- |
| `SUPABASE_URL` | Dezelfde project-URL als `VITE_SUPABASE_URL` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → `service_role` key (geheim, omzeilt RLS) |
| `BAUDEX_API_KEYS` | Geldige API-sleutels, komma-gescheiden (bijv. `sleutel1,sleutel2`). Een nieuwe sleutel: `openssl rand -hex 32` |

Test lokaal: `npm run test:api` (handler tegen een nagebootste Supabase-client).

## Spraakparser testen

`npm run test:parse` scoort de spraakparser op `tests/parse-cases.json` (transcripties met verwachte velden per gebrek en per project): per veld goed/fout en een totaalscore (doel ≥ 95%). Voeg een nieuwe transcriptie uit het veld toe aan dat bestand (bijvoorbeeld uit `speech_logs`) om hem blijvend te testen. `npm run test:speech` bevat daarnaast de losse controles (codes, ontdubbelen, klankmatch).
