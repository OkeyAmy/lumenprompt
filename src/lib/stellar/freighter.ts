import { getActiveNetwork, type StellarNetworkConfig } from "./config";

/**
 * Valid Stellar Testnet G-address used when a user opts into Demo Mode
 * without the Freighter browser extension installed.
 */
export const DEMO_STELLAR_ADDRESS =
  "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";

export interface FreighterConnection {
  address: string;
  isDemoMode: boolean;
  network: StellarNetworkConfig;
}

export async function isFreighterInstalled(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const freighter = await import("@stellar/freighter-api");
    const res = await freighter.isConnected();
    return Boolean(res?.isConnected);
  } catch {
    return false;
  }
}

export async function connectFreighterWallet(): Promise<FreighterConnection> {
  const network = getActiveNetwork();
  if (typeof window === "undefined") {
    throw new Error("Wallet connection is only available in the browser");
  }

  const installed = await isFreighterInstalled();
  if (!installed) {
    throw new Error(
      "Freighter wallet extension not detected. Install Freighter or use Demo Mode."
    );
  }

  const freighter = await import("@stellar/freighter-api");
  const access = await freighter.requestAccess();
  if (access.error) {
    throw new Error(access.error);
  }
  if (!access.address) {
    throw new Error("Freighter did not return a public key");
  }

  return {
    address: access.address,
    isDemoMode: false,
    network,
  };
}

export async function getExistingFreighterAddress(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const freighter = await import("@stellar/freighter-api");
    const allowed = await freighter.isAllowed();
    if (!allowed?.isAllowed) return null;
    const result = await freighter.getAddress();
    return result?.address || null;
  } catch {
    return null;
  }
}

export async function signWithFreighter(
  xdr: string,
  address: string,
  network: StellarNetworkConfig = getActiveNetwork()
): Promise<string> {
  const freighter = await import("@stellar/freighter-api");
  const res = await freighter.signTransaction(xdr, {
    networkPassphrase: network.networkPassphrase,
    address,
  });
  if (res.error) {
    throw new Error(res.error);
  }
  if (!res.signedTxXdr) {
    throw new Error("Freighter did not return signed transaction XDR");
  }
  return res.signedTxXdr;
}

export async function fetchXlmBalance(
  address: string,
  network: StellarNetworkConfig = getActiveNetwork()
): Promise<string> {
  try {
    const res = await fetch(`${network.horizonUrl}/accounts/${address}`);
    if (!res.ok) return "0.00";
    const data = await res.json();
    const native = (data.balances || []).find(
      (b: { asset_type: string; balance: string }) => b.asset_type === "native"
    );
    if (!native) return "0.00";
    return Number(native.balance).toFixed(2);
  } catch {
    return "0.00";
  }
}
