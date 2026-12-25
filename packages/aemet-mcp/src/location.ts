import {
  findNearestN,
  parseAemetCoordinate,
  type AemetClient,
  type GeoPoint,
  type NearestMatch,
  type StationInventoryEntry,
} from "aemet-client";
import { resolveMunicipality, resolveMunicipalityByCoords } from "./resolve.js";

const COORD_PATTERN = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

export const LOCATION_DESCRIPTION =
  "Where to look. Accepts a Spanish municipality name ('Madrid'), 5-digit INE code ('28079'), or a decimal coordinate pair ('40.4168,-3.7038').";

export interface TargetPoint {
  point: GeoPoint;
  label: string;
}

export function locationToPoint(input: string): TargetPoint {
  const coordMatch = input.match(COORD_PATTERN);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lon = Number(coordMatch[2]);
    const municipality = resolveMunicipalityByCoords(lat, lon);
    return {
      point: { lat, lon },
      label: `${lat.toFixed(4)},${lon.toFixed(4)} (near ${municipality.name})`,
    };
  }
  const municipality = resolveMunicipality(input);
  return {
    point: { lat: municipality.lat, lon: municipality.lon },
    label: municipality.name,
  };
}

export async function nearestClimateStations(
  client: AemetClient,
  point: GeoPoint,
  count: number,
): Promise<NearestMatch<StationInventoryEntry>[]> {
  const inventory = await client.climatology.stationInventory();
  return findNearestN(point, inventory, stationCoords, count);
}

export async function nearestClimateStation(
  client: AemetClient,
  point: GeoPoint,
): Promise<NearestMatch<StationInventoryEntry> | undefined> {
  return (await nearestClimateStations(client, point, 1))[0];
}

function stationCoords(station: StationInventoryEntry): GeoPoint | undefined {
  try {
    return {
      lat: parseAemetCoordinate(station.latitud),
      lon: parseAemetCoordinate(station.longitud),
    };
  } catch {
    return undefined;
  }
}
