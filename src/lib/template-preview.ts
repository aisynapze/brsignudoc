import { fieldPlacementListSchema } from "./schemas/field.ts";
import type { TemplateRole } from "./schemas/template.ts";
import type { FieldPlacement } from "./schemas/field.ts";

export type TemplatePreviewPage = {pageNumber:number;widthPt:number;heightPt:number};
export type TemplatePreviewField = Pick<FieldPlacement,"type"|"page"|"x"|"y"|"width"|"height"|"required"|"signerId"> & {id:string};
export type TemplatePreview = {pages:TemplatePreviewPage[];fields:TemplatePreviewField[]};

/** Original-document geometry only. Never project stored answers or keys. */
export function projectTemplatePreview(pages:readonly TemplatePreviewPage[],roles:readonly TemplateRole[],rawFields:unknown):TemplatePreview|null {
  if(!pages.length || pages.some((page,index)=>page.pageNumber!==index+1 ||
    !Number.isFinite(page.widthPt)||!Number.isFinite(page.heightPt)||page.widthPt<=0||page.heightPt<=0))return null;
  const parsed=fieldPlacementListSchema.safeParse(rawFields);
  if(!parsed.success)return null;
  const roleIds=new Set(roles.map(role=>role.id));
  if(parsed.data.some(field=>!roleIds.has(field.signerId)||field.page>pages.length))return null;
  return {
    pages:pages.map(({pageNumber,widthPt,heightPt})=>({pageNumber,widthPt,heightPt})),
    fields:parsed.data.map(({type,page,x,y,width,height,required,signerId},index)=>({id:"field-"+index,type,page,x,y,width,height,required,signerId})),
  };
}
