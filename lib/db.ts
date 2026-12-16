import { neon } from "@neondatabase/serverless";

/** Conexão com o Neon. Só é usada no servidor. */
export function banco() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada");
  return neon(url);
}
