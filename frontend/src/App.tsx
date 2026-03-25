import { useState, useEffect } from 'react'
import './App.css'
import NetworkGraph from './NetworkGraph'

function App() {
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    birth_year: '',
    gender: 'Male'
  })
  
  const [status, setStatus] = useState('Initializing authentication...')
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  
  // State to hold our authentication token and the target branch
  const [authToken, setAuthToken] = useState<string | null>(null)
  
  // IMPORTANT: Replace this with the UUID printed by your updated populate_db.py
  const TARGET_BRANCH_ID = "5c03cc2c-8909-49d2-97ed-2142b5b19f25" 

  // Auto-login on mount (for prototyping purposes)
  useEffect(() => {
    const performLogin = async () => {
      try {
        const res = await fetch('http://localhost:8000/login/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: "admin@radvila-history.com",
            password: "SecurePassword123!"
          })
        });

        if (!res.ok) throw new Error("Login failed");
        
        const data = await res.json();
        setAuthToken(data.access_token);
        setStatus('Ready. Logged in as Admin.');
        
      } catch (err) {
        console.error("Auth Error:", err);
        setStatus("Authentication failed. Did you run populate_db.py?");
      }
    };

    performLogin();
  }, []);


  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!authToken) {
        setStatus("Cannot save: Not authenticated");
        return;
    }

    setStatus('Sending...')

    try {
      const response = await fetch('http://localhost:8000/persons/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}` // Attach the JWT to the POST request
        },
        body: JSON.stringify({
          ...formData,
          birth_year: parseInt(formData.birth_year), 
          branch_id: TARGET_BRANCH_ID 
        }),
      })

      if (!response.ok) throw new Error('Failed to save')

      const data = await response.json()
      setStatus(`Success! Created ID: ${data.id}`)
      setRefreshTrigger(prev => prev + 1)
      
      setFormData({...formData, first_name: '', last_name: '', birth_year: ''})
      
    } catch (error) {
      console.error(error)
      setStatus('Error: Could not save person.')
    }
  }

  return (
    <div className="container">
      <h1>Family Tree Builder</h1>
      <div className="card">
        <h2>Add New Person</h2>
        <form onSubmit={handleSubmit} style={{display: 'flex', flexDirection: 'column', gap: '10px', textAlign: 'left'}}>
          
          <label>First Name:</label>
          <input name="first_name" value={formData.first_name} onChange={handleChange} required />
          
          <label>Last Name:</label>
          <input name="last_name" value={formData.last_name} onChange={handleChange} required />
          
          <label>Birth Year:</label>
          <input name="birth_year" type="number" value={formData.birth_year} onChange={handleChange} required />
          
          <label>Gender:</label>
          <select name="gender" value={formData.gender} onChange={handleChange}>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>

          {/* Disable button if not authenticated */}
          <button type="submit" disabled={!authToken} style={{marginTop: '10px'}}>
             Save to Graph
          </button>
        </form>
        
        {status && <p style={{marginTop: '20px', fontWeight: 'bold'}}>{status}</p>}
      </div>

    {/* Pass the token down to the graph component */}
    <NetworkGraph refreshTrigger={refreshTrigger} token={authToken} />

    </div>
  )
}

export default App