const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const crypto = require('crypto');
const path = require('path');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, './')));

/**
 * SIB Encryption Helper
 * SIB usually requires AES-256-CBC or similar.
 * This is a placeholder for the exact encryption logic 
 * specified in the bank's integration document.
 */
function encrypt(text, key) {
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(key, 'utf8'), Buffer.alloc(16, 0));
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return encrypted;
}

function decrypt(text, key) {
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(key, 'utf8'), Buffer.alloc(16, 0));
    let decrypted = decipher.update(text, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

// Route: Initiate Payment
app.post('/api/payment/initiate', (req, res) => {
    const { amount, purpose, customerName, customerEmail, customerPhone } = req.body;

    if (!amount || !customerName) {
        return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    const transactionId = 'CMS' + Date.now();
    
    // Construct the request payload as per SIB/BillDesk spec
    // Example: "merchant_id|txn_id|amount|currency|redirect_url|..."
    const rawData = `${process.env.SIB_MERCHANT_ID}|${transactionId}|${amount}|INR|${process.env.SIB_REDIRECT_URL}|${customerName}|${customerEmail}`;
    
    // Encrypt the data if required by SIB
    const encryptedMsg = encrypt(rawData, process.env.SIB_WORKING_KEY);

    // In a real SIB integration, you would redirect the user to their gateway URL
    // For now, we return the data to the frontend to show we're ready
    res.json({
        success: true,
        gatewayUrl: 'https://sib.southindianbank.com/epay/payment.jsp', // Placeholder SIB URL
        payload: {
            msg: encryptedMsg,
            merchant_id: process.env.SIB_MERCHANT_ID,
            access_code: process.env.SIB_ACCESS_CODE,
            order_id: transactionId
        }
    });
});

// Route: Payment Callback (Webhook)
app.post('/api/payment/callback', (req, res) => {
    // SIB posts data back to this URL after payment
    const { msg } = req.body;

    if (!msg) {
        return res.redirect('/payment-failed.html');
    }

    try {
        const decryptedData = decrypt(msg, process.env.SIB_WORKING_KEY);
        // Process decryptedData (check status, verify checksum, etc.)
        // Example: "merchant_id|txn_id|status|..."
        
        const isSuccess = decryptedData.includes('SUCCESS'); // Simple check for demo

        if (isSuccess) {
            res.redirect('/payment.html?status=success');
        } else {
            res.redirect('/payment.html?status=failed');
        }
    } catch (err) {
        console.error('Callback error:', err);
        res.redirect('/payment.html?status=failed');
    }
});

app.listen(PORT, () => {
    console.log(`CMS Backend Server running at http://localhost:${PORT}`);
    console.log(`Serving frontend from ${path.join(__dirname, './')}`);
});
