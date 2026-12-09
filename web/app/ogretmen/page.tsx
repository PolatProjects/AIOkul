import { Header } from "@/components/Header";
import { aiPage } from "@/lib/ai-page";
import { Chat } from "./client";

export const dynamic = "force-dynamic";

export default async function Ogretmen() {
  const { head, blocked } = await aiPage();
  return (
    <>
      <Header title={head.name} sub={head.sub} active="/ogretmen" student />
      <main>
        <div className="wrap">
          <h2>AI öğretmen</h2>
          <p className="muted">
            Takıldığın soruyu yaz. Cevabı hemen vermez; önce nerede takıldığını anlar, sonra ipucuyla ilerletir. Denemelerini, konularını ve hata profilini bilir.
          </p>
          {blocked ? <p className="note">{blocked}</p> : <Chat />}
        </div>
      </main>
    </>
  );
}
