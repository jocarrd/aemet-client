export { MUNICIPALITIES } from "./municipalities.js";
export { BEACHES, type Beach } from "./beaches.js";
export { findBeaches, findBeachesByPlace } from "./beach-search.js";
export { PROVINCES, provinceName } from "./provinces.js";
export type { Municipality } from "./types.js";
export {
  findNearestMunicipality,
  findNearestMunicipalities,
  findMunicipalityByCode,
  findMunicipalitiesByName,
  findMunicipalitiesByProvince,
} from "./helpers.js";
