/**
 * A question or note typed elsewhere in the app (the command palette, a button)
 * travels to its page in the address, which any outside link can also fill in.
 * Only text handed over here is sent on arrival; anything else waits in the box
 * for the person to send it. Kept in memory: a link from outside loads the page
 * afresh and finds nothing.
 */
type Target = "ask" | "capture";
let handed: { target: Target; text: string } | null = null;

/** Call right before opening the page with this text. */
export function handOff(target: Target, text: string) {
  handed = { target, text: text.trim() };
}

/** Whether this text was just handed over inside the app. Answers yes once. */
export function takeHandOff(target: Target, text: string): boolean {
  const given = handed;
  handed = null;
  // The pages shorten very long text.
  return Boolean(text) && given?.target === target && (given.text === text || (text.length >= 2000 && given.text.startsWith(text)));
}
