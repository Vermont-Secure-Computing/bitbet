import React, { createContext, useContext, useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";

const IdentityContext = createContext(null);
export function SolBetIdentityProvider({ children }) {
  const browser = useWallet();
  const [manualKey, setManualKey] = useState(null);
  const publicKey = manualKey || (browser.connected ? browser.publicKey : null);
  const manualOnly = !!manualKey;
  const identity = useMemo(() => ({
    publicKey, manualOnly, connected: !!publicKey,
    wallet: manualOnly ? null : browser.wallet,
    sendTransaction: manualOnly ? undefined : browser.sendTransaction,
    signTransaction: manualOnly ? undefined : browser.signTransaction,
    signAllTransactions: manualOnly ? undefined : browser.signAllTransactions,
    connectPublicAddress: (address) => {
      const key = new PublicKey(address.trim());
      if (!PublicKey.isOnCurve(key.toBytes())) throw new Error("Enter a signable Solana wallet address, not a PDA.");
      setManualKey(key);
    },
    disconnectPublicAddress: () => setManualKey(null),
  }), [publicKey, manualOnly, browser.wallet, browser.sendTransaction, browser.signTransaction, browser.signAllTransactions]);
  // Clear account-specific UI and pending signing requests when identity changes.
  const key = `${manualOnly ? "manual" : "wallet"}:${publicKey?.toBase58() || "none"}`;
  return <IdentityContext.Provider value={identity}><React.Fragment key={key}>{children}</React.Fragment></IdentityContext.Provider>;
}
export function useSolBetIdentity() {
  const value = useContext(IdentityContext);
  if (!value) throw new Error("Missing SolBetIdentityProvider");
  return value;
}