import { API_VERSION, ENTITY_ID_RE, MAP_ID_RE } from "../shared/protocol";
import type { Env } from "./env";
import { HttpError, text } from "./http";
import { createMap, deleteMap } from "./routes/maps";
import { deleteNote, getPhoto, listNotes, saveNote } from "./routes/notes";
import { sync } from "./routes/sync";
import { listVerdicts, saveVerdict } from "./routes/verdicts";
import { listVisitors, saveVisitor } from "./routes/visitors";

interface Context {
  request: Request;
  env: Env;
  url: URL;
  mapId: string;
  params: string[];
}

interface Route {
  path: RegExp;
  mapless?: boolean;
  methods: Record<string, (context: Context) => Promise<Response>>;
}

const ID = ENTITY_ID_RE.source.slice(1, -1);

const ROUTES: Route[] = [
  { path: /^\/api\/maps$/, mapless: true, methods: { POST: ({ env }) => createMap(env.DB) } },
  { path: /^\/api\/map$/, methods: { DELETE: ({ env, mapId, request }) => deleteMap(env, mapId, request) } },
  { path: /^\/api\/sync$/, methods: { GET: ({ env, mapId, url }) => sync(env.DB, mapId, url.searchParams.get("since")) } },
  {
    path: /^\/api\/notes$/,
    methods: { GET: ({ env, mapId, url }) => listNotes(env.DB, mapId, url.searchParams.get("since")) },
  },
  {
    path: new RegExp(`^/api/notes/(${ID})$`),
    methods: {
      PUT: ({ env, mapId, params: [id], request }) => saveNote(env, mapId, id, request),
      DELETE: ({ env, mapId, params: [id], url }) => deleteNote(env, mapId, id, url.searchParams.get("seq")),
    },
  },
  {
    path: new RegExp(`^/api/notes/(${ID})/photos/(\\d+)$`),
    methods: { GET: ({ env, mapId, params: [id, index] }) => getPhoto(env.PHOTOS, mapId, id, index) },
  },
  { path: /^\/api\/verdicts$/, methods: { GET: ({ env, mapId }) => listVerdicts(env.DB, mapId) } },
  {
    path: new RegExp(`^/api/verdicts/(${ID})$`),
    methods: { PUT: ({ env, mapId, params: [kaek], request }) => saveVerdict(env.DB, mapId, kaek, request) },
  },
  { path: /^\/api\/visitors$/, methods: { GET: ({ env, mapId }) => listVisitors(env.DB, mapId) } },
  {
    path: new RegExp(`^/api/visitors/(${ID})$`),
    methods: { PUT: ({ env, mapId, params: [id], request }) => saveVisitor(env.DB, mapId, id, request) },
  },
];

const mapExists = async (db: D1Database, mapId: string) =>
  MAP_ID_RE.test(mapId) && (await db.prepare("SELECT id FROM maps WHERE id = ?").bind(mapId).first()) !== null;

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return text("Not found", 404);
  if (request.headers.get("X-Api-Version") !== String(API_VERSION)) return text("Reload the page", 426);
  const route = ROUTES.find(({ path }) => path.test(url.pathname));
  const handler = route?.methods[request.method];
  if (!route || !handler) return text("Not found", 404);
  const mapId = request.headers.get("X-Map-Id") ?? "";
  if (!route.mapless && !(await mapExists(env.DB, mapId))) return text("No such map", 410);
  const params = route.path.exec(url.pathname)?.slice(1) ?? [];
  return handler({ request, env, url, mapId, params });
}

function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) return text(error.message, error.status);
  console.error(error);
  return text("Internal Server Error", 500);
}

export default {
  async fetch(request, env) {
    const response = await handle(request, env).catch(errorResponse);
    if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "no-store");
    return response;
  },
} satisfies ExportedHandler<Env>;
