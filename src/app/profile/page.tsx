"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigation } from "@/components/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  ExternalLink,
  StarIcon,
  Wallet,
  History,
  Settings,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { useStellarWallet } from "@/components/StellarProvider";
import {
  fetchMarketplaceEvents,
  filterWalletMarketplaceEvents,
  formatMarketplaceAmount,
  formatStellarAddress,
  getAccountExplorerUrl,
  getContractExplorerUrl,
  getMarketplaceContractId,
  getTxExplorerUrl,
  type MarketplaceActivityEvent,
} from "@/lib/stellar";

function describeActivityRow(
  event: MarketplaceActivityEvent,
  walletAddress: string | null
): {
  badgeLabel: string;
  badgeClass: string;
  headline: string;
  amountLabel: string | null;
} {
  const me = (walletAddress ?? "").toUpperCase();
  if (event.type === "PromptCreated") {
    return {
      badgeLabel: "Minted",
      badgeClass: "bg-indigo-600/20 text-indigo-300 border-indigo-500/40",
      headline: event.title
        ? `Minted "${event.title}" (#${event.promptId})`
        : `Minted Prompt #${event.promptId}`,
      amountLabel: null,
    };
  }
  if (event.type === "PromptListed") {
    return {
      badgeLabel: "Listed",
      badgeClass: "bg-sky-600/20 text-sky-300 border-sky-500/40",
      headline: `Listed Prompt #${event.promptId} for sale`,
      amountLabel:
        event.priceStroops !== undefined
          ? formatMarketplaceAmount(event.priceStroops, event.assetSymbol)
          : null,
    };
  }
  if (event.type === "PromptUnlisted") {
    return {
      badgeLabel: "Unlisted",
      badgeClass: "bg-zinc-700/40 text-zinc-300 border-zinc-600/40",
      headline: `Unlisted Prompt #${event.promptId}`,
      amountLabel: null,
    };
  }
  const isBuyer = event.buyer?.toUpperCase() === me;
  const isSeller = event.seller?.toUpperCase() === me;
  const badgeLabel = isBuyer ? "Purchased" : isSeller ? "Sold" : "Sale";
  const badgeClass = isBuyer
    ? "bg-emerald-600/20 text-emerald-300 border-emerald-500/40"
    : "bg-amber-600/20 text-amber-300 border-amber-500/40";
  const counterparty = isBuyer
    ? event.seller
      ? ` from ${formatStellarAddress(event.seller)}`
      : ""
    : event.buyer
      ? ` to ${formatStellarAddress(event.buyer)}`
      : "";
  return {
    badgeLabel,
    badgeClass,
    headline: `${badgeLabel} Prompt #${event.promptId}${counterparty}`,
    amountLabel:
      event.priceStroops !== undefined
        ? formatMarketplaceAmount(event.priceStroops, event.assetSymbol)
        : null,
  };
}

export default function ProfilePage() {
  const { address, balanceXlm, network, isConnected, isDemoMode, connect } =
    useStellarWallet();
  const contractId = getMarketplaceContractId();

  const [events, setEvents] = useState<MarketplaceActivityEvent[]>([]);
  const [loading, setLoading] = useState(false);

  const loadEvents = useCallback(async () => {
    if (!contractId || isDemoMode || !isConnected) {
      setEvents([]);
      return;
    }
    setLoading(true);
    try {
      const fetched = await fetchMarketplaceEvents(50, {
        contractId,
        network,
      });
      setEvents(fetched);
    } finally {
      setLoading(false);
    }
  }, [contractId, isDemoMode, isConnected, network]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const walletActivity = useMemo(
    () => filterWalletMarketplaceEvents(events, address),
    [events, address]
  );

  return (
    <div className="min-h-screen bg-gray-950 text-foreground flex flex-col">
      <Navigation />
      <main className="flex-1 container py-10">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-start gap-6 mb-8">
            <Avatar className="h-24 w-24">
              <AvatarImage src="/images/alex.sol.png" />
              <AvatarFallback>PH</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl font-bold">
                  {address ? formatStellarAddress(address) : "Creator.xlm"}
                </h1>
                {isDemoMode && (
                  <Badge variant="outline" className="border-amber-500/50 text-amber-300">
                    Demo Sandbox
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground">
                Stellar Soroban Prompt Creator
              </p>
              <div className="flex items-center gap-2 mt-2">
                <StarIcon className="h-4 w-4 fill-yellow-500 text-yellow-500" />
                <span>4.9 Rating</span>
                <span className="text-muted-foreground">• 50 Reviews</span>
              </div>
            </div>
            {!isConnected && <Button onClick={connect}>Connect Wallet</Button>}
          </div>

          <Tabs defaultValue="activity">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="activity">Activity</TabsTrigger>
              <TabsTrigger value="wallet">Wallet</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>

            <TabsContent value="activity" className="mt-6">
              <div className="grid gap-6">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="flex items-center gap-2">
                      <History className="h-5 w-5" />
                      On-Chain Soroban Activity
                    </CardTitle>
                    {isConnected && !isDemoMode && Boolean(contractId) && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        onClick={() => void loadEvents()}
                      >
                        <RefreshCw
                          className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}
                        />
                        Refresh
                      </Button>
                    )}
                  </CardHeader>
                  <CardContent>
                    {!isConnected ? (
                      <div className="rounded-lg border border-gray-800 bg-gray-900/60 p-6 text-center space-y-3">
                        <AlertCircle className="mx-auto h-8 w-8 text-muted-foreground" />
                        <p className="font-medium">
                          Connect your Stellar wallet to inspect on-chain marketplace activity
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Connect Freighter to query Soroban RPC events for your account.
                        </p>
                        <Button onClick={connect}>Connect Wallet</Button>
                      </div>
                    ) : isDemoMode || !contractId ? (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-6 space-y-2">
                        <div className="flex items-center gap-2 text-amber-300 font-medium">
                          <AlertCircle className="h-4 w-4" />
                          <span>
                            {isDemoMode
                              ? "Demo Mode Active — Sandbox State"
                              : "Marketplace Contract ID Not Configured"}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {isDemoMode
                            ? "You are browsing with a simulated demo account. Connect a live Freighter wallet and configure NEXT_PUBLIC_PROMPT_MARKETPLACE_CONTRACT_ID to stream live Soroban PromptMarketplaceContract events."
                            : "Set NEXT_PUBLIC_PROMPT_MARKETPLACE_CONTRACT_ID in your environment to query Soroban RPC getEvents for live PromptCreated, PromptListed, PromptUnlisted, and PromptSold activity."}
                        </p>
                      </div>
                    ) : loading && walletActivity.length === 0 ? (
                      <div className="py-8 text-center text-sm text-muted-foreground">
                        Querying Soroban RPC ({network.label}) for marketplace events…
                      </div>
                    ) : walletActivity.length === 0 ? (
                      <div className="rounded-lg border border-gray-800 bg-gray-900/50 p-6 text-center space-y-2">
                        <p className="font-medium">No on-chain marketplace events found yet</p>
                        <p className="text-sm text-muted-foreground">
                          Mint, list, or purchase a prompt on{" "}
                          <a
                            href={getContractExplorerUrl(contractId, network)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-foreground"
                          >
                            {formatStellarAddress(contractId)}
                          </a>{" "}
                          to see verified Soroban events here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {walletActivity.map((event) => {
                          const row = describeActivityRow(event, address);
                          const timeLabel = event.ledgerClosedAt
                            ? new Date(event.ledgerClosedAt).toLocaleString()
                            : `Ledger #${event.ledger}`;
                          return (
                            <div
                              key={event.id}
                              className="flex flex-wrap justify-between items-center gap-4 py-3 border-b border-gray-800 last:border-b-0"
                            >
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge
                                    variant="outline"
                                    className={row.badgeClass}
                                  >
                                    {row.badgeLabel}
                                  </Badge>
                                  <p className="font-medium">{row.headline}</p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                  <span>{timeLabel}</span>
                                  <span>•</span>
                                  <span>Ledger #{event.ledger}</span>
                                  {event.txHash && (
                                    <>
                                      <span>•</span>
                                      <a
                                        href={getTxExplorerUrl(event.txHash, network)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                                      >
                                        Stellar Expert
                                        <ExternalLink className="h-3.5 w-3.5" />
                                      </a>
                                    </>
                                  )}
                                </div>
                              </div>
                              {row.amountLabel && <Badge>{row.amountLabel}</Badge>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="wallet" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Wallet className="h-5 w-5" />
                    Stellar Wallet Details
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-6">
                    <div>
                      <p className="text-sm text-muted-foreground">Network</p>
                      <p className="font-medium">{network.label}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Connected Stellar Account
                      </p>
                      <p className="font-mono text-sm break-all">
                        {address || "Not connected"}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Balance</p>
                      <p className="text-2xl font-bold">{balanceXlm} XLM</p>
                    </div>
                    {address ? (
                      <Button asChild className="w-full" variant="outline">
                        <a
                          href={getAccountExplorerUrl(address, network)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View on Stellar Expert
                          <ExternalLink className="ml-2 h-4 w-4" />
                        </a>
                      </Button>
                    ) : (
                      <Button className="w-full" onClick={connect}>
                        Connect Freighter Wallet
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="settings" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Settings className="h-5 w-5" />
                    Account Settings
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium">
                        Display Name
                      </label>
                      <input
                        type="text"
                        title="Display Name"
                        placeholder="Enter Display Name"
                        className="w-full mt-1 px-3 py-2 border border-gray-800 bg-gray-900 rounded-md"
                        defaultValue="Creator.xlm"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">
                        Email Notifications
                      </label>
                      <div className="mt-2 space-y-2">
                        <label className="flex items-center gap-2">
                          <input type="checkbox" defaultChecked />
                          <span>New prompt purchases</span>
                        </label>
                        <label className="flex items-center gap-2">
                          <input type="checkbox" defaultChecked />
                          <span>New reviews</span>
                        </label>
                      </div>
                    </div>
                    <Button>Save Changes</Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
}
