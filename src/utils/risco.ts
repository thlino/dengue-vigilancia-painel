export const LIMITE_RISCO_ALTO = 5;
export const LIMITE_RISCO_MEDIO = 3;

export type NivelRisco = 'BAIXA' | 'MÉDIA' | 'ALTA';

export function calcularNivelRiscoBairro(totalCasosAtivos: number): NivelRisco {
  if (totalCasosAtivos >= LIMITE_RISCO_ALTO) return 'ALTA';
  if (totalCasosAtivos >= LIMITE_RISCO_MEDIO) return 'MÉDIA';
  return 'BAIXA';
}
