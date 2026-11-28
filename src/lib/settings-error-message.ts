/** UI-only translations of known internal API messages. Do not change the
 * API's error contract or display arbitrary provider/exception text.
 * Unknown messages use a fixed Portuguese fallback. */
const known: Readonly<Record<string, string>> = {
  "That account no longer exists.": "Essa conta não existe mais.",
  "This person has not confirmed their email address yet. They can be made an administrator once they have.":
    "A pessoa precisa confirmar o e-mail antes de se tornar administradora.",
  "This account is being closed, so it cannot become an administrator.":
    "Esta conta está em processo de encerramento e não pode se tornar administradora.",
  "There has to be at least one administrator. Make someone else an administrator first.":
    "É necessário manter pelo menos um administrador. Conceda essa função a outra pessoa primeiro.",
  "Say how you checked this person's identity, for example the document you saw.":
    "Informe como verificou a identidade da pessoa, por exemplo, qual documento foi apresentado.",
  "This person has not confirmed their email address yet.":
    "Essa pessoa ainda não confirmou o e-mail.",
  "Turn off the retention period under Organization first. Part 11 records are kept for as long as the rules that apply to them require.":
    "Desative primeiro o prazo de retenção em Organização. Os registros Part 11 devem ser mantidos pelo prazo exigido pelas regras aplicáveis.",
  "Set up two-step sign-in for your own account first, under Settings, Two-step sign-in.":
    "Configure primeiro a verificação em duas etapas da sua conta em Configurações.",
  "This person does not use two-step sign-in.":
    "Essa pessoa não utiliza a verificação em duas etapas.",
  "Enter the signer's email address.": "Informe o e-mail do signatário.",
  "Type the signer's email address again to confirm.":
    "Digite novamente o e-mail do signatário para confirmar.",
  "This image has too many pixels for a logo. Choose a smaller one.":
    "A imagem tem dimensões excessivas para um logotipo. Escolha uma menor.",
  "Choose an image to upload.": "Escolha uma imagem para enviar.",
  "The logo must be 512 KB or smaller.": "O logotipo deve ter até 512 KB.",
  "The logo must be a PNG, JPEG or WebP image.":
    "O logotipo deve ser uma imagem PNG, JPEG ou WebP.",
  "This image is damaged or incomplete. Choose another file.":
    "A imagem está danificada ou incompleta. Escolha outro arquivo.",
  "The test email could not be sent.":
    "Não foi possível enviar o e-mail de teste.",
  "Não foi possível salvar a configuração jurídica.":
    "Não foi possível salvar a configuração jurídica.",
  "Confira os dados e confirme a versão atual do aviso.":
    "Confira os dados e confirme a versão atual do aviso.",
  "You are the only administrator. Make someone else an administrator first, then close your account.":
    "Você é a única pessoa administradora. Conceda a função de administrador a outra pessoa antes de encerrar sua conta.",
  "Unauthorized.": "Sua sessão expirou. Entre novamente.",
  "Unable to update your profile.": "Não foi possível atualizar seu perfil.",
  "Enter your full name.": "Informe seu nome completo.",
  "Enter a valid email address.": "Informe um e-mail válido.",
  "Informe seu nome completo": "Informe seu nome completo",
  "Informe um e-mail válido": "Informe um e-mail válido",
  "Informe um e-mail válido.": "Informe um e-mail válido.",
  "Something went wrong. Try again.": "Algo deu errado. Tente novamente.",
  "Send the request as a JSON object.": "Envie os dados no formato esperado.",
  "Check what you entered.": "Confira os dados informados.",
  "Give the team a name.": "Informe o nome da equipe.",
  "Keep the team's name to 80 characters.":
    "O nome da equipe deve ter até 80 caracteres.",
  "Only an administrator can change teams.":
    "Somente administradores podem alterar equipes.",
  "Only an administrator can do this.":
    "Somente administradores podem realizar esta ação.",
  "That team no longer exists.": "Essa equipe não existe mais.",
  "There is already a team with that name.":
    "Já existe uma equipe com esse nome.",
  "Nobody has an account with that email address. They need one before they can join a team.":
    "Nenhuma conta encontrada para este e-mail. A pessoa precisa ter uma conta antes de entrar na equipe.",
  "That person is not on this team.": "Essa pessoa não pertence à equipe.",
  "The teams could not be loaded.": "Não foi possível carregar as equipes.",
  "That change could not be saved.": "Não foi possível salvar a alteração.",
  "Too many requests. Try again shortly.":
    "Muitas solicitações. Tente novamente em instantes.",
  "API keys are for self-hosted installs.":
    "As chaves de API estão disponíveis em instalações próprias.",
  "That key no longer exists.": "Essa chave não existe mais.",
  "The key could not be created.": "Não foi possível criar a chave.",
  "That endpoint does not exist.": "Esse endpoint não existe mais.",
  "Invalid email address": "Informe um e-mail válido.",
};
export function settingsErrorMessage(value: unknown): string {
  if (typeof value === "string") {
    if (Object.hasOwn(known, value)) return known[value]!;
    const limit =
      /^You can have up to ([1-9][0-9]{0,2}) keys\. Revoke one you no longer use first\.$/.exec(
        value,
      );
    if (limit)
      return `Você pode ter até ${limit[1]} chaves. Revogue uma chave que não utiliza antes de criar outra.`;
  }
  return "Algo deu errado. Tente novamente.";
}
