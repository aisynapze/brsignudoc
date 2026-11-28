/** UI-only translations of known internal API messages. Do not change the
 * API's error contract or display arbitrary provider/exception text.
 * Unknown messages use a fixed Portuguese fallback. */
const known: Readonly<Record<string,string>> = {
  "You are the only administrator. Make someone else an administrator first, then close your account.":"Você é a única pessoa administradora. Conceda a função de administrador a outra pessoa antes de encerrar sua conta.",
  "Unauthorized.":"Sua sessão expirou. Entre novamente.",
  "Unable to update your profile.":"Não foi possível atualizar seu perfil.",
  "Enter your full name.":"Informe seu nome completo.",
  "Enter a valid email address.":"Informe um e-mail válido.",
  "Informe seu nome completo":"Informe seu nome completo",
  "Informe um e-mail válido":"Informe um e-mail válido",
  "Informe um e-mail válido.":"Informe um e-mail válido.",
  "Something went wrong. Try again.":"Algo deu errado. Tente novamente.",
  "Send the request as a JSON object.":"Envie os dados no formato esperado.",
  "Check what you entered.":"Confira os dados informados.",
  "Give the team a name.":"Informe o nome da equipe.",
  "Keep the team's name to 80 characters.":"O nome da equipe deve ter até 80 caracteres.",
  "Only an administrator can change teams.":"Somente administradores podem alterar equipes.",
  "Only an administrator can do this.":"Somente administradores podem realizar esta ação.",
  "That team no longer exists.":"Essa equipe não existe mais.",
  "There is already a team with that name.":"Já existe uma equipe com esse nome.",
  "Nobody has an account with that email address. They need one before they can join a team.":"Nenhuma conta encontrada para este e-mail. A pessoa precisa ter uma conta antes de entrar na equipe.",
  "That person is not on this team.":"Essa pessoa não pertence à equipe.",
  "The teams could not be loaded.":"Não foi possível carregar as equipes.",
  "That change could not be saved.":"Não foi possível salvar a alteração.",
  "Too many requests. Try again shortly.":"Muitas solicitações. Tente novamente em instantes.",
  "API keys are for self-hosted installs.":"As chaves de API estão disponíveis em instalações próprias.",
  "That key no longer exists.":"Essa chave não existe mais.",
  "The key could not be created.":"Não foi possível criar a chave.",
  "That endpoint does not exist.":"Esse endpoint não existe mais.",
  "Invalid email address":"Informe um e-mail válido.",
};
export function settingsErrorMessage(value:unknown):string {
  if(typeof value==="string"){
    if(Object.hasOwn(known,value))return known[value]!;
    const limit=/^You can have up to ([1-9][0-9]{0,2}) keys\. Revoke one you no longer use first\.$/.exec(value);
    if(limit)return `Você pode ter até ${limit[1]} chaves. Revogue uma chave que não utiliza antes de criar outra.`;
  }
  return "Algo deu errado. Tente novamente.";
}
