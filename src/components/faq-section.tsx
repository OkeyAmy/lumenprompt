"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

export default function FaqSection() {
	const [openIndex, setOpenIndex] = useState<number | null>(0);

	const faqs = [
		{
			question: "What is LumenPrompt?",
			answer:
				"LumenPrompt is a Stellar-native AI prompt marketplace where creators register and monetize prompts via Soroban smart contracts and users discover high-quality prompts for text, image, and code generation.",
		},
		{
			question: "How do I sell my prompts on LumenPrompt?",
			answer:
				"Connect your Stellar Freighter wallet, create a prompt on the Sell page, and list it in XLM on the LumenPrompt Soroban smart contract. When someone purchases your prompt, 99% settles directly to your Stellar account.",
		},
		{
			question: "What payment methods do you accept?",
			answer:
				"All prompt purchases settle natively on Stellar via SEP-41 tokens (XLM and Stellar USDC) with near-instant finality (~5 seconds) and sub-cent transaction fees.",
		},
		{
			question: "How does the Stellar Wave Program integration work?",
			answer:
				"LumenPrompt is built as an open-source Stellar ecosystem project with Soroban smart contracts, transparent on-chain fee splits, and community-driven governance.",
		},
		{
			question: "Can I request a custom prompt?",
			answer:
				"Yes! You can request custom prompts from our top creators. Simply browse creator profiles, find someone whose style matches your needs, and send them a custom request with your requirements.",
		},
	];

	return (
		<section className="py-16 bg-gray-950">
			<div className="container">
				<h2 className="text-2xl font-bold text-center mb-12 text-foreground">
					Frequently Asked Questions
				</h2>

				<div className="max-w-3xl mx-auto divide-y divide-gray-800">
					{faqs.map((faq, index) => (
						<div key={index} className="py-5">
							<button
								onClick={() => setOpenIndex(openIndex === index ? null : index)}
								className="flex w-full items-center justify-between text-left"
							>
								<h3 className="text-lg font-medium">{faq.question}</h3>
								<ChevronDown
									className={`size-5 transition-transform ${
										openIndex === index ? "rotate-180" : ""
									}`}
								/>
							</button>

							{openIndex === index && (
								<div className="mt-3 text-gray-400">
									<p>{faq.answer}</p>
								</div>
							)}
						</div>
					))}
				</div>
			</div>
		</section>
	);
}
