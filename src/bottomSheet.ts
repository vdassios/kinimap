import type { Attachment } from "svelte/attachments";

export const MOBILE = matchMedia("(max-width: 639px)");
const DRAG_THRESHOLD = 6;
const FLICK_VELOCITY = 0.4;
const SLIDE_OUT_MS = 200;
const MIN_SLOPE = 1.5;
const MAX_SLOPE = 3;
const SCROLLS = /auto|scroll/;

type Gesture = { pointerId: number; startY: number; base: number; closed: number; y: number; time: number; velocity: number };

/** Makes the element a scroll area only while its content overflows it, so a drag on content that fits moves its bottom sheet. */
export const scrollWhenFull: Attachment<HTMLElement> = (element) => {
  const resizes = new ResizeObserver(() => {
    element.style.overflowY = element.scrollHeight > element.clientHeight ? "auto" : "";
  });
  const watch = () => {
    resizes.disconnect();
    for (const child of [element, ...element.children]) resizes.observe(child);
  };
  const mutations = new MutationObserver(watch);
  mutations.observe(element, { childList: true });
  watch();
  return () => {
    resizes.disconnect();
    mutations.disconnect();
  };
};

function inScrollArea(target: EventTarget | null, sheet: HTMLElement) {
  for (let element = target as Element | null; element && element !== sheet; element = element.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(element);
    if (SCROLLS.test(overflowX) || SCROLLS.test(overflowY)) return true;
  }
  return false;
}

/** Slides the sheet off the bottom of the screen and fades its backdrop, starting at `velocity` px/ms and easing out. */
export function slideOut(sheet: HTMLElement, velocity = 0) {
  const from = new DOMMatrix(getComputedStyle(sheet).transform).m42;
  const distance = Math.max(1, sheet.offsetHeight - from);
  const duration = Math.min(SLIDE_OUT_MS, (MAX_SLOPE * distance) / Math.max(0, velocity));
  const slope = Math.max(MIN_SLOPE, (velocity * duration) / distance);
  const timing = { duration, easing: `cubic-bezier(${1 / 3}, ${slope / 3}, ${2 / 3}, 1)`, fill: "forwards" } as const;
  sheet.animate({ opacity: [getComputedStyle(sheet, "::backdrop").opacity, "0"] }, { ...timing, pseudoElement: "::backdrop" });
  return sheet.animate({ transform: [`translateY(${from}px)`, "translateY(100%)"] }, timing);
}

/**
 * On phones, lets you drag the sheet between open and closed, where only `peek` pixels show. A flick or the halfway point decides where it snaps. Drags that start in a scroll area scroll it instead.
 * While you drag, `--sheet-open` on the sheet runs from 1 when open to 0 when closed. */
export function bottomSheet({
  peek,
  isOpen,
  setOpen,
}: {
  peek: () => number;
  isOpen: () => boolean;
  setOpen: (open: boolean, velocity: number) => void;
}): Attachment<HTMLElement> {
  return (sheet) => {
    let gesture: Gesture | null = null;
    let offset: number | null = null;
    let dragged = false;

    function setOffset(value: number | null) {
      offset = value;
      sheet.style.transform = value === null ? "" : `translateY(${value}px)`;
      sheet.style.transition = value === null ? "" : "none";
      sheet.style.setProperty("--sheet-open", gesture && value !== null ? String(1 - value / gesture.closed) : "");
    }

    function end(event: PointerEvent) {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      if (offset !== null && event.type === "pointerup") {
        setOpen(Math.abs(gesture.velocity) > FLICK_VELOCITY ? gesture.velocity < 0 : offset < gesture.closed / 2, gesture.velocity);
      }
      gesture = null;
      setOffset(null);
    }

    sheet.addEventListener("pointerdown", (event) => {
      if (!MOBILE.matches || !event.isPrimary) return;
      if (event.clientY < sheet.getBoundingClientRect().top || inScrollArea(event.target, sheet)) return;
      const closed = sheet.offsetHeight - peek();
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
