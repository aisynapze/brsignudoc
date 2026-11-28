import assert from "node:assert/strict";
import { test } from "node:test";
import { projectTemplatePreview } from "./template-preview.ts";

const pages=[{pageNumber:1,widthPt:612,heightPt:792},{pageNumber:2,widthPt:792,heightPt:612}];
const roles=[{id:"role-1",name:"Cliente"}];
const field={signerId:"role-1",type:"signature",page:2,x:0.1,y:0.2,width:0.3,height:0.1,required:true};
test("preview preserves mixed page geometry and excludes private fields",()=>{
  const preview=projectTemplatePreview(pages,roles,[{...field,id:"old-id",envelopeId:"old-envelope",value:"private-answer",imageKey:"private-key",label:"private label"}]);
  assert.ok(preview);
  assert.deepEqual(preview.pages,pages);
  assert.deepEqual(preview.fields,[{...field,id:"field-0"}]);
  assert.ok(!JSON.stringify(preview).includes("private"));
});
test("preview rejects malformed placements, unknown roles and out-of-range pages",()=>{
  for(const fields of [[{...field,page:3}],[{...field,signerId:"other-role"}],[{...field,width:2}],[{...field,type:"unknown"}]])assert.equal(projectTemplatePreview(pages,roles,fields),null);
  assert.equal(projectTemplatePreview([{...pages[0]!,widthPt:0}],roles,[]),null);
  assert.equal(projectTemplatePreview([pages[1]!],roles,[]),null);
});
