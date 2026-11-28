"use client";
import { useState } from "react";
import { LocalA1Panel } from "@/components/signing/local-a1-panel";
const token = "a".repeat(43),
  base = "/api/signing/" + token + "/local-a1";
export default function Page() {
  const [done, setDone] = useState(false);
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">
        Teste isolado do certificado A1
      </h1>
      {done ? (
        <p role="status">Conclusão sintética confirmada</p>
      ) : (
        <LocalA1Panel
          endpoints={{
            startUrl: base + "/start",
            completeUrl: base + "/complete",
            cancelUrl: base + "/cancel",
            donePath: "/sign/" + token + "/done",
          }}
          envelopeId="fixture"
          submission={() => ({ fields: [], clientTimezoneOffsetMinutes: 0 })}
          onCompleted={() => setDone(true)}
          onReload={() => location.reload()}
        />
      )}
    </>
  );
}
