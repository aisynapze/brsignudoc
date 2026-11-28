import { expect,test } from "@playwright/test";
import { signInAsFixtureAdmin } from "./support/fixture-admin";
import { writeSamplePdf } from "./support/sample-pdf";
import { extractLink,waitForEmail } from "./support/outbox";
import { PDFDocument } from "pdf-lib";

// Independent, actual happy path. Capture-only email, disposable PG, no PSC or WhatsApp.
test("MVP: upload PDF, assign signer, save field, send, sign and download evidence",async({page,browser,baseURL},testInfo)=>{
  test.setTimeout(420000);
  await signInAsFixtureAdmin(page,baseURL!);
  const title="MVP contrato "+Date.now();
  const email="mvp-signer@example.test";
  const pdf=await writeSamplePdf(testInfo.outputPath("mvp.pdf"));
  await page.goto("/envelopes/new");
  await page.getByLabel("Título do envelope").fill(title);
  const upload=page.getByLabel("Enviar PDF");
  await expect(upload).toBeEnabled();
  await upload.setInputFiles(pdf);
  const advance=page.getByRole("button",{name:"Avançar →"});
  await expect(advance).toBeEnabled();
  const created=page.waitForResponse(r=>new URL(r.url()).pathname==="/api/envelopes"&&r.request().method()==="POST",{timeout:45000});
  await advance.click();
  expect((await created).status(),"actual PDF upload response").toBe(201);
  await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);
  const id=new URL(page.url()).pathname.split("/")[2]!;
  await page.getByLabel("Nome do signatário 1").fill("MVP Signatário");
  await page.getByLabel("E-mail do signatário 1").fill(email);
  const signers=page.waitForResponse(r=>new URL(r.url()).pathname===`/api/envelopes/${id}/signers`&&r.request().method()==="PUT");
  // On a cold Next dev server the canvas layout may compile on this first
  // navigation. Observe the actual page response, not an intermediate URL.
  const preparation=page.waitForResponse(r=>new URL(r.url()).pathname===`/envelopes/${id}/prepare`&&r.request().isNavigationRequest(),{timeout:90000});
  await advance.click();
  expect((await signers).status(),"actual signer write").toBe(200);
  const prepared=await preparation;
  expect(prepared.status(),"actual preparation page response").toBe(200);
  await expect(page).toHaveURL(/\/prepare$/,{timeout:90000});
  await expect(page.locator("[data-pdf-render-state=ready]")).toBeVisible({timeout:60000});
  await page.getByRole("button",{name:"Assinatura",exact:true}).click();
  const target=page.getByLabel("Inserir Assinatura na página 1");
  const box=await target.boundingBox();expect(box).not.toBeNull();
  const saved=page.waitForResponse(r=>new URL(r.url()).pathname===`/api/envelopes/${id}/fields`&&r.request().method()==="PUT");
  await target.click({position:{x:box!.width*.3,y:box!.height*.6}});
  expect((await saved).status()).toBe(200);
  await expect(page.locator("[data-field-save-state]")).toHaveAttribute("data-field-save-state","saved");
  await advance.click();
  await expect(page).toHaveURL(/\/review$/);
  const method=page.getByLabel("Tipo de assinatura");
  if(await method.count())await method.selectOption("simple");
  await page.getByRole("button",{name:"Enviar envelope",exact:true}).click();
  const confirm=page.getByRole("dialog",{name:"Enviar este envelope?"});
  await confirm.getByRole("checkbox").check();
  const sent=page.waitForResponse(r=>new URL(r.url()).pathname===`/api/envelopes/${id}/send`&&r.request().method()==="POST");
  await confirm.getByRole("button",{name:"Enviar agora"}).click();
  expect((await sent).status(),"actual send response").toBe(200);
  await expect(page).toHaveURL(new RegExp("/envelopes/"+id+"$"));
  const mail=await waitForEmail({template:"signing_invitation",to:email});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  try{
    const signer=await context.newPage();
    await signer.goto(extractLink(mail.text,"/sign/"));
    const consent=signer.getByRole("dialog",{name:"Antes de assinar"});
    await consent.getByRole("checkbox").check();
    await consent.getByRole("button",{name:"Concordar e continuar"}).click();
    await expect(consent).toBeHidden();
    await expect(signer.locator("[data-pdf-render-state=ready]")).toBeVisible();
    await signer.getByRole("button",{name:"Assinatura",exact:true}).click();
    await signer.getByRole("dialog",{name:"Adicionar assinatura"}).getByRole("button",{name:"Aplicar assinatura"}).click();
    await signer.getByRole("button",{name:"Finalizar",exact:true}).click();
    await signer.getByRole("dialog",{name:"Finalizar assinatura?"}).getByRole("button",{name:"Finalizar assinatura",exact:true}).click();
    await expect(signer).toHaveURL(/\/done(?:\?|$)/,{timeout:45000});
    await expect(signer.getByRole("heading",{name:"Etapa concluída."})).toBeVisible();
  }finally{await context.close();}
  await page.reload();
  // Real owner-facing download controls, then validate the returned PDF bytes.
  for(const label of ["Baixar PDF assinado","Baixar certificado"]){
    const control=page.getByText(label,{exact:true}).first();
    await expect(control).toBeVisible();
    const download=page.waitForEvent("download",{timeout:45000});
    await control.click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/i);
  }
  for(const type of ["signed","certificate"]){
    const response=await page.request.get(`/api/envelopes/${id}/download?type=${type}`);
    expect(response.status(),type+" download").toBe(200);
    expect(response.headers()["content-type"]).toContain("application/pdf");
    const bytes=await response.body();
    expect(bytes.subarray(0,5).toString()).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
  }
  await page.goto("/dashboard?q="+encodeURIComponent(title));
  await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();
  await expect(page.getByLabel("Status: Concluído",{exact:true})).toBeVisible();
});
