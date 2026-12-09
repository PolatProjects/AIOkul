import { redirect } from "next/navigation";
import { asUser } from "./db";
import { headerInfo } from "./context";
import { requireUser } from "./session";
import { GATE_TEXT, aiGate } from "./ai";

/** AI sayfaları için ortak giriş: başlık bilgisi ve (varsa) neden kullanılamadığı. */
export async function aiPage() {
  const uid = await requireUser();
  const { head, gate } = await asUser(uid, async (tx) => ({
    head: await headerInfo(tx, uid),
    gate: (await aiGate(tx, uid)).gate,
  }));
  if (!head.student) redirect("/panel");
  return { head, blocked: gate === "ok" ? null : GATE_TEXT[gate as Exclude<typeof gate, "ok">] };
}
