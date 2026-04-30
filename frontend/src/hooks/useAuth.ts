import { useState } from 'react'
import { login, register } from '../api'

type AuthMode = 'login' | 'signup'

export function useAuth(onClearAppState: () => void) {
    const [authToken, setAuthToken] = useState<string | null>(null)
    const [authEmail, setAuthEmail] = useState('')
    const [authUsername, setAuthUsername] = useState('')
    const [authMode, setAuthMode] = useState<AuthMode>('login')

    const handleLogin = async (email: string, password: string) => {
        onClearAppState()

        const token = await login(email, password)

        setAuthToken(token)
        setAuthEmail(email)
        setAuthUsername(email.split('@')[0])
    }

    const handleRegister = async (
        username: string,
        email: string,
        password: string
    ) => {
        onClearAppState()

        await register(username, email, password)

        const token = await login(email, password)

        setAuthToken(token)
        setAuthEmail(email)
        setAuthUsername(username)
    }

    const handleLogout = () => {
        onClearAppState()

        setAuthToken(null)
        setAuthEmail('')
        setAuthUsername('')
    }

    return {
        authToken,
        authEmail,
        authUsername,
        authMode,
        setAuthMode,
        setAuthUsername,
        handleLogin,
        handleRegister,
        handleLogout,
    }
}