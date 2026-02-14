// api/webhook.js - Sociabuzz Webhook Handler

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle OPTIONS request
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // GET request - untuk test endpoint
  if (req.method === 'GET') {
    return res.status(200).json({ 
      status: 'active', 
      message: 'Sociabuzz Webhook Endpoint is ready!',
      timestamp: new Date().toISOString() 
    });
  }

  // POST request - handle webhook dari Sociabuzz
  if (req.method === 'POST') {
    try {
      const { donator_name, amount, message } = req.body;

      console.log('📥 Webhook received:', {
        donator: donator_name,
        amount: amount,
        message: message
      });

      // Validate amount
      if (!amount || amount <= 0) {
        return res.status(400).json({ 
          success: false,
          error: 'Invalid amount' 
        });
      }

      // Extract Roblox username dari message
      const robloxUsername = extractUsername(message);

      if (robloxUsername) {
        console.log('🎮 Roblox username found:', robloxUsername);
        
        // Kirim ke Roblox DataStore
        const result = await sendToRoblox(robloxUsername, amount);
        
        if (result.success) {
          console.log('✅ Reward sent successfully!');
          return res.status(200).json({
            success: true,
            message: 'Donation received and reward sent to Roblox',
            robloxUserId: result.userId,
            username: robloxUsername
          });
        } else {
          console.error('❌ Failed to send reward:', result.error);
          return res.status(200).json({
            success: true,
            message: 'Donation received but reward failed',
            error: result.error
          });
        }
      } else {
        console.log('⚠️ No Roblox username found in message');
        return res.status(200).json({
          success: true,
          message: 'Donation received (no Roblox username provided)'
        });
      }

    } catch (error) {
      console.error('💥 Webhook error:', error);
      return res.status(500).json({ 
        success: false,
        error: 'Internal server error',
        details: error.message 
      });
    }
  }

  // Method not allowed
  return res.status(405).json({ 
    success: false,
    error: 'Method not allowed' 
  });
}

// Helper: Extract Roblox username dari message
function extractUsername(message) {
  if (!message) return null;
  
  const patterns = [
    /username:\s*(\w+)/i,
    /roblox:\s*(\w+)/i,
    /ign:\s*(\w+)/i,
    /@(\w+)/
  ];
  
  for (const pattern of patterns) {
    const match = message.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }
  
  return null;
}

// Helper: Get Roblox User ID from username
async function getRobloxUserId(username) {
  try {
    const response = await fetch('https://users.roblox.com/v1/usernames/users', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        usernames: [username],
        excludeBannedUsers: true
      })
    });
    
    const data = await response.json();
    
    if (data.data && data.data.length > 0) {
      return data.data[0].id;
    }
    
    return null;
  } catch (error) {
    console.error('Error getting Roblox user ID:', error);
    return null;
  }
}

// Helper: Send reward to Roblox DataStore
async function sendToRoblox(username, amount) {
  try {
    const universeId = process.env.ROBLOX_UNIVERSE_ID;
    const apiKey = process.env.ROBLOX_API_KEY;
    const datastoreName = process.env.ROBLOX_DATASTORE_NAME || 'DonationStore';
    
    if (!universeId || !apiKey) {
      console.error('❌ Roblox credentials not configured');
      return { 
        success: false, 
        error: 'Roblox credentials not configured' 
      };
    }

    // Get Roblox user ID
    const userId = await getRobloxUserId(username);
    if (!userId) {
      console.error('❌ Username not found:', username);
      return { 
        success: false, 
        error: 'Roblox username not found' 
      };
    }

    console.log('👤 User ID:', userId);

    // Prepare donation data
    const donationData = {
      amount: amount,
      timestamp: new Date().toISOString(),
      processed: false,
      donationId: `DON-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    };

    // Save to DataStore
    const datastoreUrl = `https://apis.roblox.com/datastores/v1/universes/${universeId}/standard-datastores/datastore/entries/entry?datastoreName=${encodeURIComponent(datastoreName)}&entryKey=user_${userId}`;
    
    const response = await fetch(datastoreUrl, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(donationData)
    });

    if (response.ok) {
      console.log('✅ Saved to DataStore successfully');
      return { 
        success: true, 
        userId: userId 
      };
    } else {
      const errorText = await response.text();
      console.error('❌ DataStore API error:', errorText);
      return { 
        success: false, 
        error: `DataStore API error: ${errorText}` 
      };
    }

  } catch (error) {
    console.error('❌ Error in sendToRoblox:', error);
    return { 
      success: false, 
      error: error.message 
    };
  }
}
