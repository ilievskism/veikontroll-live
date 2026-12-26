/**
 * Domeneformer for gradvis typesjekking med JSDoc.
 * Appen bruker [breddegrad, lengdegrad]; MapLibre bruker motsatt rekkefølge.
 * @typedef {[number, number]} LatLon
 */

/**
 * @typedef {object} LocalTip
 * @property {number} lat Breddegrad i WGS84.
 * @property {number} lon Lengdegrad i WGS84.
 * @property {string} type En av de tillatte TIP_TYPES.
 * @property {number} t Opprettet som millisekunder siden Unix-epoken.
 */

/**
 * @typedef {object} Hazard
 * @property {string} id Stabil nøkkel for å unngå gjentatt opplesing.
 * @property {string} label Kort navn på skjermen.
 * @property {string} sub Utfyllende tekst.
 * @property {number} lat
 * @property {number} lon
 * @property {number} alert Varslingsavstand i kilometer.
 * @property {string} c Farge.
 * @property {string} say Tekst som leses opp.
 * @property {boolean} [any] Varsles uavhengig av kjøreretning.
 * @property {number} [d] Avstand i kilometer.
 * @property {number} [b] Retning i grader.
 * @property {boolean} [ahead] Innenfor kjøreretningens varslingsvinkel.
 */

export {};
