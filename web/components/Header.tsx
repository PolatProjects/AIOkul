import Link from "next/link";
import { logout } from "@/app/actions";
import type { HeadInfo } from "@/lib/context";

export function Header({ head, active }: { head: Pick<HeadInfo, "name" | "sub" | "nav"> & { supabase?: boolean }; active: string }) {
  return (
    <header className="top">
      <div className="wrap">
        <div className="row between">
          <div>
            <h1>{head.name}</h1>
            <p>{head.sub}</p>
          </div>
          <form action={logout}>
            <button>{head.supabase ? "Çıkış" : "Kişi değiştir"}</button>
          </form>
        </div>
        <nav className="nav">
          {head.nav.map(([href, label]) => (
            <Link key={href} href={href} aria-current={active === href || active.startsWith(href + "/") ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
