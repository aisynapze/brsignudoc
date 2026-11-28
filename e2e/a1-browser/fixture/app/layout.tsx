import type { ReactNode } from "react";
import "../../../../src/app/globals.css";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <main className="mx-auto max-w-lg p-5">{children}</main>
      </body>
    </html>
  );
}
