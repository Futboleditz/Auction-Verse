type Page<T> = { data: T[] | null; error: { message: string } | null };

// PostgREST caps rows per response. Callers must provide a stable, unique order.
export async function allFootballRows<T>(query: (from: number, to: number) => PromiseLike<Page<T>>): Promise<{ data: T[] }> {
  const rows: T[] = [];
  const size = 500;
  for (let from = 0; ; from += size) {
    const { data, error } = await query(from, from + size - 1);
    if (error) throw new Error(error.message);
    const page = data || [];
    rows.push(...page);
    if (page.length < size) return { data: rows };
  }
}

// Keep UUID filters below URL limits while also paginating each batch.
export async function footballRowsByIds<T>(ids: string[], query: (ids: string[], from: number, to: number) => PromiseLike<Page<T>>): Promise<{ data: T[] }> {
  const data: T[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    data.push(...(await allFootballRows((from, to) => query(batch, from, to))).data);
  }
  return { data };
}
