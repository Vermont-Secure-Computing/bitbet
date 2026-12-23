import React, { createContext, useContext, useRef } from "react";
import { useSolBetIdentity } from "./SolBetIdentity";
import { useTransactionSigner } from "./useTransactionSigner";
import { sendAndConfirmSubmission } from "../utils/txUtils";
import TransactionConfirmModal from "./TransactionConfirmModal";

const SigningContext = createContext(null);

export function SigningProvider({ children }) {
  const identity = useSolBetIdentity();
  const signer = useTransactionSigner(identity);
  const lock = useRef(false);

  async function prepare(tx, action, connection, waitMs) {
    if (lock.current) throw new Error("Signing already in progress");
    lock.current = true;

    try {
      const submission = await signer.prepare(tx, action, connection);
      // Hold the shared lock until confirmation/uncertainty is resolved.
      return await sendAndConfirmSubmission({ connection, submission, waitMs });
    } finally {
      lock.current = false;
    }
  }

  return (
    <SigningContext.Provider value={prepare}>
      {children}
      {signer.request && (
        <TransactionConfirmModal request={signer.request}
          walletName={identity.wallet?.adapter?.name}
          onAccept={signer.accept} onRefresh={signer.refresh} onCancel={signer.cancel} />
      )}
    </SigningContext.Provider>
  );
}

export function usePrepareTransaction() {
  const prepare = useContext(SigningContext);
  if (!prepare) throw new Error("Missing SigningProvider");
  return prepare;
}
