import { useEffect, useState } from 'react'

function Section({ title, children }) {
  return (
    <section className="section">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

function KeyValue({ label, value }) {
  return (
    <div className="kv-row">
      <span className="kv-label">{label}</span>
      <span>{value}</span>
    </div>
  )
}

function App() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('http://localhost:8001/clinic-data')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load clinic data')
        return res.json()
      })
      .then((json) => {
        setData(json)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }, [])

  if (loading) return <div className="app shell">Loading clinic data�</div>
  if (error) return <div className="app shell error">Error: {error}</div>
  if (!data) return null

  return (
    <div className="app shell">
      <header>
        <div>
          <h1>{data.clinic.name}</h1>
          <p>{data.clinic.tagline}</p>
        </div>
        <div className="contact-card">
          <div>{data.clinic.address}</div>
          <div>Phone: {data.clinic.phone}</div>
          <div>Emergency: {data.clinic.emergency}</div>
          <div>Email: {data.clinic.email}</div>
        </div>
      </header>

      <Section title="Clinic Hours">
        <KeyValue label="Monday - Saturday" value={data.clinic.hours.monday_saturday} />
        <KeyValue label="Sunday" value={data.clinic.hours.sunday} />
      </Section>

      <Section title="Doctors">
        <div className="card-grid">
          {data.doctors.map((doctor) => (
            <div className="card" key={doctor.name}>
              <h3>{doctor.name}</h3>
              <div>{doctor.specialization}</div>
              <KeyValue label="Available" value={doctor.available_days.join(', ')} />
              <KeyValue label="Timing" value={doctor.timing} />
              <KeyValue label="Fee" value={`?${doctor.fee}`} />
              <KeyValue label="Experience" value={`${doctor.experience_years} years`} />
              <KeyValue label="Languages" value={doctor.languages.join(', ')} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Laboratory Tests">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Test</th>
                <th>Details</th>
                <th>Price</th>
              </tr>
            </thead>
            <tbody>
              {data.laboratory.tests.map((test) => (
                <tr key={test.name}>
                  <td>{test.name}</td>
                  <td>{test.full_name || '-'}</td>
                  <td>?{test.price}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Services">
        <ul className="bullet-list">
          {data.services.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Section>

      <Section title="Standard Fees">
        <KeyValue label="General Consultation" value={`?${data.fees.general_consultation}`} />
        <KeyValue label="Specialist Consultation" value={`?${data.fees.specialist_consultation}`} />
        <KeyValue label="Emergency Consultation" value={`?${data.fees.emergency_consultation}`} />
      </Section>

      <Section title="FAQs">
        {data.faqs.map((faq) => (
          <div key={faq.question} className="faq-item">
            <strong>{faq.question}</strong>
            <p>{faq.answer}</p>
          </div>
        ))}
      </Section>
    </div>
  )
}

export default App
