/** Validate against the owning domain's supplied list, never a consumer-maintained enum. */
export function assertConfiguredOption(label: string, value: string, options: readonly string[]) {
  if (!options.includes(value)) throw new Error(`${label} is not enabled in school configuration.`);
}