"use client";

import { useState } from "react";

type Step = { text: string; correct: boolean; comment: string; error_type: string };
type Analysis = {
  readable: boolean; topic: string; question: string; steps: Step[]; final_correct: boolean;
  hint: string; solution: string; habit: string; summary: string;
};

const ERR: Record<string, string> = {
  okuma: "Soruyu okuma", islem: "İşlem hatası", kavram: "Kavram eksiği",
  strateji: "Yanlış yöntem", zaman: "Zaman yönetimi", kontrol: "Kontrol etmeme",
};

/** Fotoğrafı tarayıcıda en fazla 1600 piksele küçültüp JPEG yapar (yükleme hızlanır). */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("resim"))), "image/jpeg", 0.85));
}

export function Analyzer({ subjects }: { subjects: { id: string; label: string }[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ a: Analysis; saved: boolean } | null>(null);
  const [showSolution, setShowSolution] = useState(false);

  async function submit(form: HTMLFormElement) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setShowSolution(false);
    try {
      const fd = new FormData(form);
      fd.set("foto", await shrink(file), "foto.jpg");
      const res = await fetch("/api/cozum", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? "Bir hata oldu.");
      else setResult({ a: data.result, saved: data.saved });
    } catch {
      setError("Fotoğraf gönderilemedi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid">
      <section className="card">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <label>
            Fotoğraf
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                setPreview(f ? URL.createObjectURL(f) : null);
              }}
            />
          </label>
          {preview && <img src={preview} alt="Seçilen fotoğraf" className="preview" />}
          <label>
            Ders (isteğe bağlı)
            <select name="ders" defaultValue="">
              <option value="">Fotoğraftan anlasın</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </label>
          <label>
            Not (isteğe bağlı)
            <input name="not" maxLength={500} placeholder="Örn. son adımda emin olamadım" />
          </label>
          <button className="p" disabled={!file || busy}>{busy ? "İnceleniyor… (20-60 sn)" : "Çözümümü incele"}</button>
        </form>
        {error && <p className="note">{error}</p>}
      </section>

      {result && (
        <section className="card">
          {!result.a.readable ? (
            <p className="note">{result.a.summary}</p>
          ) : (
            <>
              <h3>{result.a.topic}</h3>
              <p className="muted">{result.a.question}</p>
              <p>
                <b className={result.a.final_correct ? "on" : "off"}>
                  {result.a.final_correct ? "Sonuç doğru" : "Sonuç yanlış"}
                </b>{" "}
                · {result.a.summary}
              </p>
              <ol className="steps">
                {result.a.steps.map((s, i) => (
                  <li key={i} className={s.correct ? "ok" : "bad"}>
                    <div>{s.text}</div>
                    {!s.correct && ERR[s.error_type] && <span className="tag">{ERR[s.error_type]}</span>}
                    {s.comment && <div className="muted">{s.comment}</div>}
                  </li>
                ))}
              </ol>
              <h3>İpucu</h3>
              <p>{result.a.hint}</p>
              {showSolution ? (
                <>
                  <h3>Çözüm</h3>
                  <p className="pre">{result.a.solution}</p>
                </>
              ) : (
                <button className="s" onClick={() => setShowSolution(true)}>Çözümü göster</button>
              )}
              <h3>Bir dahaki sefere</h3>
              <p>{result.a.habit}</p>
              {result.saved && <p className="muted small">Adımlar ve hata türleri hata profiline eklendi. Fotoğraf kaydedilmedi.</p>}
            </>
          )}
        </section>
      )}
    </div>
  );
}
