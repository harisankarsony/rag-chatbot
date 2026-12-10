"use client";

import { Button } from "@/components/ui/button";
import { getUiStrings, type UiStrings } from "@/lib/i18n";
import { AlertTriangle } from "lucide-react";
import { useEffect, useRef } from "react";

interface ResetChatDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  ui?: UiStrings;
}

function isOutsideDialogBounds(
  clientX: number,
  clientY: number,
  dialog: HTMLDialogElement,
): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

/**
 * Confirmation modal shown before clearing an active conversation and returning home.
 * Handles both native `<dialog closedby="any">` and pointer-bounds fallback backdrop dismiss.
 */
export default function ResetChatDialog({
  open,
  onCancel,
  onConfirm,
  ui = getUiStrings("en"),
}: ResetChatDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
      dialog.returnValue = "";
    }
  }, [open]);

  function handlePointerDown(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = isOutsideDialogBounds(
      e.clientX,
      e.clientY,
      dialog,
    );
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || !pressedOutsideRef.current) {
      pressedOutsideRef.current = false;
      return;
    }
    const releasedOutside = isOutsideDialogBounds(e.clientX, e.clientY, dialog);
    pressedOutsideRef.current = false;
    if (releasedOutside) {
      dialog.close();
    }
  }

  function handleClose() {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="confirm-reset-title"
      aria-describedby="confirm-reset-description"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onClose={handleClose}
      className="confirm-reset-dialog w-[calc(100%-2rem)] max-w-md p-0 rounded-2xl border border-border bg-card text-card-foreground shadow-xl"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 border border-destructive/25 text-destructive"
          >
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1">
            <h1
              id="confirm-reset-title"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              {ui.resetTitle}
            </h1>
            <p
              id="confirm-reset-description"
              className="mt-1.5 text-[0.95rem] sm:text-base leading-relaxed text-muted-foreground"
            >
              {ui.resetDescription}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="lg"
            autoFocus
            onClick={onCancel}
            className="h-10 px-4 text-[0.92rem] border border-zinc-300 bg-zinc-100/90 text-foreground hover:bg-zinc-200 hover:border-zinc-400 hover:text-foreground dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100 dark:hover:bg-zinc-700 dark:hover:border-zinc-500 dark:hover:text-white transition-all shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            {ui.resetCancel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="lg"
            onClick={onConfirm}
            className="h-10 px-4 text-[0.92rem] border border-red-800/40 bg-red-700 text-white hover:bg-red-800 hover:border-red-900/60 hover:text-white hover:shadow-md hover:shadow-red-950/20 dark:border-red-700/60 dark:bg-red-800 dark:text-white dark:hover:bg-red-600 dark:hover:border-red-500 dark:hover:text-white dark:hover:shadow-md dark:hover:shadow-red-950/50 transition-all shadow-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
          >
            {ui.resetConfirm}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
