interface ExportAsset {
  symbol: string
  name: string
  quantity: number
  buyPrice: number
  currentPrice: number
}

export function exportPortfolioCSV(assets: ExportAsset[]) {
  const header = "Symbol,Name,Quantity,Buy Price (USD),Current Price (USD),Value (USD),P&L (USD),P&L (%)"
  const rows = assets.map(a => {
    const value = a.quantity * a.currentPrice
    const pnl = (a.currentPrice - a.buyPrice) * a.quantity
    const pnlPct = ((a.currentPrice - a.buyPrice) / a.buyPrice * 100).toFixed(2)
    return `${a.symbol},${a.name},${a.quantity},${a.buyPrice},${a.currentPrice},${value.toFixed(2)},${pnl.toFixed(2)},${pnlPct}`
  })

  const totalInvested = assets.reduce((s, a) => s + a.quantity * a.buyPrice, 0)
  const totalCurrent = assets.reduce((s, a) => s + a.quantity * a.currentPrice, 0)
  const totalPnL = totalCurrent - totalInvested
  const totalPnLPct = totalInvested > 0 ? ((totalPnL / totalInvested) * 100).toFixed(2) : "0"

  rows.push("")
  rows.push(`TOTAL,,,,,${ totalCurrent.toFixed(2)},${totalPnL.toFixed(2)},${totalPnLPct}`)

  const csv = [header, ...rows].join("\n")
  downloadFile(csv, `synapse-portfolio-${new Date().toISOString().slice(0, 10)}.csv`, "text/csv")
}

export function exportPortfolioPDF(assets: ExportAsset[]) {
  const totalInvested = assets.reduce((s, a) => s + a.quantity * a.buyPrice, 0)
  const totalCurrent = assets.reduce((s, a) => s + a.quantity * a.currentPrice, 0)
  const totalPnL = totalCurrent - totalInvested
  const totalPnLPct = totalInvested > 0 ? ((totalPnL / totalInvested) * 100).toFixed(2) : "0"
  const date = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })

  const html = `
<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<title>SYNAPSE Portfolio Report</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1a1a2e; padding: 40px; }
  .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; padding-bottom: 20px; border-bottom: 2px solid #3b82f6; }
  .logo { font-size: 24px; font-weight: 800; color: #3b82f6; }
  .date { font-size: 12px; color: #666; }
  .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 30px; }
  .stat { background: #f8f9fa; padding: 16px; border-radius: 12px; }
  .stat-label { font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 0.5px; }
  .stat-value { font-size: 20px; font-weight: 700; margin-top: 4px; }
  .green { color: #22c55e; }
  .red { color: #ef4444; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; }
  th { background: #f1f5f9; text-align: left; padding: 10px 14px; font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 0.5px; }
  td { padding: 12px 14px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
  tr:last-child td { border-bottom: none; }
  .footer { margin-top: 30px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #999; text-align: center; }
</style>
</head><body>
<div class="header">
  <div class="logo">⚡ SYNAPSE</div>
  <div class="date">Portfolio Report — ${date}</div>
</div>
<div class="summary">
  <div class="stat"><div class="stat-label">Total Invested</div><div class="stat-value">$${totalInvested.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div></div>
  <div class="stat"><div class="stat-label">Current Value</div><div class="stat-value" style="color:#3b82f6">$${totalCurrent.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div></div>
  <div class="stat"><div class="stat-label">Total P&L</div><div class="stat-value ${totalPnL >= 0 ? 'green' : 'red'}">${totalPnL >= 0 ? '+' : ''}$${totalPnL.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div></div>
  <div class="stat"><div class="stat-label">Return</div><div class="stat-value ${totalPnL >= 0 ? 'green' : 'red'}">${totalPnL >= 0 ? '+' : ''}${totalPnLPct}%</div></div>
</div>
<h3 style="font-size:14px; margin-bottom:4px;">Holdings (${assets.length} assets)</h3>
<table>
  <thead><tr><th>Asset</th><th>Qty</th><th>Buy Price</th><th>Current</th><th>Value</th><th>P&L</th><th>P&L %</th></tr></thead>
  <tbody>
  ${assets.map(a => {
    const val = a.quantity * a.currentPrice
    const pnl = (a.currentPrice - a.buyPrice) * a.quantity
    const pnlPct = ((a.currentPrice - a.buyPrice) / a.buyPrice * 100).toFixed(2)
    return `<tr>
      <td><strong>${a.symbol}</strong> <span style="color:#999">${a.name}</span></td>
      <td>${a.quantity}</td>
      <td>$${a.buyPrice.toLocaleString()}</td>
      <td>$${a.currentPrice.toLocaleString()}</td>
      <td>$${val.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
      <td class="${pnl >= 0 ? 'green' : 'red'}">${pnl >= 0 ? '+' : ''}$${pnl.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
      <td class="${pnl >= 0 ? 'green' : 'red'}">${pnl >= 0 ? '+' : ''}${pnlPct}%</td>
    </tr>`
  }).join("")}
  </tbody>
</table>
<div class="footer">Generated by SYNAPSE — Crypto Intelligence Platform • ${date}</div>
</body></html>`

  const blob = new Blob([html], { type: "text/html" })
  const url = URL.createObjectURL(blob)
  const printWindow = window.open(url, "_blank")
  if (printWindow) {
    printWindow.onload = () => {
      printWindow.print()
    }
  }
}

function downloadFile(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
