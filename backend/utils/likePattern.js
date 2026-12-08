// Builds a "contains" pattern for SQL LIKE / ILIKE from what the user typed.
// In LIKE, % means "anything" and _ means "any one character", so a search for
// "50%" or "a_b" would match far more than intended. We escape them (and the
// escape character \ itself) so they are matched literally.
// Postgres uses \ as the default LIKE escape character.
export function containsPattern(text) {
  const escaped = String(text).replace(/[\\%_]/g, (ch) => `\\${ch}`);
  return `%${escaped}%`;
}
