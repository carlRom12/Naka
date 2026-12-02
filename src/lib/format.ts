const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const pesoWithCentavos = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 })

export function formatPeso(amount: number, centavos = false) {
  return (centavos ? pesoWithCentavos : peso).format(amount)
}

