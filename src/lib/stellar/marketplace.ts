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
  version: number;
}

export interface OnChainPromptRevision {
  version: number;
  metadataUri: string;
  title: string;
  category: string;
  updatedAt: number;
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
      version: Number(item.version ?? 1),
    }));
  } catch {
    return [];
  }
}

export async function updatePromptOnChain(params: {
  owner: string;
  promptId: number;
  metadataUri: string;
  title: string;
  category: string;
  isDemoMode: boolean;
}): Promise<SorobanTxResult> {
  const contractId = getMarketplaceContractId();
  if (params.isDemoMode || !contractId) {
    return submitSorobanOperation({
      sourceAddress: params.owner,
      operation: {} as xdr.Operation,
      isDemoMode: true,
    });
  }

  const contract = new Contract(contractId);
  const operation = contract.call(
    "update_prompt",
    new Address(params.owner).toScVal(),
    nativeToScVal(BigInt(params.promptId), { type: "u64" }),
    nativeToScVal(params.metadataUri, { type: "string" }),
    nativeToScVal(params.title, { type: "string" }),
    nativeToScVal(params.category, { type: "string" })
  );

  return submitSorobanOperation({
    sourceAddress: params.owner,
    operation,
    isDemoMode: false,
  });
}

export async function fetchPromptRevisionsOnChain(
  promptId: number
): Promise<OnChainPromptRevision[]> {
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
          "get_prompt_revisions",
          nativeToScVal(BigInt(promptId), { type: "u64" })
        )
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim) || !sim.result?.retval) return [];
    const decoded = scValToNative(sim.result.retval);
    if (!Array.isArray(decoded)) return [];

    return decoded.map((rev: Record<string, unknown>) => ({
      version: Number(rev.version ?? 1),
      metadataUri: String(rev.metadata_uri ?? ""),
      title: String(rev.title ?? ""),
      category: String(rev.category ?? ""),
      updatedAt: Number(rev.updated_at ?? 0),
    }));
  } catch {
    return [];
  }
}
