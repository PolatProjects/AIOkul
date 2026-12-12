import Link from "next/link";

/** Giriş, kayıt ve şifre ekranlarının ortak çerçevesi. */
export function AuthShell({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <>
      <header className="top">
        <div className="wrap">
          <h1><Link href="/" style={{ color: "inherit", textDecoration: "none" }}>AIOkul</Link></h1>
          <p>Her dersin uzman AI öğretmeni olan dijital okul</p>
        </div>
      </header>
      <main>
        <div className="wrap">
          <section className="card auth" style={{ maxWidth: wide ? 760 : 460 }}>
            <h2>{title}</h2>
            {children}
          </section>
        </div>
      </main>
    </>
  );
}
