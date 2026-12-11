import type { Attachment } from "svelte/attachments";

/** Shows a dialog as a modal that stays open until its owner removes it. Escape and clicks on the backdrop call `dismiss`. */
export function modal(dismiss: () => void): Attachment<HTMLDialogElement> {
  return (dialog) => {
    let pressedBackdrop = false;
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dismiss();
    });
    dialog.addEventListener("pointerdown", (event) => (pressedBackdrop = event.target === dialog));
    dialog.addEventListener("click", (event) => {
      if (pressedBackdrop && event.target === dialog) dismiss();
    });
    dialog.addEventListener("close", () => dialog.isConnected && dialog.showModal());
    dialog.showModal();
  };
}
