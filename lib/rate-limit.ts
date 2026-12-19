// Limite de requisições por IP, em memória e por instância da função.
// Em ambiente serverless cada instância tem o próprio contador, então o
// limite efetivo pode ser maior que o configurado; ainda assim, rajadas de
// um mesmo cliente na mesma instância são bloqueadas.

type Entrada = { inicio: number; contagem: number };

const janelas = new Map<string, Entrada>();
let ultimaLimpeza = 0;

export type ResultadoLimite = { permitido: boolean; esperaSegundos: number };

export function verificarLimite(
  ip: string,
  rota: string,
  maximo: number,
  janelaMs: number,
): ResultadoLimite {
  const agora = Date.now();

  // Descarta janelas expiradas para o mapa não crescer sem parar.
  if (agora - ultimaLimpeza > janelaMs) {
    for (const [chave, entrada] of janelas) {
      if (agora - entrada.inicio >= janelaMs) janelas.delete(chave);
    }
    ultimaLimpeza = agora;
  }

  const chave = `${rota}:${ip}`;
  const entrada = janelas.get(chave);
  if (!entrada || agora - entrada.inicio >= janelaMs) {
    janelas.set(chave, { inicio: agora, contagem: 1 });
    return { permitido: true, esperaSegundos: 0 };
  }

  entrada.contagem += 1;
  if (entrada.contagem > maximo) {
    const esperaSegundos = Math.max(1, Math.ceil((entrada.inicio + janelaMs - agora) / 1000));
    return { permitido: false, esperaSegundos };
  }
  return { permitido: true, esperaSegundos: 0 };
}

export function ipDoCliente(request: { headers: Headers }): string {
  const encaminhado = request.headers.get("x-forwarded-for");
  return encaminhado?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "desconhecido";
}

export function respostaLimite(esperaSegundos: number): Response {
  return Response.json(
    { erro: `Muitas requisições. Aguarde ${esperaSegundos} s e tente novamente.` },
    { status: 429, headers: { "Retry-After": String(esperaSegundos) } },
  );
}
