import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { deserializeLegacy, encodeUnsigned, verifySignedTransaction,
  isTransactionSignature, CLUSTER_GENESIS, assertConnectionNetwork } from "../src/wallet/transactionValidation.js";
import { sendAndConfirmSubmission, sendAndConfirmIxs, waitForSig } from "../src/utils/txUtils.js";
import { resolveBuildMode } from "../vite.config.js";

const payer = Keypair.generate();
const recipient = Keypair.generate().publicKey;
const signature = "1".repeat(64);
const ix = () => SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: recipient, lamports: 1 });
function original() {
  return new Transaction({ feePayer: payer.publicKey, recentBlockhash: Keypair.generate().publicKey.toBase58() }).add(ix());
}
function manual() {
  const tx = original();
  const signed = deserializeLegacy(encodeUnsigned(tx));
  signed.sign(payer);
  return { mode: "manual", raw: verifySignedTransaction(tx, signed), blockhash: tx.recentBlockhash };
}
const status = { err: null, confirmationStatus: "confirmed" };
function walletConnection(response) {
  return {
    sendRawTransaction: async () => assert.fail("Wallet flow must not broadcast again"),
    getSignatureStatuses: async ([sig]) => {
      assert.equal(sig, signature);
      return { value: [response] };
    },
  };
}

test("wallet flow uses returned signature, not original message/blockhash, and never rebroadcasts", async () => {
  assert.equal(await sendAndConfirmSubmission({
    connection: walletConnection(status), submission: { mode: "wallet", signature, blockhash: "ignored" },
  }), signature);
});
test("on-chain failure is not confirmation", async () => {
  await assert.rejects(sendAndConfirmSubmission({
    connection: walletConnection({ err: { InstructionError: [0, "Custom"] }, confirmationStatus: "confirmed" }),
    submission: { mode: "wallet", signature },
  }), /Transaction failed on-chain/);
});
test("timeout reports exact known signature before retrying", async () => {
  await assert.rejects(waitForSig(walletConnection(null), signature, 0), err =>
    err.code === "TRANSIENT_SEND" && err.signature === signature && /before retrying/.test(err.message));
});
test("nontransient status error stays uncertain", async () => {
  const conn = walletConnection(null);
  conn.getSignatureStatuses = async () => { throw new Error("RPC unavailable"); };
  await assert.rejects(waitForSig(conn, signature), err =>
    err.code === "TRANSIENT_SEND" && err.signature === signature);
});
test("invalid wallet signature is rejected", async () => {
  assert.equal(isTransactionSignature(signature), true);
  for (const bad of ["1".repeat(65), "0".repeat(64), "invalid"]) {
    assert.equal(isTransactionSignature(bad), false);
    await assert.rejects(sendAndConfirmSubmission({
      connection: walletConnection(status), submission: { mode: "wallet", signature: bad },
    }), /Invalid wallet signature/);
  }
});
test("manual broadcast sends once and checks known signature on timeout", async () => {
  const submission = manual();
  let sends = 0, known;
  assert.equal(await sendAndConfirmSubmission({
    connection: {
      sendRawTransaction: async (raw, options) => {
        sends++;
        assert.ok(Transaction.from(raw).verifySignatures(true));
        assert.equal(options.skipPreflight, false);
        assert.equal(options.maxRetries, 3);
        throw new Error("timeout");
      },
      getSignatureStatuses: async ([sig]) => {
        assert.ok(isTransactionSignature(sig));
        known = sig;
        return { value: [status] };
      },
    }, submission,
  }), known);
  assert.equal(sends, 1);
});
test("manual unknown submission signature is retained and not re-sent", async () => {
  let sends = 0;
  await assert.rejects(sendAndConfirmSubmission({
    connection: {
      sendRawTransaction: async () => { sends++; throw new Error("timeout"); },
      getSignatureStatuses: async () => ({ value: [null] }),
    }, submission: manual(),
  }), err => err.code === "TRANSIENT_SEND" && isTransactionSignature(err.signature));
  assert.equal(sends, 1);
});
test("manual signer cannot modify message or use missing/invalid signatures", () => {
  const tx = original();
  for (const edit of [
    t => { t.instructions[0].data[4] ^= 1; },
    t => { t.recentBlockhash = Keypair.generate().publicKey.toBase58(); },
    t => { t.instructions[0].keys[1].isWritable = false; },
  ]) {
    const signed = deserializeLegacy(encodeUnsigned(tx));
    edit(signed);
    signed.sign(payer);
    assert.throws(() => verifySignedTransaction(tx, signed), /does not match/);
  }
  const unsigned = deserializeLegacy(encodeUnsigned(tx));
  assert.throws(() => verifySignedTransaction(tx, unsigned), /Missing or invalid/);
  unsigned.sign(payer);
  unsigned.signatures[0].signature[0] ^= 1;
  assert.throws(() => verifySignedTransaction(tx, unsigned), /Missing or invalid/);
});
test("caller delegates everything to SigningProvider and does not broadcast again", async () => {
  const connection = walletConnection(status);
  let calls = 0;
  const wallet = { publicKey: payer.publicKey, prepare: async (tx, name, conn, wait) => {
    calls++;
    assert.ok(tx.feePayer.equals(payer.publicKey));
    assert.equal(name, "Place Bet");
    assert.equal(conn, connection);
    assert.equal(wait, 1000);
    return signature;
  } };
  const result = await sendAndConfirmIxs({ ixs: [ix()], connection, wallet, action: "Place Bet", waitMs: 1000 });
  assert.equal(result, signature);
  assert.equal(calls, 1);
});
test("RPC network mismatch rejects before transaction submission", async () => {
  const conn = { getGenesisHash: async () => CLUSTER_GENESIS.devnet };
  await assertConnectionNetwork(conn, "devnet");
  await assert.rejects(assertConnectionNetwork(conn, "mainnet"), /network mismatch/);
});
test("all named modes select correct network/version even without .env or with conflicting env", () => {
  for (const version of ["latest", "garganey", "coucal", "malkoha"]) {
    assert.deepEqual(resolveBuildMode("mainnet-" + version), { network: "mainnet", version });
    assert.deepEqual(resolveBuildMode("mainnet-" + version, { VITE_NETWORK: "devnet", VITE_VERSION: "coucal" }), { network: "mainnet", version });
  }
  assert.deepEqual(resolveBuildMode("devnet", { VITE_NETWORK: "mainnet" }), { network: "devnet", version: "devnet" });
  assert.deepEqual(resolveBuildMode("development"), { network: "devnet", version: "devnet" });
  assert.deepEqual(resolveBuildMode("production", { VITE_NETWORK: "mainnet", VITE_VERSION: "garganey" }), { network: "mainnet", version: "garganey" });
  assert.throws(() => resolveBuildMode("mainnet-unknown"), /Unknown/);
});
