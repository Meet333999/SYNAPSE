"use client"

import React, { createContext, useContext, useEffect, useState } from "react"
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
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore"

interface AuthContextType {
  user: User | null
  loading: boolean
  isVerified: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, name: string) => Promise<User>
  signInWithGoogle: () => Promise<void>
  logOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  setVerified: (verified: boolean) => void
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType)

export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [isVerified, setIsVerified] = useState(true)

  useEffect(() => {
    // Check if we have a pending 2FA from a previous signup attempt on this device
    const pending = typeof window !== "undefined" && sessionStorage.getItem("synapse_pending_2fa") === "true"
    if (pending) setIsVerified(false)
  }, [])

  const createUserDocument = async (user: User) => {
    const userRef = doc(db, "users", user.uid)
    const snap = await getDoc(userRef)
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        createdAt: serverTimestamp(),
        settings: {
          theme: "dark",
          priceAlerts: true,
          newsAlerts: true,
          portfolioAlerts: true,
        },
      })
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user)
      setLoading(false)
    })
    return unsubscribe
  }, [])

  const signIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password)
  }

  const signUp = async (email: string, password: string, name: string): Promise<User> => {
    // Mark as unverified and persist across reloads for this session
    setIsVerified(false)
    if (typeof window !== "undefined") sessionStorage.setItem("synapse_pending_2fa", "true")
    
    const { user } = await createUserWithEmailAndPassword(auth, email, password)
    await updateProfile(user, { displayName: name })
    await createUserDocument(user)
    return user
  }

  const setVerified = (val: boolean) => {
    setIsVerified(val)
    if (val && typeof window !== "undefined") {
      sessionStorage.removeItem("synapse_pending_2fa")
    }
  }

  const signInWithGoogle = async () => {
    const { user } = await signInWithPopup(auth, googleProvider)
    await createUserDocument(user)
  }

  const logOut = async () => {
    await signOut(auth)
  }

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email)
  }

  return (
    <AuthContext.Provider value={{ user, loading, isVerified, signIn, signUp, signInWithGoogle, logOut, resetPassword, setVerified }}>
      {children}
    </AuthContext.Provider>
  )
}
