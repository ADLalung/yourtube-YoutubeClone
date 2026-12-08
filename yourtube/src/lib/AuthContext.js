import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "firebase/auth";
import { useState, useEffect, useContext, createContext, useCallback } from "react";
import { provider, auth } from "./firebase";
import axiosInstance from "./axiosinstance";
import {
  collectClientHints,
  getOrCreateDeviceId,
  SESSION_ID_KEY,
  SESSION_TOKEN_KEY,
} from "./deviceClient";
import { toast } from "sonner";

const UserContext = createContext();

export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pendingOtpChallenge, setPendingOtpChallenge] = useState(null);
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);

  const login = useCallback((userdata) => {
    setUser(userdata);
    try {
      if (userdata) {
        localStorage.setItem("user", JSON.stringify(userdata));
      } else {
        localStorage.removeItem("user");
      }
    } catch (e) {
      console.warn("Could not save user to localStorage:", e);
    }
  }, []);

  const clearLocalSession = useCallback(() => {
    setUser(null);
    setSessionId(null);
    try {
      localStorage.removeItem("user");
      localStorage.removeItem(SESSION_TOKEN_KEY);
      localStorage.removeItem(SESSION_ID_KEY);
    } catch {}
  }, []);

  const completeSessionLogin = useCallback(
    ({ result, token, sessionId: newSessionId }) => {
      try {
        if (token) localStorage.setItem(SESSION_TOKEN_KEY, token);
        if (newSessionId) localStorage.setItem(SESSION_ID_KEY, newSessionId);
      } catch {}
      setSessionId(newSessionId || null);
      login(result);
    },
    [login]
  );

  const logout = useCallback(
    async ({ skipApi = false } = {}) => {
      try {
        if (!skipApi && localStorage.getItem(SESSION_TOKEN_KEY)) {
          await axiosInstance.post("/user/logout");
        }
      } catch {
        // Ignore network errors during logout
      }
      clearLocalSession();
      setPendingOtpChallenge(null);
      try {
        await signOut(auth);
      } catch (error) {
        console.error("Error during sign out:", error);
      }
    },
    [clearLocalSession]
  );

  // Restore & validate existing session on mount
  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        const token = localStorage.getItem(SESSION_TOKEN_KEY);
        const storedSessionId = localStorage.getItem(SESSION_ID_KEY);
        const storedUser = localStorage.getItem("user");

        if (!token) {
          // Ensure no unverified/stale user remains logged in without a valid session token
          if (storedUser) {
            localStorage.removeItem("user");
          }
          return;
        }

        if (storedUser && active) {
          setUser(JSON.parse(storedUser));
        }
        if (storedSessionId && active) {
          setSessionId(storedSessionId);
        }

        const { data } = await axiosInstance.get("/user/session");
        if (active && data?.result) {
          login(data.result);
          if (data.sessionId) {
            setSessionId(data.sessionId);
            localStorage.setItem(SESSION_ID_KEY, data.sessionId);
          }
        }
      } catch (err) {
        if (err?.response?.status === 401 && active) {
          clearLocalSession();
        }
      }
    };

    restoreSession();
    return () => {
      active = false;
    };
  }, [login, clearLocalSession]);

  // Listen for session revocation events from axios interceptor
  useEffect(() => {
    const handleRevoked = () => {
      clearLocalSession();
      toast.error("Your session has been signed out or revoked.");
    };
    window.addEventListener("yourtube:session-revoked", handleRevoked);
    return () => window.removeEventListener("yourtube:session-revoked", handleRevoked);
  }, [clearLocalSession]);

  // Keep Firebase auth listener clean without triggering duplicate login calls on refresh,
  // and complete any pending signInWithRedirect flow if popup was blocked.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, () => {});
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          const firebaseuser = result.user;
          return performBackendLogin({
            email: firebaseuser.email,
            name: firebaseuser.displayName,
            image: firebaseuser.photoURL || "https://github.com/shadcn.png",
            authMethod: "google",
          });
        }
      })
      .catch((error) => {
        if (error?.code && error.code !== "auth/no-auth-event") {
          console.error("Firebase redirect sign-in error:", error);
          toast.error(
            error.code === "auth/unauthorized-domain"
              ? `Domain "${window.location.hostname}" is not authorized in Firebase Console. Please add it to Authorized Domains or sign in with email.`
              : `Sign in failed: ${error.message || "Unknown error"}`
          );
        }
      });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshUser = async () => {
    if (!user?._id) return null;
    try {
      const response = await axiosInstance.get(`/user/profile/${user._id}`);
      if (response.data?.result) {
        login(response.data.result);
        return response.data.result;
      }
    } catch (err) {
      console.warn("Could not refresh user profile:", err.message);
    }
    return user;
  };

  const updateUserLocal = (patch) => {
    setUser((prev) => {
      const updated = { ...prev, ...patch };
      try {
        localStorage.setItem("user", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const performBackendLogin = async ({
    email,
    name,
    image,
    authMethod = "google",
  }) => {
    const [deviceId, clientHints] = await Promise.all([
      Promise.resolve(getOrCreateDeviceId()),
      collectClientHints(),
    ]);

    const payload = {
      email,
      name,
      image,
      authMethod,
      deviceId,
      clientHints,
    };

    const { data } = await axiosInstance.post("/user/login", payload);

    if (data?.requiresOtp) {
      setPendingOtpChallenge(data);
      setIsSignInModalOpen(false);
      toast.info(
        `Verification required: OTP sent to ${data.maskedDestination}`
      );
      return { requiresOtp: true, challenge: data };
    }

    completeSessionLogin({
      result: data.result,
      token: data.token,
      sessionId: data.sessionId,
    });
    setPendingOtpChallenge(null);
    setIsSignInModalOpen(false);
    toast.success(`Signed in as ${data.result?.name || data.result?.email}`);
    return { requiresOtp: false, result: data.result };
  };

  const handlegooglesignin = async () => {
    if (isLoading) return;
    setIsLoading(true);

    try {
      const result = await signInWithPopup(auth, provider);
      const firebaseuser = result.user;
      await performBackendLogin({
        email: firebaseuser.email,
        name: firebaseuser.displayName,
        image: firebaseuser.photoURL || "https://github.com/shadcn.png",
        authMethod: "google",
      });
    } catch (error) {
      if (
        error?.code === "auth/popup-blocked" ||
        error?.code === "auth/operation-not-supported-in-this-browser"
      ) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectError) {
          console.error("Redirect sign-in error:", redirectError);
        }
      }

      console.error("Sign-in error:", error?.code || error?.message);
      let friendlyMsg =
        error?.response?.data?.message || error?.message || "Unknown error";

      if (error?.code === "auth/unauthorized-domain") {
        friendlyMsg = `This domain (${typeof window !== "undefined" ? window.location.hostname : "current host"}) is not authorized in Firebase Auth. Add it in Firebase Console -> Authorized domains, or use Email Sign-In below.`;
      } else if (error?.code === "auth/popup-closed-by-user") {
        friendlyMsg = "Google sign-in popup was closed before completing.";
      }

      toast.error("Sign in failed: " + friendlyMsg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSignIn = async ({ email, name }) => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      await performBackendLogin({
        email,
        name,
        image: "https://github.com/shadcn.png",
        authMethod: "email",
      });
    } catch (error) {
      console.error("Email sign-in error:", error.message);
      toast.error(
        error.response?.data?.message || error.message || "Sign in failed"
      );
    } finally {
      setIsLoading(false);
    }
  };

  const verifyOtpChallenge = async ({
    otp,
    trustDevice = true,
    trustDurationDays,
  }) => {
    if (!pendingOtpChallenge?.challengeToken) {
      throw new Error("No active verification challenge");
    }

    const { data } = await axiosInstance.post("/user/verify-otp", {
      challengeToken: pendingOtpChallenge.challengeToken,
      otp,
      trustDevice,
      trustDurationDays,
    });

    completeSessionLogin({
      result: data.result,
      token: data.token,
      sessionId: data.sessionId,
    });
    setPendingOtpChallenge(null);
    toast.success("Identity verified! Welcome back.");
    return data;
  };

  const resendOtpChallenge = async (channel) => {
    if (!pendingOtpChallenge?.challengeToken) {
      throw new Error("No active verification challenge");
    }

    const { data } = await axiosInstance.post("/user/resend-otp", {
      challengeToken: pendingOtpChallenge.challengeToken,
      channel,
    });

    setPendingOtpChallenge((prev) =>
      prev
        ? {
            ...prev,
            otpChannel: data.otpChannel,
            maskedDestination: data.maskedDestination,
            devPreview: data.devPreview || null,
          }
        : prev
    );
    toast.success(`New OTP sent to ${data.maskedDestination}`);
    return data;
  };

  const cancelOtpChallenge = async () => {
    setPendingOtpChallenge(null);
    try {
      await signOut(auth);
    } catch {}
  };

  const updateUserTheme = async (theme, source = "manual") => {
    if (!user?._id) {
      return { themePreference: theme, themeSource: source };
    }
    try {
      const { data } = await axiosInstance.patch(`/user/theme/${user._id}`, {
        theme,
        source,
      });
      if (data?.result) {
        login(data.result);
        return data.result;
      }
    } catch (err) {
      console.error("Failed to persist theme preference:", err);
      toast.error("Could not save theme preference to profile");
    }
    return null;
  };

  return (
    <UserContext.Provider
      value={{
        user,
        sessionId,
        login,
        logout,
        refreshUser,
        updateUserLocal,
        handlegooglesignin,
        handleEmailSignIn,
        pendingOtpChallenge,
        verifyOtpChallenge,
        resendOtpChallenge,
        cancelOtpChallenge,
        updateUserTheme,
        isSignInModalOpen,
        setIsSignInModalOpen,
        isLoading,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => useContext(UserContext);
