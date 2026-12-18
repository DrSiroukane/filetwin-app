/**
 * Keeps a path, a file name or a drive letter left to right inside a sentence, whatever the
 * language (BR-UI-06). The marks are Unicode's left-to-right isolate and its end.
 */
export const ltr = (text: string) => `\u2066${text}\u2069`;
