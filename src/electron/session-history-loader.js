export function createSessionHistoryLoader({ render, setLoading }) {
  let revision = 0;
  let loading = false;
  return Object.freeze({
    begin() {
      const token = ++revision;
      loading = true;
      setLoading(true);
      render({ entries: [] });
      return token;
    },
    cancel() {
      revision += 1;
      if (loading) {
        loading = false;
        setLoading(false);
      }
    },
    isLoading: () => loading,
    async load(token, fetchHistory, isCurrent) {
      const current = () => token === revision && isCurrent();
      if (!current()) return 'superseded';
      try {
        const conversation = await fetchHistory();
        if (!current()) return 'superseded';
        render(conversation);
        return 'loaded';
      } catch {
        return current() ? 'failed' : 'superseded';
      } finally {
        if (current()) {
          loading = false;
          setLoading(false);
        }
      }
    },
  });
}
