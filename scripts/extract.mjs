import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import bbox from "@turf/bbox";
import booleanIntersects from "@turf/boolean-intersects";
import buffer from "@turf/buffer";
import { filterCandidates } from "./filter.mjs";

const SERVICE = "https://services-eu1.arcgis.com/40tFGWzosjaLJpmn/arcgis/rest/services/GEOTEMAXIA_LEITOURGOUN_ON_gdb/FeatureServer/0/query";
const AREA_FILE = "public/search-area.geojson";
const OUT_FILE = "public/candidates.geojson";
const RAW_DIR = "data/raw";
const GROW_M = 50;
const CELL_M = 500;
const PAGE_SIZE = 2000;
const GAP_MS = 2000;
const BACKOFF_MS = 60000;
const MAX_FAILURES = 10;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastRequestAt = 0;

async function query(params, failures = { count: 0 }) {
  for (;;) {
    await sleep(Math.max(0, lastRequestAt + GAP_MS - Date.now()));
    lastRequestAt = Date.now();
    let problem;
    try {
      const res = await fetch(SERVICE, { method: "POST", body: new URLSearchParams(params) });
      const body = res.ok ? await res.json() : null;
      if (body && !body.error) return body;
      problem = body?.error ? `${body.error.code} ${body.error.message}` : `HTTP ${res.status}`;
    } catch (error) {
      problem = error.message;
    }
    failures.count += 1;
    if (failures.count >= MAX_FAILURES) throw new Error(`Giving up after ${failures.count} failures: ${problem}`);
    console.warn(`  ${problem}; retry ${failures.count} in ${BACKOFF_MS / 1000} s`);
    await sleep(BACKOFF_MS);
  }
}

async function printUseCodes(envelope) {
  const body = await query({
    where: "1=1",
    geometry: envelope.join(","),
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    outFields: "MAIN_USE,DESCR",
    returnDistinctValues: "true",
    returnGeometry: "false",
    orderByFields: "MAIN_USE",
    f: "json",
  });
  console.log("Use codes in the search area:");
  for (const { attributes: a } of body.features) console.log(`  ${a.MAIN_USE ?? "-"}\t${a.DESCR ?? "-"}`);
}

async function fetchCell(envelope) {
  const failures = { count: 0 };
  const features = [];
  for (let offset = 0; ;) {
    const page = await query(
      {
        where: "1=1",
        geometry: envelope.join(","),
        geometryType: "esriGeometryEnvelope",
        inSR: "4326",
        spatialRel: "esriSpatialRelIntersects",
        outFields: "*",
        outSR: "4326",
        geometryPrecision: "7",
        orderByFields: "OBJECTID",
        resultOffset: String(offset),
        resultRecordCount: String(PAGE_SIZE),
        f: "geojson",
      },
      failures,
    );
    features.push(...page.features);
    offset += page.features.length;
    if (!page.properties?.exceededTransferLimit) return features;
  }
}

function gridCells(region) {
  const [west, south, east, north] = bbox(region);
  const dLat = CELL_M / 111320;
  const dLon = dLat / Math.cos((((south + north) / 2) * Math.PI) / 180);
  const cells = [];
  for (let row = 0; south + row * dLat < north; row++) {
    for (let col = 0; west + col * dLon < east; col++) {
      const envelope = [west + col * dLon, south + row * dLat, west + (col + 1) * dLon, south + (row + 1) * dLat];
      const [w, s, e, n] = envelope;
      const cell = {
        type: "Polygon",
        coordinates: [
          [
            [w, s],
            [e, s],
            [e, n],
            [w, n],
            [w, s],
          ],
        ],
      };
      if (booleanIntersects(cell, region)) cells.push({ id: `${row}-${col}`, envelope: envelope.map((v) => v.toFixed(7)) });
    }
  }
  return cells;
}

async function countInRegion(region) {
  const rings = region.geometry.coordinates.map((ring) => [...ring].reverse());
  const body = await query({
    where: "1=1",
    geometry: JSON.stringify({ rings, spatialReference: { wkid: 4326 } }),
    geometryType: "esriGeometryPolygon",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    returnCountOnly: "true",
    f: "json",
  });
  return body.count;
}

const area = JSON.parse(readFileSync(AREA_FILE, "utf8")).features[0];
const grown = buffer(area, GROW_M, { units: "meters" });
if (grown.geometry.type !== "Polygon") throw new Error(`Grown area is a ${grown.geometry.type}, expected Polygon`);

await printUseCodes(bbox(area));

mkdirSync(RAW_DIR, { recursive: true });
const cells = gridCells(grown);
const byId = new Map();
for (const [i, cell] of cells.entries()) {
  const file = `${RAW_DIR}/cell-${cell.id}.json`;
  if (!existsSync(file)) {
    const features = await fetchCell(cell.envelope);
    writeFileSync(`${file}.tmp`, JSON.stringify(features));
    renameSync(`${file}.tmp`, file);
    console.log(`cell ${i + 1}/${cells.length} (${cell.id}): ${features.length} parcels`);
  }
  for (const feature of JSON.parse(readFileSync(file, "utf8"))) byId.set(feature.properties.OBJECTID, feature);
}

const parcels = [...byId.values()].filter((p) => booleanIntersects(p, grown));
const serverCount = await countInRegion(grown);
console.log(`Parcels in the area grown by ${GROW_M} m: ${parcels.length} fetched, ${serverCount} by returnCountOnly`);
if (parcels.length !== serverCount) throw new Error("Fetched parcels do not match the server count");

const { commercialCount, candidates } = filterCandidates(parcels, area);
writeFileSync(OUT_FILE, JSON.stringify({ type: "FeatureCollection", features: candidates }) + "\n");
console.log(`Commercial parcels of at least 120 m²: ${commercialCount}`);
console.log(`Candidates without a residential neighbour: ${candidates.length}`);
