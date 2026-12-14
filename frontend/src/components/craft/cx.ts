/** Join truthy class names. The craft layer has no Tailwind utilities to merge. */
export function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(" ");
}
