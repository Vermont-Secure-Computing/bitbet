import { useSolBetIdentity } from "./SolBetIdentity";
import React, { useState, useEffect } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import {
  FaWallet as Wallet, FaTimes as X, FaChevronRight as ChevronRight,
  FaExternalLinkAlt as ExternalLink, FaSignOutAlt as LogOut, FaCopy as Copy,
} from "react-icons/fa";

export default function WalletButton() {
  const {
    wallets,
    wallet,
    connected,
    connecting,
    select,
    connect,
    disconnect,
  } = useWallet();

  const { publicKey, manualOnly, connectPublicAddress, disconnectPublicAddress } = useSolBetIdentity();
  const [manualAddress, setManualAddress] = useState("");
  const [switching, setSwitching] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [pendingWallet, setPendingWallet] = useState(null);
  const [error, setError] = useState("");

  const detectedWallets = wallets.filter(
    ({ readyState }) => readyState === WalletReadyState.Installed,
  );

  const otherWallets = wallets.filter(
    ({ readyState }) => readyState !== WalletReadyState.Installed,
  );

  const address = publicKey?.toBase58();


  const shortAddress = address
    ? `${address.slice(0, 4)}...${address.slice(-4)}`
    : "";

  const handleSelectWallet = (item) => {
    setError("");

    if (
      item.readyState === WalletReadyState.NotDetected ||
      item.readyState === WalletReadyState.Unsupported
    ) {
      window.open(item.adapter.url, "_blank", "noopener,noreferrer");
      return;
    }

    setPendingWallet(item.adapter.name);
    select(item.adapter.name);
  };

  useEffect(() => {
    if (!pendingWallet) return;
    if (wallet?.adapter.name !== pendingWallet) return;

    if (connected) {
      setPendingWallet(null);
      setShowModal(false);
      return;
    }

    if (connecting) return;

    setPendingWallet(null);

    connect()
      .then(() => {
        setShowModal(false);
      })
      .catch((err) => {
        console.error("Wallet connection error:", err);
        setError(err.message || "Unable to connect wallet.");
      });
  }, [pendingWallet, wallet, connected, connecting, connect]);

  useEffect(() => {
    if (!showModal && !showMenu) return;

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setShowModal(false);
        setShowMenu(false);
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [showModal, showMenu]);

  const handlePublicConnect = async () => {
    setError("");
    setSwitching(true);
    try {
      if (connected) await disconnect();
      select(null);
      connectPublicAddress(manualAddress);
      setShowModal(false);
    } catch (err) { setError(err.message || "Invalid Solana address"); }
    finally { setSwitching(false); }
  };

  const handleDisconnect = async () => {
    try {
      if (manualOnly) {
        if (connected) await disconnect();
        select(null);
        disconnectPublicAddress();
      } else await disconnect();
      setShowMenu(false);
    } catch (err) {
      console.error("Disconnect error:", err);
    }
  };

  const copyAddress = async () => {
    if (!address) return;

    try {
      await navigator.clipboard.writeText(address);
      setShowMenu(false);
    } catch (err) {
      console.error("Copy address error:", err);
    }
  };

  const renderWallet = (item, detected = false) => {
    const adapter = item.adapter;

    const needsInstall =
      item.readyState === WalletReadyState.NotDetected ||
      item.readyState === WalletReadyState.Unsupported;

    return (
      <button
        key={adapter.name}
        disabled={connecting}
        onClick={() => handleSelectWallet(item)}
        className="
                    w-full flex items-center gap-3
                    px-4 py-3 rounded-xl
                    bg-[#232936]!
                    hover:bg-[#303849]
                    transition-colors
                    text-white
                    disabled:opacity-50
                "
      >
        <img
          src={adapter.icon}
          alt={adapter.name}
          className="w-8 h-8 rounded-lg object-contain"
        />

        <span className="flex-1 text-left font-medium">{adapter.name}</span>

        {detected && <span className="text-xs text-green-400">Detected</span>}

        {needsInstall ? (
          <ExternalLink size={15} className="text-gray-400" />
        ) : (
          <ChevronRight size={18} className="text-gray-400" />
        )}
      </button>
    );
  };

  return (
    <div className="relative">
      {/* Main wallet button */}

      <button
        onClick={() => {
          setError("");

          if (connected || manualOnly) {
            setShowMenu(!showMenu);
          } else {
            setShowModal(true);
          }
        }}
        className="
                    flex items-center justify-center gap-2
                    bg-blue-600! hover:bg-blue-700
                    text-white px-4 py-3 rounded-lg
                    font-medium w-full
                "
      >
        {connected && !manualOnly && wallet ? (
          <img src={wallet.adapter.icon} alt="" className="w-5 h-5 rounded" />
        ) : (
          <Wallet size={18} />
        )}

        {connecting
          ? "Connecting..."
          : manualOnly
            ? `Manual: ${shortAddress}`
            : connected
            ? shortAddress
            : "Connect Wallet"}
      </button>

      {/* Connected wallet dropdown */}

      {(connected || manualOnly) && showMenu && (
        <div
          className="
                        absolute right-0 top-full mt-2
                        w-52 bg-[#171923]!
                        rounded-xl shadow-xl
                        p-2 z-50 text-white
                    "
        >
          <button
            onClick={copyAddress}
            className="
                            flex items-center gap-2
                            w-full px-3 py-3
                            bg-transparent! text-white! hover:bg-[#303849]! rounded-lg
                        "
          >
            <Copy size={16} />
            Copy Address
          </button>

          <button
            onClick={() => {
              setShowMenu(false);
              if (manualOnly) { handleDisconnect(); return; }
              setShowModal(true);
            }}
            className="
                            flex items-center gap-2
                            w-full px-3 py-3
                            bg-transparent! text-white! hover:bg-[#303849]! rounded-lg
                        "
          >
            <Wallet size={16} />
            {manualOnly ? "Switch to Browser Wallet" : "Change Wallet"}
          </button>

          <button
            onClick={handleDisconnect}
            className="
                            flex items-center gap-2
                            w-full px-3 py-3
                            bg-transparent! hover:bg-[#303849]! rounded-lg
                            text-red-400!
                        "
          >
            <LogOut size={16} />
            Disconnect
          </button>
        </div>
      )}

      {/* Wallet selection modal */}

      {showModal && (
        <div
          className="
                        fixed inset-0 z-[9999]
                        flex items-center justify-center
                        bg-black/70 backdrop-blur-sm p-4
                    "
          onClick={() => setShowModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Connect Wallet"
            onClick={(e) => e.stopPropagation()}
            className="
                            w-full max-w-md
                            bg-[#151923]
                            text-white rounded-2xl
                            shadow-2xl p-6
                            max-h-[85vh] overflow-y-auto
                        "
          >
            {/* Header */}

            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xl font-semibold">Connect Wallet</h2>

              <button
                onClick={() => setShowModal(false)}
                className="bg-transparent! text-gray-400! hover:text-white!"
                aria-label="Close"
              >
                <X size={22} />
              </button>
            </div>

            <p className="text-sm text-gray-400 mb-6">
              Connect your wallet to SolBetX
            </p>

            {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

            <div className="border border-gray-600 rounded-xl p-3 mb-5 space-y-2">
              <h3 className="font-medium">Connect Using Public Address</h3>
              <p className="text-xs text-gray-400">Manual signing only. This does not prove wallet ownership. Never enter a private key or recovery phrase.</p>
              <input aria-label="Solana public address" value={manualAddress} onChange={e => setManualAddress(e.target.value)} placeholder="Solana public address" className="w-full bg-[#232936]! rounded p-2 text-sm" />
              <button disabled={switching || connecting || !manualAddress.trim()} onClick={handlePublicConnect} className="w-full bg-blue-600! rounded p-2 disabled:opacity-50">Use Public Address</button>
            </div>
            {/* Detected Wallets */}

            <h3 className="text-sm font-medium text-gray-400 mb-3">
              Detected Wallets
            </h3>

            <div className="space-y-2 mb-6">
              {detectedWallets.length > 0 ? (
                detectedWallets.map((item) => renderWallet(item, true))
              ) : (
                <p className="text-sm text-gray-500 py-2">
                  No wallets detected in your browser.
                </p>
              )}
            </div>

            {/* Other Wallets */}

            {otherWallets.length > 0 && (
              <>
                <div className="border-t border-gray-700 mb-5" />

                <h3 className="text-sm font-medium text-gray-400 mb-3">
                  Other Wallets
                </h3>

                <div className="space-y-2">
                  {otherWallets.map((item) => renderWallet(item))}
                </div>
              </>
            )}

            <p className="text-center text-xs text-gray-500 mt-6">
              SolBetX · Solana
            </p>
          </div>
        </div>
      )}
    </div>
  );
}