// HYDRA im Hintergrund: rechnet Pakete auf einem eigenen Kern und schickt nur die Zählung zurück
importScripts('hydra.js');
onmessage = ev => { const { id, pre, s, n, seed } = ev.data; postMessage({ id, z: Hydra.pack(Hydra.sim(pre, s, n, { seed })) }); };
