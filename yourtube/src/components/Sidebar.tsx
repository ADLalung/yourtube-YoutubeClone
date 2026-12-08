"use client";
import {
  Home,
  Clock,
  ThumbsUp,
  History,
  User,
  Download,
  Crown,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import React, { useState } from "react";
import { Button } from "./ui/button";
import { useUser } from "@/lib/AuthContext";
import Channeldialogue from "./Channeldialogue";

const Sidebar = ({ isOpen }: any) => {
  const { user } = useUser();
  const [isdialogeopen, setisdialogeopen] = useState(false);

  return (
    <aside
      className={`shrink-0 overflow-hidden whitespace-nowrap border-r border-border bg-background transition-all duration-300 ${
        isOpen ? "w-48" : "w-16"
      }`}
    >
      <nav className="space-y-1 p-2">
        <Link href="/" className="block">
          <Button
            variant="ghost"
            className={`h-11 w-full ${isOpen ? "justify-start px-3" : "justify-center px-0"}`}
          >
            <Home className={`h-5 w-5 shrink-0 ${isOpen ? "mr-3" : ""}`} />
            <span className={isOpen ? "" : "hidden"}>Home</span>
          </Button>
        </Link>
        <Link href="/subscriptions" className="block">
          <Button
            variant="ghost"
            className={`h-11 w-full text-red-600 dark:text-red-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 ${
              isOpen ? "justify-start px-3" : "justify-center px-0"
            }`}
          >
            <Crown className={`h-5 w-5 shrink-0 text-red-600 dark:text-red-400 ${isOpen ? "mr-3" : ""}`} />
            <span className={`font-semibold ${isOpen ? "" : "hidden"}`}>Premium Plans</span>
          </Button>
        </Link>

        {user && (
          <div className="mt-3 border-t border-border pt-3 space-y-1">
            <Link href="/security" className="block">
              <Button
                variant="ghost"
                className={`h-11 w-full text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 ${
                  isOpen ? "justify-start px-3" : "justify-center px-0"
                }`}
              >
                <ShieldCheck className={`h-5 w-5 shrink-0 ${isOpen ? "mr-3" : ""}`} />
                <span className={`font-medium ${isOpen ? "" : "hidden"}`}>Security</span>
              </Button>
            </Link>
            <Link href="/moderation" className="block">
              <Button
                variant="ghost"
                className={`h-11 w-full text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 ${
                  isOpen ? "justify-start px-3" : "justify-center px-0"
                }`}
              >
                <ShieldAlert className={`h-5 w-5 shrink-0 ${isOpen ? "mr-3" : ""}`} />
                <span className={`font-medium ${isOpen ? "" : "hidden"}`}>Moderation</span>
              </Button>
            </Link>
            <Link href="/history" className="block">
              <Button
                variant="ghost"
                className={`h-11 w-full ${isOpen ? "justify-start px-3" : "justify-center px-0"}`}
              >
                <History className={`h-5 w-5 shrink-0 ${isOpen ? "mr-3" : ""}`} />
                <span className={isOpen ? "" : "hidden"}>History</span>
              </Button>
            </Link>
            <Link href="/liked" className="block">
              <Button
                variant="ghost"
                className={`h-11 w-full ${isOpen ? "justify-start px-3" : "justify-center px-0"}`}
              >
                <ThumbsUp className={`h-5 w-5 shrink-0 ${isOpen ? "mr-3" : ""}`} />
                <span className={isOpen ? "" : "hidden"}>Liked videos</span>
              </Button>
            </Link>
            <Link href="/watch-later" className="block">
              <Button
                variant="ghost"
                className={`h-11 w-full ${isOpen ? "justify-start px-3" : "justify-center px-0"}`}
              >
                <Clock className={`h-5 w-5 shrink-0 ${isOpen ? "mr-3" : ""}`} />
                <span className={isOpen ? "" : "hidden"}>Watch later</span>
              </Button>
            </Link>
            <Link href="/downloads" className="block">
              <Button
                variant="ghost"
                className={`h-11 w-full ${isOpen ? "justify-start px-3" : "justify-center px-0"}`}
              >
                <Download className={`h-5 w-5 shrink-0 ${isOpen ? "mr-3" : ""}`} />
                <span className={isOpen ? "" : "hidden"}>Downloads</span>
              </Button>
            </Link>
            {user?.channelname ? (
              <Link href={`/channel/${user?._id}`} className="block">
                <Button
                  variant="ghost"
                  className={`h-11 w-full ${isOpen ? "justify-start px-3" : "justify-center px-0"}`}
                >
                  <User className={`h-5 w-5 shrink-0 ${isOpen ? "mr-3" : ""}`} />
                  <span className={isOpen ? "" : "hidden"}>Your channel</span>
                </Button>
              </Link>
            ) : (
              <div className={`py-2 ${isOpen ? "px-1" : "px-0"}`}>
                <Button
                  variant="secondary"
                  size="sm"
                  className={`h-10 w-full ${isOpen ? "" : "px-0 text-[0px]"}`}
                  onClick={() => setisdialogeopen(true)}
                >
                  <span className={isOpen ? "" : "hidden"}>Create Channel</span>
                  {!isOpen && <User className="h-5 w-5" />}
                </Button>
              </div>
            )}
          </div>
        )}
      </nav>
      <Channeldialogue
        isopen={isdialogeopen}
        onclose={() => setisdialogeopen(false)}
        mode="create"
      />
    </aside>
  );
};

export default Sidebar;
