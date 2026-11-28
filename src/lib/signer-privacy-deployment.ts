import { resolveStorageDriver } from "./services/storage/driver.ts";
import type { EnvSource } from "./utils/env.ts";
export function describeSignerPrivacyDeployment(
  env: EnvSource = process.env,
): string {
  const hosting =
    env.VERCEL === "1"
      ? "A hospedagem está configurada na Vercel."
      : "A hospedagem é administrada pelo operador da instalação.";
  let storage: string;
  try {
    storage =
      resolveStorageDriver(env) === "blob"
        ? "O armazenamento de documentos está configurado no Vercel Blob."
        : "O armazenamento de documentos está configurado no sistema de arquivos local.";
  } catch {
    storage = "A configuração de armazenamento não pôde ser identificada.";
  }
  return `${hosting} ${storage} Consulte o operador para confirmar os fornecedores efetivamente utilizados e as condições de tratamento e transferência de dados.`;
}
