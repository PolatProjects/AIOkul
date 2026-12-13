import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { KEY_SOURCE_LABEL, hasPlatformKey, type AiCtx } from "@/lib/ai";
import { usd } from "@/lib/money";
import { DeleteKey, KeyForm, PlatformForm } from "./client";

export const dynamic = "force-dynamic";

const FEATURE: Record<string, string> = { sohbet: "AI öğretmen sohbeti", foto: "Fotoğrafla çözüm", mini_test: "Mini test", soru_uret: "Soru önerme", kamera: "Canlı kamera", ders: "Tahtalı ders hazırlama ve değerlendirme", kopya: "Dijital öğretmen kopyası", moderasyon: "Kampüs mesaj denetimi" };

type Row = { user_id: string; name: string | null; n: number; cost: string; tokens: number };

export default async function YapayZeka() {
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const settings = (await tx.query<{ usd_try: string; commission_pct: string }>("select usd_try::text, commission_pct::text from public.platform_settings")).rows[0];
    const resolved = (
      await tx.query<{ source: AiCtx["source"]; limit_usd: string | null; used_usd: string }>("select source, limit_usd::text, used_usd::text from public.resolve_ai_key()")
    ).rows[0];
    const mine = (
      await tx.query<{ feature: string; n: number; cost: string }>(
        `select feature, count(*)::int as n, sum(cost_usd)::text as cost from public.ai_usage
         where user_id = $1 and created_at >= date_trunc('month', now()) group by feature order by 3 desc`,
        [uid],
      )
    ).rows;
    const ownKey = (await tx.query<{ id: string; last4: string }>("select id, last4 from public.ai_keys where owner_id = $1", [uid])).rows[0];
    const tenants = (
      await tx.query<{ id: string; name: string; kind: string }>(
        `select distinct t.id, t.name, t.kind from public.memberships m join public.tenants t on t.id = m.tenant_id
         where m.user_id = $1 and m.active and m.role in ('okul_yoneticisi', 'yayin_editoru') order by t.name`,
        [uid],
      )
    ).rows;
    const tenantKeys = (
      await tx.query<{ id: string; tenant_id: string; last4: string; per_user_monthly_usd: string | null }>(
        "select id, tenant_id, last4, per_user_monthly_usd::text from public.ai_keys where tenant_id is not null",
      )
    ).rows;
    // Yönettiğim anahtarlarla bu ay kim ne harcadı?
    const byUser = (
      await tx.query<Row & { key_id: string }>(
        `select u.key_id, u.user_id, p.full_name as name, count(*)::int as n, sum(u.cost_usd)::text as cost,
                sum(u.input_tokens + u.output_tokens + u.cache_read + u.cache_write)::int as tokens
         from public.ai_usage u join public.ai_keys k on k.id = u.key_id left join public.profiles p on p.id = u.user_id
         where u.created_at >= date_trunc('month', now()) group by u.key_id, u.user_id, p.full_name order by 5 desc`,
      )
    ).rows;
    return { head, settings, resolved, mine, ownKey, tenants, tenantKeys, byUser };
  });
  const rate = Number(d.settings.usd_try);
  const money = (v: number) => `${usd(v)} ≈ ${(v * rate).toLocaleString("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 2 })}`;
  const myTotal = d.mine.reduce((a, r) => a + Number(r.cost), 0);
  const source = d.resolved ? KEY_SOURCE_LABEL[d.resolved.source] : hasPlatformKey() ? KEY_SOURCE_LABEL.platform : null;

  const usageTable = (rows: Row[]) =>
    rows.length ? (
      <table>
        <thead><tr><th>Kişi</th><th className="n">İstek</th><th className="n">Token</th><th className="n">Tutar</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.user_id}><td>{r.name ?? "—"}</td><td className="n">{r.n}</td><td className="n">{r.tokens.toLocaleString("tr-TR")}</td><td className="n">{money(Number(r.cost))}</td></tr>
          ))}
        </tbody>
      </table>
    ) : (
      <p className="empty">Bu ay bu anahtarla harcama yok.</p>
    );

  return (
    <>
      <Header head={d.head} active="/yapay-zeka" />
      <main>
        <div className="wrap">
          <h2>AI anahtarı ve kullanım</h2>
          <p className="muted">
            AI özellikleri sizin (veya okulunuzun, velinizin) Claude API anahtarıyla çalışır; harcama doğrudan o anahtarın hesabına yazılır,
            platform AI için ücret almaz. Anahtar almak için console.anthropic.com adresinde hesap açıp kredi yükleyin ve “API Keys” bölümünden
            anahtar oluşturun. Anahtar sunucuda şifrelenerek saklanır; ekranda yalnızca son 4 hanesi görünür. Tutarlar liste fiyatından
            hesaplanan tahmindir (1 $ = {rate.toLocaleString("tr-TR")} TL); kesin tutar Anthropic faturanızdadır.
          </p>
          <div className="grid">
            <section className="card">
              <h3>Benim kullanımım (bu ay)</h3>
              <p>
                Kullanılan anahtar: <b>{source ?? "yok"}</b>
                {d.resolved?.limit_usd && <> · aylık sınır {money(Number(d.resolved.limit_usd))}, kullanılan {money(Number(d.resolved.used_usd))}</>}
              </p>
              {d.mine.length ? (
                <table>
                  <tbody>
                    {d.mine.map((r) => (
                      <tr key={r.feature}><td>{FEATURE[r.feature] ?? r.feature}</td><td className="n">{r.n} istek</td><td className="n">{money(Number(r.cost))}</td></tr>
                    ))}
                    <tr><td><b>Toplam</b></td><td /><td className="n"><b>{money(myTotal)}</b></td></tr>
                  </tbody>
                </table>
              ) : (
                <p className="empty">Bu ay AI kullanımı yok.</p>
              )}
            </section>

            {!d.head.admin && (
              <section className="card">
                <h3>Kendi anahtarım</h3>
                <p className="muted small">
                  {d.head.student
                    ? "18 yaşından büyüksen kendi anahtarını girebilirsin. Değilsen anahtarı velin kendi hesabından girer; okulunun anahtarı varsa önce o kullanılır."
                    : "Veli olarak girdiğiniz anahtar çocuğunuzun AI kullanımında kullanılır (okulunun anahtarı yoksa). Öğretmen olarak soru önerirken de bu anahtar kullanılır."}
                </p>
                {d.ownKey && (
                  <div className="line">
                    <span>Kayıtlı anahtar: <b className="code" style={{ fontSize: 15 }}>…{d.ownKey.last4}</b></span>
                    <DeleteKey id={d.ownKey.id} />
                  </div>
                )}
                <KeyForm scope="kendi" hasKey={Boolean(d.ownKey)} />
                {d.ownKey && (
                  <>
                    <h3 style={{ marginTop: 14 }}>Anahtarımla yapılan harcama</h3>
                    {usageTable(d.byUser.filter((r) => r.key_id === d.ownKey!.id))}
                  </>
                )}
              </section>
            )}

            {d.tenants.map((t) => {
              const k = d.tenantKeys.find((x) => x.tenant_id === t.id);
              return (
                <section key={t.id} className="card">
                  <h3>{t.name} anahtarı</h3>
                  <p className="muted small">
                    {t.kind === "okul"
                      ? "Okulun bütün öğrencileri ve öğretmenleri bu anahtarı kullanır. Öğrenci başına aylık sınır koyarak bütçeyi kontrol edebilirsiniz."
                      : "Yayınevi editörlerinin soru önerme işlemleri bu anahtarla yapılır."}
                  </p>
                  {k && (
                    <div className="line">
                      <span>
                        Kayıtlı: <b className="code" style={{ fontSize: 15 }}>…{k.last4}</b>
                        {k.per_user_monthly_usd && <> · kişi başı aylık sınır {usd(Number(k.per_user_monthly_usd))}</>}
                      </span>
                      <DeleteKey id={k.id} />
                    </div>
                  )}
                  <KeyForm scope={t.id} hasKey={Boolean(k)} withLimit defaultLimit={k?.per_user_monthly_usd ?? ""} />
                  {k && (
                    <>
                      <h3 style={{ marginTop: 14 }}>Bu ay kişi başı harcama</h3>
                      {usageTable(d.byUser.filter((r) => r.key_id === k.id))}
                    </>
                  )}
                </section>
              );
            })}

            {d.head.admin && (
              <section className="card">
                <h3>Platform ayarları</h3>
                <PlatformForm rate={d.settings.usd_try} pct={d.settings.commission_pct} />
              </section>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
