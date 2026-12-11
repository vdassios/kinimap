import type { Verdict } from "../shared/protocol";

export const PLUS = "M12 5v14M5 12h14";
export const MINUS = "M5 12h14";
export const CLOSE = "M18 6 6 18M6 6l12 12";
export const CHECK = "M20 6 9 17l-5-5";
export const QUESTION = "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.6-2.4 2.3-2.4 2.3M12 16.5h.01";
export const COPY = "M8 8h12v12H8zM16 8V4H4v12h4";
export const SEARCH = "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 3-4.35-4.35";
export const LOCATE = "M3 11 22 2l-9 19-2-8-8-2Z";
export const IMAGE =
  "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM21 15l-3.09-3.09a2 2 0 0 0-2.82 0L6 21";
export const CAMERA =
  "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3ZM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z";
export const CHEVRON_UP = "m6 15 6-6 6 6";
export const CHEVRON_LEFT = "m15 18-6-6 6-6";
export const USER = "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z";
export const CHEVRON_RIGHT = "m9 18 6-6-6-6";

export const VERDICT_ICONS: Record<Verdict, string> = { yes: CHECK, maybe: QUESTION, no: CLOSE };
