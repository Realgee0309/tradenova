/* Future backend adapter.
 * This version has no server. A later Firebase (or other) backend can
 * replace these functions without changing the trading screens.
 */
export const backend = {
  enabled: false,
  async saveWorkspace() {
    return null;
  },
  async loadWorkspace() {
    return null;
  },
};
