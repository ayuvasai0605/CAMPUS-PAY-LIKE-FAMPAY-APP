import React from 'react'

export function QrScanner({ onScan }: { onScan: (data: string) => void }) {
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (e) => {
      const result = e.target?.result
      if (typeof result !== 'string') return
      // QR code images typically have a data URL; extract the payload
      const match = result.match(/^data:image\/[a-z]+;base64,(.+)$/)
      if (match && match[1]) {
        const decoded = atob(match[1])
        // Try to parse as JSON payload
        try {
          const payload = JSON.parse(decoded)
          onScan(JSON.stringify(payload))
        } catch {
          // If not JSON, just pass the raw data
          onScan(decoded)
        }
      }
    }
    reader.readAsDataURL(file)
  }

  return (
    <div style={{ padding: '1rem', background: '#f8f9fa', borderRadius: '6px' }}>
      <h4>Scan QR Code</h4>
      <input
        type="file"
        accept="image/*"
        onChange={handleFileSelect}
        style={{
          marginBottom: '0.5rem',
          padding: '0.5rem',
        }}
      />
      <p style={{ fontSize: '0.8rem', color: '#666' }}>
        Or upload a QR code image to decode
      </p>
    </div>
  )
}