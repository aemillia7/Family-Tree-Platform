import { useState } from 'react'
import { login, register } from '../api'

type AuthMode = 'login' | 'signup'

export function useAuth(onClearAppState: () => void) {
    const [authToken, setAuthToken] = useState<string | null>(() => sessionStorage.getItem('authToken'))
    const [authEmail, setAuthEmail] = useState<string>(() => sessionStorage.getItem('authEmail') || '')
    const [authUsername, setAuthUsername] = useState<string>(() => sessionStorage.getItem('authUsername') || '')
    
    const [authMode, setAuthMode] = useState<AuthMode>('login')

    const handleLogin = async (email: string, password: string) => {
        onClearAppState()

        const token = await login(email, password)
        const username = email.split('@')[0]

        sessionStorage.setItem('authToken', token)
        sessionStorage.setItem('authEmail', email)
        sessionStorage.setItem('authUsername', username)

        setAuthToken(token)
        setAuthEmail(email)
        setAuthUsername(username)
    }

    const handleRegister = async (
        username: string,
        email: string,
        password: string
    ) => {
        onClearAppState()

        await register(username, email, password)
        const token = await login(email, password)

        sessionStorage.setItem('authToken', token)
        sessionStorage.setItem('authEmail', email)
        sessionStorage.setItem('authUsername', username)

        setAuthToken(token)
        setAuthEmail(email)
        setAuthUsername(username)
    }

    const handleLogout = () => {
        onClearAppState()

        sessionStorage.removeItem('authToken')
        sessionStorage.removeItem('authEmail')
        sessionStorage.removeItem('authUsername')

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