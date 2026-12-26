/* ---------- konstanter ---------- */
const REGIONS = [
  ["Oslo", 59.9139, 10.7522, 201],
  ["Lillestrøm", 59.956, 11.05, 202],
  ["Drammen", 59.7439, 10.2045, 204],
  ["Tønsberg", 59.2676, 10.4076, 204],
  ["Hamar", 60.7945, 11.068, 203],
  ["Kristiansand", 58.1467, 7.9956, 205],
  ["Stavanger", 58.97, 5.7331, 206],
  ["Bergen", 60.3913, 5.3221, 207],
  ["Ålesund", 62.4722, 6.1495, 208],
  ["Trondheim", 63.4305, 10.3951, 209],
  ["Bodø", 67.2804, 14.4049, 210],
  ["Tromsø", 69.6492, 18.9553, 211],
  ["Alta", 69.9689, 23.2716, 212],
];

const DISTRICTS = [
  [0, "Alle distrikter"],
  [201, "Oslo"],
  [202, "Øst"],
  [203, "Innlandet"],
  [204, "Sør-Øst"],
  [205, "Agder"],
  [206, "Sør-Vest"],
  [207, "Vest"],
  [208, "Møre og Romsdal"],
  [209, "Trøndelag"],
  [210, "Nordland"],
  [211, "Troms"],
  [212, "Finnmark"],
];

const POL_CATS = [
  "Alle",
  "Kontroller",
  "Trafikk",
  "Ulykke",
  "Brann",
  "Ro og orden",
  "Voldshendelse",
  "Tyveri",
  "Innbrudd",
  "Savnet",
  "Redning",
  "Vær",
  "Dyr",
  "Sjø",
  "Skadeverk",
  "Arrangement",
  "Andre hendelser",
];

const CTRL_RE =
  /kontroll|laser|fartsmål|fart(s)?overtred|promille|ruspåvirk|ruskjøring|utrykningspolit|\bUP\b|tungbil|beslag(lagt)? førerkort|førerkortbeslag|forenklet forelegg/i;

const SIT_LABEL = {
  Accident: "Ulykke",
  MaintenanceWorks: "Vegarbeid",
  ConstructionWorks: "Anleggsarbeid",
  RoadOrCarriagewayOrLaneManagement: "Stengt/feltregulering",
  GeneralNetworkManagement: "Trafikkregulering",
  ReroutingManagement: "Omkjøring",
  AbnormalTraffic: "Kø/trafikk",
  VehicleObstruction: "Kjøretøy i vegen",
  PoorEnvironmentConditions: "Dårlig vær/sikt",
  WeatherRelatedRoadConditions: "Føreforhold",
  NonWeatherRelatedRoadConditions: "Vegforhold",
  EnvironmentalObstruction: "Hindring (ras/tre/dyr)",
  GeneralObstruction: "Hindring",
  AnimalPresenceObstruction: "Dyr i vegen",
  InfrastructureDamageObstruction: "Skade på veg",
  SpeedManagement: "Fartsregulering",
  WinterDrivingManagement: "Vinterregulering",
  PublicEvent: "Arrangement",
  DisturbanceActivity: "Forstyrrelse",
  RoadsideAssistance: "Bilberging",
  Conditions: "Forhold",
  GeneralInstructionOrMessageToRoadUsers: "Melding til trafikanter",
};

const SEV = {
  highest: [5, "Svært høy", "#e8251a"],
  high: [4, "Høy", "#ff6a3d"],
  medium: [3, "Middels", "#ffb020"],
  low: [2, "Lav", "#d9c56a"],
  lowest: [1, "Svært lav", "#8d99a5"],
  unknown: [0, "Ukjent", "#8d99a5"],
};

const VEI_CATS = [
  "Alle",
  "Ulykke",
  "Stengt",
  "Vegarbeid",
  "Kø",
  "Føre/vær",
  "Høy alvorlighet",
];

const TIP_TYPES = [
  "Fartskontroll (laser/radar)",
  "Kjøretøykontroll (Vegvesenet)",
  "Tungbilkontroll",
  "Annet / ukjent kontroll",
];

const WFS =
  "https://ogckart-sn1.atlas.vegvesen.no/wfs?service=wfs&version=2.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326";

const URL_SIT =
  WFS +
  "&typeNames=datex_3_1:SituationSimple_v2&propertyName=SITUATION_ID,RECORD_ID,SITUATION_TYPE,SECONDARY_TYPES,DESCRIPTION,LOCATION_DESCRIPTION,ROAD_NUMBER,SEVERITY,START_TIME,END_TIME,COORDINATES_FOR_DISPLAY_LATITUDE,COORDINATES_FOR_DISPLAY_LONGITUDE,LAST_UPDATE_TIME,IMPACT_NUMBER_OF_LANES";

const URL_CAM =
  WFS +
  "&typeNames=datex_3_1:CctvSimple_v2&propertyName=CAMERA_ID,DESCRIPTION,ORIENTATION_DESCRIPTION,STILL_IMAGE_URL,ROAD_NUMBER,STATUS_STILL_IMAGE_AVAILABILITY,VIDEO_SERVICE_LEVEL,VIDEO_ENCODING_STANDARD,LAST_UPDATE_TIME,GEOM";

const POL_API = "https://api.politiloggen.politiet.no";

const NVDB =
  "https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter/";

const PROXIES = [
  (u) => u,
  (u) => "https://corsproxy.io/?url=" + encodeURIComponent(u),
  (u) => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u),
];

export {
  PROXIES,
  REGIONS,
  DISTRICTS,
  CTRL_RE,
  POL_API,
  POL_CATS,
  URL_SIT,
  SEV,
  SIT_LABEL,
  VEI_CATS,
  URL_CAM,
  NVDB,
  TIP_TYPES,
};
