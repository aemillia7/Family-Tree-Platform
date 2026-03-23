import { useState } from 'react'
import './App.css'
import NetworkGraph from './NetworkGraph' // Import the new component

function App() {
  // State to hold form data
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    birth_year: '',
    gender: 'Male'
  })
  
  const [status, setStatus] = useState('')
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  // Handle text input changes
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
  }

  // Handle Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus('Sending...')

    try {
      // 1. Send POST request to your Python Backend
      // Note: Use your VM IP address here
      const response = await fetch('http://localhost:8000/persons/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          birth_year: parseInt(formData.birth_year), // Ensure it sends a Number, not String
          branch_id: "91741732-18bd-462c-b2dd-da6cfdd14225"
        }),
      })

      if (!response.ok) throw new Error('Failed to save')

      const data = await response.json()
      setStatus(`Success! Created ID: ${data.id}`)
      setRefreshTrigger(prev => prev + 1)
      
      // Clear form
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

          <button type="submit" style={{marginTop: '10px'}}>Save to Graph</button>
        </form>
        
        {status && <p style={{marginTop: '20px', fontWeight: 'bold'}}>{status}</p>}
      </div>

    {/* Render the Network Graph Component */}
    <NetworkGraph refreshTrigger={refreshTrigger} />

    </div>
  )
}

export default App