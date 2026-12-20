"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useCallback } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { useStellarWallet } from "@/components/StellarProvider";
import { getTxExplorerUrl, listPromptOnChain } from "@/lib/stellar";

interface Prompt {
  _id: string;
  title: string;
  content: string;
  price: number;
  category: string;
  image: string;
  rating: number;
  owner: {
    username: string;
    walletAddress: string;
  };
  promptTokenId: number;
  createdAt: string;
}

export function PromptListings() {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sellingPromptId, setSellingPromptId] = useState<number | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const { address, isDemoMode, network, connect } = useStellarWallet();

  const fetchUserPrompts = useCallback(async () => {
    if (!address) {
      setPrompts([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const response = await fetch(`/api/prompts?walletAddress=${address}`);
      if (!response.ok) {
        setPrompts([]);
        return;
      }
      const data = await response.json();
      setPrompts(Array.isArray(data) ? data : []);
    } catch {
      setPrompts([]);
    } finally {
      setIsLoading(false);
    }
  }, [address]);

  useEffect(() => {
    fetchUserPrompts();
  }, [fetchUserPrompts]);

  const handleListForSale = async (prompt: Prompt) => {
    if (!address) {
      await connect();
      return;
    }

    if (!prompt.promptTokenId) {
      alert("Invalid prompt ID");
      return;
    }

    setSellingPromptId(prompt.promptTokenId);
    setLastTxHash(null);
    setStatusMessage("Submitting list_prompt to Stellar Soroban...");

    try {
      const result = await listPromptOnChain({
        creator: address,
        promptId: prompt.promptTokenId,
        priceXlm: prompt.price,
        isDemoMode,
      });

      setLastTxHash(result.txHash);
      setStatusMessage(
        result.simulated
          ? `Prompt #${prompt.promptTokenId} listed in Demo Mode!`
          : `Prompt #${prompt.promptTokenId} listed on Stellar Soroban!`
      );
      await fetchUserPrompts();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to list prompt";
      setStatusMessage(`Transaction failed: ${msg}`);
    } finally {
      setSellingPromptId(null);
    }
  };

  if (!address) {
    return (
      <div className="text-center p-8 space-y-4">
        <p className="text-gray-400">
          Connect your Stellar Freighter wallet to view and list your prompts.
        </p>
        <Button onClick={connect}>Connect Stellar Wallet</Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-purple-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-center text-red-400 bg-red-950/40 rounded-lg">
        {error}
      </div>
    );
  }

  if (prompts.length === 0) {
    return (
      <div className="text-center p-8 text-gray-400">
        No prompts found for this Stellar address yet. Create your first prompt
        above!
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {statusMessage && (
        <div className="p-3 bg-purple-950/40 border border-purple-800/60 rounded-lg text-sm text-purple-200">
          <p>{statusMessage}</p>
          {lastTxHash && (
            <a
              href={getTxExplorerUrl(lastTxHash, network)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-purple-400 hover:text-purple-200 mt-1"
            >
              <span>
                Tx: {lastTxHash.slice(0, 12)}...{lastTxHash.slice(-8)}
              </span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {prompts.map((prompt) => (
        <Card key={prompt._id}>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="w-full md:w-1/4">
                <img
                  src={prompt.image}
                  alt={prompt.title}
                  className="w-full h-48 object-cover rounded-lg"
                />
              </div>
              <div className="flex-1">
                <div className="flex items-start justify-between">
                  <h3 className="text-xl font-semibold">{prompt.title}</h3>
                  <div className="flex gap-2">
                    <Badge className="bg-purple-500">
                      Rating: {prompt.rating}/5
                    </Badge>
                    <Badge className="bg-blue-500">
                      Prompt ID: #{prompt.promptTokenId || 0}
                    </Badge>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground mt-2 mb-4">
                  {prompt.content}
                </p>
                <div className="flex flex-wrap gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Category: </span>
                    <span className="font-medium">{prompt.category}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Price: </span>
                    <span className="font-medium">{prompt.price} XLM</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Created: </span>
                    <span className="font-medium">
                      {new Date(prompt.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex md:flex-col gap-2 self-end md:self-center">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleListForSale(prompt)}
                  disabled={sellingPromptId === prompt.promptTokenId}
                >
                  {sellingPromptId === prompt.promptTokenId && (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  )}
                  {sellingPromptId === prompt.promptTokenId
                    ? "Listing..."
                    : "List for Sale"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
