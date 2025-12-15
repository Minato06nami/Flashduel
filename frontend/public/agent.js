/* eslint-disable no-restricted-globals */
self.onmessage = async (e) => {
  const { config, strategy, id } = e.data;
  const { nodeUrl } = config;

  console.log(`[Agent #${id}] Mode: ${strategy} Target: ${nodeUrl}`);

  while (true) {
    try {
      const timestamp = Date.now();
      const payloadSize = strategy === 'heavy' ? 1024 : 16; 

      const mutation = `mutation { ping(timestamp: ${timestamp}, payloadSize: ${payloadSize}) }`;
      
      const start = performance.now();
      const response = await fetch(nodeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: mutation })
      });
      const end = performance.now();
      
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      const rtt = Math.round(end - start);
      self.postMessage({ type: 'metric', rtt, id });

      // Backoff Strategy
      let sleep = 1000;
      if (strategy === 'burst') sleep = 200;
      if (strategy === 'saturation') sleep = 50; // Aggressive

      // Random Jitter to prevent sync
      sleep += Math.random() * 100;

      await new Promise(r => setTimeout(r, sleep));

    } catch (err) {
      self.postMessage({ type: 'error', msg: err.message });
      await new Promise(r => setTimeout(r, 2000));
    }
  }
};