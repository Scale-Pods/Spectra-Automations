/** Supabase returns at most 1,000 rows per request. */
const PAGE = 1000;

/**
 * Every row of a query, read in pages. `build` must return a fresh query each call.
 * `key` (a unique column) is added as the last ordering key so rows cannot repeat or be skipped between pages.
 */
export async function fetchAllRows<T = any>(build: () => any, key = 'id'): Promise<{ data: T[] | null; error: any }> {
    const rows: T[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await build().order(key).range(from, from + PAGE - 1);
        if (error) return { data: null, error };
        rows.push(...(data || []));
        if (!data || data.length < PAGE) return { data: rows, error: null };
    }
}
