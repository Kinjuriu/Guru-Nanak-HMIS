export function normalizePhone(input: string): string | null {
  const stripped = input.replace(/[\s\-()]/g, "");
  const local = /^(?:\+?254)(\d{9})$/.exec(stripped);
  const digits = local ? `0${local[1]}` : stripped;
  return /^0\d{9}$/.test(digits) ? digits : null;
}
