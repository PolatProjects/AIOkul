import { redirect } from "next/navigation";
import { demoPeople } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { SUPABASE } from "@/lib/mode";
import { landingFor } from "@/lib/landing";
import { login } from "./actions";

export const dynamic = "force-dynamic";

export default async function Home() {
  const uid = await currentUserId();
  if (SUPABASE) redirect(uid ? await landingFor(uid) : "/giris");
  if (uid) redirect("/panel");
  const people = await demoPeople();
  return (
    <>
      <header className="top">
        <div className="wrap">
          <h1>AIOkul</h1>
          <p>Geçici test veritabanı · bir kişi seçerek giriş yapın</p>
        </div>
      </header>
      <main>
        <div className="wrap">
          <p className="note">
            Bu sürüm gerçek hesap yerine örnek kişilerle çalışır. Her kişi aynı veritabanını görür ama
            yetki kuralları neyi görebileceğini süzer. Ayşe olarak deneme ekleyip veli veya öğretmen
            olarak tekrar girerek deneyebilirsiniz.
          </p>
          <div className="people" style={{ marginTop: 18 }}>
            {people.map((p) => (
              <form key={p.id} action={login}>
                <input type="hidden" name="id" value={p.id} />
                <button className="person" type="submit">
                  <b>{p.full_name}</b>
                  <span className="muted">{p.note}</span>
                </button>
              </form>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
