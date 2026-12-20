"use client";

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
} from "lucide-react";
import { useStellarWallet } from "@/components/StellarProvider";
import { formatStellarAddress, getAccountExplorerUrl } from "@/lib/stellar";

export default function ProfilePage() {
  const { address, balanceXlm, network, isConnected, connect } =
    useStellarWallet();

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
              <h1 className="text-3xl font-bold">
                {address ? formatStellarAddress(address) : "Creator.xlm"}
              </h1>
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
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <History className="h-5 w-5" />
                      Recent Activity
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center py-2 border-b">
                        <div>
                          <p className="font-medium">
                            Purchased &ldquo;SEO Content Optimizer&rdquo;
                          </p>
                          <p className="text-sm text-muted-foreground">
                            2 days ago • Settled on Stellar
                          </p>
                        </div>
                        <Badge>18 XLM</Badge>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b">
                        <div>
                          <p className="font-medium">
                            Sold &ldquo;Creative Story Generator&rdquo;
                          </p>
                          <p className="text-sm text-muted-foreground">
                            5 days ago • Settled on Stellar
                          </p>
                        </div>
                        <Badge>25 XLM</Badge>
                      </div>
                    </div>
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
