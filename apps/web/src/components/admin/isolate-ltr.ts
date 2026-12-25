/** A path or code inside a right-to-left sentence: always left to right, even when it starts with a slash. */
export const isolateLtr = (value: string) => `\u2066${value}\u2069`;
