import type { Note, ParcelVerdict, SyncResponse, Visitor } from "../../shared/protocol";
import { json, text } from "../http";
import { parseSince } from "../validation";
import { selectNotesSince } from "./notes";
import { selectVerdictsSince } from "./verdicts";
import { claimIdentity, type Identity } from "../visitor";
import { selectVisitors } from "./visitors";

/** Returns the notes and verdicts changed after `since`, with the map's visitor names, in one batch that also claims the visitor's id. */
export async function sync(db: D1Database, mapId: string, identity: Identity, sinceParam: string | null): Promise<Response> {
  const since = parseSince(sinceParam);
  if (since === null) return text("Bad since", 400);
  const [, notes, verdicts, visitors] = await db.batch([
    claimIdentity(db, mapId, identity),
    selectNotesSince(db, mapId, since),
    selectVerdictsSince(db, mapId, since),
    selectVisitors(db, mapId),
  ]);
  return json({
    notes: notes.results as Note[],
    verdicts: verdicts.results as ParcelVerdict[],
    visitors: visitors.results as Visitor[],
  } satisfies SyncResponse);
}
