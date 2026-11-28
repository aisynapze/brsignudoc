/** What the sign-in page says for an ?error= the provider callback sent. */
export function describeSsoError(
  code: string,
  options?: { passwordSignIn?: "fallback" | "off" | "on" },
): string {
  switch (code) {
    case "signup_closed":
    case "signup_domain_not_allowed":
      return "Esse endereço não tem uma conta e a regra de cadastro não permite criá-la. Fale com um administrador.";
    case "access_denied":
      return "A entrada foi cancelada.";
    case "email_not_found":
      return "Seu provedor de identidade não informou um e-mail. Peça à equipe de TI para incluir o atributo de e-mail.";
    case "account_not_linked":
    case "unable_to_link_account":
    case "email_not_verified":
      return (options?.passwordSignIn ?? "on") === "on"
        ? "Já existe uma conta com esse endereço. Confirme o e-mail pelo link de verificação ou entre com sua senha para solicitar outro link. Depois tente o SSO novamente. Se já confirmou, fale com um administrador."
        : "Já existe uma conta com esse endereço. Confirme o e-mail pelo link de verificação e tente o SSO novamente. Se já confirmou, fale com um administrador.";
    case "account_already_linked_to_different_user":
      return "Este acesso já está vinculado a outra conta. Fale com um administrador.";
    default:
      return "Não foi possível concluir o acesso único (SSO). Tente novamente.";
  }
}
