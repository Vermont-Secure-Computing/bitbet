import { Transaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { isTransactionSignature } from "../wallet/transactionValidation.js";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const isTransientRpcError = err => /blockhash not found|block height exceeded|node is behind|too many requests|rate limit|service unavailable|gateway timeout|timeout|connection closed|failed to fetch/i.test(String(err?.message || ""));

function encodeSignature(bytes) {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let number = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  let encoded = "";
  while (number > 0n) {
    encoded = alphabet[Number(number % 58n)] + encoded;
    number /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    encoded = "1" + encoded;
  }
  return encoded;
}

function uncertain(signature, reason) {
  const error = new Error(reason + " Check transaction status before retrying: " + signature);
  error.signature = signature;
  error.code = "TRANSIENT_SEND";
  return error;
}

export async function waitForSig(connection, sig, timeoutMs = 90000) {
  if (!isTransactionSignature(sig)) throw new Error("Invalid transaction signature.");
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let status;
    try {
      status = (await connection.getSignatureStatuses([sig], { searchTransactionHistory: true })).value[0];
    } catch (err) {
      if (!isTransientRpcError(err)) {
        throw uncertain(sig, "Confirmation response unavailable: " + (err?.message || "RPC error."));
      }
    }
    if (status?.err != null) {
      throw new Error("Transaction failed on-chain: " + JSON.stringify(status.err) + ". Signature: " + sig);
    }
    if (status?.err === null && (status.confirmationStatus === "confirmed" ||
        status.confirmationStatus === "finalized" || status.confirmations === null)) return status;
    await sleep(1200);
  }
  throw uncertain(sig, "Confirmation timeout.");
}

export async function sendAndConfirmSubmission({ connection, submission, waitMs = 90000 }) {
  if (submission?.mode === "wallet") {
    if (!isTransactionSignature(submission.signature)) {
      throw new Error("Invalid wallet signature. Check wallet activity before trying again.");
    }
    // The wallet already submitted the transaction. Confirm only; no raw send.
    await waitForSig(connection, submission.signature, waitMs);
    return submission.signature;
  }

  if (submission?.mode !== "manual") throw new Error("Unsupported transaction submission mode.");
  const { raw, blockhash } = submission;
  const tx = Transaction.from(raw);
  if (tx.recentBlockhash !== blockhash || !tx.verifySignatures(true)) {
    throw new Error("Invalid manually signed transaction or blockhash.");
  }
  const signature = encodeSignature(tx.signature);

  // Send verified bytes once. If the response is uncertain, the transaction
  // signature is already known locally and can be checked without rebroadcast.
  try {
    const returned = await connection.sendRawTransaction(raw, {
      skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 3,
    });
    if (returned !== signature) {
      throw new Error("RPC returned an unexpected transaction signature.");
    }
  } catch (error) {
    // A concrete preflight/program error should remain visible, but never
    // automatically retry a possibly accepted transaction.
    let status;
    try {
      status = (await connection.getSignatureStatuses([signature], { searchTransactionHistory: true })).value[0];
    } catch {
      // Status could not be determined.
    }
    if (status?.err != null) throw new Error("Transaction failed on-chain: " + JSON.stringify(status.err) + ". Signature: " + signature);
    if (status?.err === null && (status.confirmationStatus === "confirmed" ||
        status.confirmationStatus === "finalized" || status.confirmations === null)) return signature;
    throw uncertain(signature, "Submission response uncertain: " + (error?.message || "RPC error."));
  }

  await waitForSig(connection, signature, waitMs);
  return signature;
}

export async function sendAndConfirmIxs({ ixs, connection, wallet, feePayer, action = "SolBetX Transaction", waitMs = 90000 }) {
  const payer = feePayer || wallet?.publicKey;
  if (!payer || !wallet?.prepare) throw new Error("Connect your wallet first");
  if (!Array.isArray(ixs) || !ixs.length) throw new Error("No transaction instructions provided");
  const tx = new Transaction().add(...ixs);
  tx.feePayer = payer;
  // Provider owns signing, submission, and confirmation for both modes.
  return wallet.prepare(tx, action, connection, waitMs);
}

export const sendAndConfirmIx = (ix, options) => sendAndConfirmIxs({ ...options, ixs: [ix] });
