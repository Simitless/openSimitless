import { describe, expect, it } from "vitest";
import { pendingUntilAnswered } from "./sessionRead";

/** The auth client's state, as much of it as matters here. */
const reading = { isPending: true, data: null as { user: string } | null, isRefetching: false };
const signedOut = { isPending: false, data: null as { user: string } | null, isRefetching: false };
const signedIn = { isPending: false, data: { user: "ada" }, isRefetching: false };

describe("whether the session is pending", () => {
  it("is, on the first read: nothing is known and nothing should be drawn", () => {
    const [state, answered] = pendingUntilAnswered(reading, false);
    expect(state.isPending).toBe(true);
    expect(answered).toBe(false);
  });

  it("is not, once it has been answered, whichever way", () => {
    expect(pendingUntilAnswered(signedOut, false)).toEqual([signedOut, true]);
    expect(pendingUntilAnswered(signedIn, false)).toEqual([signedIn, true]);
  });

  it("is not again for a re-read, though the auth client says so", () => {
    // Signed out, and the tab has come back into view: the client marks the
    // session pending for the length of the request.
    const [state, answered] = pendingUntilAnswered(reading, true);
    expect(state.isPending).toBe(false);
    expect(answered).toBe(true);
  });

  it("leaves everything else about the state alone", () => {
    const rereading = { ...reading, isRefetching: true };
    const [state] = pendingUntilAnswered(rereading, true);
    expect(state).toEqual({ ...rereading, isPending: false });
    // And does not touch what it was given.
    expect(rereading.isPending).toBe(true);
  });

  it("hands back the very same state when there is nothing to correct", () => {
    // A new object every render would be a new render for whoever compares.
    expect(pendingUntilAnswered(signedIn, true)[0]).toBe(signedIn);
    expect(pendingUntilAnswered(signedOut, true)[0]).toBe(signedOut);
    expect(pendingUntilAnswered(reading, false)[0]).toBe(reading);
  });

  it("never goes back to unanswered", () => {
    let answered: boolean = false;
    const seen: boolean[] = [];
    // First read, answered signed out, three re-reads, signed in, signed out.
    for (const state of [
      reading,
      signedOut,
      reading,
      reading,
      signedOut,
      signedIn,
      signedOut,
      reading,
    ]) {
      // Typed out: the result feeds the next call, and the compiler will not
      // work out a type that refers to itself.
      const result: [{ isPending: boolean }, boolean] = pendingUntilAnswered(state, answered);
      answered = result[1];
      seen.push(result[0].isPending);
    }
    expect(seen).toEqual([true, false, false, false, false, false, false, false]);
    expect(answered).toBe(true);
  });
});
