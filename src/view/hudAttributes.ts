// Rewriting an unchanged attribute can invalidate styles on every snapshot.
// Compare against the live control, including after a panel or language change.
export function setHudAttribute(el: Element, name: string, value: string) {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value)
}
