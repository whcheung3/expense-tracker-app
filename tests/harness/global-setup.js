/**
 * Runs once before any test environment is created.
 *
 * Every date helper in the app (parseLocalDate, isTxnInMonth, the month
 * selector) works in *local* time on purpose, so the suite has to pin a
 * timezone or the same test passes in Toronto and fails in CI's UTC.
 * America/Toronto is the app's real audience (see getTorontoGreeting).
 */
module.exports = async () => {
  process.env.TZ = 'America/Toronto';
};
