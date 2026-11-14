import { toInternalPath } from "../addresses";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";

/**
 * B32 — the in-app way to say something to the people who run this.
 *
 * Deliberately a small link in the header rather than a floating bubble: the
 * app is somebody's working surface, and a permanent overlay parked on top of
 * it is a tax paid by everyone who never has anything to report.
 *
 * It sends the current path along with the message, because "this page is
 * wrong" is only actionable if you know which one they were on.
 */
export default function FeedbackWidget() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  const send = useMutation({
    mutationFn: () =>
      api.sendFeedback({
        message,
        kind: "general",
        // In ids, not as the address bar spells it (addresses.ts): this goes
        // to whoever runs the deployment, who looks a screen up by id — and a
        // customer's workspace name is not something to copy into a report
        // they did not write it into.
        context: `${toInternalPath(window.location.pathname)}${window.location.search}`,
      }),
    onSuccess: () => {
      setMessage("");
      setSent(true);
    },
  });

  const close = () => {
    setOpen(false);
    setSent(false);
    send.reset();
  };

  return (
    <span className="relative">
      <button
        type="button"
        className="text-gray-500 hover:underline"
        data-testid="feedback-open"
        onClick={() => setOpen((previous) => !previous)}
      >
        Feedback
      </button>
      {open && (
        <div className="absolute right-0 top-8 z-20 w-80 rounded-lg border bg-white p-3 shadow-lg dark:bg-gray-900">
          {sent ? (
            <div className="text-sm">
              <p className="mb-2 font-medium">Thank you — that reached us.</p>
              <button
                type="button"
                className="text-blue-600 hover:underline"
                data-testid="feedback-close"
                onClick={close}
              >
                Close
              </button>
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (message.trim()) send.mutate();
              }}
            >
              <label className="mb-1 block font-medium text-sm" htmlFor="feedback-message">
                Tell us anything
              </label>
              <textarea
                id="feedback-message"
                className="mb-2 w-full rounded border px-2 py-1 text-sm"
                rows={4}
                placeholder="What is working, what is not, what is missing…"
                value={message}
                data-testid="feedback-message"
                onChange={(event) => setMessage(event.target.value)}
              />
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  className="text-gray-500 text-sm hover:underline"
                  onClick={close}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
                  disabled={send.isPending || message.trim() === ""}
                  data-testid="feedback-send"
                >
                  Send
                </button>
              </div>
              {send.isError && (
                <p className="mt-2 text-red-600 text-xs" data-testid="feedback-error">
                  {send.error.message}
                </p>
              )}
            </form>
          )}
        </div>
      )}
    </span>
  );
}
