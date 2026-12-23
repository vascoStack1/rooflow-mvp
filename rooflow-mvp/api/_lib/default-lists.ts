// Generated from src/data/gebreken.json (npm run gen:api-defaults). The API serves this list when nobody has saved their own
// version in the lists table yet. test:api checks that it still matches the source file.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const DEFAULT_LISTS: any = {
 "acties": [
  "Vervangen",
  "Repareren",
  "Reinigen",
  "Controleren",
  "Behandelen",
  "Anders"
 ],
 "daktypen": [
  "Bitumen",
  "EPDM",
  "PVC",
  "TPO",
  "Pannendak",
  "Leien",
  "Zink",
  "Groendak",
  "Anders"
 ],
 "materialen": [
  {
   "name": "SBS bitumen",
   "aliassen": [
    "s b s"
   ]
  },
  {
   "name": "APP bitumen",
   "aliassen": [
    "a p p"
   ]
  },
  {
   "name": "EPDM",
   "aliassen": [
    "e p d m"
   ]
  },
  {
   "name": "PVC",
   "aliassen": [
    "p v c"
   ]
  },
  {
   "name": "TPO",
   "aliassen": [
    "t p o"
   ]
  },
  {
   "name": "Anders",
   "aliassen": []
  }
 ],
 "merken": [
  {
   "name": "Icopal",
   "aliassen": [
    "ie ko pal",
    "iko pal",
    "ikopal"
   ]
  },
  {
   "name": "Derbigum",
   "aliassen": [
    "derbi gum",
    "derby gum"
   ]
  },
  {
   "name": "Firestone",
   "aliassen": [
    "fire stone",
    "fairstone"
   ]
  },
  {
   "name": "IKO",
   "aliassen": [
    "ie ka o",
    "iko"
   ]
  },
  {
   "name": "Soprema",
   "aliassen": [
    "sopre ma",
    "soprima"
   ]
  },
  {
   "name": "Anders",
   "aliassen": []
  }
 ],
 "categories": [
  {
   "name": "Ballast",
   "code": "BAL",
   "id": "ballast",
   "onderdelen": [
    {
     "name": "Grind",
     "label": "Grind",
     "code": "BAL-GRI",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [
      "Het dakgrind is zwaar vervuild",
      "Het dakgrind is niet gelijkmatig verspreid over het dakvlak"
     ],
     "gebrekCodes": {
      "Het dakgrind is zwaar vervuild": "BAL-GRI-01",
      "Het dakgrind is niet gelijkmatig verspreid over het dakvlak": "BAL-GRI-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Tegels",
     "label": "Tegels",
     "code": "BAL-TEG",
     "afmeting": "oppervlakte",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De aanwezige tegels liggen los",
      "De aanwezige tegels staan koud op het dak",
      "Er is een gebroken tegel geconstateerd",
      "De aanwezige tegels zijn glad door vervuiling"
     ],
     "gebrekCodes": {
      "De aanwezige tegels liggen los": "BAL-TEG-01",
      "De aanwezige tegels staan koud op het dak": "BAL-TEG-02",
      "Er is een gebroken tegel geconstateerd": "BAL-TEG-03",
      "De aanwezige tegels zijn glad door vervuiling": "BAL-TEG-04"
     },
     "defectSeq": 4
    }
   ],
   "materiaalEnMerk": false
  },
  {
   "name": "Dakvlak plat",
   "code": "DVP",
   "id": "dakvlak-plat",
   "onderdelen": [
    {
     "name": "Plooivorming",
     "label": "Plooivorming",
     "code": "DVP-PLO",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [
      "In de dakbedekking is duidelijke plooivorming zichtbaar.",
      "De dakbaan heeft zich vervormd door krimpwerking"
     ],
     "gebrekCodes": {
      "In de dakbedekking is duidelijke plooivorming zichtbaar.": "DVP-PLO-01",
      "De dakbaan heeft zich vervormd door krimpwerking": "DVP-PLO-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Blaasvorming",
     "label": "Blaasvorming",
     "code": "DVP-BLA",
     "afmeting": "lxb",
     "eigenschappen": [],
     "gebreken": [
      "Er is een luchtblaas in de dakbedekking geconstateerd",
      "Er is een waterblaas in de dakbedekking geconstateerd"
     ],
     "gebrekCodes": {
      "Er is een luchtblaas in de dakbedekking geconstateerd": "DVP-BLA-01",
      "Er is een waterblaas in de dakbedekking geconstateerd": "DVP-BLA-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Vervuiling",
     "label": "Vervuiling",
     "code": "DVP-VER",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [
      "Het dakvlak is sterk vervuild met mos, waardoor de afwatering wordt belemmerd",
      "Er is overmatig veel vervuiling door bladval geconstateerd",
      "Er is overmatig veel vervuiling geconstateerd"
     ],
     "gebrekCodes": {
      "Het dakvlak is sterk vervuild met mos, waardoor de afwatering wordt belemmerd": "DVP-VER-01",
      "Er is overmatig veel vervuiling door bladval geconstateerd": "DVP-VER-02",
      "Er is overmatig veel vervuiling geconstateerd": "DVP-VER-03"
     },
     "defectSeq": 3
    },
    {
     "name": "Wateraccumulatie / waterhuishouding",
     "label": "Wateraccumulatie / waterhuishouding",
     "code": "DVP-WAT",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [
      "Het afschot van het dak is onvoldoende",
      "Het dakvlak is plaatselijk verzakt",
      "De afvoer bevindt zich niet op het laagste punt van het dakvlak"
     ],
     "gebrekCodes": {
      "Het afschot van het dak is onvoldoende": "DVP-WAT-01",
      "Het dakvlak is plaatselijk verzakt": "DVP-WAT-02",
      "De afvoer bevindt zich niet op het laagste punt van het dakvlak": "DVP-WAT-03"
     },
     "defectSeq": 3
    },
    {
     "name": "Craquelé",
     "label": "Craquelé",
     "code": "DVP-CRA",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [
      "De dakbedekking vertoont plaatselijk fijne scheurtjes in de toplaag",
      "De dakbedekking vertoont over het gehele dakvlak fijne scheurtjes in de toplaag"
     ],
     "gebrekCodes": {
      "De dakbedekking vertoont plaatselijk fijne scheurtjes in de toplaag": "DVP-CRA-01",
      "De dakbedekking vertoont over het gehele dakvlak fijne scheurtjes in de toplaag": "DVP-CRA-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Mudcurling",
     "label": "Mudcurling",
     "code": "DVP-MUD",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [
      "Er is plaatselijk krulvorming door vocht en veroudering geconstateerd",
      "Over het gehele dakvlak is krulvorming door vocht en veroudering zichtbaar"
     ],
     "gebrekCodes": {
      "Er is plaatselijk krulvorming door vocht en veroudering geconstateerd": "DVP-MUD-01",
      "Over het gehele dakvlak is krulvorming door vocht en veroudering zichtbaar": "DVP-MUD-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Pimpling",
     "label": "Pimpling",
     "code": "DVP-PIM",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [
      "De dakbedekking vertoont plaatselijk kleine bultjes in de toplaag",
      "De dakbedekking vertoont over het gehele dakvlak kleine bultjes in de toplaag"
     ],
     "gebrekCodes": {
      "De dakbedekking vertoont plaatselijk kleine bultjes in de toplaag": "DVP-PIM-01",
      "De dakbedekking vertoont over het gehele dakvlak kleine bultjes in de toplaag": "DVP-PIM-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Krimp in banen",
     "label": "Krimp in banen",
     "code": "DVP-KRI",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "De naden van de dakbedekking zijn plaatselijk opengetrokken",
      "De dakbedekking staat onder spanning door krimp"
     ],
     "gebrekCodes": {
      "De naden van de dakbedekking zijn plaatselijk opengetrokken": "DVP-KRI-01",
      "De dakbedekking staat onder spanning door krimp": "DVP-KRI-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Vloeibare afdichting / kitwerk 2",
     "label": "Vloeibare afdichting / kitwerk",
     "code": "DVP-VLO",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "De coating is uitgedroogd en vertoont scheuren",
      "Het kitwerk is plaatselijk verhard of laat los",
      "De kitranden hebben hun hechting verloren"
     ],
     "gebrekCodes": {
      "De coating is uitgedroogd en vertoont scheuren": "DVP-VLO-01",
      "Het kitwerk is plaatselijk verhard of laat los": "DVP-VLO-02",
      "De kitranden hebben hun hechting verloren": "DVP-VLO-03"
     },
     "defectSeq": 3
    },
    {
     "name": "Veroudering",
     "label": "Veroudering",
     "code": "DVP-VRD",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [
      "De dakbedekking vertoont duidelijke sporen van ouderdom"
     ],
     "gebrekCodes": {
      "De dakbedekking vertoont duidelijke sporen van ouderdom": "DVP-VRD-01"
     },
     "defectSeq": 1
    },
    {
     "name": "Algehele indruk",
     "label": "Algehele indruk",
     "code": "DVP-ALG",
     "afmeting": "oppervlakte",
     "eigenschappen": [],
     "gebreken": [],
     "gebrekCodes": {},
     "defectSeq": 0
    }
   ],
   "materiaalEnMerk": true
  },
  {
   "name": "Dakranden / opgaand werk",
   "code": "DRO",
   "id": "dakranden-opgaand-werk",
   "onderdelen": [
    {
     "name": "Plooivorming",
     "label": "Plooivorming",
     "code": "DRO-PLO",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "In de opstandstrook is duidelijke plooivorming zichtbaar",
      "In de randstrook is duidelijke plooivorming zichtbaar"
     ],
     "gebrekCodes": {
      "In de opstandstrook is duidelijke plooivorming zichtbaar": "DRO-PLO-01",
      "In de randstrook is duidelijke plooivorming zichtbaar": "DRO-PLO-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Blaasvorming",
     "label": "Blaasvorming",
     "code": "DRO-BLA",
     "afmeting": "lxb",
     "eigenschappen": [],
     "gebreken": [
      "In de opstandstrook is een luchtblaas aanwezig",
      "Er is een waterblaas in de opstandstrook geconstateerd",
      "In de randstrook is een luchtblaas aanwezig",
      "Er is een waterblaas in de randstrook geconstateerd"
     ],
     "gebrekCodes": {
      "In de opstandstrook is een luchtblaas aanwezig": "DRO-BLA-01",
      "Er is een waterblaas in de opstandstrook geconstateerd": "DRO-BLA-02",
      "In de randstrook is een luchtblaas aanwezig": "DRO-BLA-03",
      "Er is een waterblaas in de randstrook geconstateerd": "DRO-BLA-04"
     },
     "defectSeq": 4
    },
    {
     "name": "Loszittende stroken",
     "label": "Loszittende stroken",
     "code": "DRO-LOS",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "De opstandstrook heeft plaatselijk zijn hechting verloren",
      "De randstrook heeft plaatselijk zijn hechting verloren"
     ],
     "gebrekCodes": {
      "De opstandstrook heeft plaatselijk zijn hechting verloren": "DRO-LOS-01",
      "De randstrook heeft plaatselijk zijn hechting verloren": "DRO-LOS-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Uitzakken stroken",
     "label": "Uitzakken stroken",
     "code": "DRO-UIT",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "De opstandstrook is naar beneden gezakt",
      "De randstrook is naar beneden gezakt"
     ],
     "gebrekCodes": {
      "De opstandstrook is naar beneden gezakt": "DRO-UIT-01",
      "De randstrook is naar beneden gezakt": "DRO-UIT-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Craquelé 2",
     "label": "Craquelé",
     "code": "DRO-CRA",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "De opstandstrook vertoont plaatselijk fijne scheurtjes",
      "De randstrook vertoont plaatselijk fijne scheurtjes"
     ],
     "gebrekCodes": {
      "De opstandstrook vertoont plaatselijk fijne scheurtjes": "DRO-CRA-01",
      "De randstrook vertoont plaatselijk fijne scheurtjes": "DRO-CRA-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Randafwerkingsprofielen",
     "label": "Randafwerkingsprofielen",
     "code": "DRO-RAN",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "De aluminium daktrim is losgeraakt",
      "De aluminium daktrim is beschadigd",
      "De monotrim is losgeraakt",
      "De monotrim is beschadigd",
      "De kitnaden van de monotrim zijn vergaan",
      "De dakrandkap is losgeraakt",
      "De dakrandkap is beschadigd",
      "De zinken deklijst is losgeraakt",
      "De zinken deklijst is beschadigd",
      "De soldeernaden van de zinken deklijst zijn lek",
      "De betonnen afdekker is beschadigd",
      "De kitnaden van de betonnen afdekker zijn vergaan"
     ],
     "gebrekCodes": {
      "De aluminium daktrim is losgeraakt": "DRO-RAN-01",
      "De aluminium daktrim is beschadigd": "DRO-RAN-02",
      "De monotrim is losgeraakt": "DRO-RAN-03",
      "De monotrim is beschadigd": "DRO-RAN-04",
      "De kitnaden van de monotrim zijn vergaan": "DRO-RAN-05",
      "De dakrandkap is losgeraakt": "DRO-RAN-06",
      "De dakrandkap is beschadigd": "DRO-RAN-07",
      "De zinken deklijst is losgeraakt": "DRO-RAN-08",
      "De zinken deklijst is beschadigd": "DRO-RAN-09",
      "De soldeernaden van de zinken deklijst zijn lek": "DRO-RAN-10",
      "De betonnen afdekker is beschadigd": "DRO-RAN-11",
      "De kitnaden van de betonnen afdekker zijn vergaan": "DRO-RAN-12"
     },
     "defectSeq": 12
    },
    {
     "name": "Algehele indruk opgaand werk",
     "label": "Algehele indruk opgaand werk",
     "code": "DRO-ALG",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [],
     "gebrekCodes": {},
     "defectSeq": 0
    }
   ],
   "materiaalEnMerk": true
  },
  {
   "name": "Doorvoeren",
   "code": "DOV",
   "id": "doorvoeren",
   "onderdelen": [
    {
     "name": "Hemelwaterafvoeren",
     "label": "Hemelwaterafvoeren",
     "code": "DOV-HEM",
     "afmeting": "geen",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De afvoer is verstopt",
      "De pluvia-afvoer is lek",
      "De aansluiting van de afvoer is gescheurd of lek",
      "De afvoer is niet voorzien van een tegelbladvanger",
      "De afvoer is niet voorzien van een boldraadrooster",
      "De pluvia-afvoer is verstopt"
     ],
     "gebrekCodes": {
      "De afvoer is verstopt": "DOV-HEM-01",
      "De pluvia-afvoer is lek": "DOV-HEM-02",
      "De aansluiting van de afvoer is gescheurd of lek": "DOV-HEM-03",
      "De afvoer is niet voorzien van een tegelbladvanger": "DOV-HEM-04",
      "De afvoer is niet voorzien van een boldraadrooster": "DOV-HEM-05",
      "De pluvia-afvoer is verstopt": "DOV-HEM-06"
     },
     "defectSeq": 6
    },
    {
     "name": "Noodoverlopen",
     "label": "Noodoverlopen",
     "code": "DOV-NOO",
     "afmeting": "geen",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De noodoverloop is lek",
      "De noodoverloop is beschadigd"
     ],
     "gebrekCodes": {
      "De noodoverloop is lek": "DOV-NOO-01",
      "De noodoverloop is beschadigd": "DOV-NOO-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Ontluchtingen",
     "label": "Ontluchtingen",
     "code": "DOV-ONT",
     "afmeting": "geen",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De ontluchtingskap ontbreekt of is beschadigd",
      "De aansluiting van de ontluchting is lek",
      "De aansluiting van de ontluchting is gescheurd",
      "De ontluchting heeft geen functie meer"
     ],
     "gebrekCodes": {
      "De ontluchtingskap ontbreekt of is beschadigd": "DOV-ONT-01",
      "De aansluiting van de ontluchting is lek": "DOV-ONT-02",
      "De aansluiting van de ontluchting is gescheurd": "DOV-ONT-03",
      "De ontluchting heeft geen functie meer": "DOV-ONT-04"
     },
     "defectSeq": 4
    },
    {
     "name": "Rookgasdoorvoeren",
     "label": "Rookgasdoorvoeren",
     "code": "DOV-ROO",
     "afmeting": "geen",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De afdichting rondom de rookgasafvoer is beschadigd",
      "De rookgasdoorvoerkap ontbreekt of is beschadigd",
      "De rookgasafvoer heeft geen functie meer"
     ],
     "gebrekCodes": {
      "De afdichting rondom de rookgasafvoer is beschadigd": "DOV-ROO-01",
      "De rookgasdoorvoerkap ontbreekt of is beschadigd": "DOV-ROO-02",
      "De rookgasafvoer heeft geen functie meer": "DOV-ROO-03"
     },
     "defectSeq": 3
    },
    {
     "name": "Ventilatoren",
     "label": "Ventilatoren",
     "code": "DOV-VEN",
     "afmeting": "geen",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De voetplaat van de ventilator is los of lek",
      "De afdichting rond de ventilator is vergaan",
      "De ventilatorkap ontbreekt of is beschadigd",
      "De ventilator heeft geen functie meer"
     ],
     "gebrekCodes": {
      "De voetplaat van de ventilator is los of lek": "DOV-VEN-01",
      "De afdichting rond de ventilator is vergaan": "DOV-VEN-02",
      "De ventilatorkap ontbreekt of is beschadigd": "DOV-VEN-03",
      "De ventilator heeft geen functie meer": "DOV-VEN-04"
     },
     "defectSeq": 4
    },
    {
     "name": "Lichtkoepels",
     "label": "Lichtkoepels",
     "code": "DOV-LIC",
     "afmeting": "lxb",
     "measure": "count",
     "eigenschappen": [
      "Enkelwandig",
      "Dubbelwandig",
      "Driewandig",
      "Helder",
      "Opaal"
     ],
     "gebreken": [
      "De lichtkoepel vertoont scheurvorming",
      "De afdichting van de lichtkoepel is vergaan",
      "De lichtkoepel is gebroken of vervormd",
      "De lichtkoepel is sterk vergeeld en laat weinig licht door",
      "De lichtkoepel is niet meer aanwezig"
     ],
     "gebrekCodes": {
      "De lichtkoepel vertoont scheurvorming": "DOV-LIC-01",
      "De afdichting van de lichtkoepel is vergaan": "DOV-LIC-02",
      "De lichtkoepel is gebroken of vervormd": "DOV-LIC-03",
      "De lichtkoepel is sterk vergeeld en laat weinig licht door": "DOV-LIC-04",
      "De lichtkoepel is niet meer aanwezig": "DOV-LIC-05"
     },
     "defectSeq": 5
    },
    {
     "name": "Lichtstraten",
     "label": "Lichtstraten",
     "code": "DOV-LST",
     "afmeting": "lxb",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De lichtstraat vertoont lekkage bij de aansluiting",
      "De afdichtingsrubbers van de lichtstraat zijn verhard of gescheurd",
      "De panelen van de lichtstraat zijn beschadigd",
      "De lichtstraat is niet meer aanwezig"
     ],
     "gebrekCodes": {
      "De lichtstraat vertoont lekkage bij de aansluiting": "DOV-LST-01",
      "De afdichtingsrubbers van de lichtstraat zijn verhard of gescheurd": "DOV-LST-02",
      "De panelen van de lichtstraat zijn beschadigd": "DOV-LST-03",
      "De lichtstraat is niet meer aanwezig": "DOV-LST-04"
     },
     "defectSeq": 4
    },
    {
     "name": "Poeren",
     "label": "Poeren",
     "code": "DOV-POE",
     "afmeting": "lxb",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De aansluiting van de poer op de dakbedekking is beschadigd",
      "De kit rondom de poer is losgelaten",
      "De coating rondom de poer is losgelaten"
     ],
     "gebrekCodes": {
      "De aansluiting van de poer op de dakbedekking is beschadigd": "DOV-POE-01",
      "De kit rondom de poer is losgelaten": "DOV-POE-02",
      "De coating rondom de poer is losgelaten": "DOV-POE-03"
     },
     "defectSeq": 3
    },
    {
     "name": "Schoorstenen / verzameldoorvoeren",
     "label": "Schoorstenen / verzameldoorvoeren",
     "code": "DOV-SCH",
     "afmeting": "lxb",
     "measure": "count",
     "eigenschappen": [],
     "gebreken": [
      "De aansluiting van de gemetselde schoorsteen vertoont lekkage",
      "De aansluiting van de metalen schoorsteen vertoont lekkage"
     ],
     "gebrekCodes": {
      "De aansluiting van de gemetselde schoorsteen vertoont lekkage": "DOV-SCH-01",
      "De aansluiting van de metalen schoorsteen vertoont lekkage": "DOV-SCH-02"
     },
     "defectSeq": 2
    }
   ],
   "materiaalEnMerk": false
  },
  {
   "name": "Loodslabben / loodvervanger",
   "code": "LOO",
   "id": "loodslabben-loodvervanger",
   "onderdelen": [
    {
     "name": "Scheurvorming",
     "label": "Scheurvorming",
     "code": "LOO-SCH",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "In het lood is scheurvorming ontstaan",
      "De loodslab vertoont breuken door ouderdom"
     ],
     "gebrekCodes": {
      "In het lood is scheurvorming ontstaan": "LOO-SCH-01",
      "De loodslab vertoont breuken door ouderdom": "LOO-SCH-02"
     },
     "defectSeq": 2
    },
    {
     "name": "Capillair",
     "label": "Capillair",
     "code": "LOO-CAP",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "Er treedt capillaire lekkage op via een overlap of te lange loodslab"
     ],
     "gebrekCodes": {
      "Er treedt capillaire lekkage op via een overlap of te lange loodslab": "LOO-CAP-01"
     },
     "defectSeq": 1
    },
    {
     "name": "Bevestiging",
     "label": "Bevestiging",
     "code": "LOO-BEV",
     "afmeting": "lengte",
     "eigenschappen": [],
     "gebreken": [
      "Het voetlood is losgeraakt van de muur of kimfixatie",
      "De bevestiging van het voetlood is vergaan",
      "Het voetlood is afgesneden of niet meer aanwezig",
      "Het spouwlood vertoont gebreken",
      "Het spouwlood is afgesneden of niet meer aanwezig"
     ],
     "gebrekCodes": {
      "Het voetlood is losgeraakt van de muur of kimfixatie": "LOO-BEV-01",
      "De bevestiging van het voetlood is vergaan": "LOO-BEV-02",
      "Het voetlood is afgesneden of niet meer aanwezig": "LOO-BEV-03",
      "Het spouwlood vertoont gebreken": "LOO-BEV-04",
      "Het spouwlood is afgesneden of niet meer aanwezig": "LOO-BEV-05"
     },
     "defectSeq": 5
    }
   ],
   "materiaalEnMerk": false
  }
 ],
 "oplossingen": [
  {
   "gebrek": "Het dakgrind is zwaar vervuild",
   "oplossing": "Het dakgrind behandelen met Biomos",
   "werkzaamheden": [
    "Het dakgrind behandelen met een biologische mosverdelger."
   ]
  },
  {
   "gebrek": "Het dakgrind is niet gelijkmatig verspreid over het dakvlak",
   "oplossing": "Het dakgrind handmatig herverdelen en egaliseren tot een gelijkmatige beschermlaag",
   "werkzaamheden": [
    "Visueel bepalen van zones met te dunne of ontbrekende grindlaag.",
    "Herverdelen en egaliseren van het aanwezige dakgrind.",
    "Controleren of de dakdetails en afvoeren vrij van grind zijn.",
    "Het leveren en aanbrengen van tegelbladvangers."
   ]
  },
  {
   "gebrek": "De aanwezige tegels liggen koud op het dakvlak",
   "oplossing": "De aanwezige tegels op tegeldragers leggen, zodat deze de dakbedekking niet beschadigen",
   "werkzaamheden": [
    "De bestaande tegels opnemen en tijdelijk opslaan op het dak.",
    "De bestaande dakbedekking schoonvegen en de dakbedekking controleren op beschadigingen.",
    "De bestaande tegels weer aanbrengen op nieuwe tegeldragers."
   ]
  },
  {
   "gebrek": "Er is een gebroken tegel geconstateerd",
   "oplossing": "De gebroken tegel vervangen voor een gelijkwaardige nieuwe tegel",
   "werkzaamheden": [
    "De gebroken tegel verwijderen en afvoeren.",
    "De bestaande dakbedekking schoonvegen en de dakbedekking controleren op beschadigingen.",
    "Het leveren en aanbrengen van een nieuwe tegel, afmeting en type conform bestaand.",
    "Kleurafwijkingen zijn mogelijk na aanbrengen, vanwege ouderdom en verwering van huidige tegels."
   ]
  },
  {
   "gebrek": "De aanwezige tegels zijn glad door vervuiling",
   "oplossing": "De tegels handmatig reinigen om slipgevaar te voorkomen",
   "werkzaamheden": [
    "Reinigen van tegeloppervlak met een hogedrukreigniger."
   ]
  },
  {
   "gebrek": "In de dakbedekking is duidelijke plooivorming zichtbaar.",
   "oplossing": "De aanwezige plooien uitsnijden en de dakbedekking herstellen",
   "werkzaamheden": [
    "De bestaande dakbedekking schoonvegen en afkomende vuil afvoeren.",
    "De aanwezige plooien verwijderen en de dakbedekking waar nodig repareren.",
    "De ondergrond afvlammen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "De dakbaan heeft zich vervormd door krimpwerking",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "Er is een luchtblaas in de dakbedekking geconstateerd",
   "oplossing": "De dakbedekking opensnijden en vervolgens de dakbedekking herstellen",
   "werkzaamheden": [
    "Het lokaliseren en markeren van de luchtblaas.",
    "De aanwezige blazen verwijderen en de dakbedekking waar nodig repareren.",
    "De ondergrond afvlammen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond.",
    "De oorzaak van de waterblaas achterhalen. Indien de oorzaak bouwkundig van aard is adviseren we u om te schakelen met een bouwkundig partner."
   ]
  },
  {
   "gebrek": "Er is een waterblaas in de dakbedekking geconstateerd",
   "oplossing": "De dakbedekking opensnijden, het aanwezige water verwijderen, de oorzaak verhelpen en vervolgens de dakbedekking herstellen",
   "werkzaamheden": [
    "Het lokaliseren en markeren van de waterblaas.",
    "De aanwezige blazen verwijderen en de dakbedekking waar nodig repareren.",
    "De ondergrond afvlammen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond.",
    "De oorzaak van de waterblaas achterhalen. Indien de oorzaak bouwkundig van aard is adviseren we u om te schakelen met een bouwkundig partner."
   ]
  },
  {
   "gebrek": "Het dakvlak is sterk vervuild met mos, waardoor de afwatering wordt belemmerd",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "Er is overmatig veel vervuiling door bladval geconstateerd",
   "oplossing": "Wij adviseren op afroep een eenmalige extra veegbeurt uit te voeren",
   "werkzaamheden": [
    "De daken zuiveren van vervuiling en overige voorwerpen zoals flessen ballen enz."
   ]
  },
  {
   "gebrek": "Er is overmatig veel vervuiling geconstateerd",
   "oplossing": "Wij adviseren op afroep een eenmalige extra veegbeurt uit te voeren",
   "werkzaamheden": [
    "De daken zuiveren van vervuiling en overige voorwerpen zoals flessen ballen enz."
   ]
  },
  {
   "gebrek": "Het afschot van het dak is onvoldoende",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "Het dakvlak is plaatselijk verzakt",
   "oplossing": "Het dakvlak uitvullen met een egalisatiemortel of door het aanbrengen van een extra laag dakbedekking",
   "werkzaamheden": [
    "Het vaststellen oorzaak van de verzakking.",
    "De ondergrond c.q. draagconstructie controlen en iedien nodig het (houten) dakbeschot vervangen.",
    "Ter plaatse van de van … het afschot corrigeren d.m.v. isolerende afschotmortel, gemiddelde dikte ± mm."
   ]
  },
  {
   "gebrek": "De afvoer bevindt zich niet op het laagste punt van het dakvlak",
   "oplossing": "Indien mogelijk: de plakplaat van de afvoer verdiept aanbrengen",
   "werkzaamheden": [
    "De afvoer verdiept aanbrengen en waterdicht inwerken met dakbedekking.",
    "Op de afvoeren een tegelbladvanger aanbrengen.",
    "Exclusief vervangen hemelwaterafvoerbuizen en / of standleidingen."
   ]
  },
  {
   "gebrek": "De dakbedekking vertoont plaatselijk fijne scheurtjes in de toplaag",
   "oplossing": "De dakbedekking plaatselijk herstellen doormiddel van overlagen van de dakbedekking",
   "werkzaamheden": [
    "De bestaande dakbedekking schoonvegen en afkomende vuil afvoeren.",
    "De ondergrond afvlammen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "De dakbedekking vertoont over het gehele dakvlak fijne scheurtjes in de toplaag",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "Er is plaatselijk krulvorming door vocht en veroudering geconstateerd",
   "oplossing": "De dakbedekking plaatselijk herstellen doormiddel van overlagen van de dakbedekking",
   "werkzaamheden": [
    "De bestaande dakbedekking schoonvegen en afkomende vuil afvoeren.",
    "De aanwezige krulvorming verwijderen en de dakbedekking waar nodig repareren.",
    "De ondergrond afvlammen.",
    "Een onderlaag, 460 P 60, mechanisch bevestigd met schroeven en volgringen, aantal volgens NEN 6702/6707.",
    "· Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "Over het gehele dakvlak is krulvorming door vocht en veroudering zichtbaar",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "De dakbedekking vertoont plaatselijk kleine bultjes (pimpling) in de toplaag",
   "oplossing": "De dakbedekking plaatselijk herstellen doormiddel van overlagen van de dakbedekking",
   "werkzaamheden": [
    "De bestaande dakbedekking schoonvegen en afkomende vuil afvoeren.",
    "De ondergrond afvlammen.",
    "Een onderlaag, 460 P 60, mechanisch bevestigd met schroeven en volgringen, aantal volgens NEN 6702/6707.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "De dakbedekking vertoont over het gehele dakvlak kleine bultjes (pimpling) in de toplaag",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "De naden van de dakbedekking zijn plaatselijk opengetrokken",
   "oplossing": "De opengetrokken naden herstellen doormiddel van plaatselijk overlagen van de dakbedekking",
   "werkzaamheden": [
    "De bestaande dakbedekking schoonvegen en afkomende vuil afvoeren.",
    "De ondergrond afvlammen.",
    "Een strook APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand."
   ]
  },
  {
   "gebrek": "De dakbedekking staat onder spanning door krimp",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "De coating is uitgedroogd en vertoont scheuren",
   "oplossing": "Een nieuwe vloeibare coating aanbrengen, in de vorm van Triflex/Alsan",
   "werkzaamheden": [
    "Het gecoate oppervlak schoonvegen en afkomend vuil afvoeren.",
    "Indien nodig: verwijderen van loszittende of gebarsten coating.",
    "Inspecteren onderliggende dakbedekking.",
    "Een nieuwe vloeibare coating aanbrengen, in de vorm van Triflex/Alsan."
   ]
  },
  {
   "gebrek": "Het kitwerk is plaatselijk verhard of laat los",
   "oplossing": "Het oude kitwerk uitsnijden en nieuw kitwerk aanbrengen",
   "werkzaamheden": [
    "Het loslatende of verharde kitwerk verwijderen en afvoeren.",
    "Reinigen en ontvetten van de ondergrond.",
    "Indien nodig: aanbrengen primer.",
    "Aanbrengen nieuw kitwerk."
   ]
  },
  {
   "gebrek": "De kitranden hebben hun hechting verloren",
   "oplossing": "Het oude kitwerk uitsnijden en nieuw kitwerk aanbrengen",
   "werkzaamheden": [
    "De loslatende of verharde kitranden verwijderen en afvoeren.",
    "Reinigen en ontvetten van de ondergrond.",
    "Indien nodig: aanbrengen primer.",
    "Aanbrengen nieuw kitwerk."
   ]
  },
  {
   "gebrek": "De dakbedekking vertoont duidelijke sporen van ouderdom",
   "oplossing": "De dakbedekking plaatselijk of volledig renoveren. We nemen contact met u op om hier een verdere invulling aan te geven",
   "werkzaamheden": [
    "oppakken door Dakherstel / Projecten XXXX."
   ]
  },
  {
   "gebrek": "In de opstandstrook is duidelijke plooivorming zichtbaar",
   "oplossing": "De plooien uitsnijden en de dakbedekking herstellen",
   "werkzaamheden": [
    "De bestaande dakbedekking reinigen en voorbehandelen.",
    "De opstanden voorzien van een primer.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een opstandstrook van gemineraliseerde APP MEC (470 K 24), aanbrengen volgens de vlammethode van de bovenzijde opstand tot ruim op het dakvlak."
   ]
  },
  {
   "gebrek": "In de randstrook is duidelijke plooivorming zichtbaar",
   "oplossing": "De plooien uitsnijden en de dakbedekking herstellen",
   "werkzaamheden": [
    "De bestaande dakbedekking reinigen en voorbehandelen.",
    "De aanwezige plooien verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond.",
    "De dakrandafwerking (daktrim of afdekkap) hergebruiken, na aanbrengen van de randstrook.",
    "Een nieuwe dakrandafwerking (daktrim / afdekkap) toepassen, kleur en type gelijk aan bestaand."
   ]
  },
  {
   "gebrek": "In de opstandstrook is een luchtblaas aanwezig",
   "oplossing": "De dakbedekking opensnijden en vervolgens de dakbedekking herstellen",
   "werkzaamheden": [
    "Het lokaliseren en markeren van de luchtblaas.",
    "De aanwezige blazen verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "Er is een waterblaas in de opstandstrook geconstateerd",
   "oplossing": "De dakbedekking opensnijden, het aanwezige water opzuigen, de oorzaak verhelpen en vervolgens de dakbedekking herstellen",
   "werkzaamheden": [
    "Het lokaliseren en markeren van de waterblaas.",
    "De aanwezige blazen verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "In de randstrook is een luchtblaas aanwezig",
   "oplossing": "De dakbedekking opensnijden en vervolgens de dakbedekking herstellen",
   "werkzaamheden": [
    "Het lokaliseren en markeren van de luchtblaas.",
    "De aanwezige blazen verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond.",
    "De dakrandafwerking (daktrim of afdekkap) hergebruiken, na aanbrengen van de randstrook.",
    "Een nieuwe dakrandafwerking (daktrim / afdekkap) toepassen, kleur en type gelijk aan bestaand."
   ]
  },
  {
   "gebrek": "Er is een waterblaas in de randstrook geconstateerd",
   "oplossing": "De dakbedekking opensnijden, het aanwezige water opzuigen, de oorzaak verhelpen en vervolgens de dakbedekking herstellen",
   "werkzaamheden": [
    "Het lokaliseren en markeren van de waterblaas.",
    "De aanwezige blazen verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond.",
    "De dakrandafwerking (daktrim of afdekkap) hergebruiken, na aanbrengen van de randstrook.",
    "Een nieuwe dakrandafwerking (daktrim / afdekkap) toepassen, kleur en type gelijk aan bestaand."
   ]
  },
  {
   "gebrek": "De opstandstrook heeft plaatselijk zijn hechting verloren",
   "oplossing": "De stroken uitsnijden en nieuwe stroken dakbekking aanbrengen",
   "werkzaamheden": [
    "De bestaande dakbedekking reinigen en voorbehandelen.",
    "De losse stroken dakbedekking verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "De randstrook heeft plaatselijk zijn hechting verloren",
   "oplossing": "De stroken uitsnijden en nieuwe stroken dakbekking aanbrengen",
   "werkzaamheden": [
    "De bestaande dakbedekking reinigen en voorbehandelen.",
    "De losse stroken dakbedekking verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond.",
    "De dakrandafwerking (daktrim of afdekkap) hergebruiken, na aanbrengen van de randstrook.",
    "Een nieuwe dakrandafwerking (daktrim / afdekkap) toepassen, kleur en type gelijk aan bestaand."
   ]
  },
  {
   "gebrek": "De opstandstrook is naar beneden gezakt",
   "oplossing": "De stroken uitsnijden en nieuwe stroken dakbekking aanbrengen",
   "werkzaamheden": [
    "De losse stroken dakbedekking verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "De randstrook is naar beneden gezakt",
   "oplossing": "De stroken uitsnijden en nieuwe stroken dakbekking aanbrengen",
   "werkzaamheden": [
    "De losse stroken dakbedekking verwijderen en de dakbedekking waar nodig repareren.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond.",
    "De dakrandafwerking (daktrim of afdekkap) hergebruiken, na aanbrengen van de randstrook.",
    "Een nieuwe dakrandafwerking (daktrim / afdekkap) toepassen, kleur en type gelijk aan bestaand."
   ]
  },
  {
   "gebrek": "De opstandstrook vertoont plaatselijk fijne scheurtjes",
   "oplossing": "De dakbedekking plaatselijk herstellen of overlagen",
   "werkzaamheden": [
    "De bestaande dakbedekking reinigen en voorbehandelen.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "De randstrook vertoont plaatselijk fijne scheurtjes",
   "oplossing": "De dakbedekking plaatselijk overlagen",
   "werkzaamheden": [
    "De bestaande dakbedekking reinigen en voorbehandelen.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond.",
    "De dakrandafwerking (daktrim of afdekkap) hergebruiken, na aanbrengen van de randstrook.",
    "Een nieuwe dakrandafwerking (daktrim / afdekkap) toepassen, kleur en type gelijk aan bestaand."
   ]
  },
  {
   "gebrek": "De aluminium daktrim is losgeraakt",
   "oplossing": "De aluminium daktrim opnieuw bevestigen",
   "werkzaamheden": [
    "De losgeraakte daktrim en bevestiging inspecteren.",
    "De beschadigde bevestigingsmiddelen verwijderen.",
    "Het opnieuw bevestigen van de huidige daktrim met nieuwe bevestigingsmiddelen."
   ]
  },
  {
   "gebrek": "De aluminium daktrim is beschadigd",
   "oplossing": "De aliminium daktrim vervangen voor een nieuwe daktrim",
   "werkzaamheden": [
    "De bestaande daktrimmen verwijderen en afvoeren.",
    "De onderliggende randstroken controleren op beschadigingen.",
    "Indien nodig: Herstellen van de dakbedekking.",
    "Een aluminium daktrim profiel 60/64 leveren en monteren, kleur confom bestaand.",
    "Indien aanwezig ook hoek- en verbindingsstukken vervangen."
   ]
  },
  {
   "gebrek": "De monotrim is losgeraakt",
   "oplossing": "De monotrim opnieuw bevestigen",
   "werkzaamheden": [
    "De losgeraakte daktrim en bevestiging inspecteren.",
    "De beschadigde bevestigingsmiddelen verwijderen.",
    "Het opnieuw bevestigen van de huidige monotrim met nieuwe bevestigingsmiddelen."
   ]
  },
  {
   "gebrek": "De monotrim is beschadigd",
   "oplossing": "De monotrim vervangen voor een nieuwe monotrim",
   "werkzaamheden": [
    "De bestaande monotrimmen verwijderen en afvoeren.",
    "De onderliggende randstroken controleren op beschadigingen.",
    "Indien nodig: Herstellen van de dakbedekking.",
    "Een nieuwe monotrim leveren en monteren, uitvoering conform bestaand.",
    "Indien aanwezig ook hoek- en verbindingsstukken vervangen."
   ]
  },
  {
   "gebrek": "De kitnaden van de monotrim zijn vergaan",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "De dakrandkap is losgeraakt",
   "oplossing": "De dakrandkap opnieuw bevestigen",
   "werkzaamheden": [
    "De bestaande afdekkappen demonteren en tijdelijk opslaan voor hergebruik.",
    "De onderliggende randstroken controleren op beschadigingen.",
    "De gedemonteerde afdekkappen weer monteren met nieuwe bevestigingsmiddelen.",
    "Controle op wind- en waterdichtheid."
   ]
  },
  {
   "gebrek": "De dakrandkap is beschadigd",
   "oplossing": "De dakrandkap vervangen voor een nieuwe dakrandkap",
   "werkzaamheden": [
    "De bestaande afdekkappen demonteren en afvoeren.",
    "De onderliggende randstroken controleren op beschadigingen.",
    "Nieuwe afdekkappen leveren en monteren, kleur conform bestaand."
   ]
  },
  {
   "gebrek": "De zinken deklijst is losgeraakt",
   "oplossing": "De zinken deklijst opnieuw bevestigen met nieuwe klangen",
   "werkzaamheden": [
    "Inspecteren van de losgeraakte deklijst en bevestiging.",
    "Verwijderen van ondeugdelijke bevestigingsmiddelen.",
    "Corrigeren positie en uitlijning.",
    "Opnieuw bevestigen van de zinken deklijst met nieuwe klangen."
   ]
  },
  {
   "gebrek": "De zinken deklijst is beschadigd",
   "oplossing": "De zinken deklijst vervangen voor een nieuwe deklijst",
   "werkzaamheden": [
    "De bestaande zinken deklijsten demonteren en afvoeren.",
    "De onderliggende randstroken controleren op beschadigingen.",
    "Nieuwe zinken deklijsten, zink no. 14, ontwikkeld ± X mm. monteren op de dakranden inclusief hoekstukken."
   ]
  },
  {
   "gebrek": "De soldeernaden van de zinken deklijst zijn aangetast",
   "oplossing": "De zinken deklijst vervangen voor een nieuwe deklijst",
   "werkzaamheden": [
    "De bestaande zinken deklijsten demonteren en afvoeren.",
    "De onderliggende randstroken controleren op beschadigingen.",
    "Nieuwe zinken deklijsten, zink no. 14, ontwikkeld ± X mm. monteren op de dakranden inclusief hoekstukken."
   ]
  },
  {
   "gebrek": "De betonnen afdekker is beschadigd",
   "oplossing": "Bouwkundig herstel uit laten voeren door bouwkundig partner",
   "werkzaamheden": [
    "oppakken door Dakherstel / projecten XXXX."
   ]
  },
  {
   "gebrek": "De kitnaden van de betonnen afdekker zijn vergaan",
   "oplossing": "Bouwkundig herstel uit laten voeren door bouwkundig partner",
   "werkzaamheden": [
    "oppakken door Dakherstel / projecten XXXX."
   ]
  },
  {
   "gebrek": "De afvoer is verstopt",
   "oplossing": "De afvoer laten ontstoppen door een ontstoppingsbedrijf. Afhankelijk van uw onderhoudscontract pakken wij dit voor u op",
   "werkzaamheden": []
  },
  {
   "gebrek": "De pluvia-afvoer is lek",
   "oplossing": "De pluvia-afvoer opnieuw inwerken met dakbedekking",
   "werkzaamheden": [
    "Losse delen van de dakbedekking ter plaatse van de Pluvia trechters verwijderen, de plakplaat schoonmaken en voorzien van een bitumenprimer.",
    "De plakplaten waterdicht inwerken met een (vloeibare) dakbedekking.",
    "Exclusief vervangen van de plakplaten en leidingwerk."
   ]
  },
  {
   "gebrek": "De aansluiting van de hemelwaterafvoer is gescheurd of lek",
   "oplossing": "De plakplaat van de afvoer vervangen en waterdicht inwerken",
   "werkzaamheden": [
    "De plakplaten van de hemelwaterafvoeren verwijderen en afvoeren.",
    "Nieuwe plakplaten aanbrengen en waterdicht inwerken in de dakbedekking.",
    "Indien de plakplaat in goede conditie verkeert, verwijderen wij de bestaande dakbedekking en werken wij de plakplaat opnieuw in met nieuwe dakbedekking."
   ]
  },
  {
   "gebrek": "De afvoer is niet voorzien van een tegelbladvanger",
   "oplossing": "De afvoer voorzien van een tegelbladvanger",
   "werkzaamheden": [
    "Op de afvoeren een tegelbladvanger aanbrengen."
   ]
  },
  {
   "gebrek": "De afvoer is niet voorzien van een boldraadrooster",
   "oplossing": "De afvoer voorzien van een boldraadrooster",
   "werkzaamheden": [
    "Op de afvoeren een boldraadrooster plaatsen."
   ]
  },
  {
   "gebrek": "De pluvia-afvoer is verstopt",
   "oplossing": "De afvoer laten ontstoppen door een ontstoppingsbedrijf. Afhankelijk van uw onderhoudscontract pakken wij dit voor u op",
   "werkzaamheden": []
  },
  {
   "gebrek": "De noodoverloop is lek",
   "oplossing": "De noodoverloop opnieuw inwerken",
   "werkzaamheden": [
    "Losse delen van de dakbedekking ter plaatse van de noodoverlopen verwijderen, de plakplaat voorzien van een bitumenprimer.",
    "De plakplaten waterdicht inwerken in de dakbedekking.",
    "Exclusief vervangen van de plakplaten."
   ]
  },
  {
   "gebrek": "De noodoverloop is beschadigd",
   "oplossing": "De noodoverloop vervangen",
   "werkzaamheden": [
    "De plakplaten van de noodoverlopen verwijderen en afvoeren.",
    "Nieuwe plakplaten aanbrengen en deze waterdicht inwerken in de dakbedekking."
   ]
  },
  {
   "gebrek": "De ontluchtingskap ontbreekt of is beschadigd",
   "oplossing": "Een nieuwe ontluchtingskap aanbrengen",
   "werkzaamheden": [
    "Inspecteren van de ontluchting en indien nodig oude ontluchtingskap demonteren en afvoeren.",
    "Plaatsen nieuwe ontluchtingskap. Afmeting: Ø X mm."
   ]
  },
  {
   "gebrek": "De aansluiting van de ontluchting is lek",
   "oplossing": "De ontluchting opnieuw inwerken",
   "werkzaamheden": [
    "Losse stroken verwijderen van de plakplaten.",
    "De plakplaat voorzien van een bitumenprimer.",
    "De bestaande ontluchtingen waterdicht inwerken in de dakbedekking.",
    "Zo nodig de plakplaten afsealen met een vloeibare dakbedekking."
   ]
  },
  {
   "gebrek": "De aansluiting van de ontluchting is gescheurd",
   "oplossing": "De ontluchting opnieuw inwerken",
   "werkzaamheden": [
    "Losse stroken verwijderen van de plakplaten.",
    "De plakplaat voorzien van een bitumenprimer.",
    "De bestaande ontluchtingen waterdicht inwerken in de dakbedekking.",
    "Zo nodig de plakplaten afsealen met een vloeibare dakbedekking."
   ]
  },
  {
   "gebrek": "De ontluchting heeft geen functie meer",
   "oplossing": "De ontluchting verwijderen en de sparing dichten",
   "werkzaamheden": [
    "Losse stroken verwijderen van de plakplaten.",
    "De ontluchting verwijderen en afvoeren.",
    "De gecreërde sparing dichtzetten middels hout en/of isolatie.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "De afdichting rondom de rookgasafvoer is beschadigd",
   "oplossing": "De rookgasafvoer opnieuw inwerken",
   "werkzaamheden": [
    "Losse stroken verwijderen, schoonmaken en plakplaat voorzien van een bitumenprimer.",
    "De plakplaten waterdicht inwerken in de dakbedekking.",
    "Zo nodig de plakplaten afsealen met een vloeibare dakbedekking."
   ]
  },
  {
   "gebrek": "De rookgasdoorvoerkap ontbreekt of is beschadigd",
   "oplossing": "Een nieuwe rookgasdoorvoerkap aan laten brengen door erkent installateur",
   "werkzaamheden": []
  },
  {
   "gebrek": "De rookgasafvoer heeft geen functie meer",
   "oplossing": "De rookgasdoorvoer laten verwijderen door erkent installateur",
   "werkzaamheden": []
  },
  {
   "gebrek": "De voetplaat van de ventilator is los of lek",
   "oplossing": "De ventilator opnieuw inwerken",
   "werkzaamheden": [
    "Losse stroken verwijderen van de plakplaten.",
    "De plakplaat voorzien van een bitumenprimer.",
    "De bestaande ventilatoren waterdicht inwerken in de dakbedekking.",
    "Zo nodig de plakplaten afsealen met een vloeibare dakbedekking."
   ]
  },
  {
   "gebrek": "De afdichting rond de ventilator is vergaan",
   "oplossing": "De ventilator opnieuw inwerken",
   "werkzaamheden": [
    "Losse stroken verwijderen van de plakplaten.",
    "De plakplaat voorzien van een bitumenprimer.",
    "De bestaande ventilatoren waterdicht inwerken in de dakbedekking.",
    "Zo nodig de plakplaten afsealen met een vloeibare dakbedekking."
   ]
  },
  {
   "gebrek": "De ventilatorkap ontbreekt of is beschadigd",
   "oplossing": "De ventilatorkap laten herstellen door een erkent installateur",
   "werkzaamheden": []
  },
  {
   "gebrek": "De ventilator heeft geen functie meer",
   "oplossing": "De installatie verwijderen en de sparing dichten",
   "werkzaamheden": [
    "Losse stroken verwijderen van de plakplaten.",
    "De installatie verwijderen en afvoeren.",
    "De gecreërde sparing dichtzetten middels hout en/of isolatie.",
    "Een laag APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen en volledig gebrand op de ondergrond."
   ]
  },
  {
   "gebrek": "De lichtkoepel vertoont scheurvorming",
   "oplossing": "De lichtkoepel vervangen voor een nieuwe lichtkoepel",
   "werkzaamheden": [
    "De bestaande lichtkoepels (alleen de schalen) verwijderen en afvoeren.",
    "Op de bestaande opstand nieuwe lichtkoepels (alleen de schaal) aanbrengen. Type: dubbelwandig acrylaat.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen."
   ]
  },
  {
   "gebrek": "De afdichting van de lichtkoepel is vergaan",
   "oplossing": "De lichtkoepel vervangen voor een nieuwe lichtkoepel",
   "werkzaamheden": [
    "De bestaande lichtkoepels (alleen de schalen) verwijderen en afvoeren.",
    "Op de bestaande opstand nieuwe lichtkoepels (alleen de schaal) aanbrengen. Type: dubbelwandig acrylaat.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen."
   ]
  },
  {
   "gebrek": "De lichtkoepel is gebroken of vervormd",
   "oplossing": "De lichtkoepel vervangen voor een nieuwe lichtkoepel",
   "werkzaamheden": [
    "De bestaande lichtkoepels (alleen de schalen) verwijderen en afvoeren.",
    "Op de bestaande opstand nieuwe lichtkoepels (alleen de schaal) aanbrengen. Type: dubbelwandig acrylaat.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen."
   ]
  },
  {
   "gebrek": "De lichtkoepel is sterk vergeeld en laat weinig licht door",
   "oplossing": "De lichtkoepel vervangen voor een nieuwe lichtkoepel",
   "werkzaamheden": [
    "De bestaande lichtkoepels (alleen de schalen) verwijderen en afvoeren.",
    "Op de bestaande opstand nieuwe lichtkoepels (alleen de schaal) aanbrengen. Type: dubbelwandig acrylaat.",
    "Een nieuwe opstandstrook aanbrengen conform de vakrichtlijnen."
   ]
  },
  {
   "gebrek": "De lichtkoepel is niet meer aanwezig",
   "oplossing": "Een nieuwe lichtkoepel plaatsen",
   "werkzaamheden": [
    "De bestaande opstand inspecteren op beschadigingen.",
    "Losse opstandstroken verwijderen en afvoeren.",
    "De opstanden voorzien van een bitumenprimer.",
    "Een opstandstrook brandveilig verkleven op de opstanden volgens NEN 6050.",
    "· Een opstandstrook van APP gemodificeerde gebitumineerde combimat MEC (470 K 14), aanbrengen volgens de vlammethode van de bovenzijde opstanden tot ruim op het dakvlak.",
    "· Op de bestaande opstand nieuwe lichtkoepels (alleen de schaal) aanbrengen. Type: dubbelwandig acrylaat."
   ]
  },
  {
   "gebrek": "De lichtstraat vertoont lekkage bij de aansluiting",
   "oplossing": "De lichtstraat plaatselijk of volledig renoveren. We nemen contact met u op om hier een verdere invulling aan te geven",
   "werkzaamheden": [
    "oppakken door Dakherstel / projecten XXXX."
   ]
  },
  {
   "gebrek": "De afdichtingsrubbers van de lichtstraat zijn verhard of gescheurd",
   "oplossing": "De lichtstraat plaatselijk of volledig renoveren. We nemen contact met u op om hier een verdere invulling aan te geven",
   "werkzaamheden": [
    "oppakken door Dakherstel / projecten XXXX."
   ]
  },
  {
   "gebrek": "De panelen van de lichtstraat zijn beschadigd",
   "oplossing": "De lichtstraat plaatselijk of volledig renoveren. We nemen contact met u op om hier een verdere invulling aan te geven",
   "werkzaamheden": [
    "oppakken door Dakherstel / projecten XXXX."
   ]
  },
  {
   "gebrek": "De lichtstraat is niet meer aanwezig",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "De aansluiting van de poer op de dakbedekking is beschadigd",
   "oplossing": "De poer opnieuw inwerken",
   "werkzaamheden": [
    "Losse opstandstroken verwijderen en afvoeren.",
    "De opstanden voorzien van een primer.",
    "Een opstandstrook brandveilig verkleven op de opstanden volgens NEN 6050.",
    "Een opstandstrook van APP gemodificeerde gebitumineerde glasvlies + polyestermat MEC (446 K 14), aanbrengen volgens de vlammenmethode van de bovenzijde opstand tot ruim op het dakvlak.",
    "Indien nodig: een nieuwe vloeibare coating aanbrengen, in de vorm van Triflex/Alsan."
   ]
  },
  {
   "gebrek": "De kit rondom de poer is losgelaten",
   "oplossing": "",
   "werkzaamheden": []
  },
  {
   "gebrek": "De coating rondom de poer is losgelaten",
   "oplossing": "Nieuwe coating aanbrengen",
   "werkzaamheden": [
    "Het gecoate oppervlak schoonvegen en afkomend vuil afvoeren.",
    "Indien nodig: verwijderen van loszittende of gebarsten coating.",
    "Het inspecteren onderliggende dakbedekking.",
    "Een nieuwe vloeibare coating aanbrengen, in de vorm van Triflex/Alsan."
   ]
  },
  {
   "gebrek": "De aansluiting van de gemetselde schoorsteen vertoont lekkage",
   "oplossing": "Herstellen van de aansluiting rondom de gemetselde schoorsteen laten uitvoeren door bouwkundig partner",
   "werkzaamheden": [
    "oppakken door Dakherstel / projecten XXXX."
   ]
  },
  {
   "gebrek": "De aansluiting van de metalen schoorsteen vertoont lekkage",
   "oplossing": "Herstellen van de aansluiting rondom de metalen schoorsteen laten uitvoeren door bouwkundig partner/ erkent installateur",
   "werkzaamheden": [
    "oppakken door Dakherstel / projecten XXXX."
   ]
  },
  {
   "gebrek": "In het lood is scheurvorming ontstaan",
   "oplossing": "Het lood conserveren",
   "werkzaamheden": [
    "Het lood conserveren met een vloeibare dakbedekking, ter plaatse van de scheurtjes een versterkingsmatje toepassen."
   ]
  },
  {
   "gebrek": "De loodslab vertoont breuken door ouderdom",
   "oplossing": "Het lood conserveren",
   "werkzaamheden": [
    "Het lood conserveren met een vloeibare dakbedekking, ter plaatse van de scheurtjes een versterkingsmatje toepassen."
   ]
  },
  {
   "gebrek": "Er treedt capillaire lekkage op via een overlap of te lange loodslab",
   "oplossing": "Het lood plaatselijk inkorten",
   "werkzaamheden": [
    "Het lood inkorten tot 30 mm boven de kim."
   ]
  },
  {
   "gebrek": "Het voetlood is losgeraakt van de muur of kimfixatie",
   "oplossing": "De voeg herstellen met voegmortel",
   "werkzaamheden": [
    "Het lood vastzetten met loodproppen en afvoegen met een voegmortel."
   ]
  },
  {
   "gebrek": "De bevestiging van het voetlood is vergaan",
   "oplossing": "Het lood opnieuw bevestigen met loodclips",
   "werkzaamheden": [
    "Het lood vastzetten met loodproppen en afvoegen met een krimpvrije mortel.",
    "Het lood conserveren met een vloeibare dakbedekking, ter plaatse van de scheurtjes een versterkingsmatje toepassen."
   ]
  },
  {
   "gebrek": "Het voetlood is afgesneden of niet meer aanwezig",
   "oplossing": "Het nog aanwezige lood verwijderen en loodvervanger aanbrengen",
   "werkzaamheden": [
    "Het bestaande voetlood verwijderen.",
    "Een nieuwe strook (lood)vervanger aanbrengen en deugdelijk vastzetten."
   ]
  },
  {
   "gebrek": "Het spouwlood vertoont gebreken",
   "oplossing": "Het spouwlood verwijderen en vervangen voor nieuw spouwlood",
   "werkzaamheden": []
  },
  {
   "gebrek": "Het spouwlood is afgesneden of niet meer aanwezig",
   "oplossing": "Het nog aanwezige lood verwijderen en loodvervanger aanbrengen",
   "werkzaamheden": [
    "Twee stenen boven het bestaande spouwlood uithakken.",
    "Het bestaande spouwlood verwijderen en afvoeren.",
    "Het aanbrengen van nieuw spouwlood en deugdelijk vastzetten.",
    "Het metselwerk weer aanhelen met bijpassende stenen."
   ]
  }
 ]
}
