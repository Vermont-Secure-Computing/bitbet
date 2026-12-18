import { Transaction } from "@solana/web3.js";
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const isTransientRpcError = err => /blockhash not found|block height exceeded|node is behind|too many requests|rate limit|service unavailable|gateway timeout|timeout|connection closed|failed to fetch/i.test(String(err?.message || ""));
export async function waitForSig(connection, sig, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let status;
    try { status = (await connection.getSignatureStatuses([sig], {searchTransactionHistory:true})).value[0]; }
    catch (err) { if (!isTransientRpcError(err)) throw err; }
    if (status?.err) throw new Error("Transaction failed on-chain: " + JSON.stringify(status.err));
    if (status && (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized" || status.confirmations === null)) return status;
    await sleep(1200);
  }
  const error = new Error("Confirmation timeout. Check transaction status before retrying: " + sig);
  error.signature = sig; error.code = "TRANSIENT_SEND"; throw error;
}
export async function sendAndConfirmIxs({ixs, connection, wallet, feePayer, action = "SolBetX Transaction", waitMs = 90000}) {
  const payer = feePayer || wallet?.publicKey;
  if (!payer || !wallet?.prepare) throw new Error("Connect your wallet first");
  if (!Array.isArray(ixs) || !ixs.length) throw new Error("No transaction instructions provided");
  const tx = new Transaction().add(...ixs);
  const raw = await wallet.prepare(tx, action, connection);
  let sig;
  try { sig = await connection.sendRawTransaction(raw, {skipPreflight:false, maxRetries:3}); }
  catch (err) {
    if (!isTransientRpcError(err)) throw err;
    const error = new Error("Submission uncertain. Check transaction status before retrying.");
    error.code = "TRANSIENT_SEND"; error.original = err; throw error;
  }
  await waitForSig(connection, sig, waitMs);
  return sig;
}
export const sendAndConfirmIx = (ix, options) => sendAndConfirmIxs({...options, ixs:[ix]});