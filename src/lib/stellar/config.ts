export type StellarNetworkKey = "testnet" | "mainnet";

export interface StellarNetworkConfig {
  key: StellarNetworkKey;
  label: string;
  networkPassphrase: string;
  sorobanRpcUrl: string;
  horizonUrl: string;
  explorerBaseUrl: string;
  friendbotUrl?: string;
  nativeXlmContractId: string;
}

export const STROOPS_PER_XLM = 10_000_000;

export const STELLAR_NETWORKS: Record<StellarNetworkKey, StellarNetworkConfig> = {
  testnet: {
    key: "testnet",
    label: "Stellar Testnet",
    networkPassphrase: "Test SDF Network ; September 2015",
    sorobanRpcUrl:
      process.env.NEXT_PUBLIC_SOROBAN_RPC_URL ||
      "https://soroban-testnet.stellar.org",
    horizonUrl: "https://horizon-testnet.stellar.org",
    explorerBaseUrl: "https://stellar.expert/explorer/testnet",
    friendbotUrl: "https://friendbot.stellar.org",
    // Native XLM Stellar Asset Contract (SAC) on Testnet
    nativeXlmContractId:
      process.env.NEXT_PUBLIC_XLM_ASSET_CONTRACT_ID ||
      "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  },
  mainnet: {
    key: "mainnet",
    label: "Stellar Mainnet",
    networkPassphrase: "Public Global Stellar Network ; September 2015",
    sorobanRpcUrl:
      process.env.NEXT_PUBLIC_SOROBAN_RPC_URL ||
      "https://soroban-mainnet.stellar.org",
    horizonUrl: "https://horizon.stellar.org",
    explorerBaseUrl: "https://stellar.expert/explorer/public",
    // Native XLM Stellar Asset Contract (SAC) on Mainnet
    nativeXlmContractId:
      process.env.NEXT_PUBLIC_XLM_ASSET_CONTRACT_ID ||
      "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
  },
};

export function getActiveNetwork(): StellarNetworkConfig {
  const envNet = (
    process.env.NEXT_PUBLIC_STELLAR_NETWORK || "testnet"
  ).toLowerCase();
  return envNet === "mainnet" || envNet === "public"
    ? STELLAR_NETWORKS.mainnet
    : STELLAR_NETWORKS.testnet;
}

export function getMarketplaceContractId(): string {
  return process.env.NEXT_PUBLIC_PROMPT_MARKETPLACE_CONTRACT_ID || "";
}

export function xlmToStroops(xlm: number | string): bigint {
  const numeric = typeof xlm === "string" ? parseFloat(xlm) : xlm;
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return BigInt(0);
  }
  return BigInt(Math.round(numeric * STROOPS_PER_XLM));
}

export function stroopsToXlm(stroops: bigint | number | string): number {
  const val = typeof stroops === "bigint" ? Number(stroops) : Number(stroops);
  if (!Number.isFinite(val)) return 0;
  return val / STROOPS_PER_XLM;
}

export function formatStellarAddress(address: string): string {
  if (!address || address.length < 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function getAccountExplorerUrl(
  address: string,
  network: StellarNetworkConfig = getActiveNetwork()
): string {
  return `${network.explorerBaseUrl}/account/${address}`;
}

export function getTxExplorerUrl(
  txHash: string,
  network: StellarNetworkConfig = getActiveNetwork()
): string {
  return `${network.explorerBaseUrl}/tx/${txHash}`;
}

export function getContractExplorerUrl(
  contractId: string,
  network: StellarNetworkConfig = getActiveNetwork()
): string {
  return `${network.explorerBaseUrl}/contract/${contractId}`;
}
