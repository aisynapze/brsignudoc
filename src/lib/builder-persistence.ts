import { replaceFieldsResponseSchema, type FieldPlacement, type ReplaceFieldsResponse } from "./schemas/field.ts";

type BuilderField=FieldPlacement & {id:string};
const round=(value:number)=>Math.round(value*1_000_000)/1_000_000;

/** Wire data is restricted to draft placement metadata. The server orders
 * fields by page and creation time, so snapshot equality is order-independent. */
export function buildFieldRequest(fields:readonly BuilderField[]){
  return {fields:fields.map(field=>({
    groupId:field.type==="radio"?field.groupId:undefined,
    height:round(field.height),id:field.id,label:field.label?.trim()||undefined,
    options:field.type==="dropdown"?(field.options??[]).map(option=>option.trim()):undefined,
    page:field.page,required:field.required,signerId:field.signerId,type:field.type,
    width:round(field.width),x:round(field.x),y:round(field.y),
  }))};
}
export function serializeFieldRequest(fields:readonly BuilderField[]):string{
  const request=buildFieldRequest(fields);
  return JSON.stringify({fields:request.fields.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)});
}

/** Never advance using a stale, malformed or unrelated save response. */
export function readFieldSaveReceipt(value:unknown,envelopeId:string,expectedRevision:number,expectedFields?:readonly BuilderField[]):ReplaceFieldsResponse|null{
  const parsed=replaceFieldsResponseSchema.safeParse(value);
  if(!parsed.success || parsed.data.envelopeId!==envelopeId ||
    parsed.data.fieldsRevision!==expectedRevision+1 ||
    parsed.data.redirectPath!==`/envelopes/${envelopeId}/review`)return null;
  if(expectedFields&&serializeFieldRequest(parsed.data.fields)!==serializeFieldRequest(expectedFields))return null;
  return parsed.data;
}

const knownErrors:Record<string,string>={
  "Each field must be unique.":"Cada campo deve ter uma identificação exclusiva.",
  "Each field must be placed on an existing page in this document.":"Posicione os campos em páginas existentes.",
  "Each field must be assigned to an existing signer on this envelope.":"Atribua cada campo a um signatário deste documento.",
  "Field width extends beyond the page bounds":"A largura do campo ultrapassa a página.",
  "Field height extends beyond the page bounds":"A altura do campo ultrapassa a página.",
};
export function builderSaveError(status:number,payload:unknown):string{
  if(status===409)return "Os campos podem ter sido alterados em outro local. Recarregue antes de continuar.";
  if(status===401||status===403)return "Não foi possível autorizar o salvamento. Confira sua sessão.";
  if(status===404)return "Documento não encontrado.";
  const error=typeof payload==="object"&&payload!==null&&"error" in payload?payload.error:null;
  return typeof error==="string"&&Object.hasOwn(knownErrors,error)?knownErrors[error]!:
    "Não foi possível confirmar o salvamento. Tente novamente.";
}
