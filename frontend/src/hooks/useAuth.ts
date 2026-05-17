import { useState } from 'react'
import { login, register } from '../api'

type AuthMode = 'login' | 'signup'

export function useAuth(onClearAppState: () => void) {
    const [authToken, setAuthToken] = useState<string | null>(() => sessionStorage.getItem('authToken'))
    const [authEmail, setAuthEmail] = useState<string>(() => sessionStorage.getItem('authEmail') || '')
    const [authUsername, setAuthUsername] = useState<string>(() => sessionStorage.getItem('authUsername') || '')
    const [isAdmin, setIsAdmin] = useState<boolean>(() => sessionStorage.getItem('isAdmin') === 'true')

    const [authMode, setAuthMode] = useState<AuthMode>('login')

    const handleLogin = async (email: string, password: string) => {
        onClearAppState()

        const response = await login(email, password)
        const username = email.split('@')[0]

        sessionStorage.setItem('authToken', response.access_token)
        sessionStorage.setItem('authEmail', email)
        sessionStorage.setItem('authUsername', username)
        sessionStorage.setItem('isAdmin', String(response.is_admin))

        setAuthToken(response.access_token)
        setAuthEmail(email)
        setAuthUsername(username)
        setIsAdmin(response.is_admin)
    }

    const handleRegister = async (
        username: string,
        email: string,
        password: string
    ) => {
        onClearAppState()

        await register(username, email, password)
        const response = await login(email, password)

        sessionStorage.setItem('authToken', response.access_token)
        sessionStorage.setItem('authEmail', email)
        sessionStorage.setItem('authUsername', username)
        sessionStorage.setItem('isAdmin', String(response.is_admin))

        setAuthToken(response.access_token)
        setAuthEmail(email)
        setAuthUsername(username)
        setIsAdmin(response.is_admin)
    }

    const handleLogout = () => {
        onClearAppState()

        sessionStorage.removeItem('authToken')
        sessionStorage.removeItem('authEmail')
        sessionStorage.removeItem('authUsername')
        sessionStorage.removeItem('isAdmin')

        setAuthToken(null)
        setAuthEmail('')
        setAuthUsername('')
        setIsAdmin(false)
    }

    return {
        authToken,
        authEmail,
        authUsername,
        isAdmin,
        authMode,
        setAuthMode,
        setAuthUsername,
        handleLogin,
        handleRegister,
        handleLogout,
    }
}