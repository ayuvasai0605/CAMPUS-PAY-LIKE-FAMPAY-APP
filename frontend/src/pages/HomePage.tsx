import React from 'react'

export function HomePage() {
  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h1>CampusPay - School & College Wallet</h1>
      <p>
        A pilot system for campus wallet payments between students, parents, and merchants.
      </p>
      <div style={{ marginTop: '2rem', padding: '1.5rem', background: '#f8f9fa', borderRadius: '8px' }}>
        <h3>Available Roles</h3>
        <ul>
          <li>
            <strong>Student</strong> - Deposit funds, pay merchants via QR code
          </li>
          <li>
            <strong>Parent</strong> - View child's wallet, deposit funds, set limits, freeze/unfreeze
          </li>
          <li>
            <strong>Merchant</strong> - View sales, receive payments
          </li>
          <li>
            <strong>Admin</strong> - Onboard users, manage wallets, export reports
          </li>
        </ul>
      </div>
    </div>
  )
}