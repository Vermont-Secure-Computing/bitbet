import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const removeGoogleFonts = {
    name: "remove-google-fonts",
    enforce: "post",
    generateBundle(_, bundle) {
        for (const file of Object.values(bundle)) {
            if (file.type === "asset" && file.fileName.endsWith(".css")) {
                file.source = String(file.source).replace(
                    /@import\s*["']https:\/\/fonts\.googleapis\.com\/[^"']+["'];?/g,
                    ""
                );
            }
        }
    }
};

// Explicit build modes must select the corresponding network and IDL,
// even when .env files are absent from the frontend source archive.
export function resolveBuildMode(mode, env = {}) {
    const versions = ["latest", "garganey", "coucal", "malkoha"];
    const namedMainnet = mode.startsWith("mainnet-") ? mode.slice(8) : null;
    if (namedMainnet) {
        if (!versions.includes(namedMainnet)) throw new Error("Unknown SolBetX mainnet version: " + namedMainnet);
        return { network: "mainnet", version: namedMainnet };
    }
    if (mode === "devnet") return { network: "devnet", version: "devnet" };
    const network = env.VITE_NETWORK || "devnet";
    if (!["mainnet", "devnet"].includes(network)) throw new Error("Invalid VITE_NETWORK: " + network);
    const version = network === "mainnet" ? (env.VITE_VERSION || "latest") : "devnet";
    if (network === "mainnet" && !versions.includes(version)) throw new Error("Invalid VITE_VERSION: " + version);
    return { network, version };
}

export default defineConfig(({ mode }) => {
    const { network, version } = resolveBuildMode(mode, loadEnv(mode, process.cwd(), "VITE_"));
    return {
        plugins: [react(), removeGoogleFonts],
        define: {
            "import.meta.env.VITE_NETWORK": JSON.stringify(network),
            "import.meta.env.VITE_VERSION": JSON.stringify(version),
        },
    };
});
