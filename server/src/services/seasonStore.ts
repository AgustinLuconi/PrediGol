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
