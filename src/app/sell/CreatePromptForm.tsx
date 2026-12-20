"use client";

import { useState, ChangeEvent, FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  Coins,
  ExternalLink,
  Wand2,
  Loader2,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useStellarWallet } from "@/components/StellarProvider";
import { createPromptOnChain, getTxExplorerUrl } from "@/lib/stellar";
import { improvePrompt } from "@/lib/api";

interface FormData {
  image: string;
  title: string;
  content: string;
  category: string;
  price: string;
  rating: string;
}

export function CreatePromptForm() {
  const { address, isDemoMode, network, connect } = useStellarWallet();

  const [formData, setFormData] = useState<FormData>({
    image: "",
    title: "",
    content: "",
    category: "",
    price: "15",
    rating: "5",
  });

  const [errors, setErrors] = useState<{ [key: string]: string | null }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isImproving, setIsImproving] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [transactionStep, setTransactionStep] = useState<
    "idle" | "soroban" | "database" | "complete" | "error"
  >("idle");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleImprovePrompt = async () => {
    if (!formData.content.trim()) {
      alert("Please enter some content first before improving it.");
      return;
    }

    setIsImproving(true);
    try {
      const improvedContent = await improvePrompt(formData.content, "text");
      if (improvedContent && improvedContent !== formData.content) {
        setFormData((prev) => ({ ...prev, content: improvedContent }));
        if (errors.content) {
          setErrors((prev) => ({ ...prev, content: null }));
        }
      } else {
        alert(
          "Unable to improve the prompt right now. Please try again or modify it manually."
        );
      }
    } catch (error) {
      console.error("Error improving prompt:", error);
      alert("Failed to improve prompt. Please try again.");
    } finally {
      setIsImproving(false);
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleCategoryChange = (value: string) => {
    setFormData((prev) => ({ ...prev, category: value }));
    if (errors.category) {
      setErrors((prev) => ({ ...prev, category: null }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: { [key: string]: string } = {};

    if (!formData.image.trim()) newErrors.image = "Image URL is required";
    if (!formData.title.trim()) newErrors.title = "Title is required";
    if (formData.title.length < 3)
      newErrors.title = "Title must be at least 3 characters";
    if (!formData.content.trim()) newErrors.content = "Content is required";
    if (formData.content.length < 10)
      newErrors.content = "Content must be at least 10 characters";
    if (!formData.category) newErrors.category = "Category is required";
    if (!formData.price) newErrors.price = "Price is required";
    if (isNaN(Number(formData.price)) || Number(formData.price) <= 0) {
      newErrors.price = "Price must be a positive XLM amount";
    }
    if (!formData.rating) newErrors.rating = "Rating is required";
    if (Number(formData.rating) < 1 || Number(formData.rating) > 5) {
      newErrors.rating = "Rating must be between 1 and 5";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!address) {
      await connect();
      return;
    }

    if (!validateForm()) return;

    setIsSubmitting(true);
    setTransactionStep("soroban");
    setStatusMessage("Submitting create_prompt to Stellar Soroban...");
    setTxHash(null);

    try {
      const chainResult = await createPromptOnChain({
        creator: address,
        metadataUri: formData.image,
        title: formData.title,
        category: formData.category,
        isDemoMode,
      });

      setTxHash(chainResult.txHash);
      setTransactionStep("database");
      setStatusMessage("Saving prompt metadata...");

      try {
        const response = await fetch("/api/prompts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image: formData.image,
            title: formData.title,
            content: formData.content,
            category: formData.category,
            price: Number(formData.price),
            rating: Number(formData.rating),
            walletAddress: address,
            transactionHash: chainResult.txHash,
          }),
        });
        if (!response.ok) {
          console.warn("Optional MongoDB index save skipped");
        }
      } catch {
        // On-chain registration succeeded even if local MongoDB is not running
      }

      setFormData({
        image: "",
        title: "",
        content: "",
        category: "",
        price: "15",
        rating: "5",
      });
      setTransactionStep("complete");
      setStatusMessage(
        chainResult.simulated
          ? "Prompt created in Stellar Testnet Demo Mode!"
          : "Prompt registered on Stellar Soroban!"
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Transaction failed";
      console.error("Error creating prompt:", error);
      setTransactionStep("error");
      setStatusMessage(`Failed: ${message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {transactionStep !== "idle" && statusMessage && (
        <div
          className={`p-4 rounded-lg border ${
            transactionStep === "error"
              ? "bg-red-950/40 border-red-800 text-red-200"
              : "bg-purple-950/40 border-purple-800 text-purple-200"
          }`}
        >
          <p className="text-sm">{statusMessage}</p>
          {txHash && (
            <a
              href={getTxExplorerUrl(txHash, network)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-purple-400 hover:text-purple-200 mt-1"
            >
              <span>
                Tx: {txHash.slice(0, 12)}...{txHash.slice(-8)}
              </span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <label className="text-sm font-medium">Image / Metadata URI</label>
          <Input
            placeholder="https://... or ipfs://..."
            name="image"
            value={formData.image}
            onChange={handleChange}
            className={`${errors.image ? "border-red-500" : "border-purple-400"} bg-gray-900/60 border-gray-800 text-foreground placeholder:text-gray-500`}
            disabled={isSubmitting}
          />
          {errors.image && (
            <p className="text-sm text-red-500 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              {errors.image}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Title</label>
          <Input
            placeholder="Enter prompt title"
            name="title"
            value={formData.title}
            onChange={handleChange}
            className={`${errors.title ? "border-red-500" : "border-purple-400"} bg-gray-900/60 border-gray-800 text-foreground placeholder:text-gray-500`}
            disabled={isSubmitting}
          />
          {errors.title && (
            <p className="text-sm text-red-500 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              {errors.title}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium">Content</label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleImprovePrompt}
            disabled={isSubmitting || isImproving || !formData.content.trim()}
            className="flex items-center gap-2 text-purple-300 border-purple-700 hover:bg-purple-950"
          >
            {isImproving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            {isImproving ? "Improving..." : "Improve Prompt"}
          </Button>
        </div>
        <Textarea
          placeholder="Enter prompt content..."
          name="content"
          value={formData.content}
          onChange={handleChange}
          className={`${errors.content ? "border-red-500" : "border-purple-400"} bg-gray-900/60 border-gray-800 text-foreground placeholder:text-gray-500`}
          rows={4}
          disabled={isSubmitting}
        />
        {errors.content && (
          <p className="text-sm text-red-500 flex items-center gap-1">
            <AlertCircle className="h-3 w-3" />
            {errors.content}
          </p>
        )}
        <p className="text-xs text-gray-500">
          Use &ldquo;Improve Prompt&rdquo; to refine your prompt with AI before
          minting on Stellar Soroban.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <label className="text-sm font-medium">Category</label>
          <Select
            value={formData.category}
            onValueChange={handleCategoryChange}
            disabled={isSubmitting}
          >
            <SelectTrigger
              className={`${errors.category ? "border-red-500" : "border-purple-400"} bg-gray-900/60 border-gray-800 text-foreground`}
            >
              <SelectValue placeholder="Select category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Marketing">Marketing</SelectItem>
              <SelectItem value="Creative Writing">Creative Writing</SelectItem>
              <SelectItem value="Programming">Programming</SelectItem>
              <SelectItem value="Music">Music</SelectItem>
              <SelectItem value="Gaming">Gaming</SelectItem>
              <SelectItem value="Other">Other</SelectItem>
            </SelectContent>
          </Select>
          {errors.category && (
            <p className="text-sm text-red-500 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              {errors.category}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Price (XLM)</label>
          <div className="relative">
            <Coins className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="number"
              placeholder="15"
              name="price"
              value={formData.price}
              onChange={handleChange}
              step="0.1"
              min={0.1}
              max={100000}
              className={`pl-9 ${errors.price ? "border-red-500" : "border-purple-400"} bg-gray-900/60 border-gray-800 text-foreground placeholder:text-gray-500`}
              disabled={isSubmitting}
            />
          </div>
          {errors.price && (
            <p className="text-sm text-red-500 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              {errors.price}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Quality Rating (1-5)</label>
        <Input
          type="number"
          placeholder="5"
          name="rating"
          value={formData.rating}
          onChange={handleChange}
          min="1"
          max="5"
          className={`${errors.rating ? "border-red-500" : "border-purple-400"} bg-gray-900/60 border-gray-800 text-foreground placeholder:text-gray-500`}
          disabled={isSubmitting}
        />
        {errors.rating && (
          <p className="text-sm text-red-500 flex items-center gap-1">
            <AlertCircle className="h-3 w-3" />
            {errors.rating}
          </p>
        )}
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {!address
          ? "Connect Stellar Wallet to Create Prompt"
          : isSubmitting
            ? "Creating on Stellar Soroban..."
            : "Create Prompt on Stellar"}
      </Button>
    </form>
  );
}
