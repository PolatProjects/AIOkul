import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite, WASM dosyalarını kendisi yükler; paketlenmeden Node'da çalışmalı.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default config;
