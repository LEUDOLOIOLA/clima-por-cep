/** Remove hífen/espaços e valida: exatamente 8 dígitos. Retorna os 8 dígitos ou null. */
export function normalizarCep(entrada: string): string | null {
  const limpo = entrada.trim();
  if (!/^\d{5}-?\d{3}$/.test(limpo)) return null;
  return limpo.replace("-", "");
}
