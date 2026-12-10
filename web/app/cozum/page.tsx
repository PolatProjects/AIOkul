import { Header } from "@/components/Header";
import { aiPage } from "@/lib/ai-page";
import { subjectsFor } from "@/lib/curriculum";
import { Analyzer } from "./client";

export const dynamic = "force-dynamic";

export default async function Cozum() {
  const { head, blocked, settings } = await aiPage();
  const own = subjectsFor(settings.grade, settings.track);
  return (
    <>
      <Header head={head} active="/cozum" />
      <main>
        <div className="wrap">
          <h2>Çözümümü göster</h2>
          <p className="muted">
            Bir soruyu kâğıtta çöz, soruyla birlikte çözümünün fotoğrafını çek. AI öğretmen adımlarını inceler, hatanın türünü bulur ve bir dahaki sefere nasıl kaçınacağını söyler. Fotoğraf saklanmaz; yalnızca adımlar ve hata türleri hata profiline eklenir.
          </p>
          {blocked ? (
            <p className="note">{blocked}</p>
          ) : (
            <Analyzer subjects={own.map((s) => ({ id: s.id, label: `${s.exam} ${s.name}` }))} />
          )}
        </div>
      </main>
    </>
  );
}
