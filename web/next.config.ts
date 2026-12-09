import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite, WASM dosyalarını kendisi yükler; paketlenmeden Node'da çalışmalı.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Kök klasörü depo olarak sabitle (üst klasörlerdeki başka package-lock dosyaları karışmasın).
  turbopack: { root: path.join(__dirname, "..") },
};

export default config;
