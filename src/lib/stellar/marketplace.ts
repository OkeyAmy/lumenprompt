import {
  Address,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import {
  getActiveNetwork,
  getMarketplaceContractId,
  xlmToStroops,
  type StellarNetworkConfig,
} from "./config";
import { signWithFreighter } from "./freighter";

export interface OnChainPrompt {
  id: number;
  creator: string;
  owner: string;
  metadataUri: string;
  title: string;
  category: string;
  priceStroops: bigint;
  asset: string | null;
  listed: boolean;
  salesCount: number;
}

export interface SorobanTxResult {
  txHash: string;
  simulated: boolean;
  promptId?: number;
}

function getRpcServer(network: StellarNetworkConfig = getActiveNetwork()) {
  return new rpc.Server(network.sorobanRpcUrl, {
    allowHttp: network.sorobanRpcUrl.startsWith("http://"),
  });
}

function makeDemoTxHash(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function submitSorobanOperation(params: {
  sourceAddress: string;
  operation: xdr.Operation;
  isDemoMode: boolean;
}): Promise<SorobanTxResult> {
  const network = getActiveNetwork();
  const contractId = getMarketplaceContractId();

  if (params.isDemoMode || !contractId) {
    // Graceful sandbox settlement when running without a deployed contract ID or Freighter
    await new Promise((resolve) => setTimeout(resolve, 600));
    return {
      txHash: makeDemoTxHash(),
      simulated: true,
    };
  }

  const server = getRpcServer(network);
  const account = await server.getAccount(params.sourceAddress);

  const builtTx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: network.networkPassphrase,
  })
    .addOperation(params.operation)
    .setTimeout(60)
    .build();

  const preparedTx = await server.prepareTransaction(builtTx);
  const signedXdr = await signWithFreighter(
    preparedTx.toXDR(),
    params.sourceAddress,
    network
  );

  const signedTx = TransactionBuilder.fromXDR(
    signedXdr,
    network.networkPassphrase
  );

  const sendResponse = await server.sendTransaction(signedTx);
  if (sendResponse.status === "ERROR") {
    throw new Error("Soroban transaction rejected by network");
  }

  let statusResponse = await server.getTransaction(sendResponse.hash);
  let attempts = 0;
  while (statusResponse.status === "NOT_FOUND" && attempts < 20) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    statusResponse = await server.getTransaction(sendResponse.hash);
    attempts++;
  }

  if (statusResponse.status === "FAILED") {
    throw new Error("Soroban transaction failed on-chain");
  }

  let promptId: number | undefined;
  if (
    statusResponse.status === "SUCCESS" &&
    "returnValue" in statusResponse &&
    statusResponse.returnValue
  ) {
    try {
      const parsed = scValToNative(statusResponse.returnValue);
      if (typeof parsed === "bigint" || typeof parsed === "number") {
        promptId = Number(parsed);
      }
    } catch {
      // Ignore non-numeric return values
    }
  }

  return {
    txHash: sendResponse.hash,
    simulated: false,
    promptId,
  };
}

export async function createPromptOnChain(params: {
  creator: string;
  metadataUri: string;
  title: string;
  category: string;
  isDemoMode: boolean;
}): Promise<SorobanTxResult> {
  const contractId = getMarketplaceContractId();
  if (params.isDemoMode || !contractId) {
    return submitSorobanOperation({
      sourceAddress: params.creator,
      operation: {} as xdr.Operation,
      isDemoMode: true,
    });
  }

  const contract = new Contract(contractId);
  const operation = contract.call(
    "create_prompt",
    new Address(params.creator).toScVal(),
    nativeToScVal(params.metadataUri, { type: "string" }),
    nativeToScVal(params.title, { type: "string" }),
    nativeToScVal(params.category, { type: "string" })
  );

  return submitSorobanOperation({
    sourceAddress: params.creator,
    operation,
    isDemoMode: false,
  });
}

export async function listPromptOnChain(params: {
  creator: string;
  promptId: number;
  priceXlm: number;
  isDemoMode: boolean;
}): Promise<SorobanTxResult> {
  const network = getActiveNetwork();
  const contractId = getMarketplaceContractId();
  if (params.isDemoMode || !contractId) {
    return submitSorobanOperation({
      sourceAddress: params.creator,
      operation: {} as xdr.Operation,
      isDemoMode: true,
    });
  }

  const contract = new Contract(contractId);
  const priceStroops = xlmToStroops(params.priceXlm);

  const operation = contract.call(
    "list_prompt",
    new Address(params.creator).toScVal(),
    nativeToScVal(BigInt(params.promptId), { type: "u64" }),
    nativeToScVal(priceStroops, { type: "i128" }),
    new Address(network.nativeXlmContractId).toScVal()
  );

  return submitSorobanOperation({
    sourceAddress: params.creator,
    operation,
    isDemoMode: false,
  });
}

export async function buyPromptOnChain(params: {
  buyer: string;
  promptId: number;
  isDemoMode: boolean;
}): Promise<SorobanTxResult> {
  const contractId = getMarketplaceContractId();
  if (params.isDemoMode || !contractId) {
    return submitSorobanOperation({
      sourceAddress: params.buyer,
      operation: {} as xdr.Operation,
      isDemoMode: true,
    });
  }

  const contract = new Contract(contractId);
  const operation = contract.call(
    "buy_prompt",
    new Address(params.buyer).toScVal(),
    nativeToScVal(BigInt(params.promptId), { type: "u64" })
  );

  return submitSorobanOperation({
    sourceAddress: params.buyer,
    operation,
    isDemoMode: false,
  });
}

export async function fetchPromptsOnChain(
  start = 1,
  limit = 20
): Promise<OnChainPrompt[]> {
  const contractId = getMarketplaceContractId();
  if (!contractId) return [];

  try {
    const network = getActiveNetwork();
    const server = getRpcServer(network);
    const contract = new Contract(contractId);
    const dummySource =
      "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
    const account = await server.getAccount(dummySource);

    const tx = new TransactionBuilder(account, {
      fee: "100",
      networkPassphrase: network.networkPassphrase,
    })
      .addOperation(
        contract.call(
          "list_prompts",
          nativeToScVal(BigInt(start), { type: "u64" }),
          nativeToScVal(limit, { type: "u32" })
        )
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim) || !sim.result?.retval) {
      return [];
    }

    const decoded = scValToNative(sim.result.retval);
    if (!Array.isArray(decoded)) return [];

    return decoded.map((item: Record<string, unknown>) => ({
      id: Number(item.id ?? 0),
      creator: String(item.creator ?? ""),
      owner: String(item.owner ?? ""),
      metadataUri: String(item.metadata_uri ?? ""),
      title: String(item.title ?? ""),
      category: String(item.category ?? ""),
      priceStroops: BigInt(String(item.price_stroops ?? 0)),
      asset: item.asset ? String(item.asset) : null,
      listed: Boolean(item.listed),
      salesCount: Number(item.sales_count ?? 0),
    }));
  } catch {
    return [];
  }
}

export type MarketplaceEventType =
  | "PromptCreated"
  | "PromptListed"
  | "PromptUnlisted"
  | "PromptSold";

export type MarketplaceAssetSymbol = "XLM" | "USDC";

export interface MarketplaceActivityEvent {
  id: string;
  type: MarketplaceEventType;
  promptId: number;
  txHash: string;
  ledger: number;
  ledgerClosedAt: string;
  creator?: string;
  seller?: string;
  buyer?: string;
  owner?: string;
  title?: string;
  category?: string;
  priceStroops?: bigint;
  platformFeeStroops?: bigint;
  asset?: string | null;
  assetSymbol?: MarketplaceAssetSymbol;
}

export interface RawMarketplaceRpcEvent {
  id?: string;
  txHash?: string;
  ledger?: number;
  ledgerClosedAt?: string;
  topic?: Array<xdr.ScVal | string>;
  value?: xdr.ScVal | string;
}

function decodeEventScVal(raw: xdr.ScVal | string | undefined): unknown {
  if (!raw) return null;
  const scVal = typeof raw === "string" ? xdr.ScVal.fromXDR(raw, "base64") : raw;
  return scValToNative(scVal);
}

function normalizeEventType(rawTopic: unknown): MarketplaceEventType | null {
  const key = String(rawTopic ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  if (key === "promptcreatedevent" || key === "promptcreated") {
    return "PromptCreated";
  }
  if (key === "promptlistedevent" || key === "promptlisted") {
    return "PromptListed";
  }
  if (key === "promptunlistedevent" || key === "promptunlisted") {
    return "PromptUnlisted";
  }
  if (key === "promptsoldevent" || key === "promptsold") {
    return "PromptSold";
  }
  return null;
}

export function resolveMarketplaceAssetSymbol(
  assetAddress: string | null | undefined,
  network: StellarNetworkConfig = getActiveNetwork()
): MarketplaceAssetSymbol {
  if (!assetAddress || assetAddress === network.nativeXlmContractId) {
    return "XLM";
  }
  return "USDC";
}

export function formatMarketplaceAmount(
  stroops: bigint | number | string,
  symbol: MarketplaceAssetSymbol = "XLM"
): string {
  const raw =
    typeof stroops === "bigint" ? stroops : BigInt(String(stroops || "0"));
  const negative = raw < BigInt(0);
  const abs = negative ? -raw : raw;
  const base = BigInt(10_000_000);
  const whole = abs / base;
  const frac = (abs % base)
    .toString()
    .padStart(7, "0")
    .slice(0, 2);
  return `${negative ? "-" : ""}${whole.toString()}.${frac} ${symbol}`;
}

export function parseMarketplaceRpcEvent(
  event: RawMarketplaceRpcEvent,
  network: StellarNetworkConfig = getActiveNetwork()
): MarketplaceActivityEvent | null {
  try {
    const topics = event.topic ?? [];
    if (topics.length === 0) return null;

    const eventType = normalizeEventType(decodeEventScVal(topics[0]));
    if (!eventType) return null;

    const rawPromptId = topics.length > 1 ? decodeEventScVal(topics[1]) : 0;
    const decodedValue = decodeEventScVal(event.value);
    const data =
      decodedValue && typeof decodedValue === "object"
        ? (decodedValue as Record<string, unknown>)
        : {};

    const promptId = Number(rawPromptId ?? data.prompt_id ?? 0);
    const base: MarketplaceActivityEvent = {
      id: String(event.id ?? `${event.txHash ?? "tx"}-${promptId}`),
      type: eventType,
      promptId,
      txHash: String(event.txHash ?? ""),
      ledger: Number(event.ledger ?? 0),
      ledgerClosedAt: String(event.ledgerClosedAt ?? ""),
    };

    if (eventType === "PromptCreated") {
      return {
        ...base,
        creator: data.creator ? String(data.creator) : undefined,
        title: data.title ? String(data.title) : undefined,
        category: data.category ? String(data.category) : undefined,
      };
    }
    if (eventType === "PromptListed") {
      const asset = data.asset ? String(data.asset) : null;
      return {
        ...base,
        seller: data.seller ? String(data.seller) : undefined,
        priceStroops: BigInt(String(data.price_stroops ?? 0)),
        asset,
        assetSymbol: resolveMarketplaceAssetSymbol(asset, network),
      };
    }
    if (eventType === "PromptUnlisted") {
      return {
        ...base,
        owner: data.owner ? String(data.owner) : undefined,
      };
    }
    const asset = data.asset ? String(data.asset) : null;
    return {
      ...base,
      seller: data.seller ? String(data.seller) : undefined,
      buyer: data.buyer ? String(data.buyer) : undefined,
      priceStroops: BigInt(String(data.price_stroops ?? 0)),
      platformFeeStroops: BigInt(String(data.platform_fee_stroops ?? 0)),
      asset,
      assetSymbol: resolveMarketplaceAssetSymbol(asset, network),
    };
  } catch {
    return null;
  }
}

export function filterWalletMarketplaceEvents(
  events: MarketplaceActivityEvent[],
  walletAddress: string | null | undefined
): MarketplaceActivityEvent[] {
  const target = (walletAddress ?? "").trim().toUpperCase();
  if (!target) return [];
  return events.filter(
    (ev) =>
      ev.creator?.toUpperCase() === target ||
      ev.seller?.toUpperCase() === target ||
      ev.buyer?.toUpperCase() === target ||
      ev.owner?.toUpperCase() === target
  );
}

export interface FetchMarketplaceEventsOptions {
  contractId?: string;
  network?: StellarNetworkConfig;
  lookbackLedgers?: number;
  rpcServer?: Pick<rpc.Server, "getLatestLedger" | "getEvents">;
}

export async function fetchMarketplaceEvents(
  limit = 25,
  options: FetchMarketplaceEventsOptions = {}
): Promise<MarketplaceActivityEvent[]> {
  const contractId = (options.contractId ?? getMarketplaceContractId()).trim();
  if (!contractId) return [];

  const cappedLimit = Math.min(Math.max(1, Math.floor(limit)), 100);
  const network = options.network ?? getActiveNetwork();
  const server = options.rpcServer ?? getRpcServer(network);

  try {
    const latest = await server.getLatestLedger();
    const lookback = options.lookbackLedgers ?? 17_280;
    const startLedger = Math.max(1, latest.sequence - lookback);

    let response: rpc.Api.GetEventsResponse;
    try {
      response = await server.getEvents({
        startLedger,
        filters: [{ type: "contract", contractIds: [contractId] }],
        limit: cappedLimit,
      });
    } catch {
      const fallbackStart = Math.max(1, latest.sequence - 2_000);
      response = await server.getEvents({
        startLedger: fallbackStart,
        filters: [{ type: "contract", contractIds: [contractId] }],
        limit: cappedLimit,
      });
    }

    const parsed = (response.events ?? [])
      .map((ev) => parseMarketplaceRpcEvent(ev as RawMarketplaceRpcEvent, network))
      .filter((ev): ev is MarketplaceActivityEvent => ev !== null);

    return parsed
      .sort((a, b) => b.ledger - a.ledger)
      .slice(0, cappedLimit);
  } catch {
    return [];
  }
}
