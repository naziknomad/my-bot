/** KV в памяти для тестов: умеет только get и put, больше боту не нужно. */
export function fakeKv(initial: Record<string, string> = {}) {
	const store = new Map(Object.entries(initial));
	const kv = {
		get: async (key: string, type?: string) => {
			const value = store.get(key);
			if (value === undefined) return null;
			return type === "json" ? (JSON.parse(value) as unknown) : value;
		},
		put: async (key: string, value: string) => void store.set(key, value),
	} as unknown as KVNamespace;
	return { kv, store };
}
