"use client";

import { Navigation } from "@/components/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import {
  StarIcon,
  Filter,
  Search,
  Eye,
  ShoppingCart,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useStellarWallet } from "@/components/StellarProvider";
import { buyPromptOnChain, getTxExplorerUrl } from "@/lib/stellar";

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

const FALLBACK_PROMPTS: Prompt[] = [
  {
    _id: "sample-1",
    title: "Soroban Smart Contract Security Auditor",
    content:
      "Analyze Rust Soroban smart contracts for authorization gaps, storage TTL issues, integer overflows, and SEP-41 token edge cases.",
    price: 25,
    category: "Programming",
    image: "/browse/code-snippet.png",
    rating: 4.9,
    owner: {
      username: "soroban_dev.xlm",
      walletAddress:
        "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    },
    promptTokenId: 1,
    createdAt: new Date().toISOString(),
  },
  {
    _id: "sample-2",
    title: "High-Converting SaaS Launch Copywriter",
    content:
      "Generate hero sections, feature breakdowns, and launch threads tailored for Web3 and developer tools with crisp value propositions.",
    price: 15,
    category: "Marketing",
    image: "/browse/ad-copy.png",
    rating: 4.8,
    owner: {
      username: "growth_craft.xlm",
      walletAddress:
        "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    },
    promptTokenId: 2,
    createdAt: new Date().toISOString(),
  },
  {
    _id: "sample-3",
    title: "Cinematic Sci-Fi Worldbuilding Engine",
    content:
      "Construct rich orbital habitats, faction histories, and character arcs with consistent lore rules and visual scene prompts.",
    price: 12,
    category: "Creative Writing",
    image: "/browse/creative-story.png",
    rating: 4.7,
    owner: {
      username: "nova_scribe.xlm",
      walletAddress:
        "GDQP2KPQGKIHYJGXNUIYOMHARUARCA7DJT5FO2FFOOKY3B2WSQHG4W37",
    },
    promptTokenId: 3,
    createdAt: new Date().toISOString(),
  },
];

export default function BrowsePage() {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [priceRange, setPriceRange] = useState([0, 100]);
  const [selectedPrompt, setSelectedPrompt] = useState<Prompt | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [buyingPromptId, setBuyingPromptId] = useState<number | null>(null);
  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);

  const { address, isDemoMode, network, connect } = useStellarWallet();

  useEffect(() => {
    fetchPrompts();
  }, []);

  const fetchPrompts = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const response = await fetch("/api/prompts");
      if (!response.ok) {
        setPrompts(FALLBACK_PROMPTS);
        return;
      }
      const data = await response.json();
      if (Array.isArray(data) && data.length > 0) {
        setPrompts(data);
      } else {
        setPrompts(FALLBACK_PROMPTS);
      }
    } catch {
      setPrompts(FALLBACK_PROMPTS);
    } finally {
      setIsLoading(false);
    }
  };

  const buyPrompt = async (prompt: Prompt) => {
    if (!address) {
      await connect();
      return;
    }

    if (!prompt.promptTokenId) {
      alert("Invalid prompt ID");
      return;
    }

    if (prompt.owner.walletAddress.toLowerCase() === address.toLowerCase()) {
      alert("You cannot buy your own prompt");
      return;
    }

    setBuyingPromptId(prompt.promptTokenId);
    setTxStatus("Submitting Soroban buy_prompt transaction...");
    setLastTxHash(null);

    try {
      const result = await buyPromptOnChain({
        buyer: address,
        promptId: prompt.promptTokenId,
        isDemoMode,
      });

      setLastTxHash(result.txHash);
      setTxStatus(
        result.simulated
          ? "Simulated Stellar Testnet settlement complete (Demo Mode)."
          : "Prompt purchased on Stellar Soroban!"
      );

      setTimeout(() => {
        setBuyingPromptId(null);
      }, 1500);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to purchase prompt";
      console.error("Error buying prompt:", err);
      setTxStatus(`Transaction failed: ${message}`);
      setBuyingPromptId(null);
    }
  };

  const openModal = (prompt: Prompt) => {
    setSelectedPrompt(prompt);
    setTxStatus(null);
    setLastTxHash(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedPrompt(null);
    setTxStatus(null);
    setLastTxHash(null);
  };

  const isOwnPrompt = (prompt: Prompt) =>
    Boolean(
      address &&
        prompt.owner.walletAddress.toLowerCase() === address.toLowerCase()
    );

  const filteredPrompts = prompts
    .filter((prompt) => {
      const matchesSearch =
        prompt.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        prompt.content.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory =
        !selectedCategory ||
        selectedCategory === "all" ||
        prompt.category === selectedCategory;
      const matchesPrice =
        prompt.price >= priceRange[0] && prompt.price <= priceRange[1];

      return matchesSearch && matchesCategory && matchesPrice;
    })
    .sort((a, b) => {
      if (sortBy === "price-low") return a.price - b.price;
      if (sortBy === "price-high") return b.price - a.price;
      if (sortBy === "popular") return b.rating - a.rating;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  return (
    <div className="min-h-screen flex flex-col bg-gray-950 text-foreground">
      <Navigation />
      <main className="flex-1 container py-10">
        <div className="flex flex-col md:flex-row gap-10">
          {/* Filters Sidebar */}
          <aside className="w-full md:w-72 space-y-6">
            <div className="space-y-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Filter className="h-5 w-5" />
                Filters
              </h2>
              <div className="space-y-2">
                <label className="text-sm font-medium">Category</label>
                <Select
                  value={selectedCategory}
                  onValueChange={setSelectedCategory}
                >
                  <SelectTrigger className="bg-gray-900/60 border-gray-800 text-white">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-900 border-gray-800 text-white">
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="Creative Writing">
                      Creative Writing
                    </SelectItem>
                    <SelectItem value="Programming">Programming</SelectItem>
                    <SelectItem value="Marketing">Marketing</SelectItem>
                    <SelectItem value="Music">Music</SelectItem>
                    <SelectItem value="Gaming">Gaming</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Price Range (XLM)</label>
                <Slider
                  value={priceRange}
                  onValueChange={setPriceRange}
                  max={100}
                  step={1}
                />
                <div className="flex justify-between text-sm text-gray-400">
                  <span>{priceRange[0]} XLM</span>
                  <span>{priceRange[1]} XLM</span>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Sort By</label>
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="bg-gray-900/60 border-gray-800 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-900 border-gray-800 text-white">
                    <SelectItem value="recent">Most Recent</SelectItem>
                    <SelectItem value="popular">Most Popular</SelectItem>
                    <SelectItem value="price-low">
                      Price: Low to High
                    </SelectItem>
                    <SelectItem value="price-high">
                      Price: High to Low
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </aside>

          {/* Prompts Grid */}
          <div className="flex-1 space-y-6">
            <div className="flex items-center gap-3">
              <Input
                placeholder="Search prompts..."
                className="max-w-md bg-gray-900/60 border-gray-800 text-white placeholder:text-gray-500"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <Button className="bg-primary hover:bg-primary/90">
                <Search className="mr-2 h-4 w-4" />
                Search
              </Button>
            </div>

            {isLoading ? (
              <div className="flex justify-center items-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-purple-500" />
              </div>
            ) : error ? (
              <div className="text-center text-red-500 p-4">{error}</div>
            ) : filteredPrompts.length === 0 ? (
              <div className="text-center text-gray-400 p-4">
                No prompts found matching your criteria.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredPrompts.map((prompt) => (
                  <Card
                    key={prompt._id}
                    className="group relative overflow-hidden transition-all hover:shadow-lg bg-gray-900 border-gray-800"
                  >
                    <div className="aspect-video relative overflow-hidden">
                      <img
                        src={prompt.image}
                        alt={prompt.title}
                        className="object-cover w-full h-full transition-transform group-hover:scale-105"
                      />
                      <Badge className="absolute top-2 right-2">
                        {prompt.category}
                      </Badge>
                      {isOwnPrompt(prompt) && (
                        <Badge className="absolute top-2 left-2 bg-green-600">
                          Your Prompt
                        </Badge>
                      )}
                    </div>
                    <CardContent className="p-4">
                      <h3 className="font-semibold">{prompt.title}</h3>
                      <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                        {prompt.content}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <div className="flex items-center gap-1 text-yellow-500">
                          <StarIcon className="h-4 w-4 fill-current" />
                          <span className="text-sm">{prompt.rating}</span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Seller: {prompt.owner.username}
                        </p>
                      </div>
                    </CardContent>
                    <CardFooter className="p-4 pt-0 flex justify-between items-center">
                      <span className="text-lg font-bold">
                        {prompt.price} XLM
                      </span>
                      <Button
                        className="bg-primary hover:bg-primary/90"
                        onClick={() => openModal(prompt)}
                      >
                        <Eye className="mr-2 h-4 w-4" />
                        View Details
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Prompt Detail Modal */}
        {isModalOpen && selectedPrompt && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-950 border border-gray-800 rounded-lg shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-auto">
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <h2 className="text-2xl font-bold">{selectedPrompt.title}</h2>
                  <button
                    onClick={closeModal}
                    className="text-muted-foreground hover:text-foreground"
                    aria-label="Close modal"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                  </button>
                </div>

                <div className="aspect-video mb-4 rounded-lg overflow-hidden">
                  <img
                    src={selectedPrompt.image}
                    alt={selectedPrompt.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex items-center justify-between mb-4">
                  <Badge className="bg-black/60 text-white">
                    {selectedPrompt.category}
                  </Badge>
                  <div className="flex items-center gap-1 text-yellow-500">
                    <StarIcon className="h-4 w-4 fill-current" />
                    <span>{selectedPrompt.rating}</span>
                  </div>
                </div>

                <div className="mb-4">
                  <h3 className="text-lg font-semibold mb-2">Description</h3>
                  <p className="text-muted-foreground">
                    {selectedPrompt.content}
                  </p>
                </div>

                <div className="mb-6">
                  <h3 className="text-lg font-semibold mb-2">Seller</h3>
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-full bg-primary/20 text-primary flex items-center justify-center font-semibold">
                      {selectedPrompt.owner.username.charAt(0).toUpperCase()}
                    </div>
                    <span>{selectedPrompt.owner.username}</span>
                  </div>
                </div>

                {txStatus && (
                  <div className="mb-6 p-4 bg-purple-950/40 border border-purple-800/60 rounded-lg space-y-1">
                    <p className="text-sm text-purple-200">{txStatus}</p>
                    {lastTxHash && (
                      <a
                        href={getTxExplorerUrl(lastTxHash, network)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-purple-400 hover:text-purple-200"
                      >
                        <span>
                          Tx: {lastTxHash.slice(0, 12)}...{lastTxHash.slice(-8)}
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-2xl font-bold">
                      {selectedPrompt.price} XLM
                    </span>
                    <p className="text-xs text-gray-400">
                      99% to creator • 1% Soroban protocol fee
                    </p>
                  </div>
                  <Button
                    size="lg"
                    className="bg-primary hover:bg-primary/90"
                    onClick={() => buyPrompt(selectedPrompt)}
                    disabled={
                      buyingPromptId === selectedPrompt.promptTokenId ||
                      isOwnPrompt(selectedPrompt)
                    }
                    variant={isOwnPrompt(selectedPrompt) ? "outline" : "default"}
                  >
                    {buyingPromptId === selectedPrompt.promptTokenId && (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    )}
                    <ShoppingCart className="mr-2 h-4 w-4" />
                    {!address
                      ? "Connect Wallet"
                      : isOwnPrompt(selectedPrompt)
                        ? "Your Prompt"
                        : buyingPromptId === selectedPrompt.promptTokenId
                          ? "Settling on Stellar..."
                          : "Buy with XLM"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
