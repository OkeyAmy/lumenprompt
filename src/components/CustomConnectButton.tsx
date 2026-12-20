"use client";

import { useState } from "react";
import {
  Copy,
  Check,
  ExternalLink,
  Loader2,
  LogOut,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStellarWallet } from "@/components/StellarProvider";
import {
  formatStellarAddress,
  getAccountExplorerUrl,
} from "@/lib/stellar";

export const CustomConnectButton = () => {
  const {
    address,
    isConnected,
    isDemoMode,
    isConnecting,
    hasFreighter,
    balanceXlm,
    network,
    connect,
    connectDemo,
    disconnect,
  } = useStellarWallet();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!address) return;
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleExplorer = () => {
    if (!address) return;
    window.open(getAccountExplorerUrl(address, network), "_blank", "noopener,noreferrer");
  };

  if (isConnected && address) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="ml-auto font-semibold border-purple-700/70 bg-purple-950/30 text-purple-200 hover:bg-purple-900/40 hover:text-white"
          >
            <Wallet className="mr-2 h-4 w-4 text-purple-400" />
            <span className="font-mono text-xs sm:text-sm">
              {formatStellarAddress(address)}
            </span>
            {isDemoMode && (
              <span className="ml-2 rounded bg-purple-600/30 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-purple-200">
                Demo
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-64 bg-gray-900 text-white border-gray-800"
        >
          <DropdownMenuLabel className="space-y-1">
            <div className="flex items-center justify-between text-xs text-gray-400">
              <span>{network.label}</span>
              <span>{balanceXlm} XLM</span>
            </div>
            <div className="font-mono text-xs text-purple-300">
              {formatStellarAddress(address)}
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="bg-gray-800" />
          <DropdownMenuItem
            onClick={handleCopy}
            className="cursor-pointer hover:bg-gray-800"
          >
            {copied ? (
              <Check className="mr-2 h-4 w-4 text-green-400" />
            ) : (
              <Copy className="mr-2 h-4 w-4" />
            )}
            <span>{copied ? "Copied!" : "Copy Stellar Address"}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={handleExplorer}
            className="cursor-pointer hover:bg-gray-800"
          >
            <ExternalLink className="mr-2 h-4 w-4" />
            <span>View on Stellar Expert</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator className="bg-gray-800" />
          <DropdownMenuItem
            onClick={disconnect}
            className="cursor-pointer text-red-400 hover:bg-gray-800 hover:text-red-300"
          >
            <LogOut className="mr-2 h-4 w-4" />
            <span>Disconnect</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        onClick={connect}
        disabled={isConnecting}
        className="font-semibold border-purple-700/70 bg-purple-950/30 text-purple-200 hover:bg-purple-900/40 hover:text-white"
      >
        {isConnecting ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Wallet className="mr-2 h-4 w-4 text-purple-400" />
        )}
        <span>
          {isConnecting
            ? "Connecting..."
            : hasFreighter
              ? "Connect Freighter"
              : "Connect Stellar"}
        </span>
      </Button>
      {!hasFreighter && (
        <Button
          variant="ghost"
          size="sm"
          onClick={connectDemo}
          className="hidden sm:inline-flex text-xs text-purple-300 hover:text-white hover:bg-purple-900/30"
          title="Connect with a Stellar Testnet demo address"
        >
          <Sparkles className="mr-1 h-3.5 w-3.5" />
          Demo
        </Button>
      )}
    </div>
  );
};
