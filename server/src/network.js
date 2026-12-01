import os from 'os';

export function getLocalIPAddress() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      // Filter out internal (i.e. 127.0.0.1) and non-ipv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push({
          interface: name,
          address: iface.address
        });
      }
    }
  }

  // Prefer Wi-Fi or Ethernet addresses
  const preferred = addresses.find(a => 
    a.interface.toLowerCase().includes('wi-fi') || 
    a.interface.toLowerCase().includes('wlan') || 
    a.interface.toLowerCase().includes('ethernet')
  );

  return preferred ? preferred.address : (addresses[0]?.address || 'localhost');
}
