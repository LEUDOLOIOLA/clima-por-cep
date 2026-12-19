import type { NextRequest } from "next/server";
import { normalizarCep } from "@/lib/cep";
import { banco } from "@/lib/db";
import { ESTADOS } from "@/lib/estados";
import { ipDoCliente, respostaLimite, verificarLimite } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const LIMITE = 50;

// Até 60 operações de favoritos por minuto por IP.
const LIMITE_REQUISICOES = 60;
const JANELA_MS = 60_000;

function erro(mensagem: string, status: number) {
  return Response.json({ erro: mensagem }, { status });
}

function falha(e: unknown) {
  console.error("[favoritos]", e instanceof Error ? e.name : "erro desconhecido");
  return erro("Não foi possível acessar os favoritos agora. Tente novamente.", 500);
}

function limiteExcedido(request: NextRequest): Response | null {
  const limite = verificarLimite(ipDoCliente(request), "favoritos", LIMITE_REQUISICOES, JANELA_MS);
  return limite.permitido ? null : respostaLimite(limite.esperaSegundos);
}

export async function GET(request: NextRequest) {
  const excesso = limiteExcedido(request);
  if (excesso) return excesso;
  try {
    const sql = banco();
    const favoritos = await sql`
      SELECT id, cep, cidade, uf FROM favoritos ORDER BY criado_em DESC, id DESC LIMIT ${LIMITE}`;
    return Response.json({ favoritos });
  } catch (e) {
    return falha(e);
  }
}

export async function POST(request: NextRequest) {
  const excesso = limiteExcedido(request);
  if (excesso) return excesso;

  const corpo = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const cep = typeof corpo?.cep === "string" ? normalizarCep(corpo.cep) : null;
  const cidade = typeof corpo?.cidade === "string" ? corpo.cidade.trim() : "";
  const uf = typeof corpo?.uf === "string" ? corpo.uf.trim().toUpperCase() : "";
  if (!cep) return erro("CEP inválido.", 400);
  if (!cidade || cidade.length > 100) return erro("Cidade inválida.", 400);
  if (!Object.hasOwn(ESTADOS, uf)) return erro("UF inválida.", 400);

  try {
    const sql = banco();
    const existente = await sql`SELECT id FROM favoritos WHERE cep = ${cep}`;
    if (existente.length > 0) return Response.json({ ok: true, jaExistia: true });

    const criado = await sql`
      INSERT INTO favoritos (cep, cidade, uf)
      SELECT ${cep}::text, ${cidade}::text, ${uf}::text
      WHERE (SELECT count(*) FROM favoritos) < ${LIMITE}
      ON CONFLICT (cep) DO NOTHING
      RETURNING id`;
    if (criado.length === 0) {
      return erro(`Não foi possível salvar. O limite é de ${LIMITE} favoritos.`, 409);
    }
    return Response.json({ ok: true }, { status: 201 });
  } catch (e) {
    return falha(e);
  }
}

export async function DELETE(request: NextRequest) {
  const excesso = limiteExcedido(request);
  if (excesso) return excesso;

  const cep = normalizarCep(request.nextUrl.searchParams.get("cep") ?? "");
  if (!cep) return erro("CEP inválido.", 400);
  try {
    const sql = banco();
    const removido = await sql`DELETE FROM favoritos WHERE cep = ${cep} RETURNING id`;
    if (removido.length === 0) return erro("Favorito não encontrado.", 404);
    return Response.json({ ok: true });
  } catch (e) {
    return falha(e);
  }
}
