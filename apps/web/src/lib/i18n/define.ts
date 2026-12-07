/** Both dictionaries of a namespace must have the same keys; this checks it at compile time. */
export function defineMessages<const T extends Record<string, string>>(th: T, en: { [K in keyof T]: string }) {
  return { th, en: en as { [K in keyof T]: string } };
}
