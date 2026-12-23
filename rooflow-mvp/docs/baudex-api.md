# RooFlow API voor Baudex

## Doel

Met deze alleen-lezen API haalt Baudex (Active Collective) inspectiegegevens op uit RooFlow: projecten ("inspecties") met hun
dakvlakken en gebreken, inclusief foto's. De API is bedoeld voor server-naar-server gebruik. Er is geen schrijftoegang.

- Basis-URL: `https://<jouw-vercel-domein>/api/v1`
- Alleen HTTPS, alleen `GET`, alleen JSON (UTF-8). CORS staat uit: aanroepen vanuit een browser worden niet ondersteund.
- Technische beschrijving: [`openapi.yaml`](../openapi.yaml) (OpenAPI 3).

## Authenticatie

Elk verzoek bevat een API-sleutel in de header:

```
Authorization: Bearer <API-sleutel>
```

Een ontbrekende of ongeldige sleutel geeft `401`. Sleutels worden beheerd door RooFlow (omgevingsvariabele `BAUDEX_API_KEYS`);
er kunnen meerdere sleutels tegelijk geldig zijn, zodat een sleutel zonder onderbreking vervangen kan worden. Bewaar de sleutel
alleen server-side en deel hem niet.

## Wat is een "inspectie"?

Een inspectie is een **project** in RooFlow. De volgende waarden worden afgeleid:

| Veld | Betekenis |
| --- | --- |
| `status` | Afgeleid van de gebreken van het project: `open` (nog geen gebreken), `te_controleren` (minstens één gebrek moet nog gecontroleerd worden), `gecontroleerd` (niets meer te controleren, maar nog niet alles definitief) of `definitief` (alle gebreken definitief). |
| `datum` | Datum van het eerst geregistreerde gebrek. Zonder gebreken: de eerste afspraak, anders de aanmaakdatum van het project. Formaat `YYYY-MM-DD`. |
| `inspecteur` | Naam en e-mailadres van de gebruiker die het project heeft aangemaakt. |
| `rgs_referentie` | Optionele RGS+ objectnaam van het project: vrije tekst, ook letters (`null` als niet ingevuld). In de lijst en in het detail. De naam van het veld blijft `rgs_referentie`. |
| `bijgewerkt_op` | Tijdstip van de laatste wijziging aan het project, de dakvlakken, de gebreken of de foto's (ISO 8601, UTC). In de lijst en in het detail; te filteren met `updated_since`. Ook een verwijdering telt als wijziging. |
| `verwijderd`, `verwijderd_op` | `true` en het tijdstip (ISO 8601, UTC) voor een verwijderde inspectie, dakvlak of gebrek; anders `false` en `null`. Verwijderde items worden alleen teruggegeven samen met `updated_since` (zie hieronder). |

**Standaard** geeft de API alleen definitieve inspecties (en daarbinnen alleen definitieve gebreken). Met `?include=all` krijg je
alles, ongeacht status. Een expliciet `status`-filter bij de lijst heft de standaard ook op.

## Endpoints

### `GET /api/v1/inspections`

Lijst met inspecties, nieuwste datum eerst.

| Parameter | Uitleg |
| --- | --- |
| `inspector` | Deel van de naam of het e-mailadres van de inspecteur (niet hoofdlettergevoelig). |
| `date` | Exacte datum, `YYYY-MM-DD`. |
| `from`, `to` | Datumbereik (inclusief), `YYYY-MM-DD`. |
| `address` | Deel van het adres of de plaats (niet hoofdlettergevoelig). |
| `status` | Eén of meer statussen, komma-gescheiden: `open`, `te_controleren`, `gecontroleerd`, `definitief`. |
| `updated_since` | Alleen inspecties met `bijgewerkt_op` op of na dit moment: een datum (`2026-12-01`) of datum met tijd (`2026-12-01T10:30:00Z`, ISO 8601). Een `+` in de tijdzone stuur je als `%2B`. Handig om alleen wijzigingen op te halen. **Met `updated_since` geldt het volgende:** (1) de standaard "alleen definitief" vervalt, dus een inspectie die niet meer definitief is komt terug met zijn actuele `status`; (2) verwijderde inspecties komen terug met `verwijderd: true` en `verwijderd_op`. Zonder `updated_since` blijft het gedrag zoals hierboven (alleen definitief, geen verwijderde items). |
| `include` | `all`: ook niet-definitieve inspecties. |
| `limit` | Aantal resultaten, 1 t/m 100, standaard 25. |
| `offset` | Aantal resultaten om over te slaan, standaard 0. |

Voorbeeld:

```bash
curl -s "https://<jouw-vercel-domein>/api/v1/inspections?from=2026-01-01&address=amsterdam&limit=10" \
  -H "Authorization: Bearer $BAUDEX_API_KEY"
```

```json
{
  "data": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "projectnaam": "VvE Damrak",
      "adres": "Damrak 1",
      "plaats": "Amsterdam",
      "opdrachtgever": "Beheer BV",
      "rgs_referentie": "123456",
      "inspecteur": { "naam": "Jan de Vries", "email": "jan@example.nl" },
      "datum": "2026-01-02",
      "status": "definitief",
      "aantal_gebreken": 2,
      "bijgewerkt_op": "2026-01-03T10:00:00+00:00"
    }
  ],
  "pagination": { "limit": 10, "offset": 0, "total": 1 }
}
```

`aantal_gebreken` telt de gebreken die de API teruggeeft: standaard alleen definitieve, met `include=all` of een `status`-filter alle.

### `GET /api/v1/inspections/{id}`

Eén inspectie met dakvlakken en alle gebreken. `id` is de UUID uit de lijst. Parameter: `include=all` (zie boven). Een inspectie die
niet bestaat, of die niet definitief is zonder `include=all`, geeft `404`.

Met `include=all` geeft het detail ook inspecties zonder gebreken (status `open`, lege `dakvlakken`) en gebreken die nog niet definitief zijn. Elke `id` uit de
lijst met `include=all` is dus ook op te halen met `include=all`. De `404` zegt in `error.message` of de inspectie niet bestaat of nog niet definitief is.

```bash
curl -s "https://<jouw-vercel-domein>/api/v1/inspections/<id>?include=all" -H "Authorization: Bearer $BAUDEX_API_KEY"
```

```bash
curl -s "https://<jouw-vercel-domein>/api/v1/inspections/11111111-1111-4111-8111-111111111111" \
  -H "Authorization: Bearer $BAUDEX_API_KEY"
```

```json
{
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "projectnaam": "VvE Damrak",
    "opdrachtgever": "Beheer BV",
    "adres": "Damrak 1",
    "plaats": "Amsterdam",
    "contactpersoon": "A. Jansen",
    "telefoon": "06 12 34 56 78",
    "daktype": "EPDM",
    "oppervlakte_m2": 120.5,
    "notities": null,
    "rgs_referentie": "123456",
    "inspecteur": { "naam": "Jan de Vries", "email": "jan@example.nl" },
    "datum": "2026-01-02",
    "status": "definitief",
    "aantal_gebreken": 2,
    "aangemaakt_op": "2026-01-02T10:00:00+00:00",
    "bijgewerkt_op": "2026-01-03T10:00:00+00:00",
    "dakvlakken": [
      {
        "id": "5b1c0b3a-6f1e-4d0c-9a52-0d3d0f5a1a11",
        "naam": "Dakvlak A",
        "gebreken": [
          {
            "id": "7c4b1f64-3b6e-4f0a-8f55-1e2d3c4b5a69",
            "categorie": "Doorvoeren",
            "categorie_code": "DOV",
            "onderdeel": "Lichtkoepels",
            "onderdeel_code": "DOV-LIC",
            "gebrek": "De lichtkoepel vertoont scheurvorming",
            "gebrek_code": "DOV-LIC-01",
            "actie": "Vervangen",
            "afmetingen": {
              "type": "lengte_x_breedte",
              "lengte": { "waarde": 100, "eenheid": "cm" },
              "breedte": { "waarde": 80, "eenheid": "cm" }
            },
            "eigenschappen": ["Driewandig", "Helder"],
            "materiaal": null,
            "merk": null,
            "aantal": 1,
            "opmerking": "Kozijn rot",
            "status": "definitief",
            "voorgesteld_type": null,
            "foto_url": "https://<project>.supabase.co/storage/v1/object/sign/defect-photos/...?token=...",
            "aangemaakt_op": "2026-01-02T11:00:00+00:00"
          }
        ]
      }
    ]
  }
}
```

### `GET /api/v1/gebreken`

De actuele lijst met categorieën, onderdelen en gebreken, zoals kantoor hem beheert in Lijsten beheren, met de vaste codes. Zelfde Bearer-authenticatie, geen parameters.

```bash
curl -s "https://<jouw-vercel-domein>/api/v1/gebreken" -H "Authorization: Bearer $BAUDEX_API_KEY"
```

```json
{
  "data": {
    "bijgewerkt_op": "2026-05-01T10:00:00+00:00",
    "categorieen": [
      {
        "code": "BAL",
        "naam": "Ballast",
        "onderdelen": [
          {
            "code": "BAL-TEG",
            "naam": "Tegels",
            "measure": "count",
            "afmetingen": "oppervlakte",
            "eigenschappen": [],
            "gebreken": [{ "code": "BAL-TEG-01", "tekst": "De aanwezige tegels liggen los" }]
          }
        ]
      }
    ],
    "acties": ["Vervangen", "Repareren", "Reinigen", "Controleren", "Behandelen", "Anders"]
  }
}
```

`measure` is `count` bij telbare onderdelen (aantal verplicht, afmetingen optioneel), anders `null`. `afmetingen` is het soort afmeting dat bij een gebrek van dit onderdeel hoort: `lengte_x_breedte`, `oppervlakte`, `lengte` of `geen`. `bijgewerkt_op` is de laatste wijziging van de lijst (`null` zolang alleen de standaardlijst bestaat). Codes veranderen nooit bij hernoemen; een nieuw item krijgt een nieuwe code.

## Verwijderde items

Projecten, dakvlakken en gebreken worden in RooFlow niet echt verwijderd maar krijgen een verwijdertijdstip. De app verbergt ze. Met `?updated_since=` geeft de API ze terug met `"verwijderd": true` en `verwijderd_op`, zodat Baudex ze ook bij zich kan verwijderen:

- In de lijst: een verwijderde inspectie (`verwijderd: true`).
- In het detail met `updated_since`: ook dakvlakken en gebreken die sinds dat moment zijn verwijderd. Een verwijderde inspectie geeft dan `200` met `verwijderd: true` (zonder `updated_since` is het `404`).
- Verwijderen werkt `bijgewerkt_op` van de inspectie bij, dus de inspectie valt onder `updated_since`.
- `aantal_gebreken` telt alleen gebreken die niet verwijderd zijn.

## Velden van een gebrek

| Veld | Uitleg |
| --- | --- |
| `categorie` | Categorie uit de gebrekenlijst: `Ballast`, `Dakvlak plat`, `Dakranden / opgaand werk`, `Doorvoeren` of `Loodslabben / loodvervanger`. |
| `categorie_code` | Vaste code van de categorie (bijv. `BAL`, `DVP`, `DRO`, `DOV`, `LOO`). Verandert nooit, ook niet als de categorie wordt hernoemd. |
| `onderdeel` | Het inspectieonderdeel, bijvoorbeeld `Lichtkoepels` of `Plooivorming`. Kan leeg (`null`) zijn bij oudere gegevens. |
| `onderdeel_code` | Vaste code van het onderdeel (bijv. `BAL-TEG`). Verandert niet bij hernoemen in Lijsten beheren; een nieuw onderdeel krijgt automatisch een nieuwe code. `null` bij oudere gegevens. |
| `gebrek` | De standaardtekst van het gebrek, of een zelf getypte tekst. |
| `gebrek_code` | Vaste code van de standaardtekst (bijv. `BAL-TEG-01`). `null` bij een zelf getypte tekst of oudere gegevens. Een hernoemde tekst houdt zijn code; een nieuwe tekst krijgt een nieuwe, nooit hergebruikte code. |
| `actie` | `Vervangen`, `Repareren`, `Reinigen`, `Controleren`, `Behandelen` of `Anders` (de lijst kan door kantoor worden aangepast); `null` als niets gekozen is. |
| `afmetingen` | **Totaal van het gebrek**, niet per stuk (in de app staat "Afmetingen (totaal)"). Zie hieronder. Bij telbare onderdelen (bijv. tegels, lichtkoepels, afvoeren) is een afmeting optioneel en kan het type `geen` zijn. |
| `eigenschappen` | Vrije labels, bijvoorbeeld `Driewandig`. |
| `materiaal`, `merk` | Alleen bij dakbedekking-categorieën (bijv. `SBS bitumen`, `Icopal`). |
| `aantal` | Aantal stuks (minimaal 1). `null` zolang de inspecteur het niet heeft ingevuld; bij telbare onderdelen is het verplicht, dus daar is het ingevuld. Het aantal staat niet meer standaard op 1. |
| `opmerking` | Vrije tekst van de inspecteur. |
| `status` | `te_controleren`, `gecontroleerd` of `definitief`. |
| `voorgesteld_type` | Gesproken gebrek dat niet in de lijst stond en door een dakdekker is voorgesteld; `null` als er geen voorstel is. |
| `foto_url` | Tijdelijke link naar de foto, **1 uur geldig**; `null` zonder foto. Haal de foto binnen dat uur op of vraag de inspectie opnieuw op. |
| `aangemaakt_op` | Tijdstip van registratie (ISO 8601, UTC). |
| `verwijderd`, `verwijderd_op` | `true` en het tijdstip voor een verwijderd gebrek (alleen met `updated_since`), anders `false` en `null`. |

**`afmetingen`** heeft altijd een `type`:

| `type` | Velden |
| --- | --- |
| `lengte_x_breedte` | `lengte` en `breedte`, elk `{ "waarde": getal, "eenheid": "cm" of "m" }` |
| `oppervlakte` | `oppervlakte`: `{ "waarde": getal, "eenheid": "m2" }` |
| `lengte` | `lengte`: `{ "waarde": getal, "eenheid": "m" }` (strekkende meter) |
| `geen` | geen afmeting (bijvoorbeeld bij een afvoer of ontluchting) |

Dakvlakken staan per project; gebreken zonder bijbehorend dakvlak-record staan onder de naam van hun dakvlak, of onder `Zonder dakvlak`.

## Paginering

`limit` (max 100) en `offset`. Het antwoord bevat `pagination: { limit, offset, total }`. Loop door met `offset += limit` tot `offset >= total`.

## Foutcodes

Alle fouten hebben dit formaat:

```json
{ "error": { "code": "unauthorized", "message": "Ongeldige of ontbrekende API-sleutel. ..." } }
```

| HTTP | `code` | Betekenis |
| --- | --- | --- |
| 400 | `invalid_parameter` | Een parameter is ongeldig (datumformaat, `limit` > 100, onbekende `status`, geen UUID). |
| 401 | `unauthorized` | Ontbrekende of ongeldige API-sleutel. |
| 404 | `not_found` | Onbekend endpoint, of de inspectie bestaat niet / is niet definitief (zonder `include=all`). |
| 405 | `method_not_allowed` | Alleen `GET` is toegestaan (header `Allow: GET`). |
| 429 | `rate_limited` | Te veel verzoeken (header `Retry-After` in seconden). |
| 500 | `server_error` | Fout aan onze kant. Probeer het later opnieuw. |

## Rate limit

Maximaal **60 verzoeken per minuut per API-sleutel**. Elk antwoord bevat `X-RateLimit-Limit`, `X-RateLimit-Remaining` en
`X-RateLimit-Reset` (seconden tot het einde van het venster). De teller staat in het geheugen van de server en is dus bij benadering:
bij meerdere server-instanties kan de limiet per instantie gelden.

## Waar staan de gegevens?

De gegevens staan in **Supabase** (PostgreSQL), foto's in een privé storage-bucket (`defect-photos`) in dezelfde Supabase-omgeving.
Regio: **AWS eu-central-1 (Frankfurt, Duitsland)**. De app en de API draaien op **Vercel**. De API leest via een server-side sleutel; die sleutel komt nooit
in de app of in een browser. Foto's zijn niet openbaar: alleen de tijdelijke `foto_url` geeft toegang.
