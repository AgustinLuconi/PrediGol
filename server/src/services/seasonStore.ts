import { getDatabase, isDatabaseConfigured } from "../groups/database";

/**
 * Las temporadas terminadas no cambian. Si hay base de datos se guardan ahí:
 * el servidor gratuito se apaga seguido y volver a pedirlas gastaría el límite
 * de pedidos por minuto. Sin base, o si falla, se piden de nuevo.
 */
export async function storedSeason<T>(key: string, load: () => Promise<T[]>): Promise<T[]> {
  if (!isDatabaseConfigured()) return load();
  try {
    const db = await getDatabase();
    const { rows } = await db.query<{ matches: T[] }>("SELECT matches FROM past_seasons WHERE key = $1", [key]);
    if (rows[0]) return rows[0].matches;
  } catch (err) {
    console.warn(`[temporadas] no se pudo leer ${key}: ${(err as Error).message}`);
    return load();
  }
  const matches = await load();
  if (matches.length > 0) {
    try {
      const db = await getDatabase();
      await db.query("INSERT INTO past_seasons (key, matches) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO NOTHING", [
        key,
        JSON.stringify(matches),
      ]);
    } catch (err) {
      console.warn(`[temporadas] no se pudo guardar ${key}: ${(err as Error).message}`);
    }
  }
  return matches;
}

/** Lo último que se supo de cada partido terminado, por id. */
export type KnownResults<T> = Record<string, T>;

/** Lee los resultados guardados, les suma los nuevos y devuelve todos. Sin base, o si falla, solo los nuevos. */
export async function rememberResults<T>(key: string, fresh: KnownResults<T>): Promise<KnownResults<T>> {
  if (!isDatabaseConfigured()) return fresh;
  try {
    const db = await getDatabase();
    const { rows } = await db.query<{ results: KnownResults<T> }>("SELECT results FROM known_results WHERE key = $1", [key]);
    const stored = rows[0]?.results ?? {};
    const isNew = Object.entries(fresh).some(([id, result]) => !sameResult(stored[id], result));
    if (isNew) {
      // "||" suma sobre lo que haya en ese momento: dos pedidos a la vez no se pisan.
      await db.query(
        `INSERT INTO known_results (key, results) VALUES ($1, $2::jsonb)
         ON CONFLICT (key) DO UPDATE SET results = known_results.results || excluded.results, saved_at = now()`,
        [key, JSON.stringify(fresh)]
      );
    }
    return { ...stored, ...fresh };
  } catch (err) {
    console.warn(`[resultados] ${key} sin guardar: ${(err as Error).message}`);
    return fresh;
  }
}

/** jsonb no conserva el orden de los campos: se comparan ordenados. */
const canonical = (value: unknown): unknown =>
  value && typeof value === "object"
    ? Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)])
    : value;
const sameResult = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
