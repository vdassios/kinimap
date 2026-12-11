import type { Note, ParcelVerdict, SyncResponse, Visitor } from "../../shared/protocol";
import { json, text } from "../http";
import { parseSince } from "../validation";
import { selectNotesSince } from "./notes";
import { selectVerdicts } from "./verdicts";
import { selectVisitors } from "./visitors";

/** Returns the notes changed after `since`, with all the map's verdicts and visitor names, read in one batch. */
export async function sync(db: D1Database, mapId: string, sinceParam: string | null): Promise<Response> {
  const since = parseSince(sinceParam);
  if (since === null) return text("Bad since", 400);
  const [notes, verdicts, visitors] = await db.batch([
    selectNotesSince(db, mapId, since),
    selectVerdicts(db, mapId),
    selectVisitors(db, mapId),
  ]);
  return json({
    notes: notes.results as Note[],
    verdicts: verdicts.results as ParcelVerdict[],
    visitors: visitors.results as Visitor[],
  } satisfies SyncResponse);
}
