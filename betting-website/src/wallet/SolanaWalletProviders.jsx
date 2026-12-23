import { SolBetIdentityProvider } from "./SolBetIdentity";
import React, { useMemo, useCallback } from "react";

import {
    ConnectionProvider,
    WalletProvider
} from "@solana/wallet-adapter-react";

import {
    WalletModalProvider
} from "@solana/wallet-adapter-react-ui";

import {
    PhantomWalletAdapter,
    SolflareWalletAdapter,
    TrustWalletAdapter,
    CoinbaseWalletAdapter,
    BitgetWalletAdapter,
    LedgerWalletAdapter,
    TrezorWalletAdapter,
    SafePalWalletAdapter,
    Coin98WalletAdapter,
    TokenPocketWalletAdapter,
    MathWalletAdapter
} from "@solana/wallet-adapter-wallets";

import { getConstants } from "../constants";

export function SolanaWalletProviders({ children }) {

    const { DEFAULT_RPC_URL: endpoint, NETWORK } = getConstants();
    const network = NETWORK === "mainnet" ? "mainnet-beta" : "devnet";

    const connectionConfig = useMemo(
        () => ({
            commitment: "confirmed",
            disableRetryOnRateLimit: true
        }),
        []
    );

    const wallets = useMemo(
        () => [
            new PhantomWalletAdapter(),
            new SolflareWalletAdapter({ network }),
            new TrustWalletAdapter(),
            new CoinbaseWalletAdapter(),
            new BitgetWalletAdapter(),
            new LedgerWalletAdapter(),
            new TrezorWalletAdapter(),
            new SafePalWalletAdapter(),
            new Coin98WalletAdapter(),
            new TokenPocketWalletAdapter(),
            new MathWalletAdapter()
        ],
        [network]
    );

    const onError = useCallback((error, adapter) => {

        console.error("[SolBetX Wallet Error]", {
            wallet: adapter?.name,
            errorName: error.name,
            message: error.message,
            cause: error.cause
        });

        console.error(error);

    }, []);

    return (
        <ConnectionProvider
            endpoint={endpoint}
            config={connectionConfig}
        >
            <WalletProvider
                wallets={wallets}
                onError={onError}
                autoConnect={true}
            >
                <WalletModalProvider>
                    <SolBetIdentityProvider>{children}</SolBetIdentityProvider>
                </WalletModalProvider>
            </WalletProvider>
        </ConnectionProvider>
    );
}

export default SolanaWalletProviders;