// Códigos WMO usados pelo Open-Meteo (weather_code).
const DESCRICOES: Record<number, string> = {
  0: "Céu limpo",
  1: "Predominantemente limpo",
  2: "Parcialmente nublado",
  3: "Nublado",
  45: "Nevoeiro",
  48: "Nevoeiro com geada",
  51: "Garoa fraca",
  53: "Garoa moderada",
  55: "Garoa intensa",
  56: "Garoa congelante fraca",
  57: "Garoa congelante intensa",
  61: "Chuva fraca",
  63: "Chuva moderada",
  65: "Chuva forte",
  66: "Chuva congelante fraca",
  67: "Chuva congelante forte",
  71: "Neve fraca",
  73: "Neve moderada",
  75: "Neve forte",
  77: "Grãos de neve",
  80: "Pancadas de chuva fracas",
  81: "Pancadas de chuva moderadas",
  82: "Pancadas de chuva violentas",
  85: "Pancadas de neve fracas",
  86: "Pancadas de neve fortes",
  95: "Trovoada",
  96: "Trovoada com granizo fraco",
  97: "Trovoada forte",
  99: "Trovoada com granizo forte",
};

export function descreverClima(codigo: number): string {
  return DESCRICOES[codigo] ?? `Condição desconhecida (código ${codigo})`;
}

export type TipoDeTempo =
  | "limpo" | "parcial" | "nublado" | "nevoeiro" | "garoa" | "chuva"
  | "pancadas" | "congelante" | "neve" | "trovoada" | "granizo" | "desconhecido";

/** Agrupa os códigos WMO nos tipos que têm ícone próprio. */
export function tipoDeTempo(codigo: number): TipoDeTempo {
  switch (codigo) {
    case 0: case 1: return "limpo";
    case 2: return "parcial";
    case 3: return "nublado";
    case 45: case 48: return "nevoeiro";
    case 51: case 53: case 55: return "garoa";
    case 61: case 63: case 65: return "chuva";
    case 56: case 57: case 66: case 67: return "congelante";
    case 71: case 73: case 75: case 77: case 85: case 86: return "neve";
    case 80: case 81: case 82: return "pancadas";
    case 95: case 97: return "trovoada";
    case 96: case 99: return "granizo";
    default: return "desconhecido";
  }
}
