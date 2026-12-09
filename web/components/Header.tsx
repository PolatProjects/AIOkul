import Link from "next/link";
import { logout } from "@/app/actions";

const LINKS = [
  ["/panel", "Panel"],
  ["/plan", "Haftalık plan"],
  ["/konular", "Konular"],
  ["/ogretmen", "AI öğretmen"],
  ["/cozum", "Çözümümü göster"],
  ["/ayarlar", "Ayarlar"],
] as const;

export function Header({ title, sub, active, student }: { title: string; sub: string; active: string; student: boolean }) {
  return (
    <header className="top">
      <div className="wrap">
        <div className="row between">
          <div>
            <h1>{title}</h1>
            <p>{sub}</p>
          </div>
          <form action={logout}>
            <button>Kişi değiştir</button>
          </form>
        </div>
        {student && (
          <nav className="nav">
            {LINKS.map(([href, label]) => (
              <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
