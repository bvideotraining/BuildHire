import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, enableNetwork, onSnapshot } from 'firebase/firestore';
import type { Lang } from '../data/productPlan';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  auth,
  db,
  getUserPublicDoc,
  googleProvider,
  isFirestoreOfflineError,
  recordUserActivity,
  signOutFirebase,
  syncUserRecords,
  updateUserLocale,
  type PrimaryRole,
  type SpecializationTrack,
  type UserPublicDoc,
} from '../lib/firebase';
import { hydrateAdminSecrets } from '../lib/secretsClient';

export { auth, googleProvider };

export interface PendingRegistrationSetup {
  primaryRole: 'JOB_SEEKER' | 'EMPLOYER';
  specialization: SpecializationTrack;
  displayName: string;
  locale: Lang;
}

interface AuthContextValue {
  user: User | null;
  userDoc: UserPublicDoc | null;
  effectiveRole: PrimaryRole | null;
  isAdmin: boolean;
  loading: boolean;
  busy: boolean;
  authError: string | null;
  emailProviderDisabled: boolean;
  pendingSetup: PendingRegistrationSetup | null;
  clearError: () => void;
  signInWithGoogle: (
    role?: 'JOB_SEEKER' | 'EMPLOYER',
    specialization?: SpecializationTrack,
    locale?: Lang
  ) => Promise<User>;
  loginWithGoogle: (
    role: 'JOB_SEEKER' | 'EMPLOYER',
    specialization: SpecializationTrack,
    locale: Lang
  ) => Promise<void>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    primaryRole: 'JOB_SEEKER' | 'EMPLOYER';
    specialization: SpecializationTrack;
    locale: Lang;
  }) => Promise<{ verificationSent: boolean }>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  resendVerification: () => Promise<boolean>;
  refreshVerification: () => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<void>;
  syncLocale: (locale: Lang) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PENDING_STORAGE_PREFIX = 'bh_pending_setup_';

function readPendingSetup(uid: string): PendingRegistrationSetup | null {
  try {
    const raw = sessionStorage.getItem(`${PENDING_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as PendingRegistrationSetup;
  } catch {
    return null;
  }
}

function writePendingSetup(uid: string, setup: PendingRegistrationSetup): void {
  try {
    sessionStorage.setItem(`${PENDING_STORAGE_PREFIX}${uid}`, JSON.stringify(setup));
  } catch {
    // Ignore storage quota errors
  }
}

function clearPendingSetup(uid: string): void {
  try {
    sessionStorage.removeItem(`${PENDING_STORAGE_PREFIX}${uid}`);
  } catch {
    // Ignore storage quota errors
  }
}

async function ensureVerifiedToken(firebaseUser: User): Promise<boolean> {
  if (!firebaseUser.emailVerified) {
    try {
      await firebaseUser.reload();
    } catch {
      // Ignore transient reload failure and check current flag
    }
  }
  if (!firebaseUser.emailVerified) {
    return false;
  }
  const tokenResult = await firebaseUser.getIdTokenResult();
  if (tokenResult.claims.email_verified !== true) {
    await firebaseUser.getIdToken(true);
  }
  return true;
}

function mapFirebaseAuthError(error: unknown): { message: string; isOperationNotAllowed: boolean } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const fallback = error instanceof Error ? error.message : 'Authentication failed.';

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        isOperationNotAllowed: true,
        message:
          'Email/Password sign-in is not yet enabled in Firebase Authentication Console for this project. Enable it in Authentication > Sign-in method or continue with Google.',
      };
    case 'auth/email-already-in-use':
      return {
        isOperationNotAllowed: false,
        message: 'An account with this email already exists. Switch to Sign In instead.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        isOperationNotAllowed: false,
        message: 'Invalid email or password. Double-check your credentials or reset your password.',
      };
    case 'auth/weak-password':
      return {
        isOperationNotAllowed: false,
        message: 'Password is too weak. Use at least 8 characters with letters and numbers.',
      };
    case 'auth/invalid-email':
      return {
        isOperationNotAllowed: false,
        message: 'Please enter a valid email address.',
      };
    case 'auth/too-many-requests':
      return {
        isOperationNotAllowed: false,
        message: 'Too many authentication attempts. Please wait a moment and try again.',
      };
    case 'auth/popup-closed-by-user':
      return {
        isOperationNotAllowed: false,
        message: 'Google Sign-In window was closed before completing authentication.',
      };
    case 'auth/cancelled-popup-request':
      return {
        isOperationNotAllowed: false,
        message: 'Previous Google Sign-In popup was cancelled because a new request started.',
      };
    case 'auth/popup-blocked':
      return {
        isOperationNotAllowed: false,
        message: 'Sign-In popup was blocked by the browser. Allow popups for this preview and retry.',
      };
    case 'auth/unauthorized-domain':
      return {
        isOperationNotAllowed: false,
        message:
          'This domain is not authorized in Firebase Console > Authentication > Settings > Authorized domains.',
      };
    default:
      return {
        isOperationNotAllowed: false,
        message: fallback,
      };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userDoc, setUserDoc] = useState<UserPublicDoc | null>(null);
  const [pendingSetup, setPendingSetup] = useState<PendingRegistrationSetup | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);
  const hydratingRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);
  const pendingGoogleSetupRef = useRef<{
    primaryRole: 'JOB_SEEKER' | 'EMPLOYER';
    specialization: SpecializationTrack;
    locale: Lang;
  } | null>(null);

  const hydrateUserDocument = useCallback(
    async (firebaseUser: User, explicitSetup?: PendingRegistrationSetup | null) => {
      if (hydratingRef.current && hydratingRef.current.uid === firebaseUser.uid) {
        return hydratingRef.current.promise;
      }

      const run = (async () => {
        const preAuthSelection = pendingGoogleSetupRef.current;
        const derivedPreAuthSetup: PendingRegistrationSetup | null = preAuthSelection
          ? {
              primaryRole: preAuthSelection.primaryRole,
              specialization: preAuthSelection.specialization,
              displayName:
                firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'BuildHire User',
              locale: preAuthSelection.locale,
            }
          : null;
        const storedSetup =
          explicitSetup ?? derivedPreAuthSetup ?? readPendingSetup(firebaseUser.uid);
        if (storedSetup) {
          setPendingSetup(storedSetup);
        }

        const verifiedReady = await ensureVerifiedToken(firebaseUser);
        if (!verifiedReady) {
          setUserDoc(null);
          return;
        }

        const existingDoc = await getUserPublicDoc(firebaseUser.uid);
        if (existingDoc) {
          setUserDoc(existingDoc);
          clearPendingSetup(firebaseUser.uid);
          setPendingSetup(null);
          return;
        }

        const fallbackSetup: PendingRegistrationSetup = storedSetup ?? {
          primaryRole: 'JOB_SEEKER',
          specialization: 'SITE_ENGINEERING',
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'BuildHire Member',
          locale: 'en',
        };

        const createdDoc = await syncUserRecords({
          user: firebaseUser,
          primaryRole: fallbackSetup.primaryRole,
          specialization: fallbackSetup.specialization,
          locale: fallbackSetup.locale,
          displayName: fallbackSetup.displayName,
        });

        clearPendingSetup(firebaseUser.uid);
        setPendingSetup(null);
        setUserDoc(createdDoc);
      })();

      hydratingRef.current = { uid: firebaseUser.uid, promise: run };
      try {
        await run;
      } finally {
        if (hydratingRef.current?.promise === run) {
          hydratingRef.current = null;
        }
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setUserDoc(null);
        setPendingSetup(null);
        setLoading(false);
        return;
      }
      try {
        await ensureVerifiedToken(nextUser);
        setUser(nextUser);
        await hydrateUserDocument(nextUser);
      } catch (err) {
        setUser(nextUser);
        if (isFirestoreOfflineError(err)) {
          setAuthError(
            'Unable to reach Cloud Firestore right now. Check your internet connection — your profile will sync automatically once online.'
          );
        } else {
          setAuthError(err instanceof Error ? err.message : 'Could not load account profile.');
        }
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [hydrateUserDocument]);

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    const userPath = `users/${user.uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (!snap.exists()) return;
        const liveData = snap.data() as UserPublicDoc;
        setUserDoc((prev) => {
          if (
            prev &&
            prev.primaryRole === liveData.primaryRole &&
            prev.accountStatus === liveData.accountStatus &&
            prev.displayName === liveData.displayName &&
            prev.specialization === liveData.specialization &&
            prev.locale === liveData.locale &&
            prev.verified === liveData.verified
          ) {
            return prev;
          }
          return {
            ...liveData,
            uid: snap.id,
          };
        });
      },
      (err) => {
        if (!isFirestoreOfflineError(err)) {
          setAuthError(err instanceof Error ? err.message : `Unable to sync ${userPath}`);
        }
      }
    );
    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    const handleOnline = async () => {
      if (!auth.currentUser) return;
      try {
        await enableNetwork(db);
        await hydrateUserDocument(auth.currentUser);
        setAuthError(null);
      } catch {
        // Retry gracefully on next reconnect
      }
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [hydrateUserDocument]);

  const clearError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(
    async (
      role: 'JOB_SEEKER' | 'EMPLOYER' = 'JOB_SEEKER',
      specialization: SpecializationTrack = 'SITE_ENGINEERING',
      locale: Lang = 'en'
    ): Promise<User> => {
      setBusy(true);
      setAuthError(null);
      pendingGoogleSetupRef.current = {
        primaryRole: role,
        specialization,
        locale,
      };
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const signedInUser = result.user;
        const setup: PendingRegistrationSetup = {
          primaryRole: role,
          specialization,
          displayName: signedInUser.displayName || signedInUser.email?.split('@')[0] || 'BuildHire User',
          locale,
        };
        writePendingSetup(signedInUser.uid, setup);
        await hydrateUserDocument(signedInUser, setup);
        return signedInUser;
      } catch (err) {
        const mapped = mapFirebaseAuthError(err);
        setAuthError(mapped.message);
        throw err;
      } finally {
        pendingGoogleSetupRef.current = null;
        setBusy(false);
      }
    },
    [hydrateUserDocument]
  );

  const loginWithGoogle = useCallback(
    async (
      role: 'JOB_SEEKER' | 'EMPLOYER',
      specialization: SpecializationTrack,
      locale: Lang
    ) => {
      await signInWithGoogle(role, specialization, locale);
    },
    [signInWithGoogle]
  );

  const registerWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      primaryRole: 'JOB_SEEKER' | 'EMPLOYER';
      specialization: SpecializationTrack;
      locale: Lang;
    }) => {
      setBusy(true);
      setAuthError(null);
      setEmailProviderDisabled(false);
      try {
        const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
        await updateProfile(cred.user, { displayName: params.displayName.trim() });

        const setup: PendingRegistrationSetup = {
          primaryRole: params.primaryRole,
          specialization: params.specialization,
          displayName: params.displayName.trim(),
          locale: params.locale,
        };
        writePendingSetup(cred.user.uid, setup);
        setPendingSetup(setup);

        await sendEmailVerification(cred.user);
        return { verificationSent: true };
      } catch (err) {
        const mapped = mapFirebaseAuthError(err);
        if (mapped.isOperationNotAllowed) {
          setEmailProviderDisabled(true);
        }
        setAuthError(mapped.message);
        throw err;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      setBusy(true);
      setAuthError(null);
      setEmailProviderDisabled(false);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await hydrateUserDocument(cred.user);
      } catch (err) {
        const mapped = mapFirebaseAuthError(err);
        if (mapped.isOperationNotAllowed) {
          setEmailProviderDisabled(true);
        }
        setAuthError(mapped.message);
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [hydrateUserDocument]
  );

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    setBusy(true);
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setAuthError(mapped.message);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const refreshVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    setBusy(true);
    setAuthError(null);
    try {
      await auth.currentUser.reload();
      const refreshedUser = auth.currentUser;
      if (refreshedUser && refreshedUser.emailVerified) {
        await refreshedUser.getIdToken(true);
        await hydrateUserDocument(refreshedUser);
        setUser(refreshedUser);
        return true;
      }
      setUser(refreshedUser);
      return false;
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setAuthError(mapped.message);
      return false;
    } finally {
      setBusy(false);
    }
  }, [hydrateUserDocument]);

  const sendPasswordReset = useCallback(async (email: string) => {
    setBusy(true);
    setAuthError(null);
    setEmailProviderDisabled(false);
    try {
      const normalizedEmail = email.trim();
      await sendPasswordResetEmail(auth, normalizedEmail);
      if (auth.currentUser && auth.currentUser.emailVerified) {
        void recordUserActivity({
          userUid: auth.currentUser.uid,
          category: 'PASSWORD_RESET',
          title: 'Requested password reset email',
          detail: `Reset link sent to ${normalizedEmail}`,
        });
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      if (mapped.isOperationNotAllowed) {
        setEmailProviderDisabled(true);
      }
      setAuthError(mapped.message);
      throw err;
    } finally {
      setBusy(false);
    }
  }, []);

  const syncLocale = useCallback(
    async (locale: Lang) => {
      if (user && user.emailVerified && userDoc && userDoc.locale !== locale) {
        try {
          await updateUserLocale(user.uid, locale);
          setUserDoc((prev) => (prev ? { ...prev, locale } : prev));
        } catch {
          // Locale update is non-blocking
        }
      }
    },
    [user, userDoc]
  );

  const logout = useCallback(async () => {
    setBusy(true);
    setAuthError(null);
    try {
      setUser(null);
      setUserDoc(null);
      setPendingSetup(null);
      await signOutFirebase();
    } finally {
      setBusy(false);
    }
  }, []);

  const hydratedSecretsAdminUidRef = useRef<string | null>(null);

  const isAdmin = Boolean(
    user?.emailVerified &&
      (user.email === ADMIN_BOOTSTRAP_EMAIL ||
        (userDoc?.primaryRole === 'ADMIN' && userDoc?.accountStatus !== 'SUSPENDED'))
  );

  useEffect(() => {
    if (!isAdmin || !user?.uid || !user.emailVerified) {
      hydratedSecretsAdminUidRef.current = null;
      return;
    }
    if (hydratedSecretsAdminUidRef.current === user.uid) return;
    hydratedSecretsAdminUidRef.current = user.uid;
    void hydrateAdminSecrets().catch(() => {
      // Allow manual sync in Settings > Secrets if initial hydration fails
    });
  }, [isAdmin, user?.uid, user?.emailVerified]);

  const effectiveRole: PrimaryRole | null = isAdmin
    ? 'ADMIN'
    : (userDoc?.primaryRole ?? pendingSetup?.primaryRole ?? null);

  return (
    <AuthContext.Provider
      value={{
        user,
        userDoc,
        effectiveRole,
        isAdmin,
        loading,
        busy,
        authError,
        emailProviderDisabled,
        pendingSetup,
        clearError,
        signInWithGoogle,
        loginWithGoogle,
        registerWithEmail,
        loginWithEmail,
        resendVerification,
        refreshVerification,
        sendPasswordReset,
        syncLocale,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
