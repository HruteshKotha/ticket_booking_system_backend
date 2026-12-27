const QRCode = require('qrcode');

/**
 * Generate a QR code as a base64 data URL for a booking reference.
 * @param {string} bookingReference
 * @returns {Promise<string>} base64 data URL (data:image/png;base64,...)
 */
const generateTicketQR = async (bookingReference) => {
  try {
    if (!bookingReference) throw new Error('bookingReference is required');
    const dataUrl = await QRCode.toDataURL(bookingReference, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 300,
      color: { dark: '#000000', light: '#ffffff' },
    });
    return dataUrl;
  } catch (err) {
    console.error('[QRCode] Failed to generate QR for', bookingReference, err.message);
    throw err;
  }
};

module.exports = { generateTicketQR };
