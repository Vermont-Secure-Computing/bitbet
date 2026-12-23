import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Buffer } from "buffer";

import "@solana/wallet-adapter-react-ui/styles.css";

import App from "./App";
import SolanaWalletProviders from "./wallet/SolanaWalletProviders";
import { SigningProvider } from "./wallet/SigningProvider";

window.Buffer = Buffer;

ReactDOM.createRoot(
  document.getElementById("root")
).render(
  <BrowserRouter>
    <SolanaWalletProviders>
      <SigningProvider>
        <App />
      </SigningProvider>
    </SolanaWalletProviders>
  </BrowserRouter>
);