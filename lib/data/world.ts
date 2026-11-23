/**
 * world.ts — the one place that defines where things are.
 * country > city > building > department. Tickets point at a department id; the map, ticket location text and
 * open-ticket counts are all derived from this tree. Cities carry real coordinates (lat/lon): the map projects them.
 */
export type Tone = "blue" | "violet" | "teal";

export interface Dept {
  id: string;
  name: string;
  devices: number;
  switches: number;
}
export interface Building {
  id: string;
  name: string;
  kind: string;
  departments: Dept[];
}
export interface City {
  id: string;
  name: string;
  sites: number;
  lat: number;
  lon: number;
  buildings: Building[];
}
export interface Country {
  id: string;
  name: string;
  code: string;
  tone: Tone;
  cities: City[];
}

const dept = (id: string, name: string, devices = 6, switches = 1): Dept => ({ id, name, devices, switches });

export const world: Country[] = [
  {
    id: "us", name: "United States", code: "US", tone: "blue",
    cities: [{
      id: "aus", name: "Austin", sites: 12, lat: 30.27, lon: -97.74,
      buildings: [{
        id: "northstar", name: "Northstar Health", kind: "HEALTHCARE",
        departments: [dept("aus-fin", "Finance"), dept("aus-hr", "Human Resources"), dept("aus-it", "IT · Server Room", 12, 2)],
      }],
    }],
  },
  {
    id: "de", name: "Germany", code: "DE", tone: "violet",
    cities: [{
      id: "muc", name: "Munich", sites: 8, lat: 48.14, lon: 11.58,
      buildings: [{
        id: "aerologix", name: "AeroLogix Campus", kind: "LOGISTICS",
        departments: [dept("muc-wh", "Warehouse"), dept("muc-sales", "Sales"), dept("muc-it", "IT · Server Room", 12, 2)],
      }],
    }],
  },
  {
    id: "in", name: "India", code: "IN", tone: "teal",
    cities: [{
      id: "blr", name: "Bengaluru", sites: 16, lat: 12.97, lon: 77.59,
      buildings: [{
        id: "meridian", name: "Meridian Bank HQ", kind: "FINANCIAL SERVICES",
        departments: [
          dept("blr-hr", "Human Resources"), dept("blr-fin", "Finance"), dept("blr-sales", "Sales"),
          dept("blr-it", "IT · Server Room", 12, 2), dept("blr-wifi", "Guest Wi-Fi"),
        ],
      }],
    }],
  },
];

export interface Place {
  country: Country;
  city: City;
  building: Building;
  dept: Dept;
}

/** find where a department lives */
export function placeOf(deptId: string): Place {
  for (const country of world)
    for (const city of country.cities)
      for (const building of city.buildings) {
        const d = building.departments.find((x) => x.id === deptId);
        if (d) return { country, city, building, dept: d };
      }
  throw new Error(`Unknown department id: ${deptId}`);
}

export const locationLabel = (p: Place) => `${p.city.name} · ${p.country.name}`;
export const allCities = () => world.flatMap((c) => c.cities.map((city) => ({ country: c, city })));