import type { NextRequest } from "next/server";
import { normalizarCep } from "@/lib/cep";
import { ESTADOS, simplificar } from "@/lib/estados";
import { ipDoCliente, respostaLimite, verificarLimite } from "@/lib/rate-limit";
import { descreverClima } from "@/lib/weather-codes";

const TIMEOUT_MS = 8000;

// Até 30 consultas de clima por minuto por IP.
const LIMITE_REQUISICOES = 30;
const JANELA_MS = 60_000;

class ErroApi extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function buscarJson<T>(url: string, servico: string): Promise<T> {
  let resp: Response | undefined;
  // Até 3 tentativas em falha de rede (reset de conexão, timeout).
  for (let tentativa = 0; tentativa < 3 && !resp; tentativa++) {
    try {
      resp = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      console.error(`[clima] falha ao chamar ${servico} (tentativa ${tentativa + 1}):`, String(err));
    }
  }
  if (!resp) {
    throw new ErroApi(
      502,
      `Não foi possível falar com o serviço ${servico} agora. Tente novamente em instantes.`,
    );
  }
  if (!resp.ok) {
    throw new ErroApi(
      502,
      `O serviço ${servico} respondeu com erro (${resp.status}). Tente novamente em instantes.`,
    );
  }
  try {
    return (await resp.json()) as T;
  } catch {
    throw new ErroApi(502, `Resposta inválida do serviço ${servico}. Tente novamente.`);
  }
}

type ViaCep = { erro?: boolean | string; localidade?: string; uf?: string; bairro?: string };
type Geo = {
  results?: {
    name: string;
    latitude: number;
    longitude: number;
    country_code?: string;
    admin1?: string;
  }[];
};
type Forecast = {
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
    is_day: number;
  };
  current_units: {
    temperature_2m: string;
    apparent_temperature: string;
    relative_humidity_2m: string;
    wind_speed_10m: string;
  };
};

export async function GET(request: NextRequest) {
  const limite = verificarLimite(ipDoCliente(request), "clima", LIMITE_REQUISICOES, JANELA_MS);
  if (!limite.permitido) {
    return respostaLimite(limite.esperaSegundos);
  }

  try {
    const cep = normalizarCep(request.nextUrl.searchParams.get("cep") ?? "");
    if (!cep) {
      throw new ErroApi(400, "CEP inválido. Digite 8 números, com ou sem hífen (ex.: 01001-000).");
    }

    // 1) ViaCEP
    const via = await buscarJson<ViaCep>(`https://viacep.com.br/ws/${cep}/json/`, "ViaCEP");
    if (via.erro === true || via.erro === "true") {
      throw new ErroApi(404, "CEP não encontrado");
    }
    const cidade = via.localidade?.trim();
    const uf = via.uf?.trim().toUpperCase();
    if (!cidade || !uf || !ESTADOS[uf]) {
      throw new ErroApi(404, "O CEP foi encontrado, mas sem cidade/UF válidas. Tente outro CEP.");
    }

    // 2) Geocodificação (Open-Meteo)
    const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    geoUrl.searchParams.set("name", cidade);
    geoUrl.searchParams.set("count", "100");
    geoUrl.searchParams.set("language", "pt");
    geoUrl.searchParams.set("format", "json");
    geoUrl.searchParams.set("countryCode", "BR");
    const geo = await buscarJson<Geo>(geoUrl.toString(), "de geocodificação (Open-Meteo)");

    const estadoAlvo = simplificar(ESTADOS[uf]);
    const local = (geo.results ?? []).find(
      (r) =>
        (r.country_code ?? "BR").toUpperCase() === "BR" &&
        r.admin1 &&
        simplificar(r.admin1) === estadoAlvo,
    );
    if (!local) {
      throw new ErroApi(
        404,
        `Não encontramos as coordenadas de ${cidade}/${uf}. Tente o CEP de outra região da cidade.`,
      );
    }

    // 3) Clima atual (Open-Meteo)
    const fUrl = new URL("https://api.open-meteo.com/v1/forecast");
    fUrl.searchParams.set("latitude", String(local.latitude));
    fUrl.searchParams.set("longitude", String(local.longitude));
    fUrl.searchParams.set(
      "current",
      "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day",
    );
    fUrl.searchParams.set("timezone", "auto");
    const clima = await buscarJson<Forecast>(fUrl.toString(), "de clima (Open-Meteo)");
    if (!clima.current) {
      throw new ErroApi(502, "O serviço de clima não devolveu dados atuais. Tente novamente.");
    }

    const c = clima.current;
    const u = clima.current_units;
    return Response.json(
      {
        cep: `${cep.slice(0, 5)}-${cep.slice(5)}`,
        cidade,
        uf,
        bairro: via.bairro || null,
        atualizadoEm: c.time,
        temperatura: c.temperature_2m,
        sensacao: c.apparent_temperature,
        umidade: c.relative_humidity_2m,
        vento: c.wind_speed_10m,
        unidades: {
          temperatura: u?.temperature_2m ?? "°C",
          sensacao: u?.apparent_temperature ?? "°C",
          umidade: u?.relative_humidity_2m ?? "%",
          vento: u?.wind_speed_10m ?? "km/h",
        },
        codigo: c.weather_code,
        dia: c.is_day === 1,
        descricao: descreverClima(c.weather_code),
      },
      {
        headers: {
          // O clima muda devagar: 5 min de cache na CDN, servindo a versão
          // anterior por até mais 10 enquanto uma nova é buscada.
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      },
    );
  } catch (e) {
    if (e instanceof ErroApi) {
      return Response.json({ erro: e.message }, { status: e.status });
    }
    return Response.json({ erro: "Erro inesperado. Tente novamente." }, { status: 500 });
  }
}
