"use client";
import {
  Bell,
  Menu,
  Mic,
  Search,
  User,
  Video,
  PlaySquare,
  Crown,
  Sparkles,
  Sun,
  Moon,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "./ui/dropdown-menu";
import { Avatar, AvatarImage, AvatarFallback } from "./ui/avatar";
import Channeldialogue from "@/components/Channeldialogue";
import { useUser } from "@/lib/AuthContext";
import { useTheme } from "next-themes";
import { toast } from "sonner";

const TIER_BADGES: Record<string, { bg: string; text: string; iconColor: string }> = {
  Free: {
    bg: "bg-gray-100 dark:bg-zinc-800",
    text: "text-gray-700 dark:text-zinc-200",
    iconColor: "text-gray-500 dark:text-zinc-400",
  },
  Bronze: {
    bg: "bg-amber-100 dark:bg-amber-950/60",
    text: "text-amber-900 dark:text-amber-300",
    iconColor: "text-amber-700 dark:text-amber-400",
  },
  Silver: {
    bg: "bg-slate-200 dark:bg-slate-800",
    text: "text-slate-800 dark:text-slate-200",
    iconColor: "text-slate-700 dark:text-slate-300",
  },
  Gold: {
    bg: "bg-yellow-100 dark:bg-yellow-950/60",
    text: "text-yellow-900 dark:text-yellow-300",
    iconColor: "text-yellow-600 dark:text-yellow-400",
  },
};

const Header = ({ onMenuClick }: any) => {
  const {
    user,
    logout,
    updateUserTheme,
    setIsSignInModalOpen,
    isLoading,
  } = useUser();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogeopen, setIsDialogeopen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (router.pathname === "/search" && typeof router.query.q === "string") {
      setSearchQuery(router.query.q);
    }
  }, [router.pathname, router.query.q]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      toast.info("Voice search is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim()) {
        setSearchQuery(transcript.trim());
        router.push(`/search?q=${encodeURIComponent(transcript.trim())}`);
      }
    };
    recognition.onerror = () => {
      toast.error("Could not capture voice input.");
    };
    recognition.start();
    toast.info("Listening for search query...");
  };

  const handleThemeToggle = async () => {
    const current = resolvedTheme === "light" ? "light" : "dark";
    const next = current === "light" ? "dark" : "light";
    setTheme(next);
    if (user) {
      const saved = await updateUserTheme(next, "manual");
      if (saved) {
        toast.success(`Theme switched to ${next} mode and saved to your profile`);
      }
    } else {
      toast.success(`Theme switched to ${next} mode`);
    }
  };

  const userTier = user?.subscriptionTier || "Free";
  const badgeConfig = TIER_BADGES[userTier] || TIER_BADGES.Free;

  return (
    <header className="flex items-center justify-between px-4 py-2 bg-background text-foreground border-b border-border sticky top-0 z-40">
      <div className="flex items-center gap-4">
        <Button variant="ghost" className="md:flex text-muted-foreground" onClick={onMenuClick}>
          <Menu className="w-6 h-6" />
        </Button>

        <Link href="/" className="flex items-center gap-1">
          <div className="p-1 rounded">
            <PlaySquare className="w-6 h-6 text-red-700 dark:text-red-500" />
          </div>
          <span className="text-xl font-medium">YourTube</span>
          <span className="text-xs text-muted-foreground ml-1">IN</span>
        </Link>
      </div>

      <form onSubmit={handleSearch} className="flex items-center gap-2 flex-1 max-w-2xl mx-4">
        <div className="flex flex-1 items-center rounded-full focus-within:ring-1 focus-within:ring-ring">
          <Input
            type="text"
            placeholder="Search videos"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent rounded-l-full border-r-0 focus-visible:ring-0"
          />
          <Button
            type="submit"
            className="rounded-r-full px-6 bg-muted hover:bg-accent text-foreground border border-border border-l-0"
          >
            <Search className="w-5 h-5" />
          </Button>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={handleVoiceSearch} title="Search with your voice" className="rounded-full">
          <Mic className="w-5 h-5" />
        </Button>
      </form>

      <div className="flex items-center gap-2">
        {/* Manual Theme Switcher */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleThemeToggle}
          title={
            mounted
              ? `Switch to ${resolvedTheme === "light" ? "dark" : "light"} theme`
              : "Toggle theme"
          }
          aria-label="Toggle theme"
          className="rounded-full"
        >
          {mounted && resolvedTheme === "light" ? (
            <Moon className="w-5 h-5" />
          ) : (
            <Sun className="w-5 h-5" />
          )}
        </Button>

        {/* Subscription / Upgrade Pill in Header */}
        <Link href="/subscriptions">
          {userTier !== "Free" ? (
            <div
              className={`hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border border-border transition hover:opacity-90 ${badgeConfig.bg} ${badgeConfig.text}`}
            >
              <Crown className={`w-3.5 h-3.5 ${badgeConfig.iconColor}`} />
              <span>{userTier} VIP</span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-sm hover:from-red-700 hover:to-rose-700 transition">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Get Premium</span>
            </div>
          )}
        </Link>

        {user ? (
          <>
            <Link
              href="/meeting"
              className="flex items-center gap-2 text-gray-200 bg-zinc-800 rounded-md px-2 py-1 hover:bg-zinc-700 transition-colors duration-200"
            >
              <Video className="w-5 h-5" />
              <span className="hidden sm:inline text-sm">Meet/Live</span>
            </Link>

            <Button variant="ghost" size="icon">
              <Bell className="w-5 h-5" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger>
                <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={user.image} />
                    <AvatarFallback>{user.name?.[0] || "U"}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64" align="end">
                {/* User Info Header inside menu */}
                <div className="px-3 py-2 border-b border-border">
                  <p className="font-semibold text-sm truncate">{user.name || "User"}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${badgeConfig.bg} ${badgeConfig.text}`}
                    >
                      <Crown className="w-3 h-3" /> {userTier} Plan
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground capitalize">
                      {user.themePreference || "dark"} ({user.themeSource || "auto"})
                    </span>
                  </div>
                </div>

                <DropdownMenuItem>
                  <Link href="/security" className="flex items-center gap-2 w-full font-semibold">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Account Security &amp; Sessions
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem>
                  <Link href="/moderation" className="flex items-center gap-2 w-full font-medium">
                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Comment Moderation
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem>
                  <Link href="/subscriptions" className="flex items-center gap-2 w-full font-semibold text-red-600 dark:text-red-400">
                    <Crown className="w-4 h-4 text-red-600 dark:text-red-400" />
                    Subscription &amp; Billing
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuSeparator />

                {user?.channelname ? (
                  <DropdownMenuItem>
                    <Link href={`/channel/${user?._id}`} className="w-full">
                      Your channel
                    </Link>
                  </DropdownMenuItem>
                ) : (
                  <div className="px-2 py-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full text-xs"
                      onClick={() => setIsDialogeopen(true)}
                    >
                      Create Channel
                    </Button>
                  </div>
                )}

                <DropdownMenuItem>
                  <Link href="/history" className="w-full">
                    History
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <Link href="/liked" className="w-full">
                    Liked videos
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <Link href="/watch-later" className="w-full">
                    Watch later
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <Link href="/downloads" className="w-full">
                    Downloads
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => logout()}>Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <Button
            className="flex items-center gap-2"
            onClick={() => setIsSignInModalOpen(true)}
            disabled={isLoading}
          >
            <User className="w-4 h-4" />
            {isLoading ? "Signing in..." : "Sign in"}
          </Button>
        )}
      </div>
      <Channeldialogue
        isopen={isDialogeopen}
        onclose={() => setIsDialogeopen(false)}
        mode="create"
      />
    </header>
  );
};

export default Header;
