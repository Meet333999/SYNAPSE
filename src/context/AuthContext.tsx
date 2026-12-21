"use client"

import React, { createContext, useContext, useEffect, useState, useCallback } from "react"
import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  signInWithPopup,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile,
} from "firebase/auth"
import { auth, googleProvider, db } from "@/lib/firebase"
import { doc, setDoc, getDoc, onSnapshot, serverTimestamp } from "firebase/firestore"
import {
  DEFAULT_EXPERIENCE_LEVEL,
  normalizeExperienceLevel,
  type UserExperienceLevel,
} from "@/lib/experience"

interface AuthContextType {
  user: User | null
  loading: boolean
  isVerified: boolean
  experienceLevel: UserExperienceLevel
  signIn: (email: string, password: string) => Promise<void>
  signUp: (
    email: string,
    password: string,
    name: string,
    experienceLevel?: UserExperienceLevel
  ) => Promise<User>
  signInWithGoogle: (experienceLevel?: UserExperienceLevel) => Promise<void>
  updateExperienceLevel: (level: UserExperienceLevel) => Promise<void>
  logOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  setVerified: (verified: boolean) => void
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType)

export const useAuth = () => useContext(AuthContext)

function getCachedLevel(uid: string): UserExperienceLevel {
  if (typeof window === "undefined") return DEFAULT_EXPERIENCE_LEVEL
  try {
    const raw = localStorage.getItem(`synapse_exp_level_${uid}`)
    return raw ? normalizeExperienceLevel(raw) : DEFAULT_EXPERIENCE_LEVEL
  } catch {
    return DEFAULT_EXPERIENCE_LEVEL
  }
}

function setCachedLevel(uid: string, level: UserExperienceLevel) {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(`synapse_exp_level_${uid}`, level)
  } catch {
    // Ignore storage quota issues
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [isVerified, setIsVerified] = useState(true)
  const [experienceLevel, setExperienceLevel] = useState<UserExperienceLevel>(DEFAULT_EXPERIENCE_LEVEL)

  useEffect(() => {
    queueMicrotask(() => {
      // Check if we have a pending 2FA from a previous signup attempt on this device
      const pending = typeof window !== "undefined" && sessionStorage.getItem("synapse_pending_2fa") === "true"
      if (pending) setIsVerified(false)
    })
  }, [])

  const createUserDocument = async (
    targetUser: User,
    preferredLevel: UserExperienceLevel = DEFAULT_EXPERIENCE_LEVEL
  ) => {
    const normalized = normalizeExperienceLevel(preferredLevel)
    const userRef = doc(db, "users", targetUser.uid)
    const snap = await getDoc(userRef)
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: targetUser.uid,
        email: targetUser.email,
        displayName: targetUser.displayName,
        photoURL: targetUser.photoURL,
        experienceLevel: normalized,
        createdAt: serverTimestamp(),
        settings: {
          theme: "dark",
          priceAlerts: true,
          newsAlerts: true,
          portfolioAlerts: true,
        },
      })
      setExperienceLevel(normalized)
      setCachedLevel(targetUser.uid, normalized)
    } else {
      const existing = normalizeExperienceLevel(snap.data()?.experienceLevel)
      setExperienceLevel(existing)
      setCachedLevel(targetUser.uid, existing)
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser)
      if (nextUser) {
        setExperienceLevel(getCachedLevel(nextUser.uid))
      } else {
        setExperienceLevel(DEFAULT_EXPERIENCE_LEVEL)
      }
      setLoading(false)
    })
    return unsubscribe
  }, [])

  // Subscribe to user's Firestore profile so experienceLevel stays live across pages
  useEffect(() => {
    if (!user) return
    const unsub = onSnapshot(
      doc(db, "users", user.uid),
      (snap) => {
        if (!snap.exists()) return
        const resolved = normalizeExperienceLevel(snap.data()?.experienceLevel)
        setExperienceLevel(resolved)
        setCachedLevel(user.uid, resolved)
      },
      () => {
        // Ignore transient Firestore listener issues
      }
    )
    return unsub
  }, [user])

  const signIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password)
  }

  const signUp = async (
    email: string,
    password: string,
    name: string,
    level: UserExperienceLevel = DEFAULT_EXPERIENCE_LEVEL
  ): Promise<User> => {
    const normalized = normalizeExperienceLevel(level)
    // Mark as unverified and persist across reloads for this session
    setIsVerified(false)
    if (typeof window !== "undefined") sessionStorage.setItem("synapse_pending_2fa", "true")

    const { user: createdUser } = await createUserWithEmailAndPassword(auth, email, password)
    await updateProfile(createdUser, { displayName: name })
    await createUserDocument(createdUser, normalized)
    return createdUser
  }

  const setVerified = (val: boolean) => {
    setIsVerified(val)
    if (val && typeof window !== "undefined") {
      sessionStorage.removeItem("synapse_pending_2fa")
    }
  }

  const signInWithGoogle = async (level: UserExperienceLevel = DEFAULT_EXPERIENCE_LEVEL) => {
    const { user: googleUser } = await signInWithPopup(auth, googleProvider)
    await createUserDocument(googleUser, level)
  }

  const updateExperienceLevel = useCallback(
    async (level: UserExperienceLevel) => {
      const normalized = normalizeExperienceLevel(level)
      setExperienceLevel(normalized)
      if (!user) return
      setCachedLevel(user.uid, normalized)
      await setDoc(
        doc(db, "users", user.uid),
        { experienceLevel: normalized },
        { merge: true }
      )
    },
    [user]
  )

  const logOut = async () => {
    await signOut(auth)
  }

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isVerified,
        experienceLevel,
        signIn,
        signUp,
        signInWithGoogle,
        updateExperienceLevel,
        logOut,
        resetPassword,
        setVerified,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
