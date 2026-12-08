import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import SignInModal from "@/components/SignInModal";
import OtpVerificationModal from "@/components/OtpVerificationModal";
import { Toaster } from "@/components/ui/sonner";
import "@/styles/globals.css";
import type { AppProps } from "next/app";
import { ThemeProvider, useTheme } from "next-themes";
import { UserProvider, useUser } from "../lib/AuthContext";
import { getAdaptiveThemeForIST } from "@/lib/deviceClient";
import { useEffect, useRef, useState } from "react";

function ThemeSync({ children }: { children: React.ReactNode }) {
  const { user, pendingOtpChallenge } = useUser();
  const { setTheme } = useTheme();
  const setThemeRef = useRef(setTheme);
  setThemeRef.current = setTheme;

  const lastAuthStateRef = useRef<string | null>(null);

  useEffect(() => {
    // Only sync theme when auth/user preference or OTP challenge actually changes,
    // never when next-themes recreates `setTheme` after a manual toggle.
    if (user?.themePreference === "light" || user?.themePreference === "dark") {
      const key = `user:${user._id}:${user.themePreference}`;
      if (lastAuthStateRef.current !== key) {
        lastAuthStateRef.current = key;
        setThemeRef.current(user.themePreference);
      }
    } else if (
      pendingOtpChallenge?.themePreview === "light" ||
      pendingOtpChallenge?.themePreview === "dark"
    ) {
      const key = `otp:${pendingOtpChallenge.themePreview}`;
      if (lastAuthStateRef.current !== key) {
        lastAuthStateRef.current = key;
        setThemeRef.current(pendingOtpChallenge.themePreview);
      }
    } else {
      // Unauthenticated default follows IST adaptive rule (5 AM - 12 PM IST -> light, else dark)
      // Apply only on initial mount or when signing out from an authenticated session.
      const key = "anon";
      if (lastAuthStateRef.current !== key) {
        lastAuthStateRef.current = key;
        setThemeRef.current(getAdaptiveThemeForIST());
      }
    }
  }, [user?._id, user?.themePreference, pendingOtpChallenge?.themePreview]);

  return <>{children}</>;
}

export default function App({ Component, pageProps }: AppProps) {
  const [isSidebar, setIsSidebar] = useState(false);
  const toggleSidebar = () => {
    setIsSidebar((prev) => !prev);
  };

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
    >
      <UserProvider>
        <ThemeSync>
          <div className="min-h-screen bg-background text-foreground">
            <title>Your-Tube Clone</title>
            <Header onMenuClick={toggleSidebar} />
            <Toaster />
            <SignInModal />
            <OtpVerificationModal />
            <div className="flex">
              <Sidebar isOpen={isSidebar} />
              <Component {...pageProps} />
            </div>
          </div>
        </ThemeSync>
      </UserProvider>
    </ThemeProvider>
  );
}
