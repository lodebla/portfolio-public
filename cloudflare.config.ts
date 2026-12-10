// Cloudflare settings of the site, read by `cf deploy .` (see package.json).
// A plain object, not `defineConfig`: the site has no dependencies to import it from.
export default {
  worker: {
    name: "fornaia",
    compatibilityDate: "2026-12-03",
    domains: ["matilde.murtas.deblasiis.uk"],
  },
};
