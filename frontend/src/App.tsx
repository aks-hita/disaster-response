import { useState, useEffect } from 'react'
import { Amplify } from 'aws-amplify'
import { getCurrentUser, fetchAuthSession, signOut } from '@aws-amplify/auth'
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito'
import { sessionStorage as amplifySessionStorage } from 'aws-amplify/utils'
import Auth from './components/Auth'
import Dashboard from './components/Dashboard'

Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: import.meta.env.VITE_USER_POOL_ID,
      userPoolClientId: import.meta.env.VITE_USER_POOL_CLIENT_ID,
    },
  },
})
cognitoUserPoolsTokenProvider.setKeyValueStorage(amplifySessionStorage)

export interface AppUser {
  email: string
  role: string
  username: string
}

export interface Incident {
  id: string
  type: string
  severity: number
  status: string
  description: string
  lat: number
  lng: number
  reportedBy: string
  createdAt: string
  photos?: string[]
}

export default function App() {
  const [user, setUser] = useState<AppUser | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const current = await getCurrentUser()
        const session = await fetchAuthSession()
        const email = String(
          session.tokens?.idToken?.payload?.email ||
          current.signInDetails?.loginId ||
          current.username
        )
        const role = sessionStorage.getItem(`role_${email}`) || 'victim'
        setUser({ email, role, username: current.username })
      } catch {
        setUser(null)
      } finally {
        setChecking(false)
      }
    })()
  }, [])

  if (checking) return null
  if (!user) return <Auth onLogin={setUser} />
  return (
    <Dashboard
      user={user}
      onLogout={async () => { await signOut().catch(() => {}); setUser(null) }}
    />
  )
}
