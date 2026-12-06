export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];
  // Relay connections when the network blocks direct calls.
  const url = process.env.NEXT_PUBLIC_TURN_URL;
  if (url) {
    servers.push({
      urls: url.split(','),
      username: process.env.NEXT_PUBLIC_TURN_USER,
      credential: process.env.NEXT_PUBLIC_TURN_PASSWORD,
    });
  }
  return servers;
}

export function turnTlsServers(): RTCIceServer[] {
  return iceServers().flatMap((server) => {
    const urls = [server.urls]
      .flat()
      .filter((url) =>
        /^turns:(?:\[[\da-f:]+\]|[\w.-]+):443(?:\?transport=tcp)?$/i.test(
          url.trim(),
        ),
      )
      .map((url) => url.trim());
    return urls.length ? [{ ...server, urls }] : [];
  });
}
