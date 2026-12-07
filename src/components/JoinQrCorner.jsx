import { QRCodeSVG } from 'qrcode.react'
import { joinUrl } from '../lib/urls'

// ?noqr en la URL de la TV oculta todos los QR de registro: #/p/<fiesta>/dashboard?noqr
export const showJoinQr = () => !window.location.hash.includes('noqr')

/**
 * QR pequeño en la esquina inferior de los tableros de la TV para quien llega tarde.
 * Lleva al registro de la fiesta abierta (joinUrl usa la fiesta actual).
 * El recuadro fijo se reserva con la clase .with-qr-corner en .dash (ver styles.css).
 */
export default function JoinQrCorner({ small = false }) {
  return (
    <aside className={`join-qr ${small ? 'small' : ''}`} aria-label="QR para unirse a la fiesta">
      <QRCodeSVG value={joinUrl()} size={130} marginSize={2} bgColor="#ffffff" fgColor="#18181B" />
      <span>¿Llegaste? Escanea</span>
    </aside>
  )
}
