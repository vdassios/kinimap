import { API_VERSION, ENTITY_ID_RE, MAP_ID_RE } from "../shared/protocol";
import type { Env } from "./env";
import { HttpError, methodNotAllowed, text, withSecurityHeaders } from "./http";
import { createMap, deleteMap } from "./routes/maps";
import { deleteNote, getPhoto, saveNote } from "./routes/notes";
import { sync } from "./routes/sync";
import { saveVerdict } from "./routes/verdicts";
import { saveVisitor } from "./routes/visitors";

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
  unversioned?: boolean;
  methods: Record<string, (context: Context) => Promise<Response>>;
}

const ID = ENTITY_ID_RE.source.slice(1, -1);
const MAP_ID = MAP_ID_RE.source.slice(1, -1);

const ROUTES: Route[] = [
  { path: /^\/api\/maps$/, mapless: true, methods: { POST: ({ env }) => createMap(env.DB) } },
  { path: /^\/api\/map$/, methods: { DELETE: ({ env, mapId, request }) => deleteMap(env, mapId, request) } },
  { path: /^\/api\/sync$/, methods: { GET: ({ env, mapId, url }) => sync(env.DB, mapId, url.searchParams.get("since")) } },
  {
    path: new RegExp(`^/api/notes/(${ID})$`),
    methods: {
      PUT: ({ env, mapId, params: [id], request }) => saveNote(env, mapId, id, request),
      DELETE: ({ env, mapId, params: [id], url }) => deleteNote(env, mapId, id, url.searchParams.get("seq")),
    },
  },
  {
    path: new RegExp(`^/api/maps/(${MAP_ID})/notes/(${ID})/photos/(\\d+)(/thumb)?$`),
    mapless: true,
    unversioned: true,
    methods: {
      GET: ({ env, params: [mapId, id, index, thumb] }) => getPhoto(env.PHOTOS, mapId, id, index, thumb !== undefined),
    },
  },
  {
    path: new RegExp(`^/api/verdicts/(${ID})$`),
    methods: { PUT: ({ env, mapId, params: [kaek], request }) => saveVerdict(env.DB, mapId, kaek, request) },
  },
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
  const route = ROUTES.find(({ path }) => path.test(url.pathname));
  if (!route?.unversioned && request.headers.get("X-Api-Version") !== String(API_VERSION)) return text("Reload the page", 426);
  if (!route) return text("Not found", 404);
  const handler = route.methods[request.method];
  if (!handler) return methodNotAllowed(Object.keys(route.methods));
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
    return withSecurityHeaders(await handle(request, env).catch(errorResponse));
  },
} satisfies ExportedHandler<Env>;
