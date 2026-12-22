import { useState, FormEvent } from 'react'
import { signUp, signIn, confirmSignUp, signOut } from '@aws-amplify/auth'
import type { AppUser } from '../App'

type Mode = 'login' | 'register' | 'confirm'

const DEMO_ACCOUNTS = [
  { role: 'victim', label: 'Victim', email: 'victim.demo@crisismesh.dev' },
  { role: 'volunteer', label: 'Volunteer', email: 'volunteer.demo@crisismesh.dev' },
  { role: 'coordinator', label: 'Coordinator', email: 'coordinator.demo@crisismesh.dev' },
] as const
const DEMO_PASS = 'CrisisDemo#2026'

function clearStaleCognitoStorage() {
  for (const store of [localStorage, sessionStorage]) {
    Object.keys(store)
      .filter(k => k.startsWith('CognitoIdentityServiceProvider'))
      .forEach(k => store.removeItem(k))
  }
}

export default function Auth({ onLogin }: { onLogin: (u: AppUser) => void }) {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('victim')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const doLogin = async (loginEmail = email, loginPassword = password, loginRole = role) => {
    await signOut().catch(() => {})
    let result
    try {
      result = await signIn({ username: loginEmail, password: loginPassword })
    } catch (err: any) {
      clearStaleCognitoStorage()
      if (err?.name === 'UserAlreadyAuthenticatedException') {
        result = await signIn({ username: loginEmail, password: loginPassword })
      } else {
        throw err
      }
    }

    if (result.isSignedIn) {
      const savedRole = sessionStorage.getItem(`role_${loginEmail}`) || loginRole || 'victim'
      onLogin({ email: loginEmail, role: savedRole, username: loginEmail })
      return
    }

    const step = result.nextStep?.signInStep
    if (step === 'CONFIRM_SIGN_UP') {
      setEmail(loginEmail)
      setPassword(loginPassword)
      setMode('confirm')
      setError('Account not confirmed yet. Enter the confirmation code sent to your email.')
    } else {
      setError(`Sign-in incomplete: ${step || 'unknown'}`)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'register') {
        sessionStorage.setItem(`role_${email}`, role)
        const { isSignUpComplete } = await signUp({
          username: email,
          password,
          options: { userAttributes: { email, name: email.split('@')[0] } },
        })
        if (isSignUpComplete) {
          await doLogin()
        } else {
          setMode('confirm')
        }
      } else if (mode === 'confirm') {
        await confirmSignUp({ username: email, confirmationCode: code })
        await doLogin()
      } else {
        await doLogin()
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const handleDemoLogin = async (demoEmail: string, demoRole: string) => {
    setError('')
    setEmail(demoEmail)
    setPassword(DEMO_PASS)
    setRole(demoRole)
    sessionStorage.setItem(`role_${demoEmail}`, demoRole)
    setLoading(true)
    try {
      await doLogin(demoEmail, DEMO_PASS, demoRole)
    } catch (err: any) {
      if (err?.name === 'UserNotFoundException') {
        try {
          await signUp({
            username: demoEmail,
            password: DEMO_PASS,
            options: { userAttributes: { email: demoEmail, name: demoRole } },
          })
          await doLogin(demoEmail, DEMO_PASS, demoRole)
          return
        } catch (regErr: any) {
          setError(regErr.message || 'Demo sign-up failed')
        }
      } else {
        setError(err.message || 'Demo sign-in failed')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-container">
      <form className="auth-form" onSubmit={handleSubmit}>
        <h1>🚨 Disaster Response</h1>
        <h2>{mode === 'confirm' ? 'Confirm Email' : mode === 'login' ? 'Sign In' : 'Register'}</h2>
        {error && <div className="auth-error">{error}</div>}

        {mode === 'confirm' ? (
          <input type="text" placeholder="Confirmation code" value={code}
            onChange={e => setCode(e.target.value)} required />
        ) : (
          <>
            <input type="email" placeholder="Email" value={email}
              onChange={e => setEmail(e.target.value)} required />
            <input type="password" placeholder="Password" value={password}
              onChange={e => setPassword(e.target.value)} required minLength={8} />
            {mode === 'register' && (
              <select value={role} onChange={e => setRole(e.target.value)}>
                <option value="victim">Victim</option>
                <option value="volunteer">Volunteer</option>
                <option value="coordinator">Coordinator</option>
              </select>
            )}
          </>
        )}

        <button type="submit" disabled={loading}>
          {loading ? 'Please wait...' : mode === 'confirm' ? 'Confirm' : mode === 'login' ? 'Sign In' : 'Register'}
        </button>

        {mode === 'login' && (
          <div className="demo-section">
            <span className="demo-title">1-Click Demo Login</span>
            <div className="demo-buttons">
              {DEMO_ACCOUNTS.map(d => (
                <button key={d.role} type="button" className="btn-demo" disabled={loading}
                  onClick={() => handleDemoLogin(d.email, d.role)}>
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {mode !== 'confirm' && (
          <p className="auth-toggle">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <a href="#" onClick={e => { e.preventDefault(); setMode(mode === 'login' ? 'register' : 'login') }}>
              {mode === 'login' ? 'Register' : 'Sign In'}
            </a>
          </p>
        )}
      </form>
    </div>
  )
}
