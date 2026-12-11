import type { Attachment } from "svelte/attachments";

const MOBILE = matchMedia("(max-width: 639px)");
const DRAG_THRESHOLD = 6;
const FLICK_VELOCITY = 0.4;

type Gesture = { pointerId: number; startY: number; base: number; closed: number; y: number; time: number; velocity: number };

/** On phones, lets you drag the sheet between open and closed, where only `header` peeks out. A flick or the halfway point decides where it snaps. */
export function bottomSheet({
  header,
  isOpen,
  setOpen,
}: {
  header: () => HTMLElement;
  isOpen: () => boolean;
  setOpen: (open: boolean) => void;
}): Attachment<HTMLElement> {
  return (sheet) => {
    let gesture: Gesture | null = null;
    let offset: number | null = null;
    let dragged = false;

    function setOffset(value: number | null) {
      offset = value;
      sheet.style.transform = value === null ? "" : `translateY(${value}px)`;
      sheet.style.transition = value === null ? "" : "none";
    }

    function end(event: PointerEvent) {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      if (offset !== null && event.type === "pointerup") {
        setOpen(Math.abs(gesture.velocity) > FLICK_VELOCITY ? gesture.velocity < 0 : offset < gesture.closed / 2);
      }
      gesture = null;
      setOffset(null);
    }

    sheet.addEventListener("pointerdown", (event) => {
      if (!MOBILE.matches || !event.isPrimary) return;
      const closed = sheet.offsetHeight - header().offsetHeight;
      gesture = {
        pointerId: event.pointerId,
        startY: event.clientY,
        base: isOpen() ? 0 : closed,
        closed,
        y: event.clientY,
        time: event.timeStamp,
        velocity: 0,
      };
      dragged = false;
    });
    sheet.addEventListener("pointermove", (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      const distance = event.clientY - gesture.startY;
      if (!dragged) {
        if (Math.abs(distance) < DRAG_THRESHOLD) return;
        dragged = true;
        sheet.setPointerCapture(event.pointerId);
      }
      gesture.velocity = (event.clientY - gesture.y) / Math.max(1, event.timeStamp - gesture.time);
      gesture.y = event.clientY;
      gesture.time = event.timeStamp;
      setOffset(Math.min(gesture.closed, Math.max(0, gesture.base + distance)));
    });
    sheet.addEventListener("pointerup", end);
    sheet.addEventListener("pointercancel", end);
    sheet.addEventListener(
      "click",
      (event) => {
        if (!dragged) return;
        dragged = false;
        event.stopPropagation();
        event.preventDefault();
      },
      true,
    );
  };
}
